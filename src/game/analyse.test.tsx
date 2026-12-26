// Analyse, in the whole game: before the first bids are revealed there is
// nothing to look back on, and a tap on the button says so.
import { createRoot, type Root } from "react-dom/client";
import { act } from "react";
import battles from "./fixtures/battles-before-siege-engines.json";
import { MordauntedGame } from "./MordauntedGame";
import { RELEASES } from "./news";
import { setFresh } from "../voorstel/look";
import { applyAction, newGame, type Action, type GameState } from "./engine/engine";

beforeAll(() => {
  // Analyse as it is today; the log and Analyse in one: story.test.tsx.
  setFresh(false);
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
const analyse = () => root.querySelector<HTMLButtonElement>('.md-tools button[aria-label^="Analyse"]');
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
  await click([...root.querySelectorAll("button")].find((b) => /Continue|Resume/.test(b.textContent ?? "")));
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
    expect(root.querySelector(".md-replay")).toBeNull();
    // Giving the bid reveals both: the note goes, and Analyse opens.
    await click(root.querySelector(".md-hand [data-card]"));
    await click(root.querySelector('[data-tut="bid"]'));
    await act(async () => new Promise((r) => setTimeout(r, 1500)));
    expect(note()).toBeNull();
    await click(root.querySelector(".md-tools button[aria-pressed]"));
    expect(note()).toBeNull();
    expect(root.querySelector(".md-replay")).not.toBeNull();
  });

  it("opens the earlier positions of a battle under way, without the note", async () => {
    await open(battles.walledtown);
    await click(analyse());
    expect(note()).toBeNull();
    expect(root.querySelector(".md-replay")).not.toBeNull();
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
    const shows = (state: GameState) => {
      const me = state.players[0];
      expect(root.querySelector(".md-forces")!.textContent).toContain(`deck ${me.deck.length} · discard ${me.discard.length} · played ${me.played.length}`);
      expect(root.querySelector('[data-pile="deck"] b')!.textContent).toBe(String(me.deck.length));
      expect(root.querySelector('[data-pile="discard"] b')!.textContent).toBe(String(me.discard.length));
      expect([...root.querySelectorAll<HTMLElement>(".md-hand .md-card[aria-pressed]")].map((c) => c.dataset.card)).toEqual(me.hand.map((c) => c.type));
    };
    const live = save.game as unknown as GameState;
    shows(live);
    expect(root.querySelector(".md-forces-when")).toBeNull();
    await click(analyse());
    await click(root.querySelector('[aria-label="First step"]'));
    shows(steps[0]);
    expect(root.querySelector(".md-forces-when")!.textContent).toContain(`step 1 of ${steps.length}`);
    await click(root.querySelector('[aria-label="Next step"]'));
    shows(steps[1]);
    await click(root.querySelector('.md-replay .md-primary'));
    shows(live);
    expect(root.querySelector(".md-forces-when")).toBeNull();
  });
});
