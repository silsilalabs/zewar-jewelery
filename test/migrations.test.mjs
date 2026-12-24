// Applies supabase/migrations to an in-memory Postgres (PGlite) with small stand-ins for
// Supabase's auth and storage schemas, then checks the ownership rules as two made-up users.
import test from "node:test";
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

const ALICE = "00000000-0000-4000-8000-00000000000a";
const BOB = "00000000-0000-4000-8000-00000000000b";

const supabaseStandIns = `
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;
  create schema auth;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth to anon, authenticated;
  grant execute on function auth.uid() to anon, authenticated;
  create schema storage;
  create table storage.buckets (
    id text primary key, name text, public boolean,
    file_size_limit bigint, allowed_mime_types text[]
  );
  create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text);
  create function storage.foldername(name text) returns text[] language sql immutable as
    $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
  alter table storage.objects enable row level security;
  grant usage on schema storage to authenticated;
  grant all on storage.objects to authenticated;
  grant usage on schema public to anon, authenticated;
  alter default privileges in schema public grant all on tables to anon, authenticated;
  insert into auth.users values ('${ALICE}'), ('${BOB}');
`;

async function database() {
  const db = new PGlite();
  await db.exec(supabaseStandIns);
  const dir = new URL("../supabase/migrations/", import.meta.url);
  for (const file of (await readdir(dir))
    .filter((f) => f.endsWith(".sql"))
    .sort()) {
    await db.exec(await readFile(new URL(file, dir), "utf8"));
  }
  return db;
}

async function as(db, user, sql, params = []) {
  await db.exec(
    `reset role; select set_config('request.jwt.claim.sub', '${user ?? ""}', false);`,
  );
  await db.exec(user ? "set role authenticated" : "set role anon");
  try {
    return await db.query(sql, params);
  } finally {
    await db.exec("reset role");
  }
}

const insertPiece = `insert into public.zewar_pieces (name, fineness, weight_mg, price_paid)
  values ($1, 916, 10000, 300000) returning id`;

test("people see and change only their own pieces", async () => {
  const db = await database();
  const { rows } = await as(db, ALICE, insertPiece, ["Alice's ring"]);
  const id = rows[0].id;
  assert.equal(
    (await as(db, ALICE, "select * from public.zewar_pieces")).rows.length,
    1,
  );
  assert.equal(
    (await as(db, BOB, "select * from public.zewar_pieces")).rows.length,
    0,
  );
  const update = await as(
    db,
    BOB,
    "update public.zewar_pieces set name = 'x' where id = $1",
    [id],
  );
  assert.equal(update.affectedRows, 0);
  const remove = await as(
    db,
    BOB,
    "delete from public.zewar_pieces where id = $1",
    [id],
  );
  assert.equal(remove.affectedRows, 0);
  await assert.rejects(
    as(
      db,
      BOB,
      `insert into public.zewar_pieces (user_id, name, fineness, weight_mg) values ($1, 'x', 916, 1)`,
      [ALICE],
    ),
    /row-level security/,
  );
  await assert.rejects(
    as(db, ALICE, "update public.zewar_pieces set user_id = $1 where id = $2", [
      BOB,
      id,
    ]),
    /row-level security/,
  );
});

test("signed-out visitors can't read or write anything", async () => {
  const db = await database();
  await as(db, ALICE, insertPiece, ["Ring"]);
  await assert.rejects(
    as(db, null, "select * from public.zewar_pieces"),
    /permission denied/,
  );
  await assert.rejects(
    as(db, null, insertPiece, ["Ring"]),
    /permission denied/,
  );
});

