import { CARDS, CardType, SIDES, SQUAD_COLORS, Side } from "./engine/data";
import { EmblemPrint } from "./emblems";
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
 * The picture on a playing card, a woodcut that fills the box it stands in: the emblem on rays in the colour of its
 * side, with its company in a round badge. A commander's is darker, a Dread's is grey. The emblem keeps clear of the
 * initiative: `beside` it, or `below` it on a tall picture; `plain`: in the middle, for a card without its initiative.
 */
export function CardPicture({ type, side, at = "beside" }: { type: CardType; side: Side; at?: "beside" | "below" | "plain" }) {
  const { squad, kind } = CARDS[type];
  const dead = type === "static";
  return (
    <>
      <svg
        className={`md-pic${dead || kind ? "" : " md-pic-command"}`}
        viewBox={at === "beside" ? "-52 -16 172 134" : at === "below" ? "-24 -46 152 172" : "-15 -15 134 134"}
        aria-hidden="true"
        style={{ "--ground": dead ? "#5a554d" : SIDES[side].color } as React.CSSProperties}
      >
        <path className="md-pic-ground" d="M-900-900h3000v1800H-900z" />
        <path className="md-pic-rays" d={RAYS} />
        <EmblemPrint type={type} side={side} />
      </svg>
      {squad && <i className="md-co" style={{ background: SQUAD_COLORS[squad] }} aria-hidden="true">{squad}</i>}
    </>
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
