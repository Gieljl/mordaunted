// @vitest-environment jsdom
// The log and the look back in one: every line of the battle opens the position it led to.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import battles from "./fixtures/battles-before-reinforcements.json";
import { MordauntedGame } from "./MordauntedGame";
import { RELEASES } from "./news";
import { SCENARIOS, Side } from "./engine/data";
import { aiAction } from "./engine/ai";
import { applyAction, newGame, type GameState } from "./engine/engine";
import { newLines } from "./engine/log";
import { battleLog, retell } from "./logRows";

test("every line of a long battle is told once, in order, with its own step", () => {
  for (const sc of SCENARIOS) {
    const start = newGame(sc.id, 11);
    let s = start;
    const steps: GameState[] = [];
    let attacks = 0;
    for (let n = 0; n < 500 && s.phase !== "over"; n++) {
      const side: Side = s.phase === "bid" ? (s.bidReady[0] ? 1 : 0) : s.active;
      s = applyAction(s, aiAction(s, side)!);
      if (s.events.length) steps.push(s);
      attacks += s.events.filter((e) => e.kind === "attack").length;
    }
    const lines = retell(steps, s, start);
    // Online each step brings only its own lines: that tells the same battle.
    expect(retell(steps.map((x, i) => ({ ...x, log: newLines(steps[i - 1]?.log ?? [], x.log) })), s, null)).toEqual(lines);
    expect(lines.filter((l) => l.text.includes("needing")).length).toBe(attacks);
    // Every banner raised is told with the points it brought.
    expect(battleLog(lines).flatMap((r) => r.rows).filter((r) => r.vp).length).toBe(steps.flatMap((x) => x.events).filter((e) => e.kind === "capture").length);
    const at = lines.flatMap((l) => (l.step === undefined ? [] : [l.step]));
    expect(at).toEqual([...at].sort((a, b) => a - b));
    // Each attack belongs to a position in which that attack has just happened.
    for (const { rows } of battleLog(lines)) for (const r of rows) if (r.roll) expect(steps[r.step!].events.some((e) => e.kind === "attack" && e.side === r.side && `${e.rolls}` === `${r.roll!.dice}`)).toBe(true);
  }
});

test("lines from before the first step belong to no step, so that they are not marked with it", () => {
  const play = (s: GameState) => applyAction(s, aiAction(s, s.phase === "bid" ? (s.bidReady[0] ? 1 : 0) : s.active)!);
  let start = newGame("osgiliath", 11);
  while (start.round < 3) start = play(start);
  let s = start;
  const steps: GameState[] = [];
  while (s.round < 5 && s.phase !== "over") if ((s = play(s)).events.length) steps.push(s);
  const lines = retell(steps, s, start);
  expect(lines.map(({ step: _, ...line }) => line)).toEqual(s.log);
  expect(lines.slice(0, start.log.length).every((l) => l.step === undefined)).toBe(true);
  expect(lines[start.log.length].step).toBe(0);
  // In a battle from its opening on that is the line that tells what it is about.
  const opening = newGame("osgiliath", 11);
  expect(opening.log.length).toBe(1);
});

describe("the log on screen", () => {
  let root: HTMLDivElement;
  let app: Root;
  const click = async (el: Element | null | undefined) => {
    expect(el).toBeTruthy();
    await act(async () => el!.dispatchEvent(new MouseEvent("click", { bubbles: true })));
    await act(async () => new Promise((r) => setTimeout(r, 60)));
  };
  beforeEach(async () => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    window.matchMedia ??= ((query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;
    globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
    window.scrollTo = () => {};
    Element.prototype.scrollIntoView ??= () => {};
    localStorage.clear();
    localStorage.setItem("mordaunted:v1", JSON.stringify(battles.osgiliath));
    localStorage.setItem("mordaunted:tutorial-done", "1");
    localStorage.setItem("mordaunted:news-seen", RELEASES[0].id);
    root = document.createElement("div");
    document.body.appendChild(root);
    app = createRoot(root);
    await act(async () => app.render(<MordauntedGame onExit={() => {}} />));
    await click([...root.querySelectorAll("button")].find((b) => /Continue|Resume/.test(b.textContent ?? "")));
  });
  afterEach(async () => {
    await act(async () => app.unmount());
    root.remove();
  });
  const label = (name: string) => root.querySelector(`[aria-label="${name}"]`);
  const prompt = () => root.querySelector(".md-prompt p")!.textContent;

  it("opens on the last order, steps from it, turns the timeline and the log on and off, and returns to the battle", async () => {
    const before = prompt();
    const at = () => root.querySelector(".st-bar .bl-row")!.textContent;
    await click(root.querySelector(".md-log-btn"));
    expect(prompt()).toContain("History");
    expect(root.querySelector(".st-time, .st .bl")).toBeNull();
    const last = at();
    await click(label("Previous order"));
    expect(at()).not.toBe(last);
    await click(label("Timeline"));
    expect(root.querySelector(".st-time")).toBeTruthy();
    await click(label("Log"));
    expect(root.querySelectorAll('.st [aria-current="step"]').length).toBe(1);
    // A tap in the log shows that order on the map, and the log stays.
    await click([...root.querySelectorAll(".st button.bl-row")].pop());
    expect(root.querySelector(".st .bl")).toBeTruthy();
    // The log alone marks the order itself: no line above it that says the same.
    await click(label("Timeline"));
    expect(root.querySelector(".st .bl")).toBeTruthy();
    expect(root.querySelector(".st-bar")).toBeNull();
    await click(label("Log"));
    expect(root.querySelector(".st-time, .st .bl")).toBeNull();
    expect(at()).toBe(last);
    await click(root.querySelector<HTMLElement>('[aria-label="Back to battle"]')!);
    expect(root.querySelector(".st")).toBeNull();
    expect(prompt()).toBe(before);
  });

  it("goes back to the battle with a tap on a card in the hand, which opens, and with Escape", async () => {
    await click(root.querySelector(".md-log-btn"));
    await click(root.querySelector(".md-hand [data-card]"));
    expect(root.querySelector(".st")).toBeNull();
    expect(root.querySelectorAll(".md-hand .md-card-sel").length).toBe(1);
    await click(root.querySelector(".md-log-btn"));
    expect(root.querySelector(".st")).toBeTruthy();
    await act(async () => window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
    expect(root.querySelector(".st")).toBeNull();
  });
});