test("the table refuses values the app would never write", async () => {
  const db = await database();
  const bad = [
    [
      "purity",
      "insert into public.zewar_pieces (name, fineness, weight_mg) values ('x', 917, 1)",
    ],
    [
      "purity of another metal",
      "insert into public.zewar_pieces (name, metal, fineness, weight_mg) values ('x', 'silver', 916, 1)",
    ],
    [
      "unknown metal",
      "insert into public.zewar_pieces (name, metal, fineness, weight_mg) values ('x', 'copper', 999, 1)",
    ],
    [
      "long serial",
      `insert into public.zewar_pieces (name, type, fineness, weight_mg, serial) values ('x', 'bar', 999, 1, '${"9".repeat(61)}')`,
    ],
    [
      "weight",
      "insert into public.zewar_pieces (name, fineness, weight_mg) values ('x', 916, 0)",
    ],
    [
      "blank name",
      "insert into public.zewar_pieces (name, fineness, weight_mg) values ('  ', 916, 1)",
    ],
    [
      "gross",
      "insert into public.zewar_pieces (name, fineness, weight_mg, gross_weight_mg) values ('x', 916, 10, 5)",
    ],
    [
      "making",
      "insert into public.zewar_pieces (name, fineness, weight_mg, price_paid, making_charges) values ('x', 916, 1, 10, 20)",
    ],
    [
      "icon",
      "insert into public.zewar_pieces (name, fineness, weight_mg, icon) values ('x', 916, 1, '<b>')",
    ],
    [
      "sold without price",
      "insert into public.zewar_pieces (name, fineness, weight_mg, status) values ('x', 916, 1, 'sold')",
    ],
    [
      "sale before purchase",
      "insert into public.zewar_pieces (name, fineness, weight_mg, status, sold_price, purchase_date, sold_date) values ('x', 916, 1, 'sold', 5, '2025-02-01', '2025-01-01')",
    ],
  ];
  for (const [label, sql] of bad) {
    await assert.rejects(
      as(db, ALICE, sql),
      /violates check constraint/,
      label,
    );
  }
});

test("photos attach only to the owner's own pieces, in their own folder", async () => {
  const db = await database();
  const alicePiece = (await as(db, ALICE, insertPiece, ["Ring"])).rows[0].id;
  const bobPiece = (await as(db, BOB, insertPiece, ["Chain"])).rows[0].id;
  const photo = `insert into public.zewar_piece_photos (piece_id, storage_path) values ($1, $2)`;
  await as(db, ALICE, photo, [alicePiece, `${ALICE}/${alicePiece}/1.jpg`]);
  await assert.rejects(
    as(db, ALICE, photo, [bobPiece, `${ALICE}/${bobPiece}/1.jpg`]),
    /someone else/,
  );
  await assert.rejects(
    as(db, ALICE, photo, [alicePiece, `${BOB}/${alicePiece}/2.jpg`]),
    /violates check constraint/,
  );
  for (let i = 2; i <= 12; i++) {
    await as(db, ALICE, photo, [alicePiece, `${ALICE}/${alicePiece}/${i}.jpg`]);
  }
  await assert.rejects(
    as(db, ALICE, photo, [alicePiece, `${ALICE}/${alicePiece}/13.jpg`]),
    /at most 12/,
  );
  await as(db, ALICE, "delete from public.zewar_pieces where id = $1", [
    alicePiece,
  ]);
  assert.equal(
    (await as(db, ALICE, "select * from public.zewar_piece_photos")).rows
      .length,
    0,
  );
});

test("photo files are only reachable in the owner's folder", async () => {
  const db = await database();
  const put =
    "insert into storage.objects (bucket_id, name) values ('piece-photos', $1)";
  await as(db, ALICE, put, [`${ALICE}/p/1.jpg`]);
  await assert.rejects(
    as(db, ALICE, put, [`${BOB}/p/1.jpg`]),
    /row-level security/,
  );
  assert.equal(
    (await as(db, BOB, "select * from storage.objects")).rows.length,
    0,
  );
  const bucket = await db.query(
    "select public from storage.buckets where id = 'piece-photos'",
  );
  assert.equal(bucket.rows[0].public, false);
});

test("jeweller rates are one per metal and purity per person", async () => {
  const db = await database();
  const put =
    "insert into public.zewar_board_rates (metal, fineness, fils_per_gram) values ($1, $2, $3)";
  await as(db, ALICE, put, ["gold", 916, 38000]);
  await as(db, ALICE, put, ["silver", 925, 370]);
  await assert.rejects(
    as(db, ALICE, put, ["gold", 916, 39000]),
    /duplicate key/,
  );
  await assert.rejects(
    as(db, ALICE, put, ["platinum", 916, 9000]),
    /violates check constraint/,
  );
  assert.equal(
    (await as(db, BOB, "select * from public.zewar_board_rates")).rows.length,
    0,
  );
});

