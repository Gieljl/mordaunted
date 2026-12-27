import * as React from "react";
import { ActionSpec, CARDS, CampKey, CardType, SIDES, SQUAD_COLORS, Side } from "./engine/data";
import { CampStyle, useCampStyle } from "./campStyle";
import { Emblem, TrailSign } from "./emblems";

/** The emblem of a unit or card (emblems.tsx) in a 24x24 box, in currentColor, with its company's letter. */
export function GlyphShape({ type, side, tagColor, noTag }: { type: CardType; side: Side; tagColor?: string; noTag?: boolean }) {
  return (
    <g transform="translate(1 1) scale(0.22)">
      <Emblem type={type} side={side} letter={noTag ? undefined : CARDS[type].squad} letterColor={tagColor} />
    </g>
  );
}

export function Glyph({ type, side, size = 24 }: { type: CardType; side: Side; size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      <GlyphShape type={type} side={side} />
    </svg>
  );
}

/**
 * Faction emblems in a 24x24 box: an eight-rayed star for the Alliance, a
 * slit eye in flames for the Shadow.
 */
export function FactionShape({ side }: { side: Side }) {
  return side === 0 ? (
    <path
      fill="currentColor"
      d="M12 1l1.6 6.1 4.9-4-2.4 5.9 6.3.2-5.4 3.1 4.3 4.6-6.1-1.3.3 6.4L12 17.6 8.5 22l.3-6.4-6.1 1.3L7 12.3 1.6 9.2l6.3-.2-2.4-5.9 4.9 4z"
    />
  ) : (
    <g fill="currentColor">
      <path fillRule="evenodd" d="M1.5 12C5 6.5 8.5 4.5 12 4.5S19 6.5 22.5 12C19 17.5 15.5 19.5 12 19.5S5 17.5 1.5 12zM12 6.5c-1.3 1.4-1.8 3.4-1.8 5.5s.5 4.1 1.8 5.5c1.3-1.4 1.8-3.4 1.8-5.5s-.5-4.1-1.8-5.5z" />
    </g>
  );
}

export function FactionMark({ side, size = 20 }: { side: Side; size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" style={{ flex: "none" }}>
      <FactionShape side={side} />
    </svg>
  );
}

/** An objective pennant, as printed on the map: parchment when unclaimed, the owner's colour when held; optionally with its value. */
export function PennantIcon({ value, owner, size = 14 }: { value?: number; owner?: Side; size?: number }) {
  const held = owner !== undefined;
  return (
    <svg viewBox="-7 -8.5 14 17" width={(size * 14) / 17} height={size} aria-hidden="true" style={{ flex: "none", verticalAlign: "-0.15em" }}>
      <path d="M-6 -7.5H6V7.5L0 3.6L-6 7.5Z" fill={held ? SIDES[owner].color : "#eee2bf"} stroke={held ? SIDES[owner].dark : "#5b4a31"} strokeWidth="1" strokeLinejoin="round" />
      {value !== undefined && (
        <text y="1.7" textAnchor="middle" fontSize="9" fontWeight="700" fill={held ? "#fff" : "#2b1f12"} fontFamily="'Brygada 1918', Georgia, serif">
          {value}
        </text>
      )}
    </svg>
  );
}

/** A bell: notifications; crossed out when they are off. */
export function BellIcon({ off, size = 17 }: { off?: boolean; size?: number }) {
  return (
    <svg className="md-bell" viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M5 17.5h14c-1.6-1.8-2-3.6-2-7a5 5 0 0 0-10 0c0 3.4-.4 5.2-2 7zM10 20.5h4" />
      {off && <path d="M4 3.5l16 17" />}
    </svg>
  );
}

