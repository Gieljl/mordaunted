// @vitest-environment jsdom
// The camp: where every battle starts and the one way back out of a battle.
import { createRoot, type Root } from "react-dom/client";
import { act } from "react";
import { MordauntedGame } from "./MordauntedGame";
import { RELEASES } from "./news";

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
const buttons = () => [...root.querySelectorAll("button")];
const button = (text: string | RegExp) => buttons().find((b) => (typeof text === "string" ? b.textContent?.trim() === text : text.test(b.textContent ?? "")));
const selectedTab = () => root.querySelector('[role=tab][aria-selected="true"]')?.textContent?.trim();
const click = async (b: HTMLElement | undefined) => {
  expect(b).toBeDefined();
  await act(async () => b!.click());
  await act(async () => new Promise((r) => setTimeout(r, 30)));
};

/** The game opened anew, with what this device has kept. */
const reopen = async () => {
  await act(async () => app.unmount());
  app = createRoot(root);
  await act(async () => app.render(<MordauntedGame onExit={() => {}} />));
};
const picked = (group: string) => root.querySelector(`[aria-label="${group}"] [aria-pressed="true"]`)?.textContent;
const field = () => root.querySelector('.md-field-tile[aria-checked="true"] b')?.textContent;
const startLine = () => root.querySelector(".md-start-line")?.textContent;

beforeEach(async () => {
  localStorage.clear();
  localStorage.setItem("mordaunted:tutorial-done", "1");
  localStorage.setItem("mordaunted:news-seen", RELEASES[0].id);
  root = document.createElement("div");
  document.body.appendChild(root);
  app = createRoot(root);
  await act(async () => app.render(<MordauntedGame onExit={() => {}} />));
});
afterEach(async () => {
  await act(async () => app.unmount());
  root.remove();
});

