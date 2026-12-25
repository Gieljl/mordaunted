import * as React from "react";
import { ActionId, ActionSpec, CARDS, CampKey, CardType, SIDES, SQUAD_COLORS, Side } from "./engine/data";
import { CampStyle, useCampStyle } from "./campStyle";

/**
 * Faction symbols drawn in a 24x24 box using currentColor. Each side has its
 * own look per unit kind (the Alliance a shield and spear, the Shadow an orc's head,
 * and so on); the company letter in the corner tells the companies apart.
 */
/** A small company letter in the bottom-right corner of a glyph. */
function SquadTag({ letter, color }: { letter: string; color?: string }) {
  return (
    <text x="21.5" y="23.5" textAnchor="middle" fontSize="9.5" fontWeight="900" fill={color ?? "currentColor"} stroke={color ? "#10130f" : undefined} strokeWidth={color ? 2.5 : undefined} paintOrder="stroke" fontFamily="system-ui, sans-serif">
      {letter}
    </text>
  );
}

/** The company letter under a command card's emblem (Herald, Taskmaster). */
function BigLetter({ letter }: { letter: string }) {
  return (
    <text x="13" y="21.8" textAnchor="middle" fontSize="12" fontWeight="800" fill="currentColor" fontFamily="system-ui, sans-serif">
      {letter}
    </text>
  );
}

const line = { fill: "none", stroke: "currentColor", strokeWidth: 2.6, strokeLinecap: "round", strokeLinejoin: "round" } as const;
const solid = { fill: "currentColor" } as const;

/** Two boot prints: the Alliance's scouts and their paths. */
const Sole = () => (
  <>
    <path d="M0 -6.2C2.6 -6.2 3.4 -3.4 3.2 -1C3 1 2.2 1.8 0 1.8S-3 1 -3.2 -1C-3.4 -3.4 -2.6 -6.2 0 -6.2z" />
    <path d="M-2.4 3.4H2.4V5.6C2.4 6.8 1.4 7.4 0 7.4S-2.4 6.8 -2.4 5.6z" />
  </>
);
const Footprints = () => (
  <g {...solid}>
    <g transform="translate(6.5 14) rotate(-8)"><Sole /></g>
    <g transform="translate(14.5 7.5) rotate(8)"><Sole /></g>
  </g>
);

/** A crude jagged spearhead scratched as a trail sign: the Shadow's scouts and their paths. */
const Paw = () => (
  <g {...solid}>
    <path d="M11 0.6L17.6 10.4L14.2 9.6L15.4 13.4L12.4 12.4V21.4H9.6V12.4L6.6 13.4L7.8 9.6L4.4 10.4z" />
  </g>
);

/** Dread: a skull, the same for both sides. */
const Skull = () => (
  <path
    {...solid}
    fillRule="evenodd"
    d="M12 2.5C6.8 2.5 3.5 6 3.5 10.3c0 2.7 1.5 4.5 3.3 5.3v3.9h10.4v-3.9c1.8-.8 3.3-2.6 3.3-5.3 0-4.3-3.3-7.8-8.5-7.8zM6.6 10.2a2.3 2.3 0 1 0 4.6 0 2.3 2.3 0 1 0-4.6 0zm6.2 0a2.3 2.3 0 1 0 4.6 0 2.3 2.3 0 1 0-4.6 0zM12 13l-1.3 2.4h2.6zm-2.4 4v2.5h1.1V17zm3.7 0v2.5h1.1V17z"
  />
);