/** A pocket clock, engraved in ink: the time left for a move online. */
export function ClockIcon({ size = 14 }: { size?: number }) {
  return (
    <svg viewBox="0 0 16 18" width={(size * 16) / 18} height={size} aria-hidden="true" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" style={{ flex: "none", verticalAlign: "-0.15em" }}>
      <path d="M6.5 1.2h3M8 1.2v2" strokeWidth="1.4" />
      <circle cx="8" cy="10.5" r="6.3" strokeWidth="1.5" />
      <path d="M8 6.4v4.1l2.6 1.7" strokeWidth="1.5" />
      <path d="M8 4.9v.6M13.6 10.5H13M8 16.1v-.6M2.4 10.5H3" strokeWidth="1.1" />
    </svg>
  );
}

/** An hourglass: a side that wins by holding out until the last round. */
export function HourglassIcon({ size = 14 }: { size?: number }) {
  return (
    <svg viewBox="0 0 14 18" width={(size * 14) / 18} height={size} aria-hidden="true" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" style={{ flex: "none", verticalAlign: "-0.15em" }}>
      <path d="M2 1.5h10M2 16.5h10" strokeWidth="1.5" />
      <path d="M3.2 1.5c0 4 3.8 5.3 3.8 7.5s-3.8 3.5-3.8 7.5M10.8 1.5c0 4-3.8 5.3-3.8 7.5s3.8 3.5 3.8 7.5" strokeWidth="1.3" />
      <path d="M5 15.5c.6-1.6 1.4-2.3 2-2.6.6.3 1.4 1 2 2.6z" fill="currentColor" stroke="none" />
    </svg>
  );
}

/** An arrow that turns back: take back the last order. */
export function UndoIcon({ size = 18 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M8.5 4.5L4 9l4.5 4.5" />
      <path d="M4 9h10a5.5 5.5 0 0 1 0 11H9" />
    </svg>
  );
}

/** A small d10 for dice counts. */
export const DieIcon = () => (
  <svg viewBox="0 0 12 12" width="11" height="11" aria-hidden="true">
    <path d="M6 .8L11 4.6 6 11.2 1 4.6z" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
    <path d="M1 4.6L6 6.4 11 4.6M6 6.4v4.8" fill="none" stroke="currentColor" strokeWidth="1" />
  </svg>
);
/** A small card for card counts. */
export const CardIcon = () => (
  <svg viewBox="0 0 12 12" width="11" height="11" aria-hidden="true">
    <rect x="2.5" y="1" width="7" height="10" rx="1.2" fill="none" stroke="currentColor" strokeWidth="1.4" />
  </svg>
);
/** A small hex for move distances. */
export const HexIcon = () => (
  <svg viewBox="0 0 12 12" width="11" height="11" aria-hidden="true">
    <path d="M6 .8l4.6 2.6v5.2L6 11.2 1.4 8.6V3.4z" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
  </svg>
);

/**
 * The giants' sign, a great fist, as the T of Undaunted's tanks: on every giant's token and
 * card, and on the one attack that hurts them. Drawn round 0,0 with radius 4.2.
 */
export function GiantSign() {
  return (
    <>
      <circle r="4.2" className="md-giant-disc" />
      <g fill="#fdf3d7">
        <rect x="-2.5" y="-2.5" width="1.15" height="2.6" rx=".5" />
        <rect x="-1.2" y="-2.8" width="1.15" height="2.9" rx=".5" />
        <rect x=".1" y="-2.7" width="1.15" height="2.8" rx=".5" />
        <rect x="1.4" y="-2.3" width="1.15" height="2.4" rx=".5" />
        <path d="M-2.5 .4H.9c.7 0 .7 1-.1 1H-.6v.4H2.55V1.2C2.55 2 2 2.3 1.7 2.5V3.1H-1.5V2.5C-2.1 2.2-2.5 1.6-2.5 1z" />
      </g>
    </>
  );
}
/** The giants' sign in a line of text. */
export const GiantMark = ({ size = 17 }: { size?: number }) => (
  <svg viewBox="-4.4 -4.4 8.8 8.8" width={size} height={size} role="img" aria-label="Giants" className="md-giant-mark">
    <title>Giants</title>
    <GiantSign />
  </svg>
);

