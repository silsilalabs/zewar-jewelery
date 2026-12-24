// The drawings for src/pieceIcons.ts: line art on a 48 unit square in the text colour,
// with light fills for stones and solid metal.
import { Fragment } from "react";
import type { ReactNode } from "react";
import type { PieceIconId } from "./pieceIcons.ts";

/** The light fill, a tint of the line colour. */
const tint = { fill: "currentColor", fillOpacity: 0.22 };
const solid = { fill: "currentColor", stroke: "none" };

type Point = [x: number, y: number];

const round = (n: number) => Math.round(n * 100) / 100;

/** Points spread evenly by angle along an ellipse, in degrees clockwise from the right. */
function around(
  count: number,
  [cx, cy]: Point,
  rx: number,
  ry: number,
  from = 0,
  to = 360 - 360 / count,
): Point[] {
  return Array.from({ length: count }, (_, i) => {
    const angle =
      ((from + ((to - from) * i) / Math.max(1, count - 1)) * Math.PI) / 180;
    return [round(cx + rx * Math.cos(angle)), round(cy + ry * Math.sin(angle))];
  });
}

function Beads({ at, r }: { at: Point[]; r: number }) {
  return at.map(([x, y]) => (
    <circle key={`${x} ${y}`} cx={x} cy={y} r={r} {...tint} />
  ));
}

/** A cut stone seen from the side: flat top, widest a third of the way down, point below. */
function Gem({ x, y, w }: { x: number; y: number; w: number }) {
  const h = w * 0.8;
  const half = w / 2;
  const girdle = y + h * 0.36;
  return (
    <>
      <path
        d={`M${x - half * 0.55} ${y}H${x + half * 0.55}L${x + half} ${girdle}L${x} ${y + h}L${x - half} ${girdle}Z`}
        {...tint}
      />
      <path d={`M${x - half} ${girdle}H${x + half}`} />
    </>
  );
}

function Drop({ x, y, h }: { x: number; y: number; h: number }) {
  const r = h * 0.34;
  const cy = y + h - r;
  return (
    <path
      d={`M${x} ${y}C${x + r * 0.5} ${y + h * 0.28} ${x + r} ${cy - r * 0.6} ${x + r} ${cy}A${r} ${r} 0 0 1 ${x - r} ${cy}C${x - r} ${cy - r * 0.6} ${x - r * 0.5} ${y + h * 0.28} ${x} ${y}Z`}
      {...tint}
    />
  );
}

/** The same drawing twice, for the left and right of a pair. */
function Pair({ children }: { children: ReactNode }) {
  return [-10, 10].map((x) => (
    <g key={x} transform={`translate(${x} 0)`}>
      {children}
    </g>
  ));
}

/** A bangle lying flat: its rim, the opening inside it, and the wall below. */
function Bangle({ y = 18, wall = 8 }: { y?: number; wall?: number }) {
  return (
    <>
      <path
        d={`M6 ${y}V${y + wall}A18 9 0 0 0 42 ${y + wall}V${y}A18 9 0 0 1 6 ${y}Z`}
        {...tint}
      />
      <ellipse cx="24" cy={y} rx="18" ry="9" />
      <ellipse cx="24" cy={y} rx="14" ry="6" />
    </>
  );
}

/** Chain links shown close up, along the diagonal. */
function Diagonal({ children }: { children: ReactNode }) {
  return (
    <g transform="rotate(-45 24 24) translate(24 24) scale(0.88) translate(-24 -24)">
      {children}
    </g>
  );
}

const necklace = "M9 6A15 25 0 0 0 39 6";
const bail = <circle cx="24" cy="10" r="3" />;
const cord = <path d="M10 4L22.2 7.6M38 4L25.8 7.6" />;