test("updated_at is set by the database", async () => {
  const db = await database();
  const id = (await as(db, ALICE, insertPiece, ["Ring"])).rows[0].id;
  const { rows } = await as(
    db,
    ALICE,
    "update public.zewar_pieces set name = 'Ring 2', updated_at = '2000-01-01' where id = $1 returning updated_at",
    [id],
  );
  assert.ok(new Date(rows[0].updated_at).getFullYear() > 2000);
});

test("a silver coin with its mint and serial is stored", async () => {
  const db = await database();
  const { rows } = await as(
    db,
    ALICE,
    `insert into public.zewar_pieces (name, type, metal, fineness, weight_mg, mint, serial)
      values ('Coin', 'coin', 'silver', 999, 31103, 'Example Mint', 'A1') returning metal, fineness, mint`,
  );
  assert.deepEqual(rows[0], {
    metal: "silver",
    fineness: 999,
    mint: "Example Mint",
  });
});

test("jewellery can be marked as savings, but a coin cannot", async () => {
  const db = await database();
  const { rows } = await as(
    db,
    ALICE,
    `insert into public.zewar_pieces (name, type, fineness, weight_mg, held_as_savings)
      values ('Bangle', 'bangle', 916, 20000, true) returning held_as_savings`,
  );
  assert.equal(rows[0].held_as_savings, true);
  await assert.rejects(
    as(
      db,
      ALICE,
      `insert into public.zewar_pieces (name, type, fineness, weight_mg, held_as_savings)
        values ('Coin', 'coin', 999, 8000, true)`,
    ),
  );
});

test("the row the app writes for a piece is accepted and reads back the same", async () => {
  const { blankPiece } = await import("../src/pieces.ts");
  const { pieceToRow, rowToPiece } = await import("../src/cloudRows.ts");
  const db = await database();
  const piece = {
    ...blankPiece(new Date("2026-01-05T10:00:00Z")),
    id: "6f1d2c3b-4a59-4e8f-9a7b-1c2d3e4f5a6b",
    name: "Wedding bangle",
    type: "bangle",
    weightMg: 24500,
    grossWeightMg: 25100,
    pricePaid: 640000,
    makingCharges: 45000,
    heldAsSavings: true,
    tags: ["wedding"],
    icon: "bangle-kada",
  };
  const row = pieceToRow(piece);
  const columns = Object.keys(row);
  const placeholders = columns.map((_, i) => "$" + (i + 1)).join(", ");
  await as(
    db,
    ALICE,
    "insert into public.zewar_pieces (" +
      columns.join(", ") +
      ") values (" +
      placeholders +
      ")",
    columns.map((c) => row[c]),
  );
  const stored = (
    await as(db, ALICE, "select * from public.zewar_pieces where id = $1", [
      piece.id,
    ])
  ).rows[0];
  const back = rowToPiece(
    {
      ...stored,
      purchase_date: stored.purchase_date
        ? stored.purchase_date.toISOString().slice(0, 10)
        : null,
      created_at: stored.created_at.toISOString(),
      updated_at: stored.updated_at.toISOString(),
    },
    [],
  );
  assert.equal(back.name, "Wedding bangle");
  assert.equal(back.weightMg, 24500);
  assert.equal(back.grossWeightMg, 25100);
  assert.equal(back.makingCharges, 45000);
  assert.equal(back.heldAsSavings, true);
  assert.deepEqual(back.tags, ["wedding"]);
  assert.equal(back.icon, "bangle-kada");
});

// Zewar's edge function runs as service_role.
async function asServer(db, sql, params = []) {
  await db.exec("reset role; set role service_role");
  try {
    return await db.query(sql, params);
  } finally {
    await db.exec("reset role");
  }
}