/** The one number worth showing next to an action's name: dice rolled, cards gained, or hexes moved. */
export function ActChip({ spec }: { spec: ActionSpec }) {
  let icon: React.ReactNode = null;
  let n = 0;
  let label = "";
  if (spec.dice) {
    icon = <DieIcon />;
    n = spec.dice;
    label = spec.id === "fell" ? `${n} dice, at giants only` : `${n} dice`;
  } else if ((spec.id === "reinforce" || spec.id === "rally") && spec.n) {
    icon = <CardIcon />;
    n = spec.n;
    label = `${n} cards`;
  } else if ((spec.id === "move" || spec.id === "guide") && spec.n && spec.n > 1) {
    icon = <HexIcon />;
    n = spec.n;
    label = `${n} hexes`;
  }
  if (!icon) return null;
  return (
    <span className="md-actchip" title={label} aria-label={label}>
      {n}
      {icon}
      {spec.id === "fell" && <GiantMark />}
    </span>
  );
}

/** The parchment of tokens and markers on the map. */
export const VELLUM = "#efe3c0";

/** Path mark: a hex the side's scouts have opened for its other units (boot prints or a jagged spearhead), on a parchment disc. */
export function PathMark({ x, y, side, title, scale = 1 }: { x: number; y: number; side: Side; title: string; scale?: number }) {
  return (
    <g transform={`translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${(0.8 * scale).toFixed(3)})`} pointerEvents="none">
      <title>{title}</title>
      <circle r="6.8" fill={VELLUM} stroke={SIDES[side].color} strokeWidth="1" />
      <g transform="translate(-4.6 -4.6) scale(0.092)" color={SIDES[side].ink}>
        <TrailSign side={side} />
      </g>
    </g>
  );
}

/** Printed on a hex giants cannot enter: a troll's head behind a red bar, as on a road sign. */
export function NoGiantsMark() {
  return (
    <>
      <title>No giants here</title>
      <circle r="6.9" fill={VELLUM} />
      <g transform="translate(-5.4 -5.4) scale(0.45)" color="#3b3122">
        <GlyphShape type="giantHeavy1" side={1} noTag />
      </g>
      <circle r="6.3" fill="none" stroke="#b0382c" strokeWidth="1.5" />
      <path d="M-4.4 -4.4L4.4 4.4" stroke="#b0382c" strokeWidth="1.5" />
    </>
  );
}

/**
 * Target marker: where a side's siege engine has taken aim, cross hairs in
 * its colour on a parchment disc, square for the Shadow as its tokens are.
 */
export function AimMark({ side }: { side: Side }) {
  const ink = SIDES[side].color;
  return (
    <>
      {side === 0 ? (
        <circle r="8.6" fill={VELLUM} stroke={ink} strokeWidth="1.6" />
      ) : (
        <rect x="-8.2" y="-8.2" width="16.4" height="16.4" rx="2.6" fill={VELLUM} stroke={ink} strokeWidth="1.6" />
      )}
      <g stroke={ink} strokeWidth="1.5" strokeLinecap="round" fill="none">
        <circle r="4.4" />
        <path d="M0 -7.2v3.2M0 4v3.2M-7.2 0h3.2M4 0h3.2" />
      </g>
      <circle r="1.1" fill={ink} />
    </>
  );
}

/**
 * Camp: a small square where the side's reinforced units return to the
 * board, in the style the player chose in Settings (see campStyle.ts). Where
 * each company has a camp of its own, the mark carries the company's letter
 * in its colour; the hero's, the siege engine's and the giants' camps show their figure.
 */
