import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import {
  Alert,
  Button,
  Checkbox,
  DatePicker,
  FileDrop,
  Form,
  Grid,
  Inline,
  MoneyField,
  Panel,
  PanelBody,
  PanelHeading,
  Select,
  Spinner,
  TagInput,
  Text,
  TextArea,
  TextField,
  ButtonLink,
} from "@silsilalabs/ui";
import {
  METAL_NAMES,
  STANDARDS,
  isMetal,
  isStandard,
  parseGrams,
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
import { iconAfterTypeChange } from "../pieceIcons.ts";
import type { PieceIconId } from "../pieceIcons.ts";
import { shrinkPhoto } from "../store.ts";
import type { PiecesState } from "../usePieces.ts";
import { PageHeader, Photo } from "../ui.tsx";
import { IconPicker } from "./IconPicker.tsx";

type Draft = {
  name: string;
  type: PieceType;
  metal: Metal;
  fineness: string;
  weight: string;
  grossWeight: string;
  purchaseDate: string;
  purchasedFrom: string;
  /** Money is whole fils, as the library's MoneyField gives it, or null when empty. */
  pricePaid: number | null;
  makingCharges: number | null;
  stonesValue: number | null;
  mint: string;
  serial: string;
  heldAsSavings: boolean;
  includeInSifr: boolean;
  condition: Condition;
  status: Status;
  soldDate: string;
  soldPrice: number | null;
  notes: string;
  tags: string[];
  icon: PieceIconId | null;
};

const grams = (mg: number | null) => (mg ? String(mg / 1000) : "");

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
    pricePaid: piece.pricePaid || null,
    makingCharges: piece.makingCharges,
    stonesValue: piece.stonesValue,
    mint: piece.mint,
    serial: piece.serial,
    heldAsSavings: piece.heldAsSavings,
    includeInSifr: piece.includeInSifr,
    condition: piece.condition,
    status: piece.status,
    soldDate: piece.soldDate ?? "",
    soldPrice: piece.soldPrice,
    notes: piece.notes,
    tags: tidyTags(piece.tags),
    icon: piece.icon,
  };
}

/** Draft fields typed into a box, as opposed to ticked. */
type TextKey = {
  [K in keyof Draft]: Draft[K] extends string ? K : never;
}[keyof Draft];

const MAX_TAGS = 20;

