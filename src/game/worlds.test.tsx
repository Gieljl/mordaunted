// @vitest-environment jsdom
// The worlds (world.ts): everything the player reads is in the words of the
// one chosen in Settings, while the battle itself, its log and what goes to the
// server stay in the words of Middle-earth.
import { act } from "react";
import { type Root, createRoot } from "react-dom/client";
import { aiAction } from "./engine/ai";
import { CARD_TYPES, MIDDLE_EARTH, SCENARIOS, type Side, UNIT_IDS, kindOf, namesFrom } from "./engine/data";
import { type Card, type GameState, applyAction, cardOptions as plainOptions, newGame } from "./engine/engine";
import { battleLog } from "./logRows";
import { lastMove } from "./lastMove";
import { MordauntedGame } from "./MordauntedGame";
import { RELEASES } from "./news";
import { Rules } from "./Rulebook";
import { ButtonGuide } from "./Settings";
import { SFX, type Sfx } from "./sounds";
import { toastNotes } from "./Toasts";
import { CHAPTERS, TUTORIAL } from "./tutorial";
import { attackCues, moveSound } from "./voices";
import * as world from "./world";
import { ROMAN, ROMAN_FIELDS } from "./worlds/roman";
import { WW2, WW2_FIELDS } from "./worlds/ww2";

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
  world.setWorld("middleEarth");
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
/** The worlds besides Middle-earth: `mine` is a name only that world has, `forces` what stands in its Forces. */
const OTHERS = [
  { of: "roman", choice: "Roman", names: namesFrom(ROMAN), fields: ROMAN_FIELDS, mine: /Civilis|Revolt|Empire/, forces: /Civilis[\s\S]*Cerialis/ },
  { of: "ww2", choice: "1944", names: namesFrom(WW2), fields: WW2_FIELDS, mine: /Machine Gunners|\bAxis\b/, forces: /Platoon Sergeant[\s\S]*Machine Gunners/ },
] as const;
type Other = (typeof OTHERS)[number];
/** What the rules speak of in Middle-earth, and 1944 calls otherwise (TERMS in worlds/ww2.ts). Not "camp": that is a screen too. */
const OLD_WORDS = ["[Hh]ex(?:es)?", "[Cc]ompan(?:y|ies)", "[Bb]anners?", "[Rr]eserves?", "[Ii]nfantry", "[Tt]okens?", "[Aa]rmour", "[Pp]aths?", "[Hh]ero(?:es)?", "[Ss]iege", "[Ee]ngines?", "[Aa]rchers", "Lieutenant", "[Rr]egroups?", "[Rr]einforce[sd]?", "[Ff]alls? [Bb]ack", "[Tt]ak(?:es|ing) cover", "[Ii]n cover", "[Ff]ell(?:ed|s)?", "[Ss]words?", "[Kk]nights?", "[Ll]ords?"];
const strange = new Map<string, RegExp>();
/** The words only Middle-earth has, of all it does not share with that other world. */
const foreignTo = ({ of, names, fields }: Other) => {
  if (!strange.has(of)) {
    const here = wordsOf(names, Object.values(fields));
    const only = [...wordsOf(MIDDLE_EARTH, SCENARIOS)].filter((w) => !here.has(w));
    expect(only.length).toBeGreaterThan(50);
    const more = ["Ents?", "[Tt]rolls?", "[Gg]iants?", "[Oo]rcs?", "Elv(?:es|en)", "Bree", "Osgiliath", "Gondor", "Mordor", "[Ww]args?", "Shadow", "Alliance", "Spearman", ...(of === "ww2" ? OLD_WORDS : [])];
    strange.set(of, new RegExp(`(?<![\\p{L}-])(?:${[...only.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")), ...more].join("|")})(?![\\p{L}-])`, "gu"));
  }
  return strange.get(of)!;
};
/** All there is to read on screen, the names for a screen reader and the tooltips too. */
const read = (el: Element) => [el.textContent, ...[...el.querySelectorAll("*")].flatMap((e) => ["aria-label", "title", "alt", "placeholder"].map((a) => e.getAttribute(a)))].filter(Boolean).join("\n");
const strangers = (text: string, other: Other) => [...new Set([...text.matchAll(foreignTo(other))].map((m) => text.slice(Math.max(0, m.index - 25), m.index + 25).replace(/\s+/g, " ")))];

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

  it.each(OTHERS)("are there for everything in the world $of, and no name stands for two things", ({ of, fields: named }) => {
    world.setWorld(of);
    expect(Object.keys(named).sort()).toEqual(SCENARIOS.map((s) => s.id).sort());
    for (const side of [0, 1] as Side[]) {
      expect(world.SIDES[side].name).toMatch(/^\w+$/);
      expect(world.SIDES[side].color).toBe(MIDDLE_EARTH.SIDES[side].color);
      for (const type of CARD_TYPES) {
        const [here, there] = [world.cardDef(type, side), MIDDLE_EARTH.cardDef(type, side)];
        // The same card: only words differ.
        const rules = (def: typeof here) => ({ ...def, name: "", blurb: "", actions: def.actions.map((a) => ({ ...a, name: "", text: "" })) });
        expect(rules(here)).toEqual(rules(there));
        // An action keeps no neutral name where Middle-earth has one of its own.
        expect(here.actions.every((a) => a.name && a.name !== a.id)).toBe(true);
      }
    }
    const names = ([0, 1] as Side[]).map((side) => CARD_TYPES.filter((t) => t !== "static").map((t) => world.cardDef(t, side).name));
    // In 1944 both sides have Riflemen: only within an army a name says which unit it is.
    for (const list of world.ownWords() ? names : [names.flat()]) expect(list.filter((n, i) => list.indexOf(n) !== i)).toEqual([]);
    // Longer than this and it is wider than the card it is printed on; 1944 has names that everyone knows, in smaller letters (nameFit).
    expect(names.flat().filter((n) => n.replace(/ [ABCXY]$/, "").length > (world.ownWords() ? 16 : 13))).toEqual([]);
    const fields = world.SCENARIOS.map((s) => s.name.split(" – ")[0]);
    expect(new Set(fields).size).toBe(fields.length);
  });

  it.each(OTHERS)("are asked of the engine for the orders of a card, with the same orders ($of)", (other) => {
    world.setWorld(other.of);
    for (const s of play("entwash").filter((s) => s.phase === "play").slice(0, 60)) {
      const orders = (list: (card: Card) => ReturnType<typeof plainOptions>) => s.players[s.active].hand.flatMap(list);
      const [here, there] = [orders((c) => world.cardOptions(s, s.active, c)), orders((c) => plainOptions(s, s.active, c))];
      expect(here.map((o) => [o.key, o.enabled, o.targets])).toEqual(there.map((o) => [o.key, o.enabled, o.targets]));
      expect(strangers(here.map((o) => `${o.spec.name}\n${o.spec.text}\n${o.reason ?? ""}`).join("\n"), other)).toEqual([]);
    }
  });
});

