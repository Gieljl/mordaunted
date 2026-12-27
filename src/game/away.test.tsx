// @vitest-environment jsdom
// Back in an online battle after being away: History opens at the opponent's orders this device has not shown.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { act as give, createMatch, joinMatch, replayOf, viewOf, type Match } from "../../server/src/match";
import { aiAction } from "./engine/ai";

let root: HTMLDivElement;
let app: Root;
let match: Match;
const T0 = Date.now();

/** The computer plays both sides, up to where the player (side 0) has to act after at least three orders of the opponent. */
function awayMatch(): number {
  for (let seed = 1; seed < 60; seed++) {
    match = createMatch({ id: "away", scenarioId: "crossroads", clock: "async", hostSide: 0, hostToken: "me", invite: "x", seed, now: T0 });
    joinMatch(match, "x", "foe", T0, "Anna");
    while (match.state.phase !== "over") {
      const s = match.state;
      const side = s.phase === "bid" ? (s.bidReady[1] ? 0 : 1) : s.active;
      if (side === 0 && s.round > 2) {
        const seen = match.actions.findLastIndex((a) => a.side === 0) + 1;
        if (match.actions.length - seen >= 3) return seen;
      }
      give(match, side, aiAction(s, side)!, T0);
    }
  }
  throw new Error("no such battle");
}
const settle = (ms = 60) => act(async () => new Promise((r) => setTimeout(r, ms)));
const click = async (el: Element | null | undefined) => {
  expect(el).toBeTruthy();
  await act(async () => el!.dispatchEvent(new MouseEvent("click", { bubbles: true })));
  await settle();
};
const label = (name: string) => root.querySelector(`[aria-label="${name}"]`);
const bar = () => root.querySelector(".md-prompt p")!.textContent!.replace(/\s+/g, " ").trim();
const button = (text: RegExp) => [...root.querySelectorAll("button")].find((b) => text.test(b.textContent ?? ""));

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
    const body = String(url).endsWith("/history") ? { version: view.version, ...replayOf(match, 0) } : /\/games\/away$/.test(String(url)) ? view : null;
    return new Response(JSON.stringify(body ?? { error: "no" }), { status: body ? 200 : 404 });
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

it("opens History at the first missed order, stops when the player steps, and goes to the battle", async () => {
  const seen = awayMatch();
  const { MordauntedGame } = await import("./MordauntedGame");
  const { RELEASES } = await import("./news");
  localStorage.setItem("mordaunted:tutorial-done", "1");
  localStorage.setItem("mordaunted:news-seen", RELEASES[0].id);
  localStorage.setItem("mordaunted:online", JSON.stringify([{ id: "away", token: "me", side: 0, scenarioId: "crossroads", clock: "async", createdAt: T0, status: "playing", opponent: "Anna", myMove: true, seen }]));
  const stored = () => JSON.parse(localStorage.getItem("mordaunted:online")!)[0].seen;
  root = document.createElement("div");
  document.body.appendChild(root);
  app = createRoot(root);
  await act(async () => app.render(<MordauntedGame onExit={() => {}} />));
  await click(button(/^Battles/));
  await click(button(/vs Anna/));
  await settle(200);

  const [, count] = bar().match(/^While you were away 1 of (\d+)$/)!;
  expect(Number(count)).toBeGreaterThan(1);
  expect(label("Pause")).toBeTruthy();
  expect(stored()).toBe(seen);
  // Taking over stops it; before the missed orders it is History as always.
  await click(label("Next order"));
  expect(bar()).toBe(`While you were away 2 of ${count}`);
  expect(label("Play")).toBeTruthy();
  await click(label("Previous order"));
  await click(label("Previous order"));
  expect(bar()).toMatch(/^History round/);
  await click(label("Log"));
  expect(root.querySelectorAll(".st-new")).toHaveLength(1);
  await click(label("Log"));
  // What the opponent does meanwhile, and the way to the battle: then it all counts as seen.
  await click(button(/^To battle$/));
  expect(root.querySelector(".st")).toBeNull();
  expect(stored()).toBe(match.actions.length);
});