const TOKEN_HASH = "a".repeat(64);
const OTHER_HASH = "b".repeat(64);

async function newCode(db, user) {
  const { rows } = await as(
    db,
    user,
    "select public.zewar_create_link_code() as code",
  );
  return rows[0].code;
}

async function exchange(db, code, hash = TOKEN_HASH) {
  const { rows } = await asServer(
    db,
    "select public.zewar_exchange_link_code($1, $2) as link",
    [code, hash],
  );
  return rows[0].link;
}

test("a link code is shaped for typing and works once", async () => {
  const db = await database();
  const code = await newCode(db, ALICE);
  assert.match(
    code,
    /^ZW-[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}$/,
  );
  // Typed in lower case with spaces, it still works.
  const link = await exchange(db, code.toLowerCase().replaceAll("-", " "));
  assert.ok(link);
  await assert.rejects(
    exchange(db, code, OTHER_HASH),
    /expired or was already used/,
  );
  const owner = await asServer(
    db,
    "select * from public.zewar_link_owner($1)",
    [TOKEN_HASH],
  );
  assert.equal(owner.rows[0].user_id, ALICE);
  assert.equal(owner.rows[0].can_import, true);
});

test("a code stops working after five wrong secrets", async () => {
  const db = await database();
  const code = await newCode(db, ALICE);
  const wrong =
    code.slice(0, 8) + (code.slice(8, 9) === "Z" ? "Y" : "Z") + code.slice(9);
  for (let i = 0; i < 5; i += 1) assert.equal(await exchange(db, wrong), null);
  await assert.rejects(exchange(db, code), /expired or was already used/);
});

test("browsers can't trade codes, read token hashes or call the server functions", async () => {
  const db = await database();
  const code = await newCode(db, ALICE);
  await assert.rejects(
    as(db, ALICE, "select public.zewar_exchange_link_code($1, $2)", [
      code,
      TOKEN_HASH,
    ]),
  );
  await assert.rejects(as(db, ALICE, "select * from public.zewar_link_codes"));
  await exchange(db, code);
  await assert.rejects(
    as(db, ALICE, "select token_hash from public.zewar_links"),
  );
  const mine = await as(
    db,
    ALICE,
    "select id, revoked_at from public.zewar_links",
  );
  assert.equal(mine.rows.length, 1);
  assert.equal(
    (await as(db, BOB, "select id from public.zewar_links")).rows.length,
    0,
  );
  await assert.rejects(
    as(db, ALICE, "select * from public.zewar_link_holdings($1)", [TOKEN_HASH]),
  );
  await assert.rejects(as(db, null, "select public.zewar_create_link_code()"));
});

test("the summary holds only totals for owned pieces, by metal and purity", async () => {
  const db = await database();
  await as(db, ALICE, insertPiece, ["Ring"]);
  await as(db, ALICE, insertPiece, ["Another ring"]);
  await as(
    db,
    ALICE,
    `insert into public.zewar_pieces (name, fineness, weight_mg, status, sold_price)
      values ('Sold chain', 916, 5000, 'sold', 100)`,
  );
  await as(db, BOB, insertPiece, ["Bob's ring"]);
  await exchange(db, await newCode(db, ALICE));
  const { rows } = await asServer(
    db,
    "select * from public.zewar_link_holdings($1)",
    [TOKEN_HASH],
  );
  assert.deepEqual(Object.keys(rows[0]).sort(), [
    "fineness",
    "metal",
    "piece_count",
    "price_paid",
    "stones_value",
    "weight_mg",
  ]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].piece_count, 2);
  assert.equal(Number(rows[0].weight_mg), 20000);
  assert.equal(Number(rows[0].price_paid), 600000);
});

test("a piece kept out of Sifr isn't in the totals Sifr gets", async () => {
  const db = await database();
  await as(db, ALICE, insertPiece, ["Ring"]);
  await as(
    db,
    ALICE,
    `insert into public.zewar_pieces (name, fineness, weight_mg, price_paid, include_in_sifr)
      values ('Heirloom ring', 916, 7000, 200000, false)`,
  );
  await exchange(db, await newCode(db, ALICE));
  const { rows } = await asServer(
    db,
    "select * from public.zewar_link_holdings($1)",
    [TOKEN_HASH],
  );
  assert.equal(rows.length, 1);
  assert.equal(rows[0].piece_count, 1);
  assert.equal(Number(rows[0].weight_mg), 10000);
  assert.equal(Number(rows[0].price_paid), 300000);
});

