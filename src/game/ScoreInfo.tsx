/** @jsxImportSource ./words */
import { FactionMark, PennantIcon } from "./Glyph";
import { Scenario, Side, goalOf } from "./engine/data";
import { GameState } from "./engine/engine";
import { SIDES, goalsText } from "./world";
import { sideInk } from "./theme";

/** What a side's score means: the banners it holds, its goal and how it wins. */
export function ScoreInfo({ sc, state, side, viewer }: { sc: Scenario; state: GameState; side: Side; viewer: Side | null }) {
  const vp = state.players[side].vp;
  const goal = goalOf(sc, side);
  const banners = Object.entries(state.flags)
    .filter(([, owner]) => owner === side)
    .map(([hex]) => sc.objectives[Number(hex)] ?? 0)
    .sort((a, b) => b - a);
  const who = side === viewer ? "You" : `The ${SIDES[side].name}`;
  const left = sc.roundCap !== undefined ? Math.max(0, sc.roundCap - state.round + 1) : null;
  return (
    <div>
      <p className="md-init-who">
        <FactionMark side={side} size={22} />
        <b style={{ color: sideInk(side) }}>
          {who} {side === viewer ? "control" : "controls"} {vp} victory point{vp === 1 ? "" : "s"}
          {goal !== null ? ` of ${goal}` : ""}.
        </b>
      </p>
      {banners.length > 0 && (
        <p className="md-score-banners" aria-label={`Banners held: ${banners.join(", ")}`}>
          {banners.map((v, i) => (
            <PennantIcon key={i} value={v} owner={side} size={22} />
          ))}
        </p>
      )}
      <ul className="md-bullets">
        <li>Victory points are the objectives a side holds now: each banner counts its number. A banner stays with a side until the enemy's infantry takes it.</li>
        {goal !== null ? (
          <li>
            Reach {goal} and {side === viewer ? "you win" : "it wins"} at once, even in the middle of a round.{" "}
            {vp < goal ? `${goal - vp} more to go.` : ""}
          </li>
        ) : left !== null ? (
          <li>
            {side === viewer ? "You have" : "It has"} no goal in points: {side === viewer ? "you win" : "it wins"} by holding out to the end of round {sc.roundCap}
            {state.phase !== "over" ? ` (${left} round${left === 1 ? "" : "s"} to go, this one included)` : ""}, or by pinning the enemy.
          </li>
        ) : (
          <li>{side === viewer ? "You have" : "It has"} no goal in points: {side === viewer ? "you win" : "it wins"} only by pinning the enemy.</li>
        )}
        {sc.targets && <li>On {sc.name}: {goalsText(sc)}</li>}
        {sc.roundCap !== undefined && goal !== null && (
          <li>
            The battle ends after round {sc.roundCap}
            {sc.capWinner !== undefined ? `: then the ${SIDES[sc.capWinner].name} wins` : ""}.
          </li>
        )}
      </ul>
    </div>
  );
}
