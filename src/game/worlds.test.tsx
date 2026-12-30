// @vitest-environment jsdom
// The two worlds (world.ts): everything the player reads is in the words of the
// one chosen in Settings, while the battle itself, its log and what goes to the
// server stay in the words of Middle-earth.
import { act } from "react";
import { type Root, createRoot } from "react-dom/client";
import { aiAction } from "./engine/ai";
import { CARD_TYPES, MIDDLE_EARTH, SCENARIOS, type Side } from "./engine/data";
import { type Card, type GameState, applyAction, cardOptions as plainOptions, newGame } from "./engine/engine";
import { battleLog } from "./logRows";
import { lastMove } from "./lastMove";
import { MordauntedGame } from "./MordauntedGame";
import { RELEASES } from "./news";
import { Rules } from "./Rulebook";
import { ButtonGuide } from "./Settings";
import { toastNotes } from "./Toasts";
import { TUTORIAL } from "./tutorial";
import * as world from "./world";
import { ROMAN_FIELDS } from "./worlds/roman";

const code = import.meta.glob<string>(["./*.{ts,tsx}", "../home/*.tsx", "!./*.test.{ts,tsx}", "!./world.ts"], { eager: true, query: "?raw", import: "default" });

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

let app: Root | undefined;
let root: HTMLElement;
const show = async (what: React.ReactNode) => {
  root = document.body.appendChild(document.createElement("div"));
  app = createRoot(root);
  await act(async () => app!.render(what));
};
beforeEach(() => {
  localStorage.clear();
  world.setWorld("roman");
  foreign();
});
afterEach(async () => {
  await act(async () => {
    app?.unmount();
    world.setWorld("middleEarth");
  });
  app = undefined;
  root?.remove();
});

/** Whatever one side calls something in the words of these names: sides, cards, actions, battlefields. */
const wordsOf = (names: Pick<typeof MIDDLE_EARTH, "SIDES" | "cardDef" | "lookName">, fields: { name: string }[]) =>
  new Set([
    ...([0, 1] as Side[]).flatMap((side) => [
      names.SIDES[side].name,
      names.SIDES[side].full,
      ...(["rifles", "pathfinder", "heavy", "adjutant"] as const).map((look) => names.lookName(look, side)),
      ...CARD_TYPES.flatMap((type) => [names.cardDef(type, side).name, ...names.cardDef(type, side).actions.map((a) => a.name)]),
    ]),
    ...fields.flatMap((sc) => sc.name.split(" – ")),
  ]);
/** The words only Middle-earth has, of all it does not share with the Roman world. */
let only: RegExp | undefined;
const foreign = () => (only ??= findForeign());
const findForeign = () => {
  expect(world.theWorld()).toBe("roman");
  const here = wordsOf(world, world.SCENARIOS);
  const only = [...wordsOf(MIDDLE_EARTH, SCENARIOS)].filter((w) => !here.has(w));
  expect(only.length).toBeGreaterThan(50);
  const more = ["Ents?", "[Tt]rolls?", "[Gg]iants?", "[Oo]rcs?", "Elv(?:es|en)", "Bree", "Osgiliath", "Gondor", "Mordor", "[Ww]args?", "Shadow", "Alliance", "Spearman"];
  return new RegExp(`(?<![\\p{L}-])(?:${[...only.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")), ...more].join("|")})(?![\\p{L}-])`, "gu");
};
/** All there is to read on screen, the names for a screen reader and the tooltips too. */
const read = (el: Element) => [el.textContent, ...[...el.querySelectorAll("*")].flatMap((e) => ["aria-label", "title", "alt", "placeholder"].map((a) => e.getAttribute(a)))].filter(Boolean).join("\n");
const strangers = (text: string) => [...new Set([...text.matchAll(foreign())].map((m) => text.slice(Math.max(0, m.index - 25), m.index + 25).replace(/\s+/g, " ")))];

/** A battle played by the computer, all its positions. */
const play = (id: string, seed = 7) => {
  const all: GameState[] = [newGame(id, seed)];
  for (let n = 0; n < 400 && all[all.length - 1].phase !== "over"; n++) {
    const s = all[all.length - 1];
    all.push(applyAction(s, aiAction(s, s.phase === "bid" ? (s.bidReady[0] ? 1 : 0) : s.active)!));
  }
  return all;
};