test("Sifr's holdings are added once each, and the answer lists them", async () => {
  const db = await database();
  await exchange(db, await newCode(db, ALICE));
  const holdings = JSON.stringify([
    {
      id: "h1",
      name: "Bangle",
      metal: "gold",
      fineness: 916,
      weightMg: 20000,
      costFils: 500000,
    },
    {
      id: "h2",
      name: "",
      metal: "silver",
      fineness: 925,
      weightMg: 31103,
      costFils: null,
    },
  ]);
  const call = "select public.zewar_link_import($1, $2::jsonb) as ids";
  const first = await asServer(db, call, [TOKEN_HASH, holdings]);
  assert.deepEqual(first.rows[0].ids.sort(), ["h1", "h2"]);
  const again = await asServer(db, call, [TOKEN_HASH, holdings]);
  assert.deepEqual(again.rows[0].ids.sort(), ["h1", "h2"]);
  const pieces = await as(
    db,
    ALICE,
    "select name, price_paid from public.zewar_pieces order by name",
  );
  assert.deepEqual(
    pieces.rows.map((r) => [r.name, Number(r.price_paid)]),
    [
      ["Bangle", 500000],
      ["From Sifr", 0],
    ],
  );
});

test("a new link replaces the old one, and a revoked token does nothing", async () => {
  const db = await database();
  await exchange(db, await newCode(db, ALICE), TOKEN_HASH);
  await exchange(db, await newCode(db, ALICE), OTHER_HASH);
  const owner = (hash) =>
    asServer(db, "select * from public.zewar_link_owner($1)", [hash]);
  assert.equal((await owner(TOKEN_HASH)).rows.length, 0);
  assert.equal((await owner(OTHER_HASH)).rows.length, 1);
  await asServer(db, "select public.zewar_link_revoke($1)", [OTHER_HASH]);
  assert.equal((await owner(OTHER_HASH)).rows.length, 0);
  await assert.rejects(
    asServer(db, "select public.zewar_link_import($1, '[]'::jsonb)", [
      OTHER_HASH,
    ]),
    /no longer add pieces/,
  );
});

test("people end only their own links from Zewar", async () => {
  const db = await database();
  await exchange(db, await newCode(db, ALICE));
  const { rows } = await as(db, ALICE, "select id from public.zewar_links");
  await as(db, BOB, "select public.zewar_revoke_link($1)", [rows[0].id]);
  assert.equal(
    (
      await asServer(db, "select * from public.zewar_link_owner($1)", [
        TOKEN_HASH,
      ])
    ).rows.length,
    1,
  );
  await as(db, ALICE, "select public.zewar_revoke_link($1)", [rows[0].id]);
  assert.equal(
    (
      await asServer(db, "select * from public.zewar_link_owner($1)", [
        TOKEN_HASH,
      ])
    ).rows.length,
    0,
  );
});

test("a holding without an id adds nothing at all", async () => {
  const db = await database();
  await exchange(db, await newCode(db, ALICE));
  const call = "select public.zewar_link_import($1, $2::jsonb) as ids";
  const good = {
    id: "h1",
    name: "Ring",
    metal: "gold",
    fineness: 750,
    weightMg: 4000,
  };
  for (const bad of [
    { ...good, id: undefined },
    { ...good, id: null },
    { ...good, id: " " },
    { ...good, id: 7 },
  ]) {
    await assert.rejects(
      asServer(db, call, [TOKEN_HASH, JSON.stringify([good, bad])]),
      /needs an id/,
    );
  }
  const pieces = await as(
    db,
    ALICE,
    "select count(*)::int as n from public.zewar_pieces",
  );
  assert.equal(pieces.rows[0].n, 0);
});

