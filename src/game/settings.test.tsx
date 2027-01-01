// @vitest-environment jsdom
// Settings: a tab for each kind, in the camp and during a battle; and what the
// camp and Settings explain stays short: one sentence of at most 25 words.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { SCENARIOS } from "./engine/data";
import { RELEASES } from "./news";

// With a server, so that the camp and Settings show what is about online play. Nothing answers.
vi.stubEnv("VITE_ONLINE_SERVER", "https://server.test");
const { MordauntedGame } = await import("./MordauntedGame");
const { ButtonGuide } = await import("./Settings");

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
  vi.stubGlobal("fetch", () => Promise.reject(new TypeError("no server")));
});
afterAll(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

let root: HTMLDivElement;
let app: Root;
const open = async () => {
  root = document.createElement("div");
  document.body.appendChild(root);
  app = createRoot(root);
  await act(async () => app.render(<MordauntedGame onExit={() => {}} />));
};
beforeEach(async () => {
  localStorage.clear();
  localStorage.setItem("mordaunted:tutorial-done", "1");
  localStorage.setItem("mordaunted:news-seen", RELEASES[0].id);
  await open();
});
afterEach(async () => {
  await act(async () => app.unmount());
  root.remove();
});

const click = async (b: HTMLElement | null | undefined) => {
  expect(b).toBeTruthy();
  await act(async () => b!.click());
  await act(async () => new Promise((r) => setTimeout(r, 20)));
};
const button = (text: string, inside = "") => [...root.querySelectorAll<HTMLElement>(`${inside} button`)].find((b) => b.textContent!.trim().startsWith(text));
const tabs = () => [...root.querySelectorAll<HTMLElement>(".md-settings [role=tab]")].map((t) => t.textContent);
const words = (text: string) => text.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;

/** Nothing follows the end of the first sentence. (The ? key ends none.) */
const oneSentence = (text: string) => !/[^\s][.!?]\s+\S/.test(text);

/** The explanations on screen that are longer than one sentence of 25 words. A battlefield's goal is a rule, not an explanation. */
const tooLong = () =>
  [...root.querySelectorAll(".md-note, .md-muted, .md-choice span, .md-tut-card p, .md-warn, .md-field-goal")]
    .map((e) => {
      const own = e.cloneNode(true) as Element;
      if (e.matches(".md-field-goal")) own.querySelector(".md-muted")!.remove();
      return own.textContent!.trim();
    })
    .filter((text, i, all) => all.indexOf(text) === i && !root.querySelector(".md-field-goal .md-muted")?.textContent?.includes(text))
    .filter((text) => words(text) > 25 || !oneSentence(text));

it("has a tab for each kind of setting, and one for the control rule during a battle", async () => {
  await click(root.querySelector<HTMLElement>('[aria-label="Settings"]'));
  expect(tabs()).toEqual(["Look", "Sound", "Online"]);
  await click(root.querySelector<HTMLElement>("#md-set-sound"));
  expect(root.querySelector("[role=tabpanel]:not(.md-set-off)#md-set-panel-sound")).not.toBeNull();
  expect(tooLong()).toEqual([]);
  await click(root.querySelector<HTMLElement>('.md-modal [aria-label="Close"]'));

  await click(button("Start skirmish"));
  await click(root.querySelector<HTMLElement>(".md-menu-btn"));
  await click(button("Settings", ".md-menu"));
  expect(tabs()).toEqual(["Look", "Sound", "Online", "Battle"]);
  for (const rule of ["North Africa", "Stalingrad", "Normandy"]) {
    await click(button(rule, ".md-settings"));
    expect(button(rule, ".md-settings")!.getAttribute("aria-pressed")).toBe("true");
    expect(tooLong()).toEqual([]);
  }
});

it("draws the tiles of the map from above, or as a woodcut where the player chooses that", async () => {
  await click(button("Start skirmish"));
  /** The hand the battlefield on screen is drawn in. */
  const drawn = () => root.querySelector(".md-hex")!.parentElement!.getAttribute("data-tiles");
  expect(drawn()).toBe("above");
  await click(root.querySelector<HTMLElement>(".md-menu-btn"));
  await click(button("Settings", ".md-menu"));
  /** A choice has a tile in its own hand before its name. */
  const choice = (name: string) => [...root.querySelectorAll<HTMLElement>('.md-settings [aria-label="Tiles"] button')].find((b) => b.textContent!.endsWith(name))!;
  expect(choice("From above").getAttribute("aria-pressed")).toBe("true");
  expect([...root.querySelectorAll(".md-settings .md-tile-sample [data-tiles]")].map((tile) => tile.getAttribute("data-tiles"))).toEqual(["above", "print"]);
  await click(choice("Woodcut"));
  expect(choice("Woodcut").getAttribute("aria-pressed")).toBe("true");
  expect(localStorage.getItem("mordaunted:tiles")).toBe("print");
  expect(drawn()).toBe("print");
  await click(choice("From above"));
  expect(drawn()).toBe("above");
});

it("keeps how a hex comes large: the whole map zooms in on it, or the hex alone comes out of the map", async () => {
  await click(root.querySelector<HTMLElement>('[aria-label="Settings"]'));
  const choice = (name: string) => button(name, '.md-settings [aria-label="Zoom on a hex"]')!;
  expect(choice("Whole map").getAttribute("aria-pressed")).toBe("true");
  expect(tooLong()).toEqual([]);
  await click(choice("Hex only"));
  expect(choice("Hex only").getAttribute("aria-pressed")).toBe("true");
  expect(JSON.parse(localStorage.getItem("mordaunted:map")!).near).toBe(false);
  await click(choice("Whole map"));
  expect(choice("Whole map").getAttribute("aria-pressed")).toBe("true");
  expect(JSON.parse(localStorage.getItem("mordaunted:map")!).near).toBe(true);
});

it("explains every choice in the camp in one short sentence", async () => {
  for (const tab of ["skirmish", "online"]) {
    await click(root.querySelector<HTMLElement>(`#md-camp-${tab}`));
    // Every choice once, for each has an explanation of its own; of the battlefields only those that add one.
    const choices = () => root.querySelectorAll<HTMLElement>("#md-camp-panel .md-seg button, #md-camp-panel .md-choices button");
    for (let i = 0; i < choices().length; i++) {
      await click(choices()[i]);
      expect(tooLong()).toEqual([]);
    }
    for (const field of [SCENARIOS.find((s) => s.status === "beta")!, SCENARIOS.find((s) => s.giants)!]) {
      await click([...root.querySelectorAll<HTMLElement>(".md-field-tile")].find((tile) => tile.querySelector("b")!.textContent === field.name));
      expect(tooLong()).toEqual([]);
    }
  }
  // Every choice of both tabs, with every battlefield drawn for each tab: more than the usual time.
}, 20_000);

it("says what each button does in one sentence, and the whole guide in at most 250 words", async () => {
  await act(async () => app.render(<ButtonGuide />));
  const rows = [...root.querySelectorAll(".md-guide li > span:last-child")].map((row) => ({ name: row.querySelector("b")!.textContent!, text: row.textContent! }));
  expect(rows.length).toBeGreaterThan(15);
  expect(rows.filter(({ name, text }) => !oneSentence(text.slice(name.length))).map((r) => r.name)).toEqual([]);
  expect(words(rows.map((r) => r.text).join(" "))).toBeLessThanOrEqual(250);
});

it("makes a backup of the online battles in the camp", async () => {
  await click(root.querySelector<HTMLElement>("#md-camp-battles"));
  expect(button("Back up your battles")).toBeUndefined();
  await act(async () => app.unmount());
  root.remove();
  const battle = { id: "AbCdEf123456", token: "token-token-token", side: 0, scenarioId: "bree", clock: "async", status: "playing", createdAt: 1, seenAt: 1 };
  localStorage.setItem("mordaunted:online", JSON.stringify([battle]));
  await open();
  await click(button("Back up your battles"));
  expect(root.querySelector<HTMLInputElement>('[aria-label="Backup link"]')!.value).toContain(`${battle.id}.${battle.token}`);
});