const DRAWINGS: Record<PieceIconId, ReactNode> = {
  "ring-solitaire": (
    <>
      <circle cx="24" cy="30" r="13" />
      <circle cx="24" cy="30" r="10" />
      <Gem x={24} y={5} w={16} />
    </>
  ),
  "ring-band": (
    <>
      <path
        d="M24 8A16 16 0 1 0 24 40A16 16 0 1 0 24 8ZM24 14A10 10 0 1 1 24 34A10 10 0 1 1 24 14Z"
        fillRule="evenodd"
        {...tint}
      />
      <path d="M12.5 20A12.5 12.5 0 0 1 18 13" />
    </>
  ),
  "ring-stones": (
    <>
      <circle cx="24" cy="26" r="11" />
      <Beads at={around(7, [24, 26], 15, 15, 195, 345)} r={3.6} />
      <path d="M9.3 28.5A15 15 0 0 0 38.7 28.5" />
    </>
  ),
  "ring-halo": (
    <>
      <path d="M18.5 21A12 12 0 1 0 29.5 21" />
      <path d="M20 23.6A9 9 0 1 0 28 23.6" />
      <circle cx="24" cy="13" r="4.5" {...tint} />
      <Beads at={around(10, [24, 13], 7.6, 7.6)} r={1.7} />
    </>
  ),
  "ring-emerald": (
    <>
      <circle cx="24" cy="31" r="12" />
      <circle cx="24" cy="31" r="9" />
      <path d="M17 5H31L34 8V16L31 19H17L14 16V8Z" {...tint} />
      <path d="M19 9H29V15H19ZM14 8L19 9M34 8L29 9M14 16L19 15M34 16L29 15" />
    </>
  ),
  "ring-trilogy": (
    <>
      <path d="M14.5 21A13 13 0 1 0 33.5 21" />
      <path d="M17.5 23A9.6 9.6 0 1 0 30.5 23" />
      <circle cx="24" cy="13.5" r="6" {...tint} />
      <circle cx="13.8" cy="16.5" r="4" {...tint} />
      <circle cx="34.2" cy="16.5" r="4" {...tint} />
    </>
  ),
  "ring-signet": (
    <>
      <path d="M14 15C9 20 8 26 10 32A15 13 0 0 0 38 32C40 26 39 20 34 15" />
      <path d="M16 20C13 25 13 29 14.5 32A10 8.6 0 0 0 33.5 32C35 29 35 25 32 20" />
      <rect x="13" y="6" width="22" height="14" rx="5" {...tint} />
      <path d="M24 9.5L27 13L24 16.5L21 13Z" />
    </>
  ),
  "ring-linked": (
    <>
      <path
        d="M17 13A12 12 0 1 0 17 37A12 12 0 1 0 17 13ZM17 17A8 8 0 1 1 17 33A8 8 0 1 1 17 17Z"
        fillRule="evenodd"
        {...tint}
      />
      <path
        d="M31 13A12 12 0 1 0 31 37A12 12 0 1 0 31 13ZM31 17A8 8 0 1 1 31 33A8 8 0 1 1 31 17Z"
        fillRule="evenodd"
        {...tint}
      />
      <Gem x={24} y={5} w={9} />
    </>
  ),

  "necklace-drop": (
    <>
      <path d={necklace} />
      <Drop x={24} y={31} h={13} />
    </>
  ),
  "necklace-choker": (
    <>
      <path
        d="M7 13V21C10 31 17 35 24 35S38 31 41 21V13C38 23 31 27 24 27S10 23 7 13Z"
        {...tint}
      />
      <path d="M15 24.4V32.4M24 27V35M33 24.4V32.4" />
      <Beads at={[[24, 39.4]]} r={2.6} />
    </>
  ),
  "necklace-collar": (
    <>
      <path
        d="M11 5C6 16 8 36 24 43C40 36 42 16 37 5C37 17 33 24 24 24S11 17 11 5Z"
        {...tint}
      />
      <path d="M24 24V43M15.5 20.5L11.5 32M32.5 20.5L36.5 32M9 17L12 15M39 17L36 15" />
      <circle cx="24" cy="33" r="3" />
    </>
  ),
  "necklace-layered": (
    <>
      <path d="M13 5A11 13 0 0 0 35 5" />
      <path d="M10 5A14 22 0 0 0 38 5" />
      <path d="M7 5A17 32 0 0 0 41 5" />
      <Beads at={[[24, 27]]} r={2.4} />
      <Drop x={24} y={36} h={9} />
    </>
  ),
  "necklace-pearls": <Beads at={around(13, [24, 9], 16, 28, 180, 0)} r={2.9} />,
  "necklace-mangalsutra": (
    <>
      <path d={necklace} />
      {around(11, [24, 6], 15, 25, 172, 8).map(([x, y]) => (
        <circle key={x} cx={x} cy={y} r="1.7" {...solid} />
      ))}
      <path d="M15.5 34A4.5 4.5 0 0 0 24 34A4.5 4.5 0 0 0 32.5 34Z" {...tint} />
      <Drop x={24} y={37} h={7} />
    </>
  ),

  "chain-cable": (
    <Diagonal>
      {[-3, 11, 25, 39].map((x) => (
        <rect key={x} x={x} y="19" width="12" height="10" rx="5" {...tint} />
      ))}
      <path d="M6 24H14M20 24H28M34 24H42" />
    </Diagonal>
  ),
  "chain-rope": (
    <Diagonal>
      {[-4, 3, 10, 17, 24, 31, 38, 45, 52].map((x) => (
        <ellipse
          key={x}
          cx={x}
          cy="24"
          rx="3.2"
          ry="7"
          transform={`rotate(32 ${x} 24)`}
          {...tint}
        />
      ))}
    </Diagonal>
  ),
  "chain-box": (
    <Diagonal>
      {[-4, 6, 16, 26, 36, 46].map((x) => (
        <Fragment key={x}>
          <rect x={x} y="19.5" width="7" height="9" rx="1" {...tint} />
          <path d={`M${x + 7} 24H${x + 10}`} />
        </Fragment>
      ))}
    </Diagonal>
  ),
  "chain-figaro": (
    <Diagonal>
      <rect x="-7" y="19.5" width="9" height="9" rx="4.5" {...tint} />
      <rect x="4" y="19.5" width="9" height="9" rx="4.5" {...tint} />
      <rect x="15" y="19" width="19" height="10" rx="5" {...tint} />
      <rect x="36" y="19.5" width="9" height="9" rx="4.5" {...tint} />
      <rect x="47" y="19.5" width="9" height="9" rx="4.5" {...tint} />
      <path d="M0 24H6M11 24H18M31 24H38M43 24H49" />
    </Diagonal>
  ),
  "chain-ball": (
    <Diagonal>
      <path d="M-3 24H51" />
      <Beads
        at={[-4, 5.3, 14.6, 24, 33.3, 42.6, 52].map((x) => [x, 24])}
        r={3.4}
      />
    </Diagonal>
  ),

  "bangle-plain": <Bangle />,
  "bangle-pair": (
    <>
      <Bangle y={14} wall={6} />
      <path d="M6 26V32A18 9 0 0 0 42 32V26A18 9 0 0 1 6 26Z" {...tint} />
    </>
  ),
  "bangle-stones": (
    <>
      <Bangle wall={11} />
      {around(5, [24, 23.5], 18, 9, 145, 35).map(([x, y]) => (
        <path
          key={x}
          d={`M${x} ${y - 3}L${x + 2.6} ${y}L${x} ${y + 3}L${x - 2.6} ${y}Z`}
        />
      ))}
    </>
  ),
  "bangle-twisted": (
    <>
      <Bangle wall={8} />
      {around(8, [24, 18], 18, 9, 160, 20).map(([x, y]) => (
        <path key={x} d={`M${x - 1.6} ${y}L${x + 1.6} ${y + 8}`} />
      ))}
    </>
  ),
  "bangle-kada": (
    <>
      <path
        d="M19 39A16 16 0 1 1 29 39L27.4 33.6A10.4 10.4 0 1 0 20.6 33.6Z"
        {...tint}
      />
      <circle cx="18.6" cy="37" r="4.2" {...tint} />
      <circle cx="29.4" cy="37" r="4.2" {...tint} />
      <path d="M24 8V13.5M12 13L16 17M36 13L32 17" />
    </>
  ),
  "bangle-cuff": (
    <>
      <path
        d="M17 12C10 13 6 16 6 20V30C6 35 14 39 24 39S42 35 42 30V20C42 16 38 13 31 12V15C35 16 37 18 37 20C37 24 31 27 24 27S11 24 11 20C11 18 13 16 17 15Z"
        {...tint}
      />
      <path d="M6 20C6 25 14 29.5 24 29.5S42 25 42 20" />
    </>
  ),

  "bracelet-links": (
    <>
      {around(9, [24, 24], 15.5, 15.5, -90, 230).map(([x, y], i) => (
        <rect
          key={i}
          x={x - 5.5}
          y={y - 3.2}
          width="11"
          height="6.4"
          rx="3.2"
          transform={`rotate(${i * 40} ${x} ${y})`}
          {...tint}
        />
      ))}
    </>
  ),
  "bracelet-charms": (
    <>
      <ellipse cx="24" cy="18" rx="18" ry="11" />
      <path d="M11 25.6V29M24 29V32M37 25.6V29" />
      <circle cx="11" cy="32.5" r="3.5" {...tint} />
      <path
        d="M24 42L19 37A2.9 2.9 0 0 1 24 34A2.9 2.9 0 0 1 29 37Z"
        {...tint}
      />
      <path d="M37 29L40.5 33L37 37L33.5 33Z" {...tint} />
    </>
  ),
  "bracelet-tennis": (
    <>
      {around(12, [24, 24], 16, 16).map(([x, y], i) => (
        <rect
          key={i}
          x={x - 3.1}
          y={y - 3.1}
          width="6.2"
          height="6.2"
          rx="0.8"
          transform={`rotate(${i * 30} ${x} ${y})`}
          {...tint}
        />
      ))}
    </>
  ),
  "bracelet-beads": (
    <Beads at={around(11, [24, 24], 15.5, 15.5, -90, 237.27)} r={4} />
  ),

  "earrings-studs": (
    <Pair>
      <circle cx="24" cy="24" r="7.5" {...tint} />
      <path d="M20.8 20.8H27.2V27.2H20.8ZM18.7 18.7L20.8 20.8M29.3 18.7L27.2 20.8M18.7 29.3L20.8 27.2M29.3 29.3L27.2 27.2" />
    </Pair>
  ),
  "earrings-hoops": (
    <Pair>
      <circle cx="24" cy="27" r="8.5" />
      <circle cx="24" cy="27" r="5.5" />
      <path d="M24 18.5V13.5A2.5 2.5 0 0 1 28.5 12" />
    </Pair>
  ),
  "earrings-drops": (
    <Pair>
      <path d="M24 17V11A3.4 3.4 0 1 0 19 13" />
      <circle cx="24" cy="19" r="2" {...tint} />
      <Drop x={24} y={22} h={19} />
    </Pair>
  ),
  "earrings-jhumka": (
    <Pair>
      <circle cx="24" cy="10" r="4" {...tint} />
      <path d="M24 14V18" />
      <path d="M16 32C16 23 19 18 24 18S32 23 32 32Z" {...tint} />
      <path d="M17 27H31" />
      {[17.5, 21.8, 26.2, 30.5].map((x) => (
        <circle key={x} cx={x} cy="36" r="1.6" {...solid} />
      ))}
    </Pair>
  ),
  "earrings-chandelier": (
    <Pair>
      <circle cx="24" cy="8" r="2.6" {...tint} />
      <path d="M24 10.6L17 21H31Z" {...tint} />
      <path d="M17 21V28M24 21V33M31 21V28" />
      <circle cx="17" cy="30" r="2" {...tint} />
      <circle cx="31" cy="30" r="2" {...tint} />
      <Drop x={24} y={32} h={9} />
    </Pair>
  ),

  "pendant-teardrop": (
    <>
      {cord}
      {bail}
      <Drop x={24} y={13} h={30} />
      <path d="M18.5 33A5.6 5.6 0 0 0 23 38.3" />
    </>
  ),
  "pendant-heart": (
    <>
      {cord}
      {bail}
      <path
        d="M24 42L12.5 30A7.6 7.6 0 0 1 24 20A7.6 7.6 0 0 1 35.5 30Z"
        {...tint}
      />
      <path d="M24 13V20" />
    </>
  ),
  "pendant-locket": (
    <>
      {cord}
      {bail}
      <ellipse cx="24" cy="28.5" rx="12" ry="15" {...tint} />
      <ellipse cx="24" cy="28.5" rx="8" ry="11" />
      <path d="M24 24L27 28.5L24 33L21 28.5Z" />
    </>
  ),
  "pendant-crescent": (
    <>
      {cord}
      {bail}
      <path d="M24 13A15 15 0 1 0 38.5 32A11.5 11.5 0 1 1 24 13Z" {...tint} />
      <circle cx="30" cy="26" r="2.2" {...tint} />
    </>
  ),
  "pendant-star": (
    <>
      {cord}
      {bail}
      <path
        d="M24 14L27.8 23.2L37.6 23.9L30.1 30.3L32.5 39.9L24 34.7L15.5 39.9L17.9 30.3L10.4 23.9L20.2 23.2Z"
        {...tint}
      />
    </>
  ),
  "pendant-bar": (
    <>
      {cord}
      {bail}
      <rect x="19" y="15" width="10" height="28" rx="2" {...tint} />
      <path d="M24 20V38" />
    </>
  ),

  "set-necklace": (
    <>
      <path d="M11 5A13 19 0 0 0 37 5" />
      <Drop x={24} y={24} h={12} />
      <circle cx="9" cy="31" r="2.4" {...tint} />
      <circle cx="39" cy="31" r="2.4" {...tint} />
      <Drop x={9} y={33.4} h={10} />
      <Drop x={39} y={33.4} h={10} />
    </>
  ),
  "set-ring": (
    <>
      <circle cx="24" cy="24" r="9.5" />
      <circle cx="24" cy="24" r="7" />
      <Gem x={24} y={4} w={13} />
      <circle cx="10" cy="37" r="5" {...tint} />
      <circle cx="38" cy="37" r="5" {...tint} />
      <path d="M10 34.4L12.6 37L10 39.6L7.4 37ZM38 34.4L40.6 37L38 39.6L35.4 37Z" />
    </>
  ),

  "coin-single": (
    <>
      <circle cx="24" cy="24" r="18" {...tint} />
      <circle cx="24" cy="24" r="14" />
      <path d="M24 15L26.5 21.5L33 24L26.5 26.5L24 33L21.5 26.5L15 24L21.5 21.5Z" />
    </>
  ),
  "coin-stack": (
    <>
      <ellipse cx="24" cy="13" rx="15" ry="6.5" {...tint} />
      <path d="M9 13V34C9 37.6 15.7 40.5 24 40.5S39 37.6 39 34V13" />
      <path d="M9 20C9 23.6 15.7 26.5 24 26.5S39 23.6 39 20M9 27C9 30.6 15.7 33.5 24 33.5S39 30.6 39 27" />
    </>
  ),

  "bar-ingot": (
    <>
      <path d="M14 14H38L44 34H20Z" {...tint} />
      <path d="M14 14L4 28L9 38H33L44 34M20 34L9 38M4 28L14 14" />
      <path d="M22 21H33" />
    </>
  ),
  "bar-minted": (
    <>
      <rect x="12" y="4" width="24" height="40" rx="3" {...tint} />
      <rect x="16" y="8" width="16" height="32" rx="1" />
      <circle cx="24" cy="17" r="4.5" />
      <path d="M20 28H28M20 33H28" />
    </>
  ),
  "bar-stack": (
    <>
      <path d="M17 9H31L35 22H13Z" {...tint} />
      <path d="M7 25H20L24 39H3Z" {...tint} />
      <path d="M28 25H41L45 39H24Z" {...tint} />
    </>
  ),

  "other-gem": (
    <>
      <path d="M14 8H34L43 19L24 42L5 19Z" {...tint} />
      <path d="M5 19H43M14 8L17 19L24 42L31 19L34 8M17 19L24 8L31 19" />
    </>
  ),
  "other-brooch": (
    <>
      {around(6, [24, 24], 11, 11, -90, 210).map(([x, y], i) => (
        <ellipse
          key={i}
          cx={x}
          cy={y}
          rx="5"
          ry="7"
          transform={`rotate(${i * 60} ${x} ${y})`}
          {...tint}
        />
      ))}
      <circle cx="24" cy="24" r="4" {...tint} />
    </>
  ),
  "other-tiara": (
    <>
      <path
        d="M5 36L7 19L15 28L24 11L33 28L41 19L43 36C31 32 17 32 5 36Z"
        {...tint}
      />
      <Beads
        at={[
          [7, 16],
          [24, 8],
          [41, 16],
        ]}
        r={2.4}
      />
      <circle cx="24" cy="25" r="3" />
    </>
  ),
  "other-tikka": (
    <>
      <path d="M24 3V18" />
      <Beads
        at={[
          [24, 7],
          [24, 13],
        ]}
        r={1.8}
      />
      <circle cx="24" cy="26" r="8" {...tint} />
      <circle cx="24" cy="26" r="3.6" />
      <Drop x={24} y={34} h={10} />
      <path d="M17.5 31V35M30.5 31V35" />
      <circle cx="17.5" cy="37" r="1.7" {...solid} />
      <circle cx="30.5" cy="37" r="1.7" {...solid} />
    </>
  ),
  "other-nose-ring": (
    <>
      <path d="M29 8A17 17 0 1 0 40 19" />
      <Beads at={around(5, [24, 24], 17, 17, 60, 150)} r={3} />
      <circle cx="29" cy="8" r="1.8" {...solid} />
    </>
  ),
  "other-anklet": (
    <>
      <ellipse cx="24" cy="19" rx="18" ry="11" />
      {around(7, [24, 19], 18, 11, 155, 25).map(([x, y]) => (
        <Fragment key={x}>
          <path d={`M${x} ${y}V${y + 4}`} />
          <circle cx={x} cy={y + 6.4} r="2.4" {...tint} />
        </Fragment>
      ))}
    </>
  ),
  "other-watch": (
    <>
      <path d="M17 14L18.5 4H29.5L31 14M17 34L18.5 44H29.5L31 34" {...tint} />
      <circle cx="24" cy="24" r="12" {...tint} />
      <path d="M24 17V24L28.5 27M36 24H38.5" />
    </>
  ),
};

/** One shape's drawing. Decorative: the name beside it says what the piece is. */
export function PieceIcon({ icon }: { icon: PieceIconId }) {
  return (
    <svg
      className="piece-icon"
      viewBox="0 0 48 48"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {DRAWINGS[icon]}
    </svg>
  );
}