describe("a battle", () => {
  it.each(OTHERS)("keeps no trace of the world, and its log and messages say the same in each ($of)", (other) => {
    for (const { id } of SCENARIOS) {
      world.setWorld(other.of);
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
      const shape = ({ rows, notes, end }: typeof here) => [
        rows.map((r) => ({ ...r, who: !!r.who, what: r.what.map((b) => b.side), notes: r.notes.map((n) => n.map((b) => b.side)) })),
        notes.map(({ line: _, head: _head, ...note }) => note),
        end.map((b) => b.side),
      ];
      expect(shape(here)).toEqual(shape(there));
      expect(strangers([...here.rows.flatMap((r) => [r.who ?? "", ...r.what.map((b) => b.text), ...r.notes.flat().map((b) => b.text)]), ...here.end.map((b) => b.text)].join("\n"), other)).toEqual([]);
    }
  });

  it("has every sentence of its log in the words of the world on screen", () => {
    world.setWorld("roman");
    expect(world.told("Alliance Elf Archers A: Volley at Shadow Orc Warband B [3, 0] needing 7+ (0 always hits), hits.")).toBe("Revolt Frisians A: Volley at Empire Legionaries B [3, 0] needing 7+ (0 always hits), hits.");
    expect(world.told("Shadow Warg Riders A: Bite at Alliance Wizard [1] needing 9+ (0 always hits), misses.")).toBe("Empire Trackers A: Skirmish at Revolt Veleda [1] needing 9+ (0 always hits), misses.");
    expect(world.told("Shadow drives the Alliance Wizard back to the woods.")).toBe("Empire drives Revolt Veleda back to the woods.");
    expect(world.told("Shadow: Orc Warband A falls back to the reserve.")).toBe("Empire: Legionaries A falls back to the reserve.");
    world.setWorld("ww2");
    expect(world.told("Shadow Warg Riders A: Bite at Alliance Wizard [1] needing 9+ (0 always hits), misses.")).toBe("Axis Scouts A: Attack at US Sniper [1] needing 9+ (0 always hits), misses.");
    world.setWorld("middleEarth");
    expect(world.told("Alliance King: Call the Banners.")).toBe("Alliance King: Call the Banners.");
  });
});

