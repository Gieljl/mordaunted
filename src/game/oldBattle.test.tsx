// A battle saved by an older version must open on screen, not only play on in
// the engine: before this test, a battle begun before the siege engines came
// opened on an empty screen (the forces table looked for a unit the battle did
// not have). This opens each saved battle of the fixture in the whole game,
// as a player who comes back after an update would.
import { createRoot } from "react-dom/client";
import { act } from "react";
import beforeSiege from "./fixtures/battles-before-siege-engines.json";
import beforeGiants from "./fixtures/battles-before-reinforcements.json";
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
