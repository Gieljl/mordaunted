// @vitest-environment jsdom
// The bar under the score: what each side is doing, what to do now and the time left; and the round between the scores.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import battles from "./fixtures/battles-before-reinforcements.json";
import { MordauntedGame } from "./MordauntedGame";
import { RELEASES } from "./news";
import { RoundMark, type SideStatus, StatusBar } from "./StatusBar";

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
/** The name and the words of each half that is on screen. */
const halves = () => [...bar().querySelectorAll(".sb-half")].map((h) => [h.querySelector("b")!.textContent, h.querySelector(".sb-what")!.textContent, h.classList.contains("sb-active")]);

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
  expect(halves()).toEqual([["You", "Play a card", true], ["Shadow", "Done", false]]);
  expect(root.querySelector(".md-step-round")!.textContent).toContain(`Round ${battles.osgiliath.game.round}`);
  // A card opened, one of its actions chosen: the next thing to do.
  await click(root.querySelector('.md-hand [data-card="riflesA"], .md-hand [data-card]:not([data-card="static"])'));
  expect(halves()[0]).toEqual(["You", "Pick an action", true]);
  await click(root.querySelector('.md-opt[data-act="move"], .md-opt[data-act]'));
  expect(halves()[0][1]).toMatch(/^(Tap|Confirm)/);
});

const show = (el: React.ReactNode) => act(async () => app.render(el));

test("online: the time that is left, and whether the opponent is there", async () => {
  const you: SideStatus = { name: "You", online: null, active: false, icon: "done", text: "Bid is in", time: null };
  const foe: SideStatus = { name: "Thoran", online: true, active: true, icon: "bid", text: "Choosing a bid", time: { text: "21 h", short: false } };
  const sides = (more: Partial<SideStatus>) => show(<StatusBar status={{ kind: "sides", viewer: 0, sides: [you, { ...foe, ...more }] }}><button>Undo</button></StatusBar>);
  await sides({});
  expect(halves()).toEqual([["You", "Bid is in", false], ["Thoran", "Choosing a bid", true]]);
  expect(bar().querySelector("[role=timer]")!.getAttribute("aria-label")).toBe("21 h left");
  expect(bar().querySelector(".sb-short")).toBeNull();
  expect(bar().querySelector("[aria-label=Online]")).toBeTruthy();
  // The buttons stand with the player's own side.
  expect(bar().querySelector("button")!.closest(".sb-half")).toBe(bar().querySelector(".sb-half"));
  await sides({ online: false, time: { text: "0:42", short: true } });
  expect(bar().querySelector(".sb-short")!.textContent).toBe("0:42");
  expect(bar().querySelector("[aria-label=Offline]")).toBeTruthy();
  await sides({ online: null, time: null });
  expect(bar().querySelector("[role=timer], .sb-dot")).toBeNull();
});

test("the last round is told in words, until the battle is over", async () => {
  const round = async (n: number, cap?: number, over = false) => {
    await show(<RoundMark round={n} cap={cap} over={over} />);
    return root.textContent;
  };
  expect(await round(4)).toBe("Round 4");
  expect(await round(4, 7)).toBe("Round 4/7");
  expect(await round(7, 7)).toBe("Last round 7");
  expect(await round(7, 7, true)).toBe("Round 7/7");
});