/** A pasted "wedding, mum" is two tags, and each tag is kept once. */
function tidyTags(tags: string[]): string[] {
  const parts = tags.flatMap((tag) => tag.split(",")).map((tag) => tag.trim());
  return [...new Set(parts.filter(Boolean))].slice(0, MAX_TAGS);
}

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
    pricePaid: d.pricePaid ?? 0,
    makingCharges: d.makingCharges,
    stonesValue: bullion ? null : d.stonesValue,
    mint: bullion ? d.mint.trim().slice(0, 120) : "",
    serial: bullion ? d.serial.trim().slice(0, 60) : "",
    heldAsSavings: !bullion && d.heldAsSavings,
    includeInSifr: d.includeInSifr,
    condition: d.condition,
    status: d.status,
    soldDate: d.status === "sold" ? d.soldDate || null : null,
    soldPrice: d.status === "sold" ? d.soldPrice : null,
    notes: d.notes.trim(),
    tags: d.tags,
    icon: d.icon,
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
        {pieces.pieces === null ? (
          <Inline gap="3" align="center" role="status">
            <Spinner size="sm" decorative />
            <Text tone="muted">Loading…</Text>
          </Inline>
        ) : (
          <Text role="status">That piece wasn't found.</Text>
        )}
      </div>
    );
  }
  if (!base || !draft) return null;

  function set<K extends keyof Draft>(key: K, value: Draft[K]) {
    setDraft((d) => (d ? { ...d, [key]: value } : d));
  }

  async function addPhotos(files: File[]) {
    setPhotoError(null);
    const fresh: string[] = [];
    for (const file of files.slice(0, 12 - photoIds.length)) {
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
      // Text fields mark themselves invalid; a date picker marks its group.
      document
        .querySelector<HTMLElement>(
          "[aria-invalid='true'], [data-invalid] [role='spinbutton']",
        )
        ?.focus();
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

  const text = (
    key: TextKey,
    label: string,
    props: React.ComponentProps<typeof TextField> = {},
  ) => (
    <TextField
      label={label}
      value={draft[key]}
      onChange={(e) => set(key, e.target.value as never)}
      error={problems[key]}
      {...props}
    />
  );
  const money = (
    key: "pricePaid" | "makingCharges" | "stonesValue" | "soldPrice",
    label: string,
    hint?: string,
  ) => (
    <MoneyField
      label={label}
      value={draft[key]}
      onChange={(fils) => set(key, fils)}
      error={problems[key]}
      {...(hint ? { hint } : {})}
    />
  );
  const date = (key: "purchaseDate" | "soldDate", label: string) => (
    <DatePicker
      label={label}
      value={draft[key] || null}
      onChange={(iso) => set(key, iso ?? "")}
      error={problems[key]}
    />
  );
  const select = <T extends string>(
    key: TextKey,
    label: string,
    options: Record<T, string>,
    onChange: (value: T) => void = (value) => set(key, value as never),
  ) => (
    <Select
      label={label}
      value={draft[key]}
      onChange={(value) => onChange(value as T)}
      error={problems[key]}
      options={(Object.keys(options) as T[]).map((o) => ({
        value: o,
        label: options[o],
      }))}
    />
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
      const icon = iconAfterTypeChange(d.icon, d.type, type);
      return { ...d, metal, type, fineness, icon };
    });
  }

  const back = id ? `#/pieces/${id}` : "#/pieces";

  return (
    <div className="page">
      <PageHeader
        back={{ href: back, label: id ? base.name : "Pieces" }}
        title={id ? "Edit piece" : "Add a piece"}
      />
      <Form className="piece-form" onSubmit={submit}>
        <Panel>
          <PanelBody>
            <Grid minItemWidth="15rem" gap="4">
              {text("name", "Name", { autoComplete: "off", maxLength: 120 })}
              {select("type", "Type", PIECE_TYPES, (type: PieceType) =>
                setKind({ type }),
              )}
              {select("metal", "Metal", METAL_NAMES, (metal: Metal) =>
                setKind({ metal }),
              )}
              {select(
                "fineness",
                draft.metal === "gold" ? "Karat" : "Purity",
                purityOptions,
              )}
              {text("weight", `${METAL_NAMES[draft.metal]} weight (g)`, {
                inputMode: "decimal",
                tabular: true,
                hint: bullion
                  ? "The weight stamped on it or its card."
                  : "Without stones. It's on the receipt or the tag.",
              })}
              {!bullion &&
                text("grossWeight", "Total weight (g)", {
                  inputMode: "decimal",
                  tabular: true,
                  optional: true,
                  hint: "With stones.",
                })}
              {bullion &&
                text("mint", "Mint or brand", {
                  maxLength: 120,
                  optional: true,
                  hint: "Like the refiner or mint that made it.",
                })}
              {bullion &&
                text("serial", "Serial number", {
                  maxLength: 60,
                  autoComplete: "off",
                  optional: true,
                  hint: "From the bar or its certificate.",
                })}
              {!bullion && (
                <Checkbox
                  label="Kept as savings, not worn"
                  description="The zakat estimate counts it even when worn jewellery is left out."
                  isSelected={draft.heldAsSavings}
                  onChange={(on) => set("heldAsSavings", on)}
                />
              )}
              {select("condition", "Condition", CONDITIONS)}
            </Grid>
          </PanelBody>
        </Panel>
        <Panel>
          <PanelHeading title="Purchase" />
          <PanelBody>
            <Grid minItemWidth="15rem" gap="4">
              {date("purchaseDate", "Date bought")}
              {text("purchasedFrom", "Bought from", { maxLength: 120 })}
              {money(
                "pricePaid",
                "Total paid",
                "Everything you paid, including making charges and VAT. Leave empty for a gift.",
              )}
              {money(
                "makingCharges",
                bullion ? "Premium" : "Making charges",
                bullion
                  ? "Optional, what you paid over the metal price."
                  : `Optional, the part of the price that wasn't ${metalName}.`,
              )}
              {!bullion &&
                money(
                  "stonesValue",
                  "Stones value",
                  `Optional, your estimate. Added to the ${metalName} value.`,
                )}
            </Grid>
          </PanelBody>
        </Panel>
        <Panel>
          <PanelHeading title="Status and notes" />
          <PanelBody>
            <Grid minItemWidth="15rem" gap="4">
              {select("status", "Status", STATUSES)}
              {draft.status === "sold" && (
                <>
                  {date("soldDate", "Date sold")}
                  {money("soldPrice", "Sold for")}
                </>
              )}
              <Checkbox
                label="Count in Sifr's Net Worth"
                description="When Sifr is connected, it adds this piece to the total it shows. Turn off to keep it in this portfolio only."
                isSelected={draft.includeInSifr}
                onChange={(on) => set("includeInSifr", on)}
              />
              <TagInput
                label="Tags"
                hint="Press Enter or comma after each, like wedding or mum."
                values={draft.tags}
                onChange={(tags) => set("tags", tidyTags(tags))}
                maxTags={MAX_TAGS}
              />
            </Grid>
            <TextArea
              label="Notes"
              rows={3}
              maxLength={4000}
              value={draft.notes}
              onChange={(e) => set("notes", e.target.value)}
              containerClassName="piece-notes"
            />
          </PanelBody>
        </Panel>
        <Panel>
          <PanelHeading
            title="Icon"
            subtitle="Shown in your list when the piece has no photo."
          />
          <PanelBody>
            <IconPicker
              type={draft.type}
              value={draft.icon}
              onChange={(icon) => set("icon", icon)}
            />
          </PanelBody>
        </Panel>
        <Panel>
          <PanelHeading
            title="Photos"
            subtitle="Saved with the piece in your account, resized to save space."
          />
          <PanelBody>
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
                    <Button
                      variant="text"
                      size="sm"
                      onClick={() =>
                        setPhotoIds((ids) => ids.filter((x) => x !== photo))
                      }
                    >
                      Remove photo {i + 1}
                    </Button>
                  </li>
                ))}
              </ul>
            )}
            {photoIds.length < 12 && (
              <FileDrop
                label="Add photos"
                accept="image/*"
                multiple
                error={photoError ?? undefined}
                onFiles={(files) => void addPhotos(files)}
              />
            )}
          </PanelBody>
        </Panel>
        {saveError && <Alert tone="danger">{saveError}</Alert>}
        <Inline gap="3" align="center" className="form-actions">
          <Button type="submit" variant="primary" loading={saving}>
            {saving ? "Saving…" : id ? "Save changes" : "Add piece"}
          </Button>
          <ButtonLink variant="ghost" href={back}>
            Cancel
          </ButtonLink>
        </Inline>
      </Form>
    </div>
  );
}