describe("the camp", () => {
  it("opens on a new skirmish when no battle is in progress, with every battlefield to pick", async () => {
    expect(root.querySelector("h1")?.textContent).toContain("Camp");
    expect(selectedTab()).toBe("Skirmish");
    expect(button("Start skirmish")).toBeDefined();
    const tiles = root.querySelectorAll(".md-field-tile");
    expect(tiles.length).toBeGreaterThan(1);
    await click(tiles[1] as HTMLElement);
    expect(tiles[1].getAttribute("aria-checked")).toBe("true");
    expect(tiles[0].getAttribute("aria-checked")).toBe("false");
  });

  it("opens the rulebook at the giants from the choice for them", async () => {
    const at: string[] = [];
    const scroll = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = function () {
      at.push(this.id);
    };
    expect(button(/Rules for giants/)).toBeUndefined();
    await click(root.querySelector<HTMLElement>('[aria-label="Reinforcements"] button:last-child') ?? undefined);
    await click(button(/Rules for giants/));
    Element.prototype.scrollIntoView = scroll;
    expect(document.getElementById("rb-giants")).not.toBeNull();
    expect(at).toContain("rb-giants");
  });

  it("says beside the start button which battle starts", async () => {
    expect(startLine()).toBe("The Battle for Bree · Alliance · Veteran");
    await click([...root.querySelectorAll<HTMLElement>(".md-field-tile")].find((t) => /Weathertop/.test(t.textContent!)));
    await click(button("Shadow"));
    await click(button("Recruit"));
    expect(startLine()).toBe("Amon Sûl · Shadow · Recruit");
    await click(button("Pass and play"));
    expect(startLine()).toBe("Amon Sûl · Pass and play");
    expect(root.querySelector('[aria-label="Your army"]')).toBeNull();
  });

  it("remembers what the last battle was started with, so that the next one is one tap", async () => {
    await click([...root.querySelectorAll<HTMLElement>(".md-field-tile")].find((t) => /Osgiliath/.test(t.textContent!)));
    await click(button("Random"));
    await click(button("Commander"));
    await click(button("Start skirmish"));
    localStorage.removeItem("mordaunted:v1");
    await reopen();
    expect([field(), picked("Your army"), picked("Opponent"), picked("Difficulty")]).toEqual(["Osgiliath", "Random", "Computer", "Commander"]);
    await click(button("Pass and play"));
    await click(button("Start skirmish"));
    localStorage.removeItem("mordaunted:v1");
    await reopen();
    expect([field(), picked("Opponent")]).toEqual(["Osgiliath", "Pass and play"]);
  });

  it("opens with the defaults when what it remembers is of no use", async () => {
    for (const kept of ["{", "null", "[]", '{"scenario":"gone","opponent":"gone","clock":"gone","side":7,"open":"yes"}']) {
      localStorage.setItem("mordaunted:camp", kept);
      await reopen();
      expect(startLine()).toBe("The Battle for Bree · Alliance · Veteran");
    }
  });

  it("shows a tent and the way to a new skirmish while there are no battles", async () => {
    await click(button("Battles"));
    expect(root.querySelector(".md-start")).toBeNull();
    const panel = root.querySelector(".md-tab-panel")!;
    expect(panel.querySelector(".md-stamp")).not.toBeNull();
    expect([...panel.querySelectorAll("button")].map((b) => b.textContent)).toEqual(["New skirmish"]);
    await click(button("New skirmish"));
    expect(selectedTab()).toBe("Skirmish");
  });

  it("has one main button: the tutorial for a new player, else the start of a battle", async () => {
    const main = () => [...root.querySelectorAll(".md-camp .md-primary")].map((b) => b.textContent);
    expect(main()).toEqual(["Start skirmish"]);
    localStorage.removeItem("mordaunted:tutorial-done");
    await reopen();
    expect(main()).toEqual(["Start the tutorial"]);
    expect(button("Start skirmish")).toBeDefined();
  });

  it("leads back from a battle to its Battles tab, where the battle goes on", async () => {
    await click(button("Start skirmish"));
    expect(root.querySelector(".md-menu-btn")).not.toBeNull();
    await click(root.querySelector<HTMLElement>(".md-menu-btn")!);
    expect(button(/homepage/i)).toBeUndefined();
    await click(button(/Back to camp/));
    expect(selectedTab()).toBe("Battles");
    await click(button("Skirmish"));
    expect(root.querySelector(".md-start")?.textContent).toContain("This replaces your skirmish in progress.");
    await click(button("Battles"));
    await click(root.querySelector<HTMLElement>("[data-battle=skirmish]")!);
    expect(root.querySelector(".md-menu-btn")).not.toBeNull();
  });

  it("has no bare text links: every way on is a button", async () => {
    expect(root.querySelectorAll(".md-setup a").length).toBe(0);
    await click(root.querySelector<HTMLElement>('[aria-label="Menu"]')!);
    expect(button("Homepage")).toBeDefined();
  });

  it("opens the menu as a popup like the others, which a tap beside it closes", async () => {
    await click(root.querySelector<HTMLElement>('[aria-label="Menu"]')!);
    expect(root.querySelector('.md-backdrop > [role="dialog"][aria-label="Menu"] .md-menu')).not.toBeNull();
    await click(root.querySelector<HTMLElement>(".md-backdrop")!);
    expect(root.querySelector(".md-menu")).toBeNull();
  });

  it("has What's new, About and the Home Screen guide in its menu, not in the settings", async () => {
    for (const [item, title] of [
      ["What's new", "What's new"],
      ["About Mordaunted", "About Mordaunted"],
      ["Add to Home Screen", "Add to Home Screen"],
    ]) {
      await click(root.querySelector<HTMLElement>('[aria-label="Menu"]')!);
      await click(button(item));
      expect(root.querySelector(".md-modal h2")?.textContent).toBe(title);
      await click(root.querySelector<HTMLElement>('.md-modal [aria-label="Close"]')!);
    }
    await click(root.querySelector<HTMLElement>('[aria-label="Settings"]')!);
    expect(button(/what's new|About Mordaunted/i)).toBeUndefined();
  });

  it("offers the Home Screen on a phone until it is closed", async () => {
    const agent = vi.spyOn(navigator, "userAgent", "get").mockReturnValue("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)");
    await reopen();
    await click(root.querySelector<HTMLElement>('.md-install [aria-label="Close"]')!);
    expect(root.querySelector(".md-install")).toBeNull();
    await reopen();
    expect(root.querySelector(".md-install")).toBeNull();
    agent.mockRestore();
  });
});
