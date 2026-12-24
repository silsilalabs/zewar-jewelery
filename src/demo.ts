// The demo collection: made-up pieces that show what Zewar does, kept in memory and
// never saved. Pure, so a test can check every piece is valid.
import { blankHolding, inOrder } from "./holdings.ts";
import type { Entry, Holding } from "./holdings.ts";
import type { Piece } from "./metals.ts";

/** Photo ids the demo store answers with its own illustrations. */
export const DEMO_PHOTO_IDS = [
  "demo-bangles",
  "demo-necklace",
  "demo-ring",
  "demo-gold-bar",
  "demo-coin",
  "demo-silver-bar",
] as const;

export type DemoPhotoId = (typeof DEMO_PHOTO_IDS)[number];

type Sample = Partial<Piece> &
  Pick<Piece, "id" | "name" | "type" | "metal" | "fineness" | "weightMg">;

const SAMPLES: Sample[] = [
  {
    id: "demo-bangles",
    name: "Wedding bangles (pair)",
    type: "bangle",
    metal: "gold",
    fineness: 916,
    weightMg: 42_500,
    purchaseDate: "2023-03-18",
    purchasedFrom: "Gold Souk, Deira",
    pricePaid: 1_085_000,
    makingCharges: 95_000,
    condition: "excellent",
    tags: ["wedding"],
    photoIds: ["demo-bangles"],
    notes: "A matching pair, worn on special occasions.",
  },
  {
    id: "demo-necklace",
    name: "Bridal necklace set",
    type: "set",
    metal: "gold",
    fineness: 916,
    weightMg: 58_300,
    grossWeightMg: 61_900,
    stonesValue: 350_000,
    purchaseDate: "2023-02-25",
    purchasedFrom: "Gold Souk, Deira",
    pricePaid: 1_720_000,
    makingCharges: 210_000,
    condition: "excellent",
    tags: ["wedding", "heirloom"],
    photoIds: ["demo-necklace"],
    notes: "Necklace and earrings, with rubies and an emerald.",
  },
  {
    id: "demo-chain",
    name: "Everyday chain",
    type: "chain",
    metal: "gold",
    fineness: 875,
    weightMg: 12_400,
    purchaseDate: "2024-06-10",
    purchasedFrom: "Gold Souk, Deira",
    pricePaid: 362_000,
    makingCharges: 28_000,
    condition: "good",
  },
  {
    id: "demo-ring",
    name: "Engagement ring",
    type: "ring",
    metal: "gold",
    fineness: 750,
    weightMg: 4_100,
    grossWeightMg: 4_500,
    stonesValue: 650_000,
    purchaseDate: "2022-11-05",
    purchasedFrom: "Dubai Mall",
    pricePaid: 980_000,
    makingCharges: 120_000,
    condition: "excellent",
    tags: ["diamond"],
    photoIds: ["demo-ring"],
  },
  {
    id: "demo-savings-bangle",
    name: "Plain 22K bangle",
    type: "bangle",
    metal: "gold",
    fineness: 916,
    weightMg: 20_000,
    purchaseDate: "2025-03-29",
    purchasedFrom: "Gold Souk, Deira",
    pricePaid: 742_000,
    makingCharges: 30_000,
    heldAsSavings: true,
    condition: "new",
    tags: ["savings"],
    notes: "Bought as savings, with a low making charge.",
  },
  {
    id: "demo-gold-bar",
    name: "Gold bar, 10 g",
    type: "bar",
    metal: "gold",
    fineness: 999,
    weightMg: 10_000,
    purchaseDate: "2024-01-22",
    purchasedFrom: "Gold Souk, Deira",
    pricePaid: 248_500,
    makingCharges: 6_500,
    mint: "Emirates Gold",
    serial: "DEMO-0042",
    condition: "new",
    photoIds: ["demo-gold-bar"],
  },
  {
    id: "demo-sovereign",
    name: "Gold sovereign",
    type: "coin",
    metal: "gold",
    fineness: 916,
    weightMg: 7_988,
    purchaseDate: "2025-04-02",
    purchasedFrom: "Online bullion dealer",
    pricePaid: 268_000,
    makingCharges: 14_000,
    mint: "Royal Mint",
    condition: "excellent",
    photoIds: ["demo-coin"],
  },
  {
    id: "demo-silver-bar",
    name: "Silver bar, 100 g",
    type: "bar",
    metal: "silver",
    fineness: 999,
    weightMg: 100_000,
    purchaseDate: "2024-09-14",
    purchasedFrom: "Online bullion dealer",
    pricePaid: 44_000,
    makingCharges: 6_000,
    mint: "Valcambi",
    serial: "DEMO-7781",
    condition: "new",
    photoIds: ["demo-silver-bar"],
  },
  {
    id: "demo-britannia",
    name: "Britannia silver coin",
    type: "coin",
    metal: "silver",
    fineness: 958,
    weightMg: 32_450,
    purchaseDate: "2025-01-11",
    purchasedFrom: "Online bullion dealer",
    pricePaid: 16_500,
    makingCharges: 4_000,
    mint: "Royal Mint",
    condition: "excellent",
  },
  {
    id: "demo-bracelet",
    name: "Sterling bracelet",
    type: "bracelet",
    metal: "silver",
    fineness: 925,
    weightMg: 18_200,
    purchaseDate: "2023-08-19",
    purchasedFrom: "Mall of the Emirates",
    pricePaid: 18_000,
    makingCharges: 9_500,
    condition: "good",
    icon: "bracelet-charms",
  },
  {
    id: "demo-platinum-band",
    name: "Platinum band",
    type: "ring",
    metal: "platinum",
    fineness: 950,
    weightMg: 7_000,
    purchaseDate: "2024-02-14",
    purchasedFrom: "Dubai Mall",
    pricePaid: 165_000,
    makingCharges: 70_000,
    condition: "excellent",
    icon: "ring-band",
  },
  {
    id: "demo-old-chain",
    name: "Old 22K chain",
    type: "chain",
    metal: "gold",
    fineness: 916,
    weightMg: 9_800,
    purchaseDate: "2019-05-04",
    purchasedFrom: "Gold Souk, Deira",
    pricePaid: 168_000,
    makingCharges: 18_000,
    condition: "worn",
    icon: "chain-rope",
    status: "sold",
    soldDate: "2025-10-12",
    soldPrice: 360_000,
    notes: "Sold back to the shop after the clasp broke.",
  },
];