describe("on screen", () => {
  it.each(OTHERS)("the rulebook, the button guide and the tutorial have no word of Middle-earth in the world $of", async (other) => {
    world.setWorld(other.of);
    await show(<><Rules control="normandy" battle={{ sc: world.getScenario("entwash"), round: 2, reinforcements: true }} /><ButtonGuide /></>);
    for (const field of root.querySelectorAll<HTMLDetailsElement>(".md-battlefield"))
      await act(async () => {
        field.open = true;
        field.dispatchEvent(new Event("toggle"));
      });
    expect(strangers(read(root), other)).toEqual([]);
    expect(strangers(TUTORIAL.map((s) => `${s.title}\n${s.text}\n${s.more ?? ""}`).join("\n").replace(/\{[^}]*\}/g, ""), other)).toEqual([]);
    expect(CHAPTERS.map((c) => c.from).every((from, i, all) => i === 0 || from > all[i - 1])).toBe(true);
  });

  it("says a text in its own words once, however often it passes", () => {
    world.setWorld("middleEarth");
    const texts = [...TUTORIAL.flatMap((s) => [s.title, s.text, s.more ?? ""]), ...play("entwash").flatMap((s) => s.log.map((l) => l.text))];
    world.setWorld("ww2");
    for (const text of new Set(texts)) expect(world.say(world.say(text))).toBe(world.say(text));
    // And its names are never taken for a word of the rules: a battlefield called "The Old Camp" would change on the way.
    for (const name of wordsOf(world, world.SCENARIOS)) expect(world.say(name)).toBe(name);
  });

  it.each(OTHERS)("Settings changes the world of the whole game, and of a battle that goes on ($choice)", async (other) => {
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
      await click(root.querySelector<HTMLElement>('[aria-label="Theme"]')!.querySelector<HTMLElement>(`button:nth-child(${["Middle-earth", "Roman", "1944"].indexOf(name) + 1})`));
      await click(root.querySelector<HTMLElement>('.md-modal [aria-label="Close"]'));
    };
    /** What there is to read, but for the names of the choice itself. */
    const here = () => strangers(read(root), other);

    // In camp, on every tab.
    expect(here()).not.toEqual([]);
    await click(root.querySelector<HTMLElement>('[aria-label="Settings"]'));
    await choose(other.choice);
    expect(localStorage.getItem("mordaunted:world")).toBe(other.of);
    for (const tab of ["battles", "online", "skirmish"]) {
      await click(root.querySelector<HTMLElement>(`#md-camp-${tab}`));
      expect(here()).toEqual([]);
    }
    for (const choice of root.querySelectorAll<HTMLElement>("#md-camp-panel .md-seg button, .md-field-tile")) {
      await click(choice);
      expect(here()).toEqual([]);
    }
    // The labels of a battlefield, and the forces of both sides on it before the battle.
    expect([...root.querySelectorAll('[data-field="wold"] .md-tag')].map((t) => t.textContent)).toEqual(["Original", other.of === "roman" ? "Colossi" : "Tanks"]);
    await click(button("Forces"));
    expect(root.querySelector(".md-forces-start")!.textContent).toMatch(other.forces);
    expect(here()).toEqual([]);
    await click(root.querySelector<HTMLElement>('.md-modal [aria-label="Close"]'));

    // In a battle: its screen, Forces and a card, and the battle as it is saved.
    await click(button("Start skirmish"));
    const saved = () => JSON.parse(localStorage.getItem("mordaunted:v1")!) as { start: GameState; game: GameState };
    expect(saved().game.log[0].text).not.toMatch(other.mine);
    expect(here()).toEqual([]);
    await click(root.querySelector<HTMLElement>(".md-forces-btn"));
    expect(root.querySelector(".md-forces")!.textContent).toMatch(other.forces);
    expect(here()).toEqual([]);

    // And back again, in the middle of it.
    const before = saved().game;
    await click(root.querySelector<HTMLElement>(".md-menu-btn"));
    await click(button("Settings", ".md-menu"));
    await choose("Middle-earth");
    expect(root.querySelector(".md-forces")!.textContent).toMatch(/King[\s\S]*Dark Lord/);
    expect(read(root)).not.toMatch(other.mine);
    expect(saved().game).toEqual(before);
  }, 60_000);
});