describe("the names", () => {
  it("come from world.ts wherever the player reads them", () => {
    const named = /import (?!type)\{([^}]*)\} from "(?:\.|\.\.\/game)\/engine\/(?:data|engine)"/g;
    const found = Object.entries(code).flatMap(([file, text]) =>
      [...text.matchAll(named)].flatMap((m) => m[1].split(",").map((n) => n.trim()).filter((n) => /^(SIDES|cardDef|lookName|actName|giantRule|MIDDLE_EARTH|SCENARIOS|getScenario|goalsText|missionText|startBannersText|cardOptions)\b/.test(n)).map((n) => `${file}: ${n}`)),
    );
    expect(found).toEqual([]);
  });

  it("are there for everything in the Roman world, and no name stands for two things", () => {
    expect(Object.keys(ROMAN_FIELDS).sort()).toEqual(SCENARIOS.map((s) => s.id).sort());
    for (const side of [0, 1] as Side[]) {
      expect(world.SIDES[side].name).toMatch(/^\w+$/);
      expect(world.SIDES[side].color).toBe(MIDDLE_EARTH.SIDES[side].color);
      for (const type of CARD_TYPES) {
        const [here, there] = [world.cardDef(type, side), MIDDLE_EARTH.cardDef(type, side)];
        expect(here.name.length, here.name).toBeLessThanOrEqual(16);
        // The same card: only words differ.
        const rules = (def: typeof here) => ({ ...def, name: "", blurb: "", actions: def.actions.map((a) => ({ ...a, name: "", text: "" })) });
        expect(rules(here)).toEqual(rules(there));
        // An action keeps no neutral name where Middle-earth has one of its own.
        expect(here.actions.every((a) => a.name && a.name !== a.id)).toBe(true);
      }
    }
    const names = ([0, 1] as Side[]).flatMap((side) => CARD_TYPES.filter((t) => t !== "static").map((t) => world.cardDef(t, side).name));
    expect(names.filter((n, i) => names.indexOf(n) !== i)).toEqual([]);
    // Longer than this and it is wider than the card it is printed on.
    expect(names.filter((n) => n.replace(/ [ABCXY]$/, "").length > 13)).toEqual([]);
    const fields = world.SCENARIOS.map((s) => s.name.split(" – ")[0]);
    expect(new Set(fields).size).toBe(fields.length);
  });

  it("are asked of the engine for the orders of a card, with the same orders", () => {
    for (const s of play("entwash").filter((s) => s.phase === "play").slice(0, 60)) {
      const orders = (list: (card: Card) => ReturnType<typeof plainOptions>) => s.players[s.active].hand.flatMap(list);
      const [here, there] = [orders((c) => world.cardOptions(s, s.active, c)), orders((c) => plainOptions(s, s.active, c))];
      expect(here.map((o) => [o.key, o.enabled, o.targets])).toEqual(there.map((o) => [o.key, o.enabled, o.targets]));
      expect(strangers(here.map((o) => `${o.spec.name}\n${o.spec.text}\n${o.reason ?? ""}`).join("\n"))).toEqual([]);
    }
  });
});

describe("a battle", () => {
  it("keeps no trace of the world, and its log and messages say the same in each", () => {
    for (const { id } of SCENARIOS) {
      const played = play(id);
      const over = played[played.length - 1];
      const sc = world.getScenario(id);
      const tell = () => ({
        rows: battleLog(over.log).flatMap((r) => r.rows),
        notes: played.flatMap((s) => toastNotes(s.events, { sc, viewer: 0, again: true })),
        end: over.phase === "over" ? lastMove(over).bits : [],
      });
      const here = tell();
      world.setWorld("middleEarth");
      expect(play(id)[played.length - 1]).toEqual(over);
      const there = tell();
      world.setWorld("roman");
      const shape = ({ rows, notes, end }: typeof here) => [
        rows.map((r) => ({ ...r, who: !!r.who, what: r.what.map((b) => b.side), notes: r.notes.map((n) => n.map((b) => b.side)) })),
        notes.map(({ line: _, head: _head, ...note }) => note),
        end.map((b) => b.side),
      ];
      expect(shape(here)).toEqual(shape(there));
      expect(strangers([...here.rows.flatMap((r) => [r.who ?? "", ...r.what.map((b) => b.text), ...r.notes.flat().map((b) => b.text)]), ...here.end.map((b) => b.text)].join("\n"))).toEqual([]);
    }
  });

  it("has every sentence of its log in the words of the world on screen", () => {
    expect(world.told("Alliance Elf Archers A: Volley at Shadow Orc Warband B [3, 0] needing 7+ (0 always hits), hits.")).toBe("Revolt Frisians A: Volley at Empire Legionaries B [3, 0] needing 7+ (0 always hits), hits.");
    expect(world.told("Shadow Warg Riders A: Bite at Alliance Wizard [1] needing 9+ (0 always hits), misses.")).toBe("Empire Trackers A: Skirmish at Revolt Veleda [1] needing 9+ (0 always hits), misses.");
    expect(world.told("Shadow drives the Alliance Wizard back to the woods.")).toBe("Empire drives Revolt Veleda back to the woods.");
    expect(world.told("Shadow: Orc Warband A falls back to the reserve.")).toBe("Empire: Legionaries A falls back to the reserve.");
    world.setWorld("middleEarth");
    expect(world.told("Alliance King: Call the Banners.")).toBe("Alliance King: Call the Banners.");
  });
});