function AllianceShape({ type, tag }: { type: CardType; tag: React.ReactNode }) {
  const def = CARDS[type];
  switch (def.kind) {
    case "rifles":
      // Spearmen: a shield with a spear behind it.
      return (
        <g>
          <path {...line} strokeWidth={2} d="M3 21L18.5 4.5" />
          <path {...solid} d="M21.5 1.5l-5.3 2.7 2.6 2.6z" />
          <path {...solid} d="M4 5h11v5.5C15 15 9.5 18 9.5 18S4 15 4 10.5z" />
          {tag}
        </g>
      );
    case "pathfinder":
      return (
        <g>
          <Footprints />
          {tag}
        </g>
      );
    case "heavy":
      // Elf Archers: a drawn bow.
      return (
        <g>
          <path {...line} d="M6 2.5c9.5 3.5 9.5 12.5 0 16" />
          <path {...line} strokeWidth={1.3} d="M6 2.5v16" />
          <path {...line} strokeWidth={2} d="M2.5 10.5H18" />
          <path {...solid} d="M20.5 10.5l-4-2.7v5.4z" />
          <path {...line} strokeWidth={1.6} d="M2.5 10.5l-1-2.2m1 2.2l-1 2.2" />
          {tag}
        </g>
      );
    case "marksman":
      // Wizard: a pointed hat with a star.
      return (
        <g>
          <path
            {...solid}
            fillRule="evenodd"
            d="M13.5 1.5c-1 3.5-3.5 8.5-7 14H18c-1.2-4.5-2.4-8.5-1.2-12-1-1-2.2-1.7-3.3-2zm-1.2 8l.8 1.6 1.7.2-1.3 1.2.4 1.7-1.6-.9-1.5.9.3-1.7-1.2-1.2 1.7-.2z"
          />
          <path {...line} d="M2 17.5q10 4 20 0" />
        </g>
      );
    case "mortar":
      // Trebuchet: an A-frame, the long arm with its counterweight, and a stone in the sling.
      return (
        <g>
          <path {...line} strokeWidth={2.2} d="M4.5 21.5L10 10.5l5.5 11M2 21.5h17" />
          <path {...line} strokeWidth={2.2} d="M6 13.4L20.5 2.8" />
          <path {...solid} d="M2.4 12.2h5.2v5.4H2.4z" />
          <path {...line} strokeWidth={1.2} d="M20.5 2.8l.6 5" />
          <circle cx="21.2" cy="9.4" r="1.9" {...solid} />
        </g>
      );
    case "giantLight":
      // Young Ent: a slender walking tree with a few leaves.
      return (
        <g>
          <path {...solid} fillRule="evenodd" d="M9.6 7.5h4.8l.5 7 2.9 7.3h-3.4L12 17l-2.4 4.8H6.2l2.9-7.3zM10 10.6a.95.95 0 1 0 1.9 0 .95.95 0 1 0-1.9 0zm2.6 0a.95.95 0 1 0 1.9 0 .95.95 0 1 0-1.9 0z" />
          <path {...line} strokeWidth={1.8} d="M9.4 12.2L4.6 9.6 3.4 6M14.6 12.2l4.8-2.6L20.6 6" />
          <path {...solid} d="M12 1c2 1.6 2.4 4.2 0 6-2.4-1.8-2-4.4 0-6zM8.3 2.8c2 .4 3 2.2 2.4 4.4-2.2-.2-3.3-2.3-2.4-4.4zM15.7 2.8c-2 .4-3 2.2-2.4 4.4 2.2-.2 3.3-2.3 2.4-4.4z" />
        </g>
      );
    case "giantHeavy":
      // Oak Ent: a broad round crown; Ash Ent: a tall pointed one. Both a thick trunk with a face, on two feet of root.
      return (
        <g>
          {type === "giantHeavy1" ? (
            <path {...solid} d="M12 .8c2 0 3.5.9 4.2 2.2 2.6-.4 4.7 1 4.9 3.1 1.4 1.2 1.3 3.5-.4 4.4H3.3C1.6 9.6 1.5 7.3 2.9 6.1 3.1 4 5.2 2.6 7.8 3 8.5 1.7 10 .8 12 .8z" />
          ) : (
            <path {...solid} d="M12 0l3.2 4h-1.7l3.7 3.8h-2l3.3 3.4H5.5l3.3-3.4h-2L10.5 4H8.8z" />
          )}
          <path {...solid} fillRule="evenodd" d="M7.8 9h8.4l.6 6.5 3.2 7h-5.5L12 18.6l-2.5 3.9H4l3.2-7zM9 13a1.1 1.1 0 1 0 2.2 0A1.1 1.1 0 1 0 9 13zm3.8 0a1.1 1.1 0 1 0 2.2 0 1.1 1.1 0 1 0-2.2 0zM10 16.2h4v-1h-4z" />
          <path {...line} strokeWidth={2.2} d="M7.5 13.5L2.8 15l-.6 3.5M16.5 13.5l4.7 1.5.6 3.5" />
        </g>
      );
  }
  switch (type) {
    case "major":
      // King: a jewelled crown.
      return (
        <g {...solid}>
          <path d="M3 18L2.5 7.5l5 4 4.5-7 4.5 7 5-4-.5 10.5z" />
          <circle cx="2.5" cy="6" r="1.8" />
          <circle cx="12" cy="3" r="1.8" />
          <circle cx="21.5" cy="6" r="1.8" />
          <path {...line} d="M3 21h18" />
        </g>
      );
    case "captain":
      // Marshal: an upright sword.
      return (
        <g>
          <path {...solid} d="M12 1.5l2 3V14h-4V4.5z" />
          <path {...line} d="M6 14.5h12M12 15v4" />
          <circle cx="12" cy="21" r="1.9" {...solid} />
        </g>
      );
    case "adjutantA":
    case "adjutantB":
    case "adjutantC":
      // Herald: a swallow-tailed pennant.
      return (
        <g>
          <path {...line} strokeWidth={2} d="M5 2v10" />
          <path {...solid} d="M5 2.2h14.5L16 5l3.5 2.8H5z" />
          <BigLetter letter={def.squad!} />
        </g>
      );
    case "giantCommander":
      // Ent Elder: a great leaf, its veins like a tree.
      return (
        <g>
          <path {...line} strokeWidth={2.2} d="M12 1.5C18 5.5 20 11 16.6 15.8C15.5 17.3 14 18.2 12 18.5C10 18.2 8.5 17.3 7.4 15.8C4 11 6 5.5 12 1.5z" />
          <path {...line} strokeWidth={1.7} d="M12 7v15.5M12 11l2.7-2.3M12 11L9.3 8.7M12 15.2l2.8-2.4M12 15.2l-2.8-2.4" />
        </g>
      );
    default:
      return <Skull />;
  }
}

