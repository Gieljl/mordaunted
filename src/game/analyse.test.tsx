// @vitest-environment jsdom
// Analyse, in the whole game: before the first bids are revealed there is
// nothing to look back on, and a tap on the button says so.
import { createRoot, type Root } from "react-dom/client";
import { act } from "react";
import battles from "./fixtures/battles-before-siege-engines.json";
import { MordauntedGame } from "./MordauntedGame";
import { RELEASES } from "./news";
import { applyAction, newGame, type Action, type GameState } from "./engine/engine";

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

let root: HTMLDivElement;
let app: Root;
const click = async (el: Element | null | undefined) => {
  expect(el).toBeTruthy();
  await act(async () => el!.dispatchEvent(new MouseEvent("click", { bubbles: true })));
  await act(async () => new Promise((r) => setTimeout(r, 60)));
};
const analyse = () => root.querySelector<HTMLButtonElement>('.md-log-btn');
const note = () => root.querySelector(".md-no-history");

const open = async (save: object) => {
  localStorage.clear();
  localStorage.setItem("mordaunted:v1", JSON.stringify(save));
  localStorage.setItem("mordaunted:tutorial-done", "1");
  localStorage.setItem("mordaunted:news-seen", RELEASES[0].id);
  root = document.createElement("div");
  document.body.appendChild(root);
  app = createRoot(root);
  await act(async () => app.render(<MordauntedGame onExit={() => {}} />));
  await click(root.querySelector("[data-battle=skirmish]"));
};
afterEach(async () => {
  await act(async () => app.unmount());
  root.remove();
});

describe("Analyse", () => {
  it("says there is no history yet in a battle that has just begun, and the battle goes on", async () => {
    const start = newGame("walledtown", 7);
    await open({ mode: "ai", start, actions: [], game: start });
    expect(note()).toBeNull();
    await click(analyse());
    expect(note()!.textContent).toContain("No history yet");
    expect(root.querySelector(".st-bar")).toBeNull();
    // Giving the bid reveals both: the note goes, and Analyse opens.
    await click(root.querySelector(".md-hand [data-card]"));
    await click(root.querySelector('[data-tut="bid"]'));
    await act(async () => new Promise((r) => setTimeout(r, 1500)));
    expect(note()).toBeNull();
    await click(analyse());
    expect(note()).toBeNull();
    expect(root.querySelector(".st-bar")).not.toBeNull();
  });

  it("opens the earlier positions of a battle under way, without the note", async () => {
    await open(battles.walledtown);
    await click(analyse());
    expect(note()).toBeNull();
    expect(root.querySelector(".st-bar")).not.toBeNull();
  });

  it("shows the forces, the piles and the hand of the step on screen, and those of now again afterwards", async () => {
    const save = battles.walledtown;
    await open(save);
    const steps: GameState[] = [];
    let s = save.start as unknown as GameState;
    for (const a of save.actions) {
      s = applyAction(s, a as Action);
      if (s.events.length) steps.push(s);
    }
    /** Forces, opened and put away again: over the map it hides the steps. */
    const forces = async () => {
      const button = root.querySelector<HTMLElement>(".md-forces-btn")!;
      await click(button);
      const text = root.querySelector(".md-slide-open .md-forces")!.textContent!;
      const when = root.querySelector(".md-forces-when")?.textContent ?? null;
      await click(button);
      expect(root.querySelector(".md-slide-open .md-forces")).toBeNull();
      return { text, when };
    };
    const shows = async (state: GameState, when: string | null) => {
      const me = state.players[0];
      const open = await forces();
      const discard = me.discard.length;
      expect(open.text).toContain(`Deck ${me.deck.length}, discard ${discard}.`);
      if (when === null) expect(open.when).toBeNull();
      else expect(open.when).toContain(when);
      expect(root.querySelector('[data-pile="deck"] b')!.textContent).toBe(String(me.deck.length));
      expect(root.querySelector('[data-pile="discard"] b')!.textContent).toBe(String(discard));
      expect([...root.querySelectorAll<HTMLElement>(".md-hand .md-card[aria-pressed]")].map((c) => c.dataset.card)).toEqual(me.hand.map((c) => c.type));
      expect([...root.querySelectorAll<HTMLElement>(".md-played [data-id]")].map((c) => Number(c.dataset.id))).toEqual(me.played.map((c) => c.id));
    };
    const live = save.game as unknown as GameState;
    await shows(live, null);
    await click(analyse());
    const back = () => root.querySelector<HTMLButtonElement>('[aria-label="Previous order"]')!;
    while (!back().disabled) await click(back());
    await shows(steps[0], `step 1 of ${steps.length}`);
    await click(root.querySelector('[aria-label="Next order"]'));
    await shows(steps[1], `step 2 of ${steps.length}`);
    await click(root.querySelector<HTMLElement>('[aria-label="Back to battle"]') ?? undefined);
    await shows(live, null);
  });
});
