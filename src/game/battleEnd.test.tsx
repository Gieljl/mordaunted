// @vitest-environment jsdom
// The end of a battle: a screen in the place of the hand, with the battlefield in view. It closes, and the outcome in
// the status bar opens it again.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { act as give, createMatch, joinMatch, replayOf, viewOf, type Match } from "../../server/src/match";
import { aiAction } from "./engine/ai";
import { type Side, SIDES, other } from "./engine/data";
import { type Action, type GameState, applyAction, newGame } from "./engine/engine";
import { RELEASES } from "./news";

let root: HTMLDivElement;
let app: Root;
let match: Match;

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  window.matchMedia ??= ((query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
  window.scrollTo = () => {};
  Element.prototype.scrollIntoView ??= () => {};
  vi.stubEnv("VITE_ONLINE_SERVER", "https://server.invalid");
  vi.stubGlobal("WebSocket", class { close() {} send() {} });
  vi.stubGlobal("fetch", async (url: string) => {
    const view = JSON.parse(JSON.stringify(viewOf(match, 0)));
    const body = String(url).endsWith("/history") ? { version: view.version, ...replayOf(match, 0) } : /\/games\/end$/.test(String(url)) ? view : null;
    return new Response(JSON.stringify(body ?? { error: "The server said no." }), { status: body ? 200 : 500 });
  });
});
afterEach(async () => {
  await act(async () => app.unmount());
  root.remove();
});
afterAll(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const settle = (ms = 60) => act(async () => new Promise((r) => setTimeout(r, ms)));
const click = async (el: Element | null | undefined) => {
  expect(el).toBeTruthy();
  await act(async () => el!.dispatchEvent(new MouseEvent("click", { bubbles: true })));
  await settle();
};
const button = (text: RegExp) => [...root.querySelectorAll("button")].find((b) => text.test(b.textContent ?? ""));
const end = () => root.querySelector(".be");
const outcome = () => root.querySelector(".sb-open");

/** A battle in which the winner has only its last order to give: raising a banner. */
function lastOrder(winner: Side) {
  for (let seed = 1; seed < 200; seed++) {
    const start = newGame("crossroads", seed);
    const actions: Action[] = [];
    let game: GameState = start;
    while (game.phase !== "over") {
      const action = aiAction(game, game.phase === "bid" ? (game.bidReady[0] ? 1 : 0) : game.active)!;
      const next = applyAction(game, action);
      if (next.phase === "over" && next.winner === winner && action.t === "play" && action.act === "capture")
        return { start, actions, game, card: game.players[winner].hand.find((c) => c.id === action.cardId)!.type };
      game = next;
      actions.push(action);
    }
  }
  throw new Error("no battle is won by raising a banner");
}

async function open(storage: Record<string, unknown>) {
  // The online tests need the server's address before the game is loaded.
  const { MordauntedGame } = await import("./MordauntedGame");
  localStorage.clear();
  localStorage.setItem("mordaunted:tutorial-done", "1");
  localStorage.setItem("mordaunted:news-seen", RELEASES[0].id);
  for (const [key, value] of Object.entries(storage)) localStorage.setItem(key, JSON.stringify(value));
  root = document.createElement("div");
  document.body.appendChild(root);
  app = createRoot(root);
  await act(async () => app.render(<MordauntedGame onExit={() => {}} />));
}

/** Plays the last order on this device, and waits for the end. */
async function playToTheEnd(mode: "ai" | "hotseat", winner: Side) {
  const { card, ...battle } = lastOrder(winner);
  const start = Date.now() - 48 * 60_000;
  const times = battle.actions.map((_, i) => start + ((i + 1) * 48 * 60_000) / battle.actions.length);
  await open({ "mordaunted:v1": { mode, ai: "recruit", me: winner, ...battle, startedAt: start, times } });
  await click(root.querySelector("[data-battle=skirmish]"));
  const handover = root.querySelector(".md-handover button");
  if (handover) await click(handover);
  await click(root.querySelector(`.md-hand [data-card="${card}"]`));
  expect(end()).toBeNull();
  await click(root.querySelector('.md-opt[data-act="capture"]'));
  await vi.waitFor(() => expect(end()).not.toBeNull(), { timeout: 6000 });
}

describe("on this device", () => {
  it("says who won, the score, how long it took and what decided it, beside the battlefield", async () => {
    await playToTheEnd("ai", 1);
    expect(end()!.querySelector("h2")!.textContent).toBe("Victory");
    const { game } = JSON.parse(localStorage.getItem("mordaunted:v1")!);
    expect(end()!.querySelector(".be-score")!.getAttribute("aria-label")).toBe(`Alliance ${game.players[0].vp}, Shadow ${game.players[1].vp}`);
    expect(end()!.querySelector(".be-when")!.textContent).toMatch(new RegExp(`^${game.round} rounds, 4\\d minutes of play$`));
    expect(end()!.querySelector(".be-move")!.textContent).toMatch(/ raised the banner at the .+: the Shadow reached its goal\.$/);
    // The map stays, with the last order on it, and the hand has gone: no popup lies over them.
    expect(root.querySelector(".md-ended .md-map")).not.toBeNull();
    expect(root.querySelector(".md-modal")).toBeNull();
    expect(button(/^Copy record/)).toBeDefined();
  }, 20_000);

  it("closes, and a tap on the outcome in the status bar opens it again", async () => {
    await playToTheEnd("ai", 0);
    expect(outcome()).toBeNull();
    await click(end()!.querySelector('[aria-label="Close"]'));
    expect(end()).toBeNull();
    expect(outcome()!.textContent).toMatch(/^Alliance winsAfter round \d+$/);
    await click(outcome());
    expect(end()).not.toBeNull();
    expect(outcome()).toBeNull();
    // Escape closes it as well.
    await act(async () => window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
    expect(end()).toBeNull();
    expect(outcome()).not.toBeNull();
  }, 20_000);

  it("goes to the last order in History, and is there again after it", async () => {
    await playToTheEnd("ai", 0);
    await click(button(/^Last order in History/));
    expect(end()).toBeNull();
    expect(root.querySelector(".st-history")).not.toBeNull();
    // One further is the battle as it is now: it was the last.
    await click(root.querySelector('[aria-label="Next order"]'));
    expect(root.querySelector(".st-history")).toBeNull();
    expect(end()).not.toBeNull();
  }, 20_000);

  it("names the winner when two play on one device", async () => {
    await playToTheEnd("hotseat", 1);
    expect(end()!.querySelector("h2")!.textContent).toBe(`${SIDES[1].name} wins`);
    expect(button(/^Play again/)).toBeDefined();
  }, 20_000);
});

describe("online", () => {
  /** An online battle that this player won or lost. */
  function overMatch(winner: Side) {
    for (let seed = 1; seed < 60; seed++) {
      match = createMatch({ id: "end", scenarioId: "crossroads", clock: "async", hostSide: 0, hostToken: "me", invite: "x", seed, now: Date.now() });
      joinMatch(match, "x", "foe", Date.now(), "Anna");
      while (match.state.phase !== "over") {
        const s = match.state;
        const side = s.phase === "bid" ? (s.bidReady[1] ? 0 : 1) : s.active;
        give(match, side, aiAction(s, side)!, Date.now());
      }
      if (match.state.winner === winner) return;
    }
    throw new Error("no such battle");
  }
  async function openMatch() {
    await open({ "mordaunted:online": [{ id: "end", token: "me", side: 0, scenarioId: "crossroads", clock: "async", createdAt: Date.now(), status: "over", opponent: "Anna", myMove: false, seen: match.actions.length }] });
    await click(button(/^Battles/));
    await click(button(/vs Anna/));
    await vi.waitFor(() => expect(end()).not.toBeNull(), { timeout: 6000 });
  }

  it("offers the rematch with the sides swapped, and says what went wrong when it cannot be asked for", async () => {
    overMatch(1);
    await openMatch();
    expect(end()!.querySelector("h2")!.textContent).toBe("Defeat");
    expect(end()!.textContent).toContain(`In a rematch you swap sides: you lead the ${SIDES[other(0)].name}.`);
    expect(button(/^Copy record/)).toBeUndefined();
    await click(button(/^Rematch$/));
    await vi.waitFor(() => expect(root.querySelector(".md-net-error")).not.toBeNull());
    expect(button(/^Rematch$/)).toBeDefined();
    // Closed, the bar keeps both: the rematch and the way back to this screen.
    await click(end()!.querySelector('[aria-label="Close"]'));
    expect(outcome()).not.toBeNull();
    expect(button(/^Rematch$/)).toBeDefined();
  }, 20_000);

  it("accepts the rematch the opponent asks for", async () => {
    overMatch(0);
    match.rematch = { id: "next", invite: "y", by: 1 };
    await openMatch();
    expect(end()!.querySelector("h2")!.textContent).toBe("Victory");
    expect(end()!.textContent).toContain("Anna wants a rematch.");
    expect(button(/^Accept the rematch$/)).toBeDefined();
  }, 20_000);
});
