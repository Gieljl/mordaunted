import { CARDS, CardType, SIDES, SQUAD_COLORS, Side } from "./engine/data";
import { Emblem } from "./emblems";
import { FactionMark } from "./Glyph";

/** A card's name as printed on it: without its company, whose letter is on the picture. */
export const cardName = (name: string) => name.replace(/ [ABC]$/, "");

/** Rays cut into the ground, out from the middle of the emblem, long enough for a wide card. */
const RAYS = Array.from({ length: 28 }, (_, i) => {
  const p = (a: number, r: number) => `${(50 + Math.cos(a) * r).toFixed(1)} ${(50 + Math.sin(a) * r).toFixed(1)}`;
  const a = (i / 28) * Math.PI * 2;
  const w = i % 2 ? 0.03 : 0.055;
  return `M${p(a, i % 2 ? 62 : 52)}L${p(a - w, 1600)}L${p(a + w, 1600)}z`;
}).join("");

/**
 * The picture on a playing card, as a woodcut: the emblem in two passes, the dark one a little off, on rays in the
 * colour of its side. A commander's is darker, a Dread's is grey. It fills the box it stands in,
 * with the emblem clear of the initiative in the left upper corner; `wide`: beside it, with room for a name to its right;
 * `plain`: in the middle, for a card without its initiative.
 */
export function CardPicture({ type, side, wide, plain }: { type: CardType; side: Side; wide?: boolean; plain?: boolean }) {
  const { squad, kind } = CARDS[type];
  const dead = type === "static";
  return (
    <svg
      className={`md-pic${dead || kind ? "" : " md-pic-command"}`}
      viewBox={wide ? "-92 -13 130 130" : plain ? "-13 -13 126 126" : "-43 -13 130 130"}
      preserveAspectRatio={wide ? "xMinYMid" : "xMidYMid"}
      aria-hidden="true"
      style={{ "--ground": dead ? "#5a554d" : SIDES[side].color } as React.CSSProperties}
    >
      <path className="md-pic-ground" d="M-900-900h3000v1800H-900z" />
      <path className="md-pic-rays" d={RAYS} />
      <g className="md-pic-shadow" transform="translate(5 5)">
        <Emblem type={type} side={side} letter={squad} letterColor="currentColor" />
      </g>
      <g className="md-pic-emblem">
        <Emblem type={type} side={side} letter={squad} letterColor={squad && SQUAD_COLORS[squad]} />
      </g>
    </svg>
  );
}

/** The back of a card, the same on all of them: the sign of its side on brown rays. */
export function CardBack({ side }: { side: Side }) {
  return (
    <svg className="md-pic" viewBox="-13 -13 126 126" preserveAspectRatio="xMidYMid" aria-hidden="true" style={{ "--ground": "var(--back)" } as React.CSSProperties}>
      <path className="md-pic-ground" d="M-900-900h3000v1800H-900z" />
      <path className="md-pic-rays" d={RAYS} />
      <g className="md-pic-mark" transform="translate(12 12)">
        <FactionMark side={side} size={76} />
      </g>
    </svg>
  );
}
