// @vitest-environment jsdom
// A battle on this device that began under older rules goes over to those of this version when it is opened: from its
// next order on, and History and Undo, which play it again from its start, know from where.
import { aiAction } from "./engine/ai";
import type { Side } from "./engine/data";
import { GameState, applyAction, mustAct, newGame, takeBack, withRules } from "./engine/engine";
import { STORAGE_KEY, Saved, commit, loadSaved, withoutLast } from "./saved";
import { TUTORIAL_VERSION } from "./tutorial";

const order = (s: Saved) => commit(s, aiAction(s.game, mustAct(s.game, 0) ? 0 : 1)!);
const keep = (s: Saved) => localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
/** What History makes of it. */
const replay = (s: Saved) => s.actions.reduce((g, action, i) => applyAction((s.rules ?? []).filter((r) => r.at === i).reduce(withRules, g), action), s.start);
/** The battle as an older version left it, played until `there`. */
function older(there: (s: Saved) => boolean, seed = 9): Saved {
  const start = newGame("crossroads", seed, { turnDiscard: false, joinOnPlay: false });
  let s: Saved = { mode: "hotseat", start, actions: [], game: start };
  while (!there(s)) s = order(s);
  return s;
}
const board = ({ units, players, flags, round, seed }: GameState) => ({ units, players, flags, round, seed });
const cards = (g: GameState, side: Side) => (["deck", "hand", "discard", "played"] as const).reduce((n, pile) => n + g.players[side][pile].length, 0);

beforeEach(() => localStorage.clear());

it("a battle under way goes over to them once, and what was on the map stays there", () => {
  const was = older((s) => s.game.round === 3 && s.game.phase === "play");
  keep(was);
  const now = loadSaved()!;
  expect(now.game).toMatchObject({ turnDiscard: true, joinOnPlay: true, units: was.game.units });
  expect(now.rules).toEqual([{ at: was.actions.length, turnDiscard: true, joinOnPlay: true }]);
  keep(now);
  expect(loadSaved()).toEqual(JSON.parse(JSON.stringify(now)));
});

it("who had its turn in this round lays its cards aside then, and no card is lost", () => {
  const was = older((s) => s.game.phase === "play" && s.game.turnsDone === 1 && s.game.players[s.game.active].played.length > 0);
  const [me, foe] = [was.game.active, (1 - was.game.active) as Side];
  expect(was.game.players[foe].played.length).toBeGreaterThan(0);
  keep(was);
  const now = loadSaved()!;
  expect(now.game.players[foe].played).toEqual([]);
  expect(now.game.players[foe].discard).toEqual([...was.game.players[foe].discard, ...was.game.players[foe].played]);
  // Mine lie before me until my turn ends.
  expect(now.game.players[me].played).toEqual(was.game.players[me].played);
  for (const side of [me, foe]) expect(cards(now.game, side)).toBe(cards(was.game, side));
  let s = now;
  while (s.game.round === now.game.round && s.game.phase === "play") s = order(s);
  for (const side of [me, foe]) expect(s.game.players[side].played).toEqual([]);
});

it("History plays it again to where it is, also after more orders", () => {
  for (const seed of [9, 10, 11]) {
    keep(older((s) => s.actions.length === 25, seed));
    let s = loadSaved()!;
    for (let i = 0; i < 60 && s.game.phase !== "over"; i++) s = order(s);
    expect(board(replay(s))).toEqual(board(s.game));
  }
});

it("Undo takes back orders from before and after it, and what is given instead follows the new rules", () => {
  const was = older((s) => s.game.round >= 2 && (s.undo ?? 0) > 0);
  keep(was);
  let s = withoutLast(loadSaved()!);
  expect(s.actions).toHaveLength(was.actions.length - 1);
  expect(s.game).toMatchObject({ turnDiscard: true, joinOnPlay: true });
  expect(s.rules).toEqual([{ at: s.actions.length, turnDiscard: true, joinOnPlay: true }]);
  s = order(s);
  expect(board(replay(s))).toEqual(board(s.game));
  expect(board(takeBack(s.start, s.actions, s.game, s.rules)!)).toEqual(board(withoutLast(s).game));
});

it("the tutorial and a battle that is over stay under the rules they were played by", () => {
  const was = older((s) => s.actions.length === 10);
  keep({ ...was, tutorial: { step: 3, mark: 10, v: TUTORIAL_VERSION } });
  expect(loadSaved()!.game.joinOnPlay).toBeUndefined();
  expect(loadSaved()!.rules).toBeUndefined();
  keep({ ...was, game: { ...was.game, phase: "over", winner: 0 } });
  expect(loadSaved()!.rules).toBeUndefined();
});
