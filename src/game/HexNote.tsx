import { ActIcon } from "./ActIcon";
import { CardIcon, GiantMark, Glyph, PennantIcon } from "./Glyph";
import { Sign } from "./Sign";
import { UnitState } from "./UnitState";
import { CardType, SIDES, Scenario, Side, TERRAIN, cardDef, coverLabel, giantRule, isGiant } from "./engine/data";
import { GameState, aimOf, strength, unitsAt } from "./engine/engine";
import { sideInk } from "./theme";
import { CrowdLook, FICHE } from "./crowd";
import { Fiche } from "./UnitFan";

/** Tapping a hex: a note on the ground, the objective and the units there. */
export function HexNote({ hex, sc, state, look, onInfo, onClose }: { hex: number; look: CrowdLook; sc: Scenario; state: GameState; onInfo: (type: CardType, side: Side) => void; onClose: () => void }) {
  const terrain = TERRAIN[sc.terrain[hex]!];
  const here = unitsAt(state, hex);
  const value = sc.objectives[hex];
  const owner = state.flags[hex];
  // Said here where the ground itself does not say it already.
  const closed = sc.noGiants.includes(hex);
  return (
    <div className={`md-inspect${look === "panel" && here.length ? " md-inspect-large" : ""}`}>
      <button className="md-icon" onClick={onClose} aria-label="Close" title="Close"><Sign of="close" /></button>
      <b>{terrain.name}</b>
      {terrain.cover > 0 && <span className="md-muted"> · cover {coverLabel(terrain)}</span>}
      {closed && <span className="md-muted"> · no giants</span>}
      {value !== undefined && (
        <div><PennantIcon value={value} owner={owner} size={16} /> {value} VP · {owner === undefined ? <span className="md-muted">unclaimed</span> : <b style={{ color: sideInk(owner) }}>{SIDES[owner].name}</b>}</div>
      )}
      {([0, 1] as Side[])
        .filter((side) => aimOf(state, side) === hex)
        .map((side) => (
          <div key={`aim-${side}`}>
            <ActIcon act="aim" size={15} /> <b style={{ color: sideInk(side) }}>{SIDES[side].name}</b> target marker
          </div>
        ))}
      {look === "panel" && here.length > 0 && (
        <div className="md-crowd-list">
          {here.map((unit) => (
            <button key={unit.side + unit.id} onClick={() => onInfo(unit.id, unit.side)}>
              <Fiche state={state} side={unit.side} id={unit.id} size={FICHE - 8} />
              <span>
                <b style={{ color: sideInk(unit.side) }}>{cardDef(unit.id, unit.side).name}</b>
                <span className="md-muted">
                  {strength(state, unit.side, unit.id)} <CardIcon />
                </span>
                <UnitState unit={unit} />
              </span>
            </button>
          ))}
        </div>
      )}
      {/* Zoomed in, the counters have no names. */}
      {look === "zoom" && here.length > 0 && <div>{here.map((u) => cardDef(u.id, u.side).name).join(", ")}</div>}
      {/* The map itself shows the units: here only what it cannot say, why one is greyed out. */}
      {here.filter((u) => look === "now" || (look !== "panel" && (u.routed || u.takingCover))).map((unit) => (
        <button key={unit.side + unit.id} className="md-inspect-unit" onClick={() => onInfo(unit.id, unit.side)}>
          <span className="md-chip" style={{ background: SIDES[unit.side].color }}>
            <Glyph type={unit.id} side={unit.side} size={18} />
          </span>
          <b style={{ color: sideInk(unit.side) }}>{cardDef(unit.id, unit.side).name}</b>
          <span className="md-muted">
            {" "}
            {strength(state, unit.side, unit.id)} <CardIcon />
          </span>
          <UnitState unit={unit} />
        </button>
      ))}
      {/* What can hurt a giant: once for each side with giants here, not under every one of them. */}
      {[...new Set(here.filter((u) => isGiant(u.id)).map((u) => u.side))].map((side) => (
        <p key={`giants-${side}`} className="md-giant-rule md-inspect-rule">
          <GiantMark /> {giantRule(side)}
        </p>
      ))}
    </div>
  );
}