function ShadowShape({ type, tag }: { type: CardType; tag: React.ReactNode }) {
  const def = CARDS[type];
  switch (def.kind) {
    case "rifles":
      // Orc Warband: an orc's head, pointed ears, a scowl and two tusks. It moves up and in to make room for the letter.
      return (
        <g>
          <path
            {...solid}
            fillRule="evenodd"
            transform={tag ? "translate(-0.6 -1.8) scale(0.88)" : undefined}
            d="M12 2.5C8.6 2.5 6.4 4.4 5.8 7.4L.8 5.2c.4 3.6 2 6.2 4.8 7.2.1 2-.6 3-.4 4.8.4 2.8 3.2 4.6 6.8 4.6s6.4-1.8 6.8-4.6c.2-1.8-.5-2.8-.4-4.8 2.8-1 4.4-3.6 4.8-7.2l-5 2.2c-.6-3-2.8-4.9-6.2-4.9zM6.9 8.6L11 11c-.6 1.6-3.4 1.4-4.1-2.4zm10.2 0L13 11c.6 1.6 3.4 1.4 4.1-2.4zM7.4 18.4l.8-5.4 1.8 4.2h4l1.8-4.2.8 5.4c-1.6 1-7.6 1-9.2 0z"
          />
          {tag}
        </g>
      );
    case "pathfinder":
      return (
        <g>
          <Paw />
          {tag}
        </g>
      );
    case "heavy":
      // Great Orcs: a crossbow.
      return (
        <g>
          <path {...line} d="M2.5 10c3.5-4.5 13.5-4.5 17 0" />
          <path {...line} strokeWidth={1.2} d="M2.5 10L11 13l8.5-3" />
          <path {...line} strokeWidth={3} d="M11 8v12" />
          <path {...solid} d="M11 1l2.3 4H8.7z" />
          <path {...line} strokeWidth={1.8} d="M11 4.5V9" />
          {tag}
        </g>
      );
    case "marksman":
      // Wraith: an empty hood with two glowing eyes.
      return (
        <g>
          <path
            {...solid}
            fillRule="evenodd"
            d="M12 1.5c-5 0-7 4.5-7 9L3 22l4-2.5L9.5 22l2.5-2.5 2.5 2.5 2.5-2.5 4 2.5-2-11.5c0-4.5-2-9-7-9zm0 5c-2.4 0-3.4 2.1-3.4 4.5l.6 4h5.6l.6-4c0-2.4-1-4.5-3.4-4.5z"
          />
          <circle cx="10.7" cy="10.8" r="1" fill="#ffe066" />
          <circle cx="13.3" cy="10.8" r="1" fill="#ffe066" />
        </g>
      );
    case "mortar":
      // Catapult: a frame on two wheels, its arm thrown up, fire in the cup.
      return (
        <g>
          <path {...line} strokeWidth={2.2} d="M2 17h19M14.5 17v-6.5" />
          <circle cx="5.8" cy="19.6" r="2.4" {...solid} />
          <circle cx="17.2" cy="19.6" r="2.4" {...solid} />
          <path {...line} strokeWidth={2.2} d="M6.5 16.5L17 5.5" />
          <path {...solid} d="M14.8 5.2a3.4 3.4 0 0 0 6.6 -1.4z" />
          <path {...solid} d="M18.6 0.6c1.9 1.2 2.2 2.6.7 3.4-1.4-.5-1.9-1.8-.7-3.4z" />
        </g>
      );
    case "giantLight":
      // Olog: broader than any other troll, in a horned helm and a breastplate.
      return (
        <g>
          <path {...line} strokeWidth={1.8} d="M8.4 4.9C6 4.9 4.6 3.4 4.5 1M15.6 4.9c2.4 0 3.8-1.5 3.9-3.9" />
          <path {...solid} fillRule="evenodd" d="M7.8 7.6V5.2C7.8 2.9 9.6 1.6 12 1.6s4.2 1.3 4.2 3.6v2.4zM9.2 4.8v1.4h2.2V4.8zm3.4 0v1.4h2.2V4.8z" />
          <path {...solid} fillRule="evenodd" d="M7 8.6h10c3.6.3 5.6 2.8 5.7 6.2l.2 4.8h-3.7l-.5-3.8-.9.5.7 6.2h-4.7L12 18.8l-1.8 3.7H5.5l.7-6.2-.9-.5-.5 3.8H1.1l.2-4.8C1.4 11.4 3.4 8.9 7 8.6zM8.2 10.6l3.8 5.2 3.8-5.2z" />
        </g>
      );
    case "giantHeavy":
      // Cave Troll: long arms down to the ground and tusks; Stone Troll: a slab of rock lifting a boulder.
      return type === "giantHeavy1" ? (
        <path
          {...solid}
          fillRule="evenodd"
          d="M12 1.5c2.7 0 4.3 1.5 4.5 4 3.6.6 5.7 3 5.9 6.8l.4 7.7h-4l-.8-6-1.2 1.5.7 7h-4.3L12 18.5l-1.2 4H6.5l.7-7L6 14l-.8 6h-4l.4-7.7c.2-3.8 2.3-6.2 5.9-6.8.2-2.5 1.8-4 4.5-4zM9.3 5.3a1 1 0 1 0 2 0 1 1 0 1 0-2 0zm3.4 0a1 1 0 1 0 2 0 1 1 0 1 0-2 0zM9.6 9.8l1-2.2h2.8l1 2.2-1.6-.9h-1.6z"
        />
      ) : (
        <g>
          <path {...solid} d="M6 .8h10l3 2.7-2 3.5H7L4.5 4z" />
          <path {...line} strokeWidth={2.8} d="M5 13.5L3.5 8.5 6.5 6M19 13.5l1.5-5L17.5 6" />
          <path {...solid} fillRule="evenodd" d="M8.8 8.2h6.4l.6 3.3 3.7.8-1 5.2-1.5.3.5 4.7h-4.2L12 19l-1.3 3.5H6.5l.5-4.7-1.5-.3-1-5.2 3.7-.8zM9.6 10a.9.9 0 1 0 1.8 0 .9.9 0 1 0-1.8 0zm3 0a.9.9 0 1 0 1.8 0 .9.9 0 1 0-1.8 0z" />
        </g>
      );
  }
  switch (type) {
    case "major":
      // Dark Lord: a crown of iron spikes.
      return (
        <g>
          <path {...solid} d="M3 19V9l3.8 3.5 1.5-10L12 10l3.7-7.5 1.5 10L21 9v10z" />
          <path {...line} d="M3 21.5h18" />
        </g>
      );
    case "captain":
      // Warlord: a horned helm.
      return (
        <g {...solid}>
          <path fillRule="evenodd" d="M6 20v-7.5C6 8.5 8.5 6 12 6s6 2.5 6 6.5V20l-3-2.5H9zm2.5-8h7v1.8h-7z" />
          <path d="M7 9.5c-3.5-.5-5.2-3.5-4.7-7.7 1.3 2.8 3.3 4 6.3 4.8zm10 0c3.5-.5 5.2-3.5 4.7-7.7-1.3 2.8-3.3 4-6.3 4.8z" />
        </g>
      );
    case "adjutantA":
    case "adjutantB":
    case "adjutantC":
      // Taskmaster: a tattered war banner.
      return (
        <g>
          <path {...line} strokeWidth={2} d="M5 2v10" />
          <path {...solid} d="M5 2.2h14v5.6l-2.5-1.6-2.5 2-2.5-2-2.5 2-2.5-1.7L5 8z" />
          <BigLetter letter={def.squad!} />
        </g>
      );
    case "giantCommander":
      // Troll Master: a spiked collar on a chain.
      return (
        <g>
          <circle cx="9" cy="9" r="5.6" {...line} strokeWidth={3} />
          <path {...solid} d="M9 -.2l1.5 3h-3zM.2 9l3-1.5v3zM2.6 2.6l3.3 1-2.3 2.3zM15.4 2.6l-1 3.3-2.3-2.3zM2.6 15.4l1-3.3 2.3 2.3z" />
          <ellipse cx="15.3" cy="15.3" rx="2.9" ry="1.7" transform="rotate(45 15.3 15.3)" {...line} strokeWidth={1.7} />
          <ellipse cx="19.8" cy="19.8" rx="2.9" ry="1.7" transform="rotate(45 19.8 19.8)" {...line} strokeWidth={1.7} />
        </g>
      );
    default:
      return <Skull />;
  }
}

