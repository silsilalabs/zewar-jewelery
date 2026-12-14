import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import {
  METAL_NAMES,
  STANDARDS,
  isMetal,
  isStandard,
  parseGrams,
  parseMoney,
} from "../metals.ts";
import type { Condition, Metal, Piece, PieceType, Status } from "../metals.ts";
import {
  blankPiece,
  defaultFineness,
  CONDITIONS,
  PIECE_TYPES,
  pieceProblems,
  STATUSES,
} from "../pieces.ts";
import { shrinkPhoto } from "../store.ts";
import type { PiecesState } from "../usePieces.ts";
import { Photo } from "../ui.tsx";

type Draft = {
  name: string;
  type: PieceType;
  metal: Metal;
  fineness: string;
  weight: string;
  grossWeight: string;
  purchaseDate: string;
  purchasedFrom: string;
  pricePaid: string;
  makingCharges: string;
  stonesValue: string;
  mint: string;
  serial: string;
  heldAsSavings: boolean;
  includeInSifr: boolean;
  condition: Condition;
  status: Status;
  soldDate: string;
  soldPrice: string;
  notes: string;
  tags: string;
};

const grams = (mg: number | null) => (mg ? String(mg / 1000) : "");
const money = (fils: number | null) =>
  fils === null ? "" : (fils / 100).toFixed(2);

function draftFrom(piece: Piece): Draft {
  return {
    name: piece.name,
    type: piece.type,
    metal: piece.metal,
    fineness: String(piece.fineness),
    weight: grams(piece.weightMg),
    grossWeight: grams(piece.grossWeightMg),
    purchaseDate: piece.purchaseDate ?? "",
    purchasedFrom: piece.purchasedFrom,
    pricePaid: piece.pricePaid ? money(piece.pricePaid) : "",
    makingCharges: money(piece.makingCharges),
    stonesValue: money(piece.stonesValue),
    mint: piece.mint,
    serial: piece.serial,
    heldAsSavings: piece.heldAsSavings,
    includeInSifr: piece.includeInSifr,
    condition: piece.condition,
    status: piece.status,
    soldDate: piece.soldDate ?? "",
    soldPrice: money(piece.soldPrice),
    notes: piece.notes,
    tags: piece.tags.join(", "),
  };
}

/** Draft fields typed into a box, as opposed to ticked. */
type TextKey = {
  [K in keyof Draft]: Draft[K] extends string ? K : never;
}[keyof Draft];

type Problems = Partial<Record<keyof Draft, string>>;

function pieceFrom(
  base: Piece,
  d: Draft,
  photoIds: string[],
): { piece: Piece; problems: Problems } {
  const problems: Problems = {};
  const metal = isMetal(d.metal) ? d.metal : "gold";
  const fineness = Number(d.fineness);
  const weightMg = parseGrams(d.weight);
  if (d.weight && weightMg === null)
    problems.weight = "Enter grams, like 12.5.";
  const bullion = d.type === "coin" || d.type === "bar";
  // Coins and bars have no separate total weight; a value kept from before is dropped.
  const grossWeightMg =
    !bullion && d.grossWeight ? parseGrams(d.grossWeight) : null;
  if (!bullion && d.grossWeight && grossWeightMg === null)
    problems.grossWeight = "Enter grams, like 14.2.";
  const moneyField = (key: TextKey): number | null => {
    const value = parseMoney(d[key]);
    if (d[key].trim() && value === null)
      problems[key] = "Enter an amount in AED, like 1250.50.";
    return value;
  };
  const piece: Piece = {
    ...base,
    name: d.name.trim(),
    type: d.type,
    metal,
    fineness: isStandard(metal, fineness)
      ? fineness
      : defaultFineness(metal, d.type),
    weightMg: weightMg ?? 0,
    grossWeightMg,
    purchaseDate: d.purchaseDate || null,
    purchasedFrom: d.purchasedFrom.trim(),
    pricePaid: moneyField("pricePaid") ?? 0,
    makingCharges: moneyField("makingCharges"),
    stonesValue: bullion ? null : moneyField("stonesValue"),
    mint: bullion ? d.mint.trim().slice(0, 120) : "",
    serial: bullion ? d.serial.trim().slice(0, 60) : "",
    heldAsSavings: !bullion && d.heldAsSavings,
    includeInSifr: d.includeInSifr,
    condition: d.condition,
    status: d.status,
    soldDate: d.status === "sold" ? d.soldDate || null : null,
    soldPrice: d.status === "sold" ? moneyField("soldPrice") : null,
    notes: d.notes.trim(),
    tags: d.tags
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean)
      .slice(0, 20),
    photoIds,
  };
  const checks = pieceProblems(piece);
  const fieldFor: Partial<Record<keyof Piece, keyof Draft>> = {
    name: "name",
    weightMg: "weight",
    fineness: "fineness",
    grossWeightMg: "grossWeight",
    makingCharges: "makingCharges",
    soldPrice: "soldPrice",
    soldDate: "soldDate",
  };
  for (const [key, message] of Object.entries(checks)) {
    const field = fieldFor[key as keyof Piece];
    if (field && !problems[field]) problems[field] = message;
  }
  return { piece, problems };
}

