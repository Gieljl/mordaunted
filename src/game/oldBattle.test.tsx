// @vitest-environment jsdom
// A battle saved by an older version must open on screen, not only play on in
// the engine: before this test, a battle begun before the siege engines came
// opened on an empty screen (the forces table looked for a unit the battle did
// not have). This opens every battle an older version saved (the fixtures,
// and with PREVIOUS_SAVES the version before this change: see
// fixtures/sources.ts) in the whole game, as a player who comes back after an
// update would. savedBattles.test.ts plays them on in the engine and on the server.
import { createRoot } from "react-dom/client";
import { act } from "react";
import tutorial from "./fixtures/tutorial-before-going-back.json";
import { MordauntedGame } from "./MordauntedGame";
import { RELEASES } from "./news";
import { upgradeState } from "./engine/engine";
import { PREVIOUS_NAME, SOURCES } from "./fixtures/sources";

// What jsdom lacks and the game uses.
beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  window.matchMedia ??= ((query: string) => ({ matches: false, media: query, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false })) as typeof window.matchMedia;
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
  window.scrollTo = () => {};
  Element.prototype.scrollIntoView ??= () => {};
});

/** The way on with the battle on this device: its place in the list, or the tutorial's own button. */
const goesOn = (root: HTMLElement) => [...root.querySelectorAll("button")].find((b) => b.matches("[data-battle=skirmish]") || /^Continue the tutorial/.test(b.textContent ?? ""));

// A source with only matches has nothing on the device: savedBattles.test.ts plays those.
for (const source of SOURCES.filter((s) => s.battles.length))
  describe(`a battle saved by ${source.name === PREVIOUS_NAME ? PREVIOUS_NAME : `an older version, ${source.name}`} (${source.from})`, () => {
    for (const [name, saved] of source.battles) {
      const over = saved.game.phase === "over";
      it(over ? `${name}: the start screen opens` : `opens on screen: ${name}`, async () => {
        localStorage.clear();
        localStorage.setItem("mordaunted:v1", JSON.stringify(saved));
        localStorage.setItem("mordaunted:tutorial-done", "1");
        localStorage.setItem("mordaunted:news-seen", RELEASES[0].id);
        const errors: unknown[] = [];
        const onError = (e: ErrorEvent) => errors.push(e.error ?? e.message);
        window.addEventListener("error", onError);
        const spy = vi.spyOn(console, "error").mockImplementation((...args) => errors.push(args[0]));
        const root = document.createElement("div");
        document.body.appendChild(root);
        const app = createRoot(root);
        try {
          await act(async () => app.render(<MordauntedGame onExit={() => {}} />));
          // The start screen offers the battle in progress (not one that is over): continue it.
          const resume = goesOn(root);
          if (over) {
            expect(resume).toBeUndefined();
            expect(errors.map(String)).toEqual([]);
            return;
          }
          expect(resume).toBeDefined();
          await act(async () => resume!.click());
          await act(async () => new Promise((r) => setTimeout(r, 50)));
          expect(errors).toEqual([]);
          // The battle screen, with its map and the forces of both sides.
          expect(root.querySelector(".md-map, svg")).not.toBeNull();
          // (The tutorial takes no other tap than the one it asks for.)
          if (!root.querySelector(".md-guided")) {
            await act(async () => root.querySelector<HTMLElement>(".md-forces-btn")!.click());
            expect(root.querySelectorAll(".md-forces section")).toHaveLength(2);
          }
          expect(root.querySelector(".md-step-round")?.textContent).toContain(`Round ${saved.game.round}`);
          // What the game keeps (and saves again) is the battle brought up to this version, the computer's
          // order included when it was its turn to bid.
          const kept = JSON.parse(localStorage.getItem("mordaunted:v1")!) as typeof saved;
          expect(upgradeState(kept.game)).toBe(kept.game);
          expect(upgradeState(kept.start)).toBe(kept.start);
          expect(kept.actions.slice(0, saved.actions.length)).toEqual(saved.actions);
        } finally {
          await act(async () => app.unmount());
          root.remove();
          spy.mockRestore();
          window.removeEventListener("error", onError);
        }
      });
    }
  });

describe("a tutorial begun before it could go back", () => {
  it("opens where it was left, and goes back from there", async () => {
    localStorage.clear();
    localStorage.setItem("mordaunted:v1", JSON.stringify(tutorial));
    localStorage.setItem("mordaunted:news-seen", RELEASES[0].id);
    const root = document.createElement("div");
    document.body.appendChild(root);
    const app = createRoot(root);
    const click = (el: Element | null | undefined) => act(async () => (el as HTMLElement).click());
    const title = () => root.querySelector("[data-guide] h3")?.textContent;
    const actions = () => JSON.parse(localStorage.getItem("mordaunted:v1")!).actions.length;
    try {
      await act(async () => app.render(<MordauntedGame onExit={() => {}} />));
      await click(goesOn(root));
      expect(title()).toBe("Round 2");
      expect(root.querySelector(".md-step-round")?.textContent).toContain("Round 2");
      // One step back: the last order of round 1 is still to be given.
      await click(root.querySelector(".md-tutor-back"));
      expect(title()).toBe("Into Bree");
      expect(root.querySelector(".md-step-round")?.textContent).toContain("Round 1");
      // Many steps back, by the list.
      await click(root.querySelector(".md-tutor-where"));
      await click([...root.querySelectorAll(".md-steplist button")].find((b) => /The goal/.test(b.textContent ?? "")));
      expect(title()).toBe("The goal");
      expect(actions()).toBeLessThan(2);
      // Only the guide takes a tap: the menu stays shut.
      await click(root.querySelector(".md-menu-btn"));
      expect(root.querySelector(".md-menu")).toBeNull();
      // And on again to where it was left.
      await click(root.querySelector(".md-tutor-where"));
      await click([...root.querySelectorAll(".md-steplist button")].filter((b) => /Round 2/.test(b.textContent ?? "")).at(-1));
      expect(title()).toBe("Round 2");
      expect(actions()).toBe(tutorial.actions.length);
    } finally {
      await act(async () => app.unmount());
      root.remove();
    }
  });
});