export function CampMark({ side, camp, style }: { side: Side; camp?: CampKey; style?: CampStyle }) {
  const chosen = useCampStyle();
  const look = style ?? chosen;
  const figure = camp === "hero" || camp === "siege" || camp === "giants";
  const company = camp && camp !== "hero" && camp !== "siege" && camp !== "giants" ? camp : undefined;
  const glyph = (scale: number, color: string) => (
    <g transform={`translate(${-12 * scale} ${-12 * scale}) scale(${scale})`} color={color}>
      <GlyphShape type={camp === "hero" ? "marksman" : camp === "giants" ? "giantHeavy1" : "mortar"} side={side} noTag />
    </g>
  );
  const tent = (k: number, fill: string, door: string) => (
    <g transform={`scale(${k})`}>
      <path d="M-5.6 4.4L0 -5.2L5.6 4.4Z" fill={fill} strokeLinejoin="round" />
      <path d="M-1.4 4.4L0 1.2L1.4 4.4Z" fill={door} />
    </g>
  );
  if (look === "letter")
    return (
      <>
        <rect x="-5.8" y="-5.8" width="11.6" height="11.6" rx="1.4" fill={company ? SQUAD_COLORS[company] : VELLUM} stroke={SIDES[side].color} strokeWidth="1.6" />
        {figure ? (
          glyph(0.4, SIDES[side].ink)
        ) : company ? (
          <text y="3.4" textAnchor="middle" className="md-tok-letter md-camp-letter md-camp-big">
            {company}
          </text>
        ) : (
          tent(0.75, SIDES[side].ink, VELLUM)
        )}
      </>
    );
  const solid = look === "solid";
  return (
    <>
      <rect
        x="-6.4"
        y="-6.4"
        width="12.8"
        height="12.8"
        rx="1.8"
        fill={solid ? SIDES[side].color : VELLUM}
        stroke={solid ? SIDES[side].dark : SIDES[side].color}
        strokeWidth={solid ? 0.9 : 1.2}
      />
      {figure ? glyph(0.44, solid ? VELLUM : SIDES[side].ink) : tent(0.82, solid ? VELLUM : SIDES[side].ink, solid ? SIDES[side].color : VELLUM)}
      {company && (
        <g transform="translate(5.6 5.6)">
          <circle r="3.4" fill={SQUAD_COLORS[company]} stroke={VELLUM} strokeWidth="0.7" />
          <text y="1.7" textAnchor="middle" className="md-tok-letter md-camp-letter">
            {company}
          </text>
        </g>
      )}
    </>
  );
}

/**
 * The Mordaunted crest: a shield split between the Alliance (left, blue) and
 * the Shadow (right, red), two brown peaks that form an M, and a parchment
 * sword driven down between them, hilt in brown.
 */
export function MordauntedLogo({ size = 40 }: { size?: number }) {
  const bark = "#5f4730";
  const edge = { stroke: bark, strokeWidth: 1.4, strokeLinejoin: "round" } as const;
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} aria-hidden="true">
      <path d="M10 16h44v17c0 14-10 22-22 27-12-5-22-13-22-27z" fill={SIDES[1].color} />
      <path d="M10 16h22v44c-12-5-22-13-22-27z" fill={SIDES[0].color} />
      <path d="M13 46l9.5-19 5.5 10 4-6.5 4 6.5 5.5-10 9.5 19c-2 3-4 5-6 6.5H19c-2-1.5-4-3.5-6-6.5z" fill={bark} />
      <path d="M28.8 14v34.5L32 55l3.2-6.5V14z" fill={VELLUM} {...edge} />
      <path d="M32 16v33" stroke={bark} strokeOpacity={0.45} strokeWidth={1} />
      <path d="M17 9.5c5 1.5 25 1.5 30 0v5c-5-1.5-25-1.5-30 0z" fill={bark} {...edge} />
      <rect x="29.6" y="3.5" width="4.8" height="7" rx="1" fill={bark} />
      <circle cx="32" cy="3.4" r="3" fill={bark} />
    </svg>
  );
}
