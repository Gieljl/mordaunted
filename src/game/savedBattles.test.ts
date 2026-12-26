// Battles in progress outlive every update (CLAUDE.md): on players' devices
// and on the server. Every battle an older version saved is opened here with
// this version's code, as a player who comes back after an update would:
// - every fixture in src/game/fixtures/ (each saved by an older version);
// - with PREVIOUS_SAVES, the battles the version before this change saved:
//   scripts/previous-saves.mjs, which CI runs on every pull request and
//   before every deploy.
// oldBattle.test.tsx opens the same battles on screen.
import { CARD_TYPES, CONTROL_RULES, Side, UNIT_IDS } from "./engine/data";
import { GameState, applyAction, cardOptions, reinforceable, strength, unitOf, upgradeState, viewFor } from "./engine/engine";
import { aiAction } from "./engine/ai";
import { LEVELS, Level, computerAction } from "./ai/index";
import { upgradeIn } from "./online";
import { Match, act, historyOf, joinMatch, nextAlarm, summaryOf, upgradeMatch, viewOf } from "../../server/src/match";
import { FIXTURES, PREVIOUS, PREVIOUS_NAME, SOURCES, copy, shapeChanges, sourceOfSaved, storageShape } from "./fixtures/sources";
import { playBattles } from "./fixtures/play";

const SIDES: Side[] = [0, 1];
const LEVEL_ORDER = Object.keys(LEVELS) as Level[];
const sideToMove = (s: GameState): Side => (s.phase === "bid" ? (s.bidReady[0] ? 1 : 0) : s.active);

/** Brought up to this version: every unit, every count, a control rule this version knows. */
function upToDate(g: GameState) {
  for (const side of SIDES) {
    for (const id of UNIT_IDS) expect(unitOf(g, side, id), `side ${side} has no ${id}`).toBeDefined();
    for (const t of CARD_TYPES) {
      expect(typeof g.players[side].reserve[t], `side ${side}: reserve of ${t}`).toBe("number");
      expect(typeof g.players[side].lost[t], `side ${side}: lost ${t}`).toBe("number");
    }
  }
  expect(Object.keys(CONTROL_RULES)).toContain(g.control);
  // Upgraded once is enough: a battle of this version is left as it is.
  expect(upgradeState(g)).toBe(g);
}

/** What the battle screen asks of a position: the forces of both sides, and the orders each card in hand can give. */
function screenReads(g: GameState) {
  for (const side of SIDES) {
    for (const t of CARD_TYPES) expect(strength(g, side, t)).toBeGreaterThanOrEqual(0);
    reinforceable(g, side);
  }
  if (g.phase === "play" && !g.retreat?.length) for (const card of g.players[g.active].hand) cardOptions(g, g.active, card);
}

for (const [index, source] of SOURCES.entries())
  describe(`battles saved by ${source.name === PREVIOUS_NAME ? PREVIOUS_NAME : `an older version, ${source.name}`} (${source.from})`, () => {
    for (const [n, [name, saved]] of source.battles.entries()) {
      it(`${name}: is brought up to this version, and each side's view keeps it`, () => {
        const game = upgradeState(copy(saved.game));
        upToDate(game);
        upToDate(upgradeState(copy(saved.start)));
        for (const side of SIDES) expect(upgradeState(viewFor(game, side))).toEqual(viewFor(game, side));
        screenReads(game);
      });

      // Every level of the computer on every source; one level per battle where there are enough of them.
      const levels = source.battles.length < LEVEL_ORDER.length ? LEVEL_ORDER : [LEVEL_ORDER[(n + index) % LEVEL_ORDER.length]];
      it(`${name}: plays on to the end, and the computer (${levels.join(", ")}) gives its orders`, () => {
        const game = upgradeState(copy(saved.game));
        let s = game;
        for (let i = 0; s.phase !== "over" && i < 2000; i++) {
          const action = aiAction(s, sideToMove(s));
          expect(action).not.toBeNull();
          s = applyAction(s, action!);
          screenReads(s);
        }
        expect(s.phase).toBe("over");
        // The computer the player picked: a few orders show it copes with the battle.
        for (const level of levels) {
          let c = game;
          for (let i = 0, seed = 1; c.phase !== "over" && i < 8; i++) {
            const action = computerAction(c, sideToMove(c), LEVELS[level], seed++);
            expect(action).not.toBeNull();
            c = applyAction(c, action!);
          }
        }
      });
    }

    for (const [name, match] of source.matches)
      it(`online, ${name}: read back on the server, sent to both players and played on to the end`, () => {
        let m: Match = upgradeMatch(copy(match));
        upToDate(m.state);
        for (const side of SIDES) {
          // What the app gets: the player's view, the list of battles, the history for analysis.
          const { view } = upgradeIn(copy({ view: viewOf(m, side) }));
          expect(upgradeState(view.game)).toBe(view.game);
          screenReads(view.game);
          expect(summaryOf(m, side).id).toBe(m.id);
          const { steps } = upgradeIn(copy({ steps: historyOf(m, side) ?? [] }));
          for (const step of steps) expect(upgradeState(step)).toBe(step);
        }
        expect(Number.isFinite(nextAlarm(m))).toBe(true);
        if (m.result) return;
        let now = m.updatedAt;
        if (!m.startedAt) joinMatch(m, m.invite!, "guest", (now += 1000), "Guest");
        for (let i = 0; !m.result && i < 2000; i++) {
          const side = sideToMove(m.state);
          act(m, side, aiAction(m.state, side)!, (now += 1000));
          // The Durable Object reads the match back from storage between requests.
          m = upgradeMatch(copy(m));
        }
        expect(m.result?.by).toBe("victory");
      });
  });

describe.skipIf(!PREVIOUS)(`${PREVIOUS_NAME}: what a battle stores`, () => {
  it("changes only together with a fixture of the battles saved before the change", () => {
    const before = storageShape(PREVIOUS!);
    const changes = shapeChanges(before, storageShape(sourceOfSaved("this version", playBattles("this version"))));
    if (!changes.length) return;
    // Battles saved before the change must stay in the tests for every later version: as a fixture.
    const kept = FIXTURES.find((f) => !shapeChanges(storageShape(f), before).length);
    expect(
      kept,
      [
        `This change alters what a battle stores (${PREVIOUS!.from} → this version):`,
        ...changes.slice(0, 40),
        ...(changes.length > 40 ? [`… and ${changes.length - 40} more`] : []),
        "Extend upgradeState for it, and keep the battles of the version before as a fixture:",
        "  yarn fixture:save <name>   (e.g. battles-before-<this change>; see CLAUDE.md)",
      ].join("\n"),
    ).toBeDefined();
  });
});