describe("on screen", () => {
  it("the rulebook, the button guide and the tutorial have no word of Middle-earth in the Roman world", async () => {
    await show(<><Rules control="normandy" battle={{ sc: world.getScenario("entwash"), round: 2, reinforcements: true }} /><ButtonGuide /></>);
    for (const field of root.querySelectorAll<HTMLDetailsElement>(".md-battlefield"))
      await act(async () => {
        field.open = true;
        field.dispatchEvent(new Event("toggle"));
      });
    expect(strangers(read(root))).toEqual([]);
    expect(strangers(TUTORIAL.map((s) => `${s.title}\n${s.text}\n${s.more ?? ""}`).join("\n"))).toEqual([]);
  });

  it("Settings changes the world of the whole game, and of a battle that goes on", async () => {
    world.setWorld("middleEarth");
    localStorage.setItem("mordaunted:tutorial-done", "1");
    localStorage.setItem("mordaunted:news-seen", RELEASES[0].id);
    await show(<MordauntedGame onExit={() => {}} />);
    const click = async (b: HTMLElement | null | undefined) => {
      expect(b).toBeTruthy();
      await act(async () => b!.click());
      await act(async () => new Promise((r) => setTimeout(r, 20)));
    };
    const button = (text: string, inside = "") => [...root.querySelectorAll<HTMLElement>(`${inside} button`)].find((b) => b.textContent!.trim().startsWith(text));
    const choose = async (name: string) => {
      await click(root.querySelector<HTMLElement>('[aria-label="Theme"]')!.querySelector<HTMLElement>(`button:nth-child(${name === "Roman" ? 2 : 1})`));
      await click(root.querySelector<HTMLElement>('.md-modal [aria-label="Close"]'));
    };
    /** What there is to read, but for the names of the choice itself. */
    const here = () => strangers(read(root));

    // In camp, on every tab.
    expect(here()).not.toEqual([]);
    await click(root.querySelector<HTMLElement>('[aria-label="Settings"]'));
    await choose("Roman");
    expect(localStorage.getItem("mordaunted:world")).toBe("roman");
    for (const tab of ["battles", "online", "skirmish"]) {
      await click(root.querySelector<HTMLElement>(`#md-camp-${tab}`));
      expect(here()).toEqual([]);
    }
    for (const choice of root.querySelectorAll<HTMLElement>("#md-camp-panel .md-seg button, .md-field-tile")) {
      await click(choice);
      expect(here()).toEqual([]);
    }

    // In a battle: its screen, Forces and a card, and the battle as it is saved.
    await click(button("Start skirmish"));
    const saved = () => JSON.parse(localStorage.getItem("mordaunted:v1")!) as { start: GameState; game: GameState };
    expect(saved().game.log[0].text).toMatch(/^(?!.*(?:Revolt|Empire))/);
    expect(here()).toEqual([]);
    await click(root.querySelector<HTMLElement>(".md-forces-btn"));
    expect(root.querySelector(".md-forces")!.textContent).toMatch(/Civilis[\s\S]*Cerialis/);
    expect(here()).toEqual([]);

    // And back again, in the middle of it.
    const before = saved().game;
    await click(root.querySelector<HTMLElement>(".md-menu-btn"));
    await click(button("Settings", ".md-menu"));
    await choose("Middle-earth");
    expect(root.querySelector(".md-forces")!.textContent).toMatch(/King[\s\S]*Dark Lord/);
    expect(read(root)).not.toMatch(/Civilis|Revolt|Empire/);
    expect(saved().game).toEqual(before);
  }, 60_000);
});
