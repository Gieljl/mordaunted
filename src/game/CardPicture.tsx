import { CARDS, CardType, LETTER_COLORS, Side, Squad, Twin, letterOf } from "./engine/data";
import { cardDef, SIDES } from "./world";
import { FactionMark, FactionShape, GlyphShape } from "./Glyph";

/** A card's name as printed on it: without its letter, which is on the picture. */
export const cardName = (name: string) => name.replace(/ [ABCXY]$/, "");

/** A name too long for the width of a card is printed smaller on it (`--fit` in `cards.css`). */
export const nameFit = (name: string) => {
  const letters = cardName(name).length;
  return letters > 12 ? ({ "--fit": letters === 13 ? 0.86 : 0.73 } as React.CSSProperties) : undefined;
};

/** The letter of a company, or of a heavy giant, in its colour, as on its cards, in a line of text. */
export const LetterBadge = ({ of }: { of: Squad | Twin }) => (
  <i className="md-co md-co-text" style={{ background: LETTER_COLORS[of] }}>
    {of}
  </i>
);

/**
 * The picture on a playing card, filling the box it stands in: the emblem, light on the plain colour of its
 * side, with its letter in a round badge. A commander's is darker, a Dread's is grey. The emblem keeps clear of the
 * initiative: `beside` it, or `below` it on a tall picture; `plain`: in the middle, for a card without its initiative.
 */
export function CardPicture({ type, side, at = "beside" }: { type: CardType; side: Side; at?: "beside" | "below" | "plain" }) {
  const { kind } = CARDS[type];
  const letter = letterOf(type);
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
        <g transform="scale(4.1667)">
          <GlyphShape type={type} side={side} noTag />
        </g>
      </svg>
      {letter && <i className="md-co" style={{ background: LETTER_COLORS[letter] }} aria-hidden="true">{letter}</i>}
    </>
  );
}

/** A small playing card, as in the hand: in lists, the discard pile and the rulebook. Its words stand beside it, so it is only a picture. */
export function SmallCard({ type, side, width }: { type: CardType; side: Side; width?: number }) {
  const def = cardDef(type, side);
  return (
    <span className={`md-small md-role-${def.role}`} style={width ? ({ "--w": `${width}px` } as React.CSSProperties) : undefined} aria-hidden="true">
      <span className="md-small-pic">
        <CardPicture type={type} side={side} at="below" />
        <span className="md-init">{def.initiative}</span>
      </span>
      <span className="md-small-name" style={nameFit(def.name)}>{cardName(def.name)}</span>
    </span>
  );
}

/** Two colours (#rrggbb) mixed, `part` of the first. */
const mix = (a: string, b: string, part: number) =>
  "#" + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * part + parseInt(b.slice(i, i + 2), 16) * (1 - part)).toString(16).padStart(2, "0")).join("");

/**
 * A playing card as a drawing of its own, 24 by 33 round 0,0: for the map, the 3D table and the pictures of the
 * rulebook. Without a type it lies on its face. Its colours are its own: the 3D table draws it without a style sheet.
 */
export function PrintedCard({ type, side }: { type?: CardType; side: Side }) {
  const paper = <rect x="-12" y="-16.5" width="24" height="33" rx="2.6" fill={type && CARDS[type].role === "command" ? "#f1e2b8" : "#f7eed6"} stroke="#1d1712" strokeWidth="0.9" />;
  if (!type)
    return (
      <>
        {paper}
        <rect x="-10.4" y="-14.9" width="20.8" height="29.8" rx="1.6" fill={SIDES[side].color} />
        <g transform="translate(-7.8 -7.8) scale(0.65)" color="#f7eed6">
          <FactionShape side={side} />
        </g>
      </>
    );
  const { kind } = CARDS[type];
  const letter = letterOf(type);
  const { name, initiative } = cardDef(type, side);
  const ground = type === "static" ? "#5a554d" : kind ? SIDES[side].color : mix(SIDES[side].color, "#100c08", 0.64);
  const short = cardName(name);
  return (
    <>
      {paper}
      <rect x="-10.4" y="-14.9" width="20.8" height="23.6" rx="1.6" fill={ground} />
      <g transform="translate(-8 -10.4) scale(0.742)" color="#f7eed6">
        <GlyphShape type={type} side={side} noTag />
      </g>
      <path d="M-10.9 -15.4H-3.9V-9.8a1.8 1.8 0 0 1-1.8 1.8H-10.9z" fill="#f7eed6" />
      <text x="-7.4" y="-9.5" textAnchor="middle" className="md-lost-init">
        {initiative}
      </text>
      {letter && (
        <>
          <circle cx="7.3" cy="5.6" r="2.7" fill={LETTER_COLORS[letter]} stroke="#f7eed6" strokeWidth="0.5" />
          <text x="7.3" y="7.1" textAnchor="middle" className="md-lost-squad">
            {letter}
          </text>
        </>
      )}
      <text y="13.8" textAnchor="middle" className="md-lost-name" {...(short.length > 9 ? { textLength: 20, lengthAdjust: "spacingAndGlyphs" } : {})}>
        {short}
      </text>
    </>
  );
}

/** The back of a card, the same on all of them: the sign of its side on its colour. */
export function CardBack({ side }: { side: Side }) {
  return (
    <svg className="md-pic" viewBox="-13 -13 126 126" aria-hidden="true" style={{ "--ground": SIDES[side].color } as React.CSSProperties}>
      <path className="md-pic-ground" d="M-900-900h3000v1800H-900z" />
      <g className="md-pic-mark" transform="translate(12 12)">
        <FactionMark side={side} size={76} />
      </g>
    </svg>
  );
}
