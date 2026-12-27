import * as React from "react";
import { Glyph, PennantIcon } from "./Glyph";
import { hexCenter, turnedMap } from "./MapView";
import { SIDES, Scenario, TERRAIN, cardDef, distance } from "./engine/data";
import { GameState, unitsAt } from "./engine/engine";
import { useMapLook } from "./mapLook";

const WINDS = ["east", "south-east", "south", "south-west", "west", "north-west", "north", "north-east"];
/** The angle on the drawing from one hex to another, in degrees: 0 is to the right, 90 down. */
const angle = (sc: Scenario, from: number, to: number) => {
  const [a, b] = [hexCenter(sc, from), hexCenter(sc, to)];
  return (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
};

/** What is on a hex, in words: "Village, 2 points, held by the Shadow: Orc Warband B and Warg Riders". */
export function hexInWords(sc: Scenario, state: GameState, hex: number): string {
  const value = sc.objectives[hex];
  const owner = state.flags[hex];
  const units = unitsAt(state, hex).map((u) => cardDef(u.id, u.side).name);
  return [
    TERRAIN[sc.terrain[hex]!].name,
    value === undefined ? "" : `, ${value} point${value === 1 ? "" : "s"}${owner === undefined ? "" : `, held by the ${SIDES[owner].name}`}`,
    units.length ? `: ${new Intl.ListFormat("en").format(units)}` : "",
  ].join("");
}

/** The way from one hex to another, in words: "2 hexes north-east". */
export const wayInWords = (sc: Scenario, from: number, to: number) => {
  const far = distance(sc, from, to);
  return far === 0 ? "here" : `${far === 1 ? "" : `${far} hexes `}${WINDS[(Math.round(angle(sc, from, to) / 45) + 8) % 8]}`;
};

/**
 * The hexes an order can go to, as buttons beside the ones on the map: for the keyboard and a screen reader, and for a
 * finger on a small screen. A press is the same as a tap on the hex. The arrow keys go from one to the next, and on the
 * map a thin dashed line shows the hex of the button that has the focus (or lies under the mouse).
 */
export function HexPicks({ sc, state, hexes, from, chosen, turned, onPick, onPoint }: {
  sc: Scenario;
  state: GameState;
  hexes: number[];
  /** The hex the order goes out from: each button points from there to its hex. */
  from: number | null;
  /** The hexes chosen: the one it goes to, and for a Dash of 2 the one on the way. */
  chosen: (number | null | undefined)[];
  /** The map is turned round. */
  turned: boolean;
  onPick: (hex: number) => void;
  /** The hex to show on the map, or null. */
  onPoint: (hex: number | null) => void;
}) {
  const { table } = useMapLook();
  const drawn = turned ? turnedMap(sc) : sc;
  const near = (hex: number) => (from === null ? 0 : distance(sc, from, hex));
  /** Clockwise, from straight up. */
  const round = (hex: number) => (from === null ? 0 : (angle(drawn, from, hex) + 450) % 360);
  const sorted = [...hexes].sort((a, b) => near(a) - near(b) || round(a) - round(b) || a - b);
  const point = React.useRef(onPoint);
  point.current = onPoint;
  React.useEffect(() => () => point.current(null), []);

  return (
    <div className="md-unit-pick md-hexes" role="group" aria-label="Hexes to choose from" onKeyDown={stepThrough}>
      {sorted.map((hex) => {
        const words = `${hexInWords(sc, state, hex)}${from === null ? "" : `, ${wayInWords(sc, from, hex)}`}`;
        const value = sc.objectives[hex];
        return (
          <button
            key={hex}
            data-pick={hex}
            aria-pressed={chosen.includes(hex)}
            aria-label={words}
            title={words}
            onClick={() => onPick(hex)}
            onFocus={() => onPoint(hex)}
            onBlur={() => onPoint(null)}
            onPointerEnter={(e) => e.pointerType === "mouse" && onPoint(hex)}
            onPointerLeave={(e) => e.pointerType === "mouse" && onPoint(null)}
          >
            {/* The 3D table turns under the player's hand: no arrow holds there. */}
            {from !== null && !table && hex !== from && <WayArrow angle={angle(drawn, from, hex)} />}
            {near(hex) > 1 && <small>{near(hex)}</small>}
            <span>{TERRAIN[sc.terrain[hex]!].name}</span>
            {value !== undefined && <PennantIcon value={value} owner={state.flags[hex]} size={18} />}
            {unitsAt(state, hex).map((u) => (
              <span key={u.side + u.id} className="md-chip" style={{ background: SIDES[u.side].color }}>
                <Glyph type={u.id} side={u.side} size={18} />
              </span>
            ))}
          </button>
        );
      })}
    </div>
  );
}

/** Points from the unit to the hex, as they lie on the map. */
const WayArrow = ({ angle }: { angle: number }) => (
  <svg className="md-hexes-way" viewBox="-8 -8 16 16" width={14} height={14} aria-hidden="true">
    <path d="M-7 0H5M0 -5.500L6 0L0 5.500" transform={`rotate(${angle.toFixed(0)})`} />
  </svg>
);

/** The arrow keys in a row of buttons: to the one before or after, and Home and End to the first and the last. */
export function stepThrough(e: React.KeyboardEvent<HTMLElement>) {
  const all = [...e.currentTarget.querySelectorAll<HTMLElement>("button")];
  const at = all.indexOf(e.target as HTMLElement);
  const to = { ArrowLeft: at - 1, ArrowUp: at - 1, ArrowRight: at + 1, ArrowDown: at + 1, Home: 0, End: all.length - 1 }[e.key];
  if (to === undefined || at < 0) return;
  // Also where it stops: in History and beside the log the arrows step through the battle.
  e.preventDefault();
  all[(to + all.length) % all.length].focus();
}