test("only one link to Sifr can be live at a time", async () => {
  const db = await database();
  await exchange(db, await newCode(db, ALICE));
  await assert.rejects(
    db.query(
      "insert into public.zewar_links (user_id, token_hash) values ($1, $2)",
      [ALICE, OTHER_HASH],
    ),
    /duplicate key|unique/,
  );
});

test("anyone reads the stored metal prices, but only the server writes them", async () => {
  const db = await database();
  const add = `insert into public.zewar_metal_prices
    values ('gold', 41000, now(), now(), 'gold-api.com')`;
  for (const user of [null, ALICE]) {
    await assert.rejects(as(db, user, add), /permission denied/);
    await assert.rejects(
      as(db, user, "select public.zewar_refresh_prices()"),
      /permission denied/,
    );
  }
  await asServer(db, add);
  for (const user of [null, ALICE]) {
    const { rows } = await as(
      db,
      user,
      "select metal, fils_per_gram from public.zewar_metal_prices",
    );
    assert.deepEqual(rows, [{ metal: "gold", fils_per_gram: 41000 }]);
  }
  await assert.rejects(
    asServer(db, add.replace("'gold'", "'copper'")),
    /violates check/,
  );
});

test("investments and their entries stay with their owner", async () => {
  const db = await database();
  const addHolding = `insert into public.zewar_holdings (kind, name, currency, rate_e6)
    values ('stock', 'Test', 'AED', 1000000) returning id`;
  const addEntry = `insert into public.zewar_holding_entries
    (holding_id, type, entry_date, units_e8, price_e6, rate_e6)
    values ($1, 'buy', '2026-01-01', 100000000, 5000000, 1000000) returning id`;
  const { id } = (await as(db, ALICE, addHolding)).rows[0];
  await as(db, ALICE, addEntry, [id]);

  for (const table of ["zewar_holdings", "zewar_holding_entries"]) {
    const all = `select * from public.${table}`;
    assert.equal((await as(db, ALICE, all)).rows.length, 1);
    assert.equal((await as(db, BOB, all)).rows.length, 0);
    assert.equal(
      (await as(db, BOB, `delete from public.${table}`)).affectedRows,
      0,
    );
    await assert.rejects(as(db, null, all), /permission denied/);
  }
  // Bob knows the id, but an entry must belong to the holding's own owner.
  await assert.rejects(as(db, BOB, addEntry, [id]), /foreign key/);

  await as(db, ALICE, "delete from public.zewar_holdings where id = $1", [id]);
  assert.equal(
    (await as(db, ALICE, "select * from public.zewar_holding_entries")).rows
      .length,
    0,
  );
});

test("the database refuses entries that make no sense", async () => {
  const db = await database();
  const { id } = (
    await as(
      db,
      ALICE,
      `insert into public.zewar_holdings (kind, name, currency, rate_e6)
        values ('etf', 'Test', 'USD', 3672500) returning id`,
    )
  ).rows[0];
  const add = (type, units, price, amount) =>
    as(
      db,
      ALICE,
      `insert into public.zewar_holding_entries
        (holding_id, type, entry_date, units_e8, price_e6, amount_e6, rate_e6)
        values ($1, $2, '2026-01-01', $3, $4, $5, 3672500)`,
      [id, type, units, price, amount],
    );
  await add("buy", 1, 0, null);
  await add("dividend", null, null, 5);
  await add("cost", null, null, 5);
  for (const bad of [
    ["buy", 0, 1, null],
    ["buy", 1, null, null],
    ["buy", 1, -1, null],
    ["sell", 1, 1, 1],
    ["dividend", null, null, null],
    ["dividend", 1, 1, 1],
    ["cost", 1, 1, null],
    ["split", 1, 1, null],
  ])
    await assert.rejects(add(...bad), /violates/, bad.join());
  await assert.rejects(
    as(
      db,
      ALICE,
      "update public.zewar_holdings set price_e6 = 1, price_at = null",
    ),
    /price_dated/,
  );
});