export function GlyphShape({ type, side, tagColor, noTag }: { type: CardType; side: Side; tagColor?: string; noTag?: boolean }) {
  const squad = CARDS[type].squad;
  const tag = squad && CARDS[type].kind && !noTag ? <SquadTag letter={squad} color={tagColor} /> : null;
  return side === 0 ? <AllianceShape type={type} tag={tag} /> : <ShadowShape type={type} tag={tag} />;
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

/** A magnifying glass over a page: look back at earlier positions. */
export function AnalyseIcon({ size = 20 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="10" cy="10" r="6" />
      <path d="M14.5 14.5L20.5 20.5" strokeWidth="2.4" />
      <path d="M10 6.8v3.2l2 1.4" strokeWidth="1.5" />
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

/** A scroll: the battle log. */
export function LogIcon({ size = 20 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <path d="M6 3.5h11.5a2 2 0 0 1 2 2V17" />
      <path d="M6 3.5a2 2 0 0 0-2 2v1.5h3.5" />
      <path d="M6 3.5a2 2 0 0 1 2 2V18.5a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2V17h-11v1.5a2 2 0 0 1-2 2" />
      <path d="M11 8h5M11 11h5M11 14h3.5" strokeWidth="1.4" />
    </svg>
  );
}

/** Chat: two speech scrolls, one answering the other. */
export function ChatIcon({ size = 20 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" style={{ flex: "none" }}>
      <path d="M3.5 4.5h11v7.5H8l-3 2.5V12H3.5z" />
      <path d="M17 8.5h3.5V16H19v2.5L16 16h-5.5v-1.5" />
      <path d="M6.5 7.5h5M6.5 9.5h3" strokeWidth="1.3" />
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

/** Every action, and the bid. */
export type ActIconKind = ActionId | "bid";

/** A card, 7 by 9.6, its top left corner at x, y. */
const Card = ({ x, y }: { x: number; y: number }) => <rect x={x} y={y} width="7" height="9.6" rx="1.1" />;
/** The squiggle of a Dread card, on a card at x, y. */
const Dread = ({ x, y }: { x: number; y: number }) => <path d={`M${x + 1.3} ${y + 5.2}c.7-.9 1.5-.9 2.2 0s1.5.9 2.2 0`} strokeWidth="1.1" />;

/** Line pictures of what each action does, in a 16 x 16 box. */
const ACT_ICON: Record<ActIconKind, React.ReactNode> = {
  // A dotted route that ends in an arrow.
  move: (
    <>
      <path d="M2 14c2.6 0 2.8-3.6 5.4-5.2S12.2 6.4 13.6 2.8" strokeDasharray="1.6 1.9" />
      <path d="M10.4 2.4l3.5-.2-.5 3.5" />
    </>
  ),
  // A ten-sided die.
  shoot: (
    <>
      <path d="M8 1.2l6.4 5L8 14.8 1.6 6.2z" />
      <path d="M1.6 6.2L8 8.5l6.4-2.3M8 8.5v6.3" strokeWidth="1" />
    </>
  ),
  // Arrows raining down on a head that ducks behind a wall.
  suppress: (
    <>
      <path d="M3 1.5l2 3.6M7.2 1.5l2 3.6M11.4 1.5l2 3.6" />
      <path d="M4.6 11a3.4 3.4 0 0 1 6.8 0" />
      <path d="M1.5 11h13v3.4h-13z" fill="currentColor" fillOpacity=".2" />
    </>
  ),
  // A banner raised on a pole.
  capture: (
    <>
      <path d="M4 14.8V1.4" strokeWidth="1.5" />
      <path d="M4 2h9l-2.4 3 2.4 3H4" fill="currentColor" fillOpacity=".25" />
    </>
  ),
  // A Dread card struck out of the game.
  fix: (
    <>
      <Card x={2} y={4.4} />
      <Dread x={2} y={4.4} />
      <path d="M10.6 1.6l3.8 3.8M14.4 1.6l-3.8 3.8" />
    </>
  ),
  // A Dread card sent across to the enemy.
  conceal: (
    <>
      <Card x={1.5} y={3.2} />
      <Dread x={1.5} y={3.2} />
      <path d="M10 8h4.6M12.6 6l2 2-2 2" />
    </>
  ),
  // A card and a plus: more cards for your deck.
  reinforce: (
    <>
      <Card x={2} y={3.2} />
      <path d="M12.3 5.2v6M9.3 8.2h6" />
    </>
  ),
  // A card drawn up into the hand.
  rally: (
    <>
      <Card x={2} y={5.2} />
      <path d="M12.4 14V2.6M10 5l2.4-2.4L14.8 5" />
    </>
  ),
  // A token led by an arrow.
  guide: (
    <>
      <circle cx="4.4" cy="11.6" r="2.6" />
      <path d="M6.6 9.4l6.4-6.4M9.4 3h3.6v3.6" />
    </>
  ),
  // A played card taken back into the hand.
  push: (
    <>
      <Card x={1.5} y={4.4} />
      <path d="M10.6 4.2a3.6 3.6 0 1 1 0 6.8" />
      <path d="M10.6 4.2l2.2-1.2M10.6 4.2l1.3 2.1" />
    </>
  ),
  // A card with its initiative corner.
  bid: (
    <>
      <Card x={4.5} y={3.2} />
      <path d="M4.5 4.3a1.1 1.1 0 0 1 1.1-1.1h2v3.2h-3.1z" fill="currentColor" />
    </>
  ),
  // A card struck through: played for nothing.
  hold: (
    <>
      <Card x={4.5} y={3.2} />
      <path d="M2.6 14.2L13.4 1.8" />
    </>
  ),
  // A card going back to the reserve.
  fallback: (
    <>
      <Card x={7.5} y={3.2} />
      <path d="M6 8H1.4M3.4 6l-2 2 2 2" />
    </>
  ),
  // A siege engine's aim: cross hairs on a hex.
  aim: (
    <>
      <circle cx="8" cy="8" r="4.6" />
      <path d="M8 1.2v3.6M8 11.2v3.6M1.2 8h3.6M11.2 8h3.6" />
      <circle cx="8" cy="8" r=".9" fill="currentColor" />
    </>
  ),
  // Giants on the march: big prints side by side, and the way they go.
  advance: (
    <>
      <circle cx="4" cy="12" r="2.4" fill="currentColor" fillOpacity=".25" />
      <circle cx="10" cy="12" r="2.4" fill="currentColor" fillOpacity=".25" />
      <path d="M4 8V2.6M1.9 4.6L4 2.4l2.1 2.2M10 8V2.6M7.9 4.6L10 2.4l2.1 2.2M14 13.8v-2" />
    </>
  ),
  // A tent and the way it goes.
  camp: (
    <>
      <path d="M1.4 11.6L5.6 4l4.2 7.6z" fill="currentColor" fillOpacity=".25" />
      <path d="M4.6 11.6l1-2.2 1 2.2M10.4 6h4.2M12.6 3.9L14.7 6l-2.1 2.1" />
      <path d="M1.4 14.2h13" strokeDasharray="1.6 1.6" />
    </>
  ),
  // A great fist coming down on cracked ground.
  fell: (
    <>
      <path d="M4.2 1.4h7.6v5.2a2 2 0 0 1-2 2H6.2a2 2 0 0 1-2-2z" fill="currentColor" fillOpacity=".25" />
      <path d="M6.7 5.4v3M9.3 5.4v3" strokeWidth="1" />
      <path d="M1.4 11.4h4l1.4 3 1.8-3h6M3 14.4l1-1.4M12.8 14.4l-1-1.4" />
    </>
  ),
  // A burst: everything on the hex is hit.
  blast: (
    <path d="M8 1.4l1.5 3.5 3.6-1.3-1.3 3.6 3.4 1.6-3.4 1.6 1.3 3.6-3.6-1.3L8 14.6l-1.5-3.9-3.6 1.3 1.3-3.6L.8 6.8l3.4-1.6-1.3-3.6 3.6 1.3z" fill="currentColor" fillOpacity=".25" />
  ),
  // The dashed ring of a unit in cover, and a tick: on its feet again.
  recover: (
    <>
      <circle cx="8" cy="8" r="6.4" strokeDasharray="2.2 1.8" />
      <path d="M5.2 8.2l2 2 3.8-4" />
    </>
  ),
};

/** What an action does, as a small line picture. */
export function ActIcon({ act, size = 20 }: { act: ActIconKind; size?: number }) {
  return (
    <svg viewBox="0 0 16 16" width={size} height={size} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" style={{ flex: "none" }}>
      {ACT_ICON[act]}
    </svg>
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
      {side === 0 ? (
        <g transform="translate(-4.17 -4.7) scale(0.4)" color={SIDES[side].ink}>
          <Footprints />
        </g>
      ) : (
        <g transform="translate(-4.43 -4.26) scale(0.4)" color={SIDES[side].ink}>
          <Paw />
        </g>
      )}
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
