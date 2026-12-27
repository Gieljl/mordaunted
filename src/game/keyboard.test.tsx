// @vitest-environment jsdom
// The keyboard: a whole turn without a mouse or a finger, and where the focus is meanwhile (dialogFocus.ts,
// turnFocus.ts); and what the on-screen keyboard of a phone leaves in view. In a real browser: trial/browser.test.ts.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import battles from "./fixtures/battles-before-siege-engines.json";
import { MordauntedGame } from "./MordauntedGame";
import { hexBeyond } from "./MapKeys";
import { getScenario } from "./engine/data";
import { GameState, newGame, unitOf } from "./engine/engine";
import { sightAbove } from "./keyboard";
import { RELEASES } from "./news";

describe("the strip above the on-screen keyboard", () => {
  it("is what the keyboard leaves of the page", () => {
    expect(sightAbove(628, { height: 293, offsetTop: 0, scale: 1 })).toEqual({ top: 0, height: 293 });
    expect(sightAbove(628, { height: 293, offsetTop: 80, scale: 1 })).toEqual({ top: 80, height: 293 });
  });

  it("is nothing without a keyboard: a full page, a browser bar, or a page zoomed in", () => {
    expect(sightAbove(628, { height: 628, offsetTop: 0, scale: 1 })).toBeNull();
    expect(sightAbove(712, { height: 628, offsetTop: 0, scale: 1 })).toBeNull();
    expect(sightAbove(628, { height: 314, offsetTop: 100, scale: 2 })).toBeNull();
  });
});