test("a price key can be seen to exist and removed, but never read", async () => {
  const db = await database();
  await db.query(
    "insert into public.zewar_price_keys (user_id, twelve_data_key) values ($1, 'made-up-key')",
    [ALICE],
  );
  const mine = "select user_id from public.zewar_price_keys";
  assert.equal((await as(db, ALICE, mine)).rows.length, 1);
  assert.equal((await as(db, BOB, mine)).rows.length, 0);
  for (const sql of [
    "select twelve_data_key from public.zewar_price_keys",
    "select * from public.zewar_price_keys",
    "update public.zewar_price_keys set twelve_data_key = 'another-key'",
    `insert into public.zewar_price_keys (user_id, twelve_data_key) values ('${ALICE}', 'another-key')`,
  ])
    await assert.rejects(as(db, ALICE, sql), /permission denied/, sql);
  const remove = `delete from public.zewar_price_keys where user_id = '${ALICE}'`;
  assert.equal((await as(db, BOB, remove)).affectedRows, 0);
  assert.equal((await as(db, ALICE, remove)).affectedRows, 1);
});

test("changing a ticker lets its price be asked for again", async () => {
  const db = await database();
  await as(
    db,
    ALICE,
    `insert into public.zewar_holdings (kind, name, ticker, market, currency, rate_e6)
      values ('stock', 'Test', 'AAA', 'us', 'USD', 3672500)`,
  );
  await db.exec("update public.zewar_holdings set price_checked_at = now()");
  const after = async (set) =>
    (
      await as(
        db,
        ALICE,
        `update public.zewar_holdings set ${set} returning price_checked_at`,
      )
    ).rows[0].price_checked_at;
  assert.ok(await after("name = 'Renamed'"));
  assert.equal(await after("ticker = 'BBB'"), null);
});

test("everyone's price requests are limited for each minute, on their own", async () => {
  const db = await database();
  await db.query(
    "insert into public.zewar_price_keys (user_id, twelve_data_key) values ($1, 'made-up-key'), ($2, 'made-up-key')",
    [ALICE, BOB],
  );
  const sql = (person, wanted) =>
    `select public.zewar_take_price_requests('${person}', ${wanted}, 8) as taken`;
  const take = async (person, wanted) =>
    (await db.query(sql(person, wanted))).rows[0].taken;
  assert.equal(await take(ALICE, 5), 5);
  assert.equal(await take(ALICE, 5), 3);
  assert.equal(await take(ALICE, 5), 0);
  assert.equal(await take(BOB, 20), 8);
  await db.query(
    "update public.zewar_price_keys set requested_at = now() - interval '61 seconds' where user_id = $1",
    [ALICE],
  );
  assert.equal(await take(ALICE, 20), 8);
  // Someone without a key has none to take.
  await db.query("delete from public.zewar_price_keys where user_id = $1", [
    BOB,
  ]);
  assert.equal(await take(BOB, 1), 0);
  await assert.rejects(as(db, ALICE, sql(ALICE, 1)), /permission denied/);
});

test("only a property says what it's for, and it has to", async () => {
  const db = await database();
  const add = (kind, use) =>
    as(
      db,
      ALICE,
      `insert into public.zewar_holdings (kind, name, currency, rate_e6, property_use)
        values ($1, 'Test', 'AED', 1000000, $2)`,
      [kind, use],
    );
  for (const use of ["home", "rent", "resale"]) await add("property", use);
  await add("stock", null);
  for (const bad of [
    ["property", null],
    ["property", "yacht"],
    ["stock", "home"],
    ["boat", null],
  ])
    await assert.rejects(add(...bad), /violates check/, bad.join());
});

