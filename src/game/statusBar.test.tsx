// @vitest-environment jsdom
// The bar under the score: whose turn it is, what to do now, the time left and the round.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import battles from "./fixtures/battles-before-reinforcements.json";
import { MordauntedGame } from "./MordauntedGame";
import { RELEASES } from "./news";
import { type Status, StatusBar } from "./StatusBar";

let root: HTMLDivElement;
let app: Root;
beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  window.matchMedia ??= ((query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
  window.scrollTo = () => {};
  Element.prototype.scrollIntoView ??= () => {};
  localStorage.clear();
  root = document.createElement("div");
  document.body.appendChild(root);
  app = createRoot(root);
});
afterEach(async () => {
  await act(async () => app.unmount());
  root.remove();
});
const bar = () => root.querySelector('.sb[data-tut="prompt"]')!;
const title = () => bar().querySelector("b")!.textContent;
const detail = () => bar().querySelector(".sb-line > span")!.textContent;

test("in the battle it says what to do, step by step", async () => {
  const click = async (el: Element | null | undefined) => {
    expect(el).toBeTruthy();
    await act(async () => el!.dispatchEvent(new MouseEvent("click", { bubbles: true })));
    await act(async () => new Promise((r) => setTimeout(r, 60)));
  };
  localStorage.setItem("mordaunted:v1", JSON.stringify(battles.osgiliath));
  localStorage.setItem("mordaunted:tutorial-done", "1");
  localStorage.setItem("mordaunted:news-seen", RELEASES[0].id);
  await act(async () => app.render(<MordauntedGame onExit={() => {}} />));
  await click([...root.querySelectorAll("button")].find((b) => /Continue|Resume/.test(b.textContent ?? "")));
  expect([title(), detail()]).toEqual(["Your orders", "Play a card"]);
  expect(bar().querySelector(".md-step-round")!.textContent).toContain(`Round ${battles.osgiliath.game.round}`);
  // A card opened, one of its actions chosen: the bar takes the name of that action.
  await click(root.querySelector('.md-hand [data-card="riflesA"], .md-hand [data-card]:not([data-card="static"])'));
  expect([title(), detail()]).toEqual(["Your orders", "Choose an action"]);
  const action = root.querySelector('.md-opt[data-act="move"], .md-opt[data-act]')!;
  await click(action);
  expect(title()).toBe(action.querySelector(".md-opt-name > span:not(.md-stamp)")!.textContent);
  expect(detail()).toMatch(/^(Tap|Confirm)/);
});

describe("online", () => {
  const base: Status = { turn: 1, mine: false, icon: "wait", title: "Thoran's orders", detail: "2 cards to go", time: { text: "21 h", short: false }, lost: false, round: 4, foe: { name: "Thoran", online: true } };
  const show = (s: Partial<Status>) => act(async () => app.render(<StatusBar status={{ ...base, ...s }} />));

  test("the time that is left, and whether the opponent is there", async () => {
    await show({});
    expect(bar().querySelector("[role=timer]")!.textContent).toBe("21 h left");
    expect(bar().querySelector(".sb-short")).toBeNull();
    expect(bar().querySelector("[aria-label=Online]")).toBeTruthy();
    await show({ time: { text: "0:42", short: true }, foe: { name: "Thoran", online: false } });
    expect(bar().querySelector(".sb-short")!.textContent).toBe("0:42 left");
    expect(bar().querySelector("[aria-label=Offline]")).toBeTruthy();
    await show({ time: null, foe: { name: "Thoran", online: null } });
    expect(bar().querySelector("[role=timer]")).toBeNull();
    expect(bar().querySelector(".sb-foe")!.textContent).toBe("Thoran");
    expect(bar().querySelector(".sb-dot")).toBeNull();
  });
  test("the last round is told in words, until the battle is over", async () => {
    const round = () => bar().querySelector(".md-step-round")!.textContent;
    await show({ cap: 7 });
    expect(round()).toBe("Round 4 of 7");
    await show({ round: 7, cap: 7 });
    expect(round()).toBe("Last round");
    await show({ round: 7, cap: 7, turn: null });
    expect(round()).toBe("Round 7 of 7");
  });
});