export function PieceForm({
  id,
  pieces,
}: {
  id: string | null;
  pieces: PiecesState;
}) {
  const existing = id ? pieces.pieces?.find((p) => p.id === id) : undefined;
  const [base, setBase] = useState<Piece | null>(() =>
    id ? null : blankPiece(new Date()),
  );
  const [draft, setDraft] = useState<Draft | null>(() =>
    base ? draftFrom(base) : null,
  );
  const [photoIds, setPhotoIds] = useState<string[]>([]);
  const [problems, setProblems] = useState<Problems>({});
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  // Photos added in this visit are deleted again if the form is left without saving.
  const added = useRef<string[]>([]);
  const saved = useRef(false);
  const store = pieces.store;
  useEffect(
    () => () => {
      if (saved.current) return;
      for (const photo of added.current) void store.removePhoto(photo);
    },
    [store],
  );

  useEffect(() => {
    if (existing && !base) {
      setBase(existing);
      setDraft(draftFrom(existing));
      setPhotoIds(existing.photoIds);
    }
  }, [existing, base]);

  if (pieces.pieces === null || (id && !existing && !base)) {
    return (
      <div className="page">
        <p role="status">
          {pieces.pieces === null ? "Loading…" : "That piece wasn't found."}
        </p>
      </div>
    );
  }
  if (!base || !draft) return null;

  function set<K extends keyof Draft>(key: K, value: Draft[K]) {
    setDraft((d) => (d ? { ...d, [key]: value } : d));
  }

  async function addPhotos(files: FileList | null) {
    if (!files) return;
    setPhotoError(null);
    const fresh: string[] = [];
    for (const file of [...files].slice(0, 12 - photoIds.length)) {
      try {
        fresh.push(await pieces.store.putPhoto(await shrinkPhoto(file)));
      } catch {
        setPhotoError(`${file.name} couldn't be added. Try a JPEG or PNG.`);
      }
    }
    added.current.push(...fresh);
    setPhotoIds((ids) => [...ids, ...fresh]);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const result = pieceFrom(base!, draft!, photoIds);
    setProblems(result.problems);
    if (Object.keys(result.problems).length) {
      document.querySelector<HTMLElement>("[aria-invalid='true']")?.focus();
      return;
    }
    setSaving(true);
    setSaveError(null);
    try {
      await pieces.save(result.piece);
    } catch {
      setSaving(false);
      setSaveError("This piece couldn't be saved. Try again.");
      return;
    }
    saved.current = true;
    // Photos removed while editing are deleted only after the edit is saved.
    for (const old of [...base!.photoIds, ...added.current]) {
      if (!photoIds.includes(old))
        await pieces.store.removePhoto(old).catch(() => {});
    }
    location.hash = `#/pieces/${result.piece.id}`;
  }

  const field = (
    key: keyof Draft,
    label: string,
    input: React.ReactNode,
    hint?: string,
  ) => (
    <div className="field">
      <label htmlFor={`f-${key}`}>{label}</label>
      {input}
      {hint && !problems[key] && <span className="hint">{hint}</span>}
      {problems[key] && (
        <span className="field-error" id={`e-${key}`}>
          {problems[key]}
        </span>
      )}
    </div>
  );
  const text = (
    key: TextKey,
    props: React.InputHTMLAttributes<HTMLInputElement> = {},
  ) => (
    <input
      id={`f-${key}`}
      value={draft[key]}
      onChange={(e) => set(key, e.target.value as never)}
      aria-invalid={problems[key] ? true : undefined}
      aria-describedby={problems[key] ? `e-${key}` : undefined}
      {...props}
    />
  );
  const select = <T extends string>(
    key: TextKey,
    options: Record<T, string>,
  ) => (
    <select
      id={`f-${key}`}
      value={draft[key]}
      onChange={(e) => set(key, e.target.value as never)}
    >
      {(Object.keys(options) as T[]).map((o) => (
        <option key={o} value={o}>
          {options[o]}
        </option>
      ))}
    </select>
  );
  const purityOptions = Object.fromEntries(
    STANDARDS[draft.metal].map((s) => [String(s.fineness), s.label]),
  ) as Record<string, string>;
  const metalName = METAL_NAMES[draft.metal].toLowerCase();
  const bullion = draft.type === "coin" || draft.type === "bar";
  /** Changing the metal or the type keeps the purity when it still fits, and picks the usual one when not. */
  function setKind(next: { metal?: Metal; type?: PieceType }) {
    setDraft((d) => {
      if (!d) return d;
      const metal = next.metal ?? d.metal;
      const type = next.type ?? d.type;
      const fineness = isStandard(metal, Number(d.fineness))
        ? d.fineness
        : String(defaultFineness(metal, type));
      return { ...d, metal, type, fineness };
    });
  }

  return (
    <div className="page">
      <p className="eyebrow">
        <a href={id ? `#/pieces/${id}` : "#/pieces"}>
          {id ? base.name : "Pieces"}
        </a>
      </p>
      <h1 id="page-title" tabIndex={-1}>
        {id ? "Edit piece" : "Add a piece"}
      </h1>
      <form className="piece-form" onSubmit={submit} noValidate>
        <section className="panel">
          <div className="panel-body form-grid">
            {field(
              "name",
              "Name",
              text("name", { autoComplete: "off", maxLength: 120 }),
            )}
            {field(
              "type",
              "Type",
              <select
                id="f-type"
                value={draft.type}
                onChange={(e) => setKind({ type: e.target.value as PieceType })}
              >
                {(Object.keys(PIECE_TYPES) as PieceType[]).map((o) => (
                  <option key={o} value={o}>
                    {PIECE_TYPES[o]}
                  </option>
                ))}
              </select>,
            )}
            {field(
              "metal",
              "Metal",
              <select
                id="f-metal"
                value={draft.metal}
                onChange={(e) => setKind({ metal: e.target.value as Metal })}
              >
                {(Object.keys(METAL_NAMES) as Metal[]).map((m) => (
                  <option key={m} value={m}>
                    {METAL_NAMES[m]}
                  </option>
                ))}
              </select>,
            )}
            {field(
              "fineness",
              draft.metal === "gold" ? "Karat" : "Purity",
              select("fineness", purityOptions),
            )}
            {field(
              "weight",
              `${METAL_NAMES[draft.metal]} weight (g)`,
              text("weight", { inputMode: "decimal" }),
              bullion
                ? "The weight stamped on it or its card."
                : "Without stones. It's on the receipt or the tag.",
            )}
            {!bullion &&
              field(
                "grossWeight",
                "Total weight (g)",
                text("grossWeight", { inputMode: "decimal" }),
                "Optional, with stones.",
              )}
            {bullion &&
              field(
                "mint",
                "Mint or brand",
                text("mint", { maxLength: 120 }),
                "Optional, like the refiner or mint that made it.",
              )}
            {bullion &&
              field(
                "serial",
                "Serial number",
                text("serial", { maxLength: 60, autoComplete: "off" }),
                "Optional, from the bar or its certificate.",
              )}
            {!bullion && (
              <div className="field">
                <label className="choice">
                  <input
                    id="f-heldAsSavings"
                    type="checkbox"
                    checked={draft.heldAsSavings}
                    onChange={(e) => set("heldAsSavings", e.target.checked)}
                  />
                  Kept as savings, not worn
                </label>
                <span className="hint">
                  The zakat estimate counts it even when worn jewellery is left
                  out.
                </span>
              </div>
            )}
            {field("condition", "Condition", select("condition", CONDITIONS))}
          </div>
        </section>
        <section className="panel">
          <div className="panel-heading">
            <h2>Purchase</h2>
          </div>
          <div className="panel-body form-grid">
            {field(
              "purchaseDate",
              "Date bought",
              text("purchaseDate", { type: "date" }),
            )}
            {field(
              "purchasedFrom",
              "Bought from",
              text("purchasedFrom", { maxLength: 120 }),
            )}
            {field(
              "pricePaid",
              "Total paid (AED)",
              text("pricePaid", { inputMode: "decimal" }),
              "Everything you paid, including making charges and VAT. Leave empty for a gift.",
            )}
            {field(
              "makingCharges",
              bullion ? "Premium (AED)" : "Making charges (AED)",
              text("makingCharges", { inputMode: "decimal" }),
              bullion
                ? "Optional, what you paid over the metal price."
                : `Optional, the part of the price that wasn't ${metalName}.`,
            )}
            {!bullion &&
              field(
                "stonesValue",
                "Stones value (AED)",
                text("stonesValue", { inputMode: "decimal" }),
                `Optional, your estimate. Added to the ${metalName} value.`,
              )}
          </div>
        </section>
        <section className="panel">
          <div className="panel-heading">
            <h2>Status and notes</h2>
          </div>
          <div className="panel-body form-grid">
            {field("status", "Status", select("status", STATUSES))}
            {draft.status === "sold" && (
              <>
                {field(
                  "soldDate",
                  "Date sold",
                  text("soldDate", { type: "date" }),
                )}
                {field(
                  "soldPrice",
                  "Sold for (AED)",
                  text("soldPrice", { inputMode: "decimal" }),
                )}
              </>
            )}
            <div className="field">
              <label className="choice">
                <input
                  id="f-includeInSifr"
                  type="checkbox"
                  checked={draft.includeInSifr}
                  onChange={(e) => set("includeInSifr", e.target.checked)}
                />
                Count in Sifr's Net Worth
              </label>
              <span className="hint">
                When Sifr is connected, it adds this piece to the total it
                shows. Turn off to keep it in this portfolio only.
              </span>
            </div>
            {field(
              "tags",
              "Tags",
              text("tags"),
              "Separate with commas, like wedding, mum.",
            )}
            <div className="field wide">
              <label htmlFor="f-notes">Notes</label>
              <textarea
                id="f-notes"
                rows={3}
                maxLength={4000}
                value={draft.notes}
                onChange={(e) => set("notes", e.target.value)}
              />
            </div>
          </div>
        </section>
        <section className="panel">
          <div className="panel-heading">
            <h2>Photos</h2>
          </div>
          <div className="panel-body">
            {photoIds.length > 0 && (
              <ul className="gallery editable">
                {photoIds.map((photo, i) => (
                  <li key={photo}>
                    <Photo
                      store={pieces.store}
                      id={photo}
                      alt={`Photo ${i + 1}`}
                      className="gallery-photo"
                    />
                    <button
                      type="button"
                      className="text-button"
                      onClick={() =>
                        setPhotoIds((ids) => ids.filter((x) => x !== photo))
                      }
                    >
                      Remove photo {i + 1}
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {photoIds.length < 12 && (
              <label className="secondary file-button">
                Add photos
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  className="sr-only"
                  onChange={(e) => {
                    void addPhotos(e.target.files);
                    e.target.value = "";
                  }}
                />
              </label>
            )}
            {photoError && <p role="alert">{photoError}</p>}
            <p className="hint">
              Photos are saved with the piece in your account, resized to save
              space.
            </p>
          </div>
        </section>
        {saveError && <p role="alert">{saveError}</p>}
        <div className="form-actions">
          <button type="submit" className="primary" disabled={saving}>
            {saving ? "Saving…" : id ? "Save changes" : "Add piece"}
          </button>
          <a href={id ? `#/pieces/${id}` : "#/pieces"}>Cancel</a>
        </div>
      </form>
    </div>
  );
}
