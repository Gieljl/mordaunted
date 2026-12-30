// What decided a battle: the order that ended it and why that was the end, in one sentence for the end screen.
import { Side, TERRAIN, UnitId, other } from "./engine/data";
import type { GameState } from "./engine/engine";
import { SIDES, cardDef, getScenario, say, told } from "./world";
import type { Bit } from "./logRows";

export interface LastMove {
  /** The hex it happened on; null when no order on the map ended the battle (the last round, a side that gave up). */
  hex: number | null;
  /** The sentence, the units and sides in it with their side. */
  bits: Bit[];
}

const unit = (id: UnitId, side: Side): Bit => ({ text: cardDef(id, side).name, side });
const army = (side: Side): Bit => ({ text: SIDES[side].name, side });

/**
 * The last events say what was done, the last line of the log why the battle was over. Both are the engine's: a line
 * it does not know (an older battle, a side that yields) stays as it is, without its "Alliance wins", which the title says.
 */
export function lastMove(game: GameState): LastMove {
  const { hex, bits } = decided(game);
  return { hex, bits: bits.map((bit) => (bit.side === undefined ? { text: say(bit.text) } : bit)) };
}

function decided(game: GameState): LastMove {
  const winner = game.winner!;
  const loser = other(winner);
  const [vp, theirs] = [game.players[winner].vp, game.players[loser].vp];
  const line = told(game.log[game.log.length - 1]?.text ?? "");
  const why = line.replace(new RegExp(` ${SIDES[winner].name} wins\\.$`), "");

  if (/^Round limit reached/.test(why)) {
    const end: Bit[] = [{ text: "The last round is over: the " }, army(winner)];
    if (/ held out\.$/.test(why)) return { hex: null, bits: [...end, { text: " held out." }] };
    return { hex: null, bits: [...end, { text: vp > theirs ? " holds the most victory points." : " has the initiative, and that decides at equal points." }] };
  }

  const latest = [...game.events].reverse();
  const banner = latest.find((e) => e.kind === "capture");
  if (banner?.kind === "capture" && banner.side === winner && / the goal\.$/.test(why)) {
    const ground = TERRAIN[getScenario(game.scenarioId).terrain[banner.to]!].name.toLowerCase();
    return { hex: banner.to, bits: [unit(banner.unit, banner.side), { text: ` raised the banner at the ${ground}: the ` }, army(winner), { text: " reached its goal." }] };
  }

  const fatal = latest.find((e) => e.kind === "attack" && (e.result === "eliminated" || e.result === "routed"));
  const end: Bit[] | null = / has no units left\.$/.test(why)
    ? [{ text: "the " }, army(loser), { text: " has no units left." }]
    : /^Both sides are pinned/.test(why)
      ? [{ text: "neither side has infantry left, and the " }, army(winner), { text: vp > theirs ? " holds the most victory points." : " has the initiative." }]
      : / is pinned: /.test(why)
        ? [{ text: "the " }, army(loser), { text: " has no infantry left." }]
        : null;
  if (fatal?.kind === "attack" && end) {
    const hit = fatal.targetSide ?? other(fatal.side);
    const own = hit === fatal.side ? "its own " : "";
    const did: Bit[] = fatal.result === "routed" ? [{ text: ` routed ${own}` }, unit(fatal.target, hit)] : [{ text: ` drove ${own}` }, unit(fatal.target, hit), { text: " off the board" }];
    return { hex: fatal.to, bits: [unit(fatal.unit, fatal.side), ...did, { text: ": " }, ...end] };
  }
  return { hex: null, bits: [{ text: why }] };
}
