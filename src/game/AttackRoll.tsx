import { DefenceSum } from "./Dice";
import { useRoll } from "./Toasts";
import { Scenario, TERRAIN, armorOf, coverOf, distance, isHill, other } from "./engine/data";
import { GameEvent, isHit } from "./engine/engine";

/**
 * One attack in History, drawn as in the rulebook: the defence (armour + cover + distance =
 * the number each die needs), then the d10s tumble for a moment and show which hit.
 * They roll once, but `again` every time it comes on screen (along with the map).
 */
export function AttackRoll({ ev, sc, again }: { ev: Extract<GameEvent, { kind: "attack" }>; sc: Scenario; again?: boolean }) {
  const { rolling, faces } = useRoll(ev, again);
  const label = { miss: "Miss", hit: "Hit: card removed", eliminated: "Hit: unit off the board", routed: "Hit: unit routed", cover: "Hit: takes cover" }[ev.result];
  const ground = sc.terrain[ev.to];
  // Whose unit the roll is for: a Blast hits everything on its hex, the attacker's own units too.
  const targetSide = ev.targetSide ?? other(ev.side);
  const armour = armorOf(ev.target, targetSide);
  const cover = ground ? coverOf(sc, ev.to, ev.from) : 0;
  const hillToHill = isHill(ground) && isHill(sc.terrain[ev.from]);
  // A Blast: no distance in the defence.
  const dist = ev.blast ? 0 : distance(sc, ev.from, ev.to);
  // The parts as the engine added them up; should a battle from an older version differ, only the total is shown.
  const parts = !!ground && armour + cover + dist === ev.need;
  return (
    <>
      <span className="md-banner-roll">
        {parts ? (
          <DefenceSum mini ranged={!ev.blast} armour={armour} cover={cover} dist={dist} terrain={hillToHill ? "hill to hill" : TERRAIN[ground!].name.toLowerCase()} />
        ) : (
          <span className="md-needbox" title={`${ev.need} or more needed, or a 0`}>
            {ev.need}+
          </span>
        )}
        <span className="md-dice" aria-label={rolling ? "Rolling" : `Rolled ${ev.rolls.join(", ")}`}>
          {faces.map((r, i) => (
            <i key={i} className={rolling ? "md-die md-die-rolling" : isHit(r, ev.need) ? "md-die md-die-hit" : "md-die"}>{r}</i>
          ))}
        </span>
      </span>
      <b className={rolling ? "md-muted" : ev.result === "miss" ? "md-miss" : "md-hit"}>{rolling ? "Rolling…" : label}</b>
    </>
  );
}
