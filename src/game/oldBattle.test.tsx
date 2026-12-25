// A battle saved by an older version must open on screen, not only play on in
// the engine: before this test, a battle begun before the siege engines came
// opened on an empty screen (the forces table looked for a unit the battle did
// not have). This opens each saved battle of the fixture in the whole game,
// as a player who comes back after an update would.
import { createRoot } from "react-dom/client";
import { act } from "react";
import beforeSiege from "./fixtures/battles-before-siege-engines.json";
import beforeGiants from "./fixtures/battles-before-reinforcements.json";
import beforeUndo from "./fixtures/battle-before-undo.json";
import tutorial from "./fixtures/tutorial-before-going-back.json";
import { MordauntedGame } from "./MordauntedGame";
import { RELEASES } from "./news";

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

const battles = [
  ...Object.entries(beforeSiege).map(([map, saved]) => ({ name: `${map}, before the siege engines`, saved })),
  ...Object.entries(beforeGiants).map(([map, saved]) => ({ name: `${map}, before the Reinforcements`, saved })),
  ...Object.entries(beforeUndo).map(([map, saved]) => ({ name: `${map}, before Undo and the choice of army`, saved })),
];

describe("a battle saved by an older version", () => {
  for (const { name, saved } of battles) {
    it(`opens on screen: ${name}`, async () => {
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
        // The start screen offers the battle in progress: continue it.
        const resume = [...root.querySelectorAll("button")].find((b) => /Continue|Resume/.test(b.textContent ?? ""));
        expect(resume).toBeDefined();
        await act(async () => resume!.click());
        await act(async () => new Promise((r) => setTimeout(r, 50)));
        expect(errors).toEqual([]);
        // The battle screen, with its map and the forces of both sides.
        expect(root.querySelector(".md-forces")).not.toBeNull();
        expect(root.querySelectorAll(".md-forces section")).toHaveLength(2);
        expect(root.querySelector(".md-step-round")?.textContent).toContain(`Round ${saved.game.round}`);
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
      await click([...root.querySelectorAll("button")].find((b) => /Continue/.test(b.textContent ?? "")));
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
