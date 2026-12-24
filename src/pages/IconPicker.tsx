import { useState } from "react";
import { Button } from "@silsilalabs/ui";
import type { PieceType } from "../metals.ts";
import { PieceIcon } from "../PieceIcon.tsx";
import { iconName, iconsFor, pickIcon, shownIcon } from "../pieceIcons.ts";
import type { PieceIconId } from "../pieceIcons.ts";
import { PIECE_TYPES } from "../pieces.ts";

/** Picks the shape a piece shows: its own kind's first, and every other kind's behind a button. */
export function IconPicker({
  type,
  value,
  onChange,
}: {
  type: PieceType;
  value: PieceIconId | null;
  onChange: (icon: PieceIconId | null) => void;
}) {
  const [opened, setOpened] = useState(false);
  const shown = shownIcon({ icon: value, type });
  // A shape from another kind is always in view while it's the one picked.
  const elsewhere = !iconsFor(type).includes(shown);
  const all = opened || elsewhere;
  const others = (Object.keys(PIECE_TYPES) as PieceType[]).filter(
    (other) => other !== type,
  );
  return (
    <div className="icon-picker" role="radiogroup" aria-label="Icon">
      {[type, ...(all ? others : [])].map((group) => (
        <fieldset key={group} className="icon-group">
          <legend>{PIECE_TYPES[group]}</legend>
          <div className="icon-options">
            {iconsFor(group).map((icon) => (
              <label key={icon} className="icon-option">
                <input
                  type="radio"
                  name="piece-icon"
                  value={icon}
                  checked={icon === shown}
                  onChange={() => onChange(pickIcon(icon, type))}
                />
                <PieceIcon icon={icon} />
                {iconName(icon)}
              </label>
            ))}
          </div>
        </fieldset>
      ))}
      {!elsewhere && (
        <Button
          variant="text"
          size="sm"
          className="icon-picker-more"
          aria-expanded={all}
          onClick={() => setOpened(!opened)}
        >
          {all ? "Show fewer shapes" : "Show shapes for other types"}
        </Button>
      )}
    </div>
  );
}