describe("a turn with only the keyboard", () => {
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
  const saved = (): GameState => JSON.parse(localStorage.getItem("mordaunted:v1")!).game;
  /** What has the focus, by its label or its text. */
  const focused = () => {
    const at = document.activeElement!;
    return at === document.body ? "nothing" : (at.getAttribute("aria-label") ?? at.textContent!.trim());
  };
  const stops = () => [...document.querySelectorAll<HTMLElement>("button, input, [tabindex]")].filter((e) => e.tabIndex >= 0 && !e.matches(":disabled") && !e.closest('[aria-hidden="true"]'));

  /** A key, with what a browser does by itself: Tab goes on, Enter presses the button. */
  const press = async (key: string, shiftKey = false) => {
    await act(async () => {
      const at = document.activeElement as HTMLElement;
      if (!at.dispatchEvent(new KeyboardEvent("keydown", { key, shiftKey, bubbles: true, cancelable: true }))) return;
      if (key === "Tab") {
        // On from where the focus is, also when that is no stop itself (a popup).
        const [from, to] = [Node.DOCUMENT_POSITION_PRECEDING, Node.DOCUMENT_POSITION_FOLLOWING];
        const on = stops().filter((e) => e !== at && (at === document.body || at.compareDocumentPosition(e) & (shiftKey ? from : to)));
        (shiftKey ? on.pop() : on[0])?.focus();
      }
      if (key === "Enter" && at.matches("button")) at.click();
    });
    await act(async () => new Promise((r) => setTimeout(r, 60)));
  };
  /** Tab, until this has the focus. */
  const tabTo = async (what: RegExp) => {
    for (let i = 0; i < 60; i++) {
      if (what.test(focused())) return;
      await press("Tab");
    }
    throw new Error(`Tab never comes to ${what}`);
  };

  // The Shadow has bid a Dread: whatever the Alliance bids, it goes first.
  const game = newGame("crossroads", 31);
  game.players[0].hand = [{ id: 7800, type: "pathA" }, { id: 7801, type: "adjutantA" }, { id: 7802, type: "riflesA" }];
  game.players[1].hand = [{ id: 7803, type: "static" }, { id: 7804, type: "riflesA" }];
  game.bids = [null, { id: 7805, type: "static" }];
  game.bidReady = [false, true];

  beforeEach(async () => {
    localStorage.clear();
    localStorage.setItem("mordaunted:v1", JSON.stringify({ ...battles.amonsul, start: game, actions: [], game }));
    localStorage.setItem("mordaunted:tutorial-done", "1");
    localStorage.setItem("mordaunted:news-seen", RELEASES[0].id);
    root = document.createElement("div");
    document.body.appendChild(root);
    app = createRoot(root);
    await act(async () => app.render(<MordauntedGame onExit={() => {}} />));
    await tabTo(/Continue/);
    await press("Enter");
  });
  afterEach(async () => {
    await act(async () => app.unmount());
    root.remove();
  });

  it("bids, chooses a card, an action and a hex, and confirms", async () => {
    expect(game.phase).toBe("bid");
    await tabTo(/^Herald A, initiative/);
    await press("Enter");
    // Into the open card, to the one thing to do with it; then back to the hand.
    expect(focused()).toBe("Bid");
    await press("Enter");
    expect(saved()).toMatchObject({ phase: "play", active: 0 });
    expect(document.activeElement!.closest(".md-hand")).not.toBeNull();

    await tabTo(/^Rangers A, initiative/);
    await press("Enter");
    expect(focused()).toMatch(/^Range Ahead/);
    await press("Enter");
    // The hexes it can go to: the arrow keys go from one to the next, and the map shows which.
    const hexes = [...root.querySelectorAll<HTMLElement>("[data-pick]")];
    expect(hexes.length).toBeGreaterThan(2);
    expect(document.activeElement).toBe(hexes[0]);
    expect(focused()).toMatch(/, (north|south|east|west)/);
    await press("ArrowRight");
    expect(document.activeElement).toBe(hexes[1]);
    await press("End");
    await press("ArrowRight");
    expect(document.activeElement).toBe(hexes[0]);
    await press("Tab");
    const to = Number((document.activeElement as HTMLElement).dataset.pick);
    await press("Enter");
    expect(document.activeElement!.getAttribute("aria-pressed")).toBe("true");
    await tabTo(/^Confirm$/);
    await press("Enter");
    expect(unitOf(saved(), 0, "pathA").hex).toBe(to);
    // On to the next card.
    expect(document.activeElement!.closest(".md-hand")).not.toBeNull();
  });

  it("goes faster with 1 to 9, and Enter on what is chosen", async () => {
    await press("2");
    await press("Enter");
    expect(saved().phase).toBe("play");
    await press("1");
    expect(focused()).toMatch(/^Range Ahead/);
    await press("Enter");
    const to = Number((document.activeElement as HTMLElement).dataset.pick);
    await press("Enter");
    await press("Enter");
    expect(unitOf(saved(), 0, "pathA").hex).toBe(to);
  });

  it("goes back a step with Esc, to what was chosen before", async () => {
    await press("2");
    await press("Enter");
    await press("1");
    await press("Enter");
    await press("Escape");
    expect(focused()).toMatch(/^Range Ahead/);
    await press("Escape");
    expect(focused()).toMatch(/^Rangers A, initiative/);
  });

  it("stays in a popup until that closes, and goes back to its button", async () => {
    await tabTo(/^Menu/);
    const button = document.activeElement;
    await press("Enter");
    const popup = root.querySelector(".md-modal")!;
    expect(popup.getAttribute("aria-modal")).toBe("true");
    expect(document.activeElement).toBe(popup);
    for (const back of [false, true])
      for (let i = 0; i < 15; i++) {
        await press("Tab", back);
        expect(popup.contains(document.activeElement)).toBe(true);
      }
    // One popup in the place of the other: still back to the button of the first.
    await tabTo(/^Settings/);
    await press("Enter");
    expect(root.querySelector(".md-modal")!.contains(document.activeElement)).toBe(true);
    await press("Escape");
    while (root.querySelector(".md-modal")) await press("Escape");
    expect(document.activeElement).toBe(button);
  });

  it("looks at the map with the arrow keys", async () => {
    await tabTo(/^Battlefield/);
    await press("ArrowRight");
    const words = () => root.querySelector(".md-map-keys [aria-live]")!.textContent;
    const first = words();
    expect(first).toMatch(/\w/);
    await press("ArrowUp");
    await press("ArrowDown");
    expect(words()).toBe(first);
    expect(root.querySelector(".md-inspect")).not.toBeNull();
  });
});

describe("the hex an arrow key goes to", () => {
  it("is reached for every hex of every row, and the way back leads back", () => {
    const sc = getScenario("minastirith");
    const all = sc.terrain.flatMap((terrain, hex) => (terrain ? [hex] : []));
    const seen = new Set([all[0]]);
    for (const hex of seen)
      for (const key of ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"]) {
        const to = hexBeyond(sc, hex, key, 0);
        if (to !== null) seen.add(to);
      }
    expect([...seen].sort((a, b) => a - b)).toEqual(all);
    for (const hex of all) {
      const right = hexBeyond(sc, hex, "ArrowRight", 0);
      if (right !== null) expect(hexBeyond(sc, right, "ArrowLeft", 0)).toBe(hex);
    }
  });
});