/** A fresh copy of the demo collection, stamped with the given time. */
export function demoPieces(now: Date): Piece[] {
  const stamp = now.toISOString();
  return SAMPLES.map((sample) => ({
    grossWeightMg: null,
    purchaseDate: null,
    purchasedFrom: "",
    pricePaid: 0,
    makingCharges: null,
    stonesValue: null,
    mint: "",
    serial: "",
    heldAsSavings: false,
    includeInSifr: true,
    condition: "good",
    status: "owned",
    soldDate: null,
    soldPrice: null,
    notes: "",
    tags: [],
    photoIds: [],
    icon: null,
    created: stamp,
    updated: stamp,
    ...sample,
  }));
}

const RATE = { USD: 3_672_500, AED: 1_000_000 };

/** Made-up companies and funds. Units and prices are written as people would say them. */
const INVESTMENTS: (Pick<
  Holding,
  "id" | "kind" | "name" | "ticker" | "market" | "broker" | "notes" | "use"
> & {
  currency: keyof typeof RATE;
  priceNow: number;
  entries: [Entry["type"], string, number, number, number][];
})[] = [
  {
    id: "demo-stock-us",
    kind: "stock",
    name: "Bluebird Software",
    ticker: "BLBD",
    market: "us",
    currency: "USD",
    broker: "Example Brokers",
    notes: "Bought in two goes, then sold a few.",
    use: null,
    priceNow: 125,
    // Type, date, units, price of one (or the whole dividend), fee or tax.
    entries: [
      ["buy", "2024-02-12", 10, 100, 5],
      ["buy", "2024-09-03", 10, 120, 5],
      ["sell", "2025-06-18", 5, 130, 5],
      ["dividend", "2025-12-15", 0, 20, 0],
    ],
  },
  {
    id: "demo-stock-uae",
    kind: "stock",
    name: "Coral Coast Utilities",
    ticker: "CORAL",
    market: "uae",
    currency: "AED",
    broker: "Example Brokers",
    notes: "",
    use: null,
    priceNow: 2.61,
    entries: [
      ["buy", "2023-11-20", 4000, 2.35, 25],
      ["dividend", "2025-04-10", 0, 480, 0],
    ],
  },
  {
    id: "demo-etf",
    kind: "etf",
    name: "Whole World Index Fund",
    ticker: "WWIF",
    market: "us",
    currency: "USD",
    broker: "Example Brokers",
    notes: "A little every few months.",
    use: null,
    priceNow: 88.4,
    entries: [
      ["buy", "2024-01-08", 25.5, 71.2, 1],
      ["buy", "2024-07-08", 24.25, 76.9, 1],
      ["buy", "2025-01-08", 22.75, 82.35, 1],
    ],
  },
  {
    id: "demo-property",
    kind: "property",
    name: "Studio by the creek",
    ticker: "",
    market: "other",
    currency: "AED",
    broker: "",
    notes: "Rented out until it's sold.",
    use: "resale",
    priceNow: 520000,
    entries: [
      ["buy", "2023-05-02", 1, 430000, 19500],
      ["cost", "2023-06-20", 0, 14000, 0],
      ["dividend", "2025-06-30", 0, 32000, 2500],
    ],
  },
];

/** A fresh copy of the demo's investments, priced at the given time. */
export function demoHoldings(now: Date): Holding[] {
  const micros = (value: number) => Math.round(value * 1e6);
  return INVESTMENTS.map(({ entries, priceNow, ...holding }) => {
    const rate = RATE[holding.currency];
    return {
      ...blankHolding(now),
      ...holding,
      rate,
      price: micros(priceNow),
      priceAt: now.toISOString(),
      entries: inOrder(
        entries.map(([type, date, units, price, fee], i) => {
          const paid = type === "dividend" || type === "cost";
          return {
            id: `${holding.id}-${i + 1}`,
            type,
            date,
            units: paid ? null : Math.round(units * 1e8),
            price: paid ? null : micros(price),
            amount: paid ? micros(price) : null,
            fee: micros(fee),
            rate,
            created: now.toISOString(),
          };
        }),
      ),
    };
  });
}