test("a link shares only what was agreed, and only its owner can change that", async () => {
  const db = await database();
  await as(db, ALICE, insertPiece, ["Ring"]);
  const owner = async (hash) =>
    (
      await asServer(
        db,
        `select share_jewellery, share_investments, share_property
          from public.zewar_link_owner($1)`,
        [hash],
      )
    ).rows[0];
  const pieces = async (hash) =>
    (await asServer(db, "select * from public.zewar_link_holdings($1)", [hash]))
      .rows.length;

  // A code made without choosing shares what links always have.
  await exchange(db, await newCode(db, ALICE));
  assert.deepEqual(await owner(TOKEN_HASH), {
    share_jewellery: true,
    share_investments: false,
    share_property: false,
  });
  assert.equal(await pieces(TOKEN_HASH), 1);

  const { rows } = await as(
    db,
    ALICE,
    "select public.zewar_create_link_code(false, true, false) as code",
  );
  await exchange(db, rows[0].code, OTHER_HASH);
  assert.deepEqual(await owner(OTHER_HASH), {
    share_jewellery: false,
    share_investments: true,
    share_property: false,
  });
  assert.equal(await pieces(OTHER_HASH), 0);

  const { id } = (
    await as(
      db,
      ALICE,
      "select id, share_investments from public.zewar_links where revoked_at is null",
    )
  ).rows[0];
  const change =
    "select public.zewar_set_link_sharing($1, true, false, true) as done";
  assert.equal((await as(db, BOB, change, [id])).rows[0].done, false);
  assert.equal((await owner(OTHER_HASH)).share_investments, true);
  await assert.rejects(as(db, null, change, [id]), /permission denied/);
  await assert.rejects(
    as(db, ALICE, "update public.zewar_links set share_property = true"),
    /permission denied/,
  );
  assert.equal((await as(db, ALICE, change, [id])).rows[0].done, true);
  assert.deepEqual(await owner(OTHER_HASH), {
    share_jewellery: true,
    share_investments: false,
    share_property: true,
  });
});

test("Sifr gets every holding of a shared kind, however many, and no others", async () => {
  const { sharedInvestments } = await import("../src/sifrSummary.ts");
  const db = await database();
  const add = (user, kind, name, sifr = true) =>
    as(
      db,
      user,
      `with h as (
        insert into public.zewar_holdings
          (kind, name, currency, rate_e6, price_e6, price_at, property_use, include_in_sifr)
        values ($1, $2, 'AED', 1000000, 7000000, now(), $3, $4) returning id
      )
      select id from h`,
      [kind, name, kind === "property" ? "home" : null, sifr],
    );
  await add(ALICE, "stock", "Example shares");
  await add(ALICE, "property", "Example flat");
  await add(ALICE, "etf", "Kept private", false);
  await add(BOB, "stock", "Bob's shares");
  // More than the 1,000 rows the API gives at once.
  await as(
    db,
    ALICE,
    `insert into public.zewar_holdings (kind, name, currency, rate_e6)
      select 'etf', 'Fund ' || n, 'AED', 1000000 from generate_series(1, 1100) n`,
  );
  await as(
    db,
    ALICE,
    `insert into public.zewar_holding_entries
        (holding_id, type, entry_date, units_e8, price_e6, rate_e6)
      select id, 'buy', '2026-01-01', 100000000, 5000000, 1000000
      from public.zewar_holdings`,
  );
  const call = "select public.zewar_link_investments($1) as list";
  const shared = async () =>
    (await asServer(db, call, [TOKEN_HASH])).rows[0].list;

  await exchange(db, await newCode(db, ALICE));
  assert.deepEqual(await shared(), []);
  const share = async (investments, property) =>
    as(
      db,
      ALICE,
      `select public.zewar_set_link_sharing(id, true, $1, $2) from public.zewar_links`,
      [investments, property],
    );
  await share(false, true);
  const [flat, ...rest] = sharedInvestments(await shared());
  assert.equal(rest.length, 0);
  assert.equal(flat.name, "Example flat");
  assert.equal(flat.valueFils, 700);
  assert.equal(flat.costFils, 500);

  await share(true, false);
  const names = sharedInvestments(await shared()).map((h) => h.name);
  assert.equal(names.length, 1101);
  assert.ok(names.includes("Example shares"));
  assert.ok(!names.includes("Kept private") && !names.includes("Bob's shares"));

  await assert.rejects(as(db, ALICE, call, [TOKEN_HASH]), /permission denied/);
  await asServer(db, "select public.zewar_link_revoke($1)", [TOKEN_HASH]);
  assert.deepEqual(await shared(), []);
});