describe("the sound of a world", () => {
  /** What belongs to an age of bows and stone throwers, and what to one of rifles and tanks. */
  const OLD: Sfx[] = ["throw", "bow", "crossbow", "sling", "heave", "flame", "spell", "shriek", "omen", "growl", "charge", "trumpet", "hit", "bite", "splinter", "thunder", "miss", "thud", "crash", "cover", "stomp", "wheels"];
  const NEW: Sfx[] = ["shot", "rattle", "tube", "incoming", "gun", "struck", "clang", "blast", "whizz", "spatter", "tracks"];
  /** Wargs and the Wraith are Middle-earth's own; the elephant, the augur and the trackers of the legion the Roman world's. */
  const ONLY: Record<world.World, Sfx[]> = { middleEarth: ["growl", "bite", "shriek"], roman: ["trumpet", "omen", "charge"], ww2: NEW };
  const DICE: Sfx[] = ["dieBounce", "dieRest", "dieHit"];
  const AFTER: Sfx[] = ["fall", "tip", "fling", "drop"];

  /** Every attack a unit can make: at one unit, to drive it into cover, or (an engine) at a whole hex; with all that can come of it. */
  const attacks = () =>
    ([0, 1] as Side[]).flatMap((side) =>
      UNIT_IDS.flatMap((unit) =>
        (kindOf(unit) === "mortar" ? [{ blast: true }] : [{}, { suppress: true }]).flatMap((how) =>
          (["miss", "cover", "hit", "eliminated"] as const).flatMap((result) =>
            // At a company on foot, and at an engine or a giant.
            (["riflesA", "giantHeavy1"] as const).map((target) => ({ n: 1, kind: "attack" as const, side, unit, target, from: 1, to: 2, rolls: [result === "miss" ? 2 : 9], need: 7, suppress: false, blast: false, result, ...how })),
          ),
        ),
      ),
    );

  it.each(world.WORLDS)("%s: every attack is heard as it sets off and as it lands, in sounds of its own age", (name) => {
    world.setWorld(name);
    const all = new Set<string>(SFX);
    const foreign = [...(name === "ww2" ? OLD : NEW), ...world.WORLDS.filter((w) => w !== name && w !== "ww2").flatMap((w) => ONLY[w])];
    const heard = new Set<Sfx>();
    for (const ev of attacks()) {
      const cues = attackCues([ev]);
      const own = cues.map(([sfx]) => sfx).filter((sfx) => !DICE.includes(sfx) && !AFTER.includes(sfx));
      const what = `${name}: ${ev.side} ${ev.unit}${ev.suppress ? " suppress" : ""} at ${ev.target}, ${ev.result}`;
      for (const [sfx] of cues) expect(all.has(sfx), `${what}: ${sfx}`).toBe(true);
      expect(own.filter((sfx) => foreign.includes(sfx)), what).toEqual([]);
      // Something leaves the attacker before the dice lie still, and something is heard of every outcome but a miss of what
      // lands without a trace: a shriek, an omen.
      const before = cues.filter(([sfx, at]) => !DICE.includes(sfx) && at < 0.9);
      expect(before.length, what).toBeGreaterThan(0);
      if (ev.result !== "miss") expect(cues.filter(([sfx, at]) => !DICE.includes(sfx) && at >= 0.9).length, what).toBeGreaterThan(0);
      own.forEach((sfx) => heard.add(sfx));
    }
    // And what is this world's own is heard in it.
    for (const sfx of ONLY[name]) if (sfx !== "tracks") expect([...heard], name).toContain(sfx);
  });

  it.each(world.WORLDS)("%s: every unit is heard on the move, in a sound of its own age", (name) => {
    world.setWorld(name);
    const moves = new Set(([0, 1] as Side[]).flatMap((side) => UNIT_IDS.map((unit) => moveSound(side, unit))));
    expect([...moves].filter((sfx) => (name === "ww2" ? OLD : NEW).includes(sfx))).toEqual([]);
    expect(moves.has("march")).toBe(true);
    expect(moves.has("tracks")).toBe(name === "ww2");
  });
});
