// The world the game is played in: Middle-earth, the Batavian Revolt
// (worlds/roman.ts) or 1944 (worlds/ww2.ts). The player's choice on this device
// (Settings, Look), kept in localStorage. Names, texts and drawings differ; the
// rules do not.
//
// Everything the player reads takes its names from here and never from
// engine/data.ts or engine/engine.ts (worlds.test.ts checks it). The engine
// knows only Middle-earth: the log and the events of a battle are written in
// its words, on every device and on the server, and `told` turns them into the
// words of the world on screen. So a battle keeps no trace of the world it was
// played in, and two players online may each look at it in their own.
import * as React from "react";
import * as data from "./engine/data";
import { CARD_TYPES, CardType, MIDDLE_EARTH, Names, Scenario, Side, namesFrom } from "./engine/data";
import * as engine from "./engine/engine";
import { ROMAN, ROMAN_FIELDS } from "./worlds/roman";
import { WW2, WW2_FIELDS } from "./worlds/ww2";

export const WORLDS = ["middleEarth", "roman", "ww2"] as const;
export type World = (typeof WORLDS)[number];
export const isWorld = (name: string | null): name is World => WORLDS.includes(name as World);

const KEY = "mordaunted:world";

function load(): World {
  try {
    const kept = localStorage.getItem(KEY);
    return isWorld(kept) ? kept : "middleEarth";
  } catch {
    return "middleEarth";
  }
}

let world: World = typeof localStorage === "undefined" ? "middleEarth" : load();
const listeners = new Set<() => void>();
const makers: (() => void)[] = [];

const NAMES: Record<World, Names> = { middleEarth: MIDDLE_EARTH, roman: namesFrom(ROMAN), ww2: namesFrom(WW2) };
const FIELDS: Record<World, Scenario[]> = {
  middleEarth: data.SCENARIOS,
  roman: data.SCENARIOS.map((sc) => ({ ...sc, ...ROMAN_FIELDS[sc.id] })),
  ww2: data.SCENARIOS.map((sc) => ({ ...sc, ...WW2_FIELDS[sc.id] })),
};

/** The names of the world on screen. They change with it, so never keep one outside a component (see `onWorld`). */
export let { SIDES, giants, say, cardDef, lookName, theLook, actName, giantRule } = NAMES[world];
/** The battlefields, with their names in the world on screen. */
export let SCENARIOS = FIELDS[world];
export const getScenario = (id: string): Scenario => SCENARIOS.find((s) => s.id === id) ?? SCENARIOS[0];
export const goalsText = (sc: Scenario) => {
  const text = data.goalsText(sc, NAMES[world]);
  return text && say(text);
};
export const missionText = (sc: Scenario) => say(data.missionText(sc, NAMES[world]));
export const startBannersText = (sc: Scenario) => say(data.startBannersText(sc, NAMES[world]));
/** Every action a card offers right now, in the words of the world on screen. */
export const cardOptions = (state: engine.GameState, side: Side, card: engine.Card) =>
  engine.cardOptions(state, side, card, NAMES[world]).map((o) => ({
    ...o,
    spec: { ...o.spec, name: say(o.spec.name), text: say(o.spec.text) },
    ...(o.reason && { reason: say(o.reason) }),
  }));

/** For a text that leaves the device (an invitation, feedback): who reads it may have the other world on screen. */
export const plain = { SIDES: data.SIDES, getScenario: data.getScenario };

export const theWorld = () => world;
/** What differs from world to world and is no name: a sentence, a drawing. */
export const inWorld = <T>(each: Record<World, T>): T => each[world];
/** Whether this world has words of its own for what the rules speak of (a hex, a company): then every text goes through `say` (words/jsx-runtime.ts). */
export const ownWords = () => world === "ww2";

/** For what is made from the names outside the components: `make` runs again when another world is chosen. */
export const onWorld = (make: () => void) => void makers.push(make);

export function setWorld(next: World) {
  world = next;
  ({ SIDES, giants, say, cardDef, lookName, theLook, actName, giantRule } = NAMES[world]);
  SCENARIOS = FIELDS[world];
  try {
    localStorage.setItem(KEY, next);
  } catch {
    /* no storage: the choice lasts this visit */
  }
  for (const make of makers) make();
  for (const l of listeners) l();
}

/** The world on screen, kept up to date in a component. A component in React.memo that shows a name or a drawing has to call it. */
export function useWorld(): World {
  return React.useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    theWorld,
    theWorld,
  );
}

// ---------------------------------------------------------------- the log in the words of the world on screen

/** Every name of Middle-earth that a sentence of the engine can hold, with the name in its place; the longest first. */
function dictionary(to: Names, fields: Scenario[]) {
  const from = MIDDLE_EARTH;
  const words = new Map<string, string>();
  const people = new Set<string>();
  const orders = new Map<string, Map<string, string>>();
  for (const side of [0, 1] as Side[]) {
    words.set(from.SIDES[side].name, to.SIDES[side].name);
    words.set(from.lookName("rifles", side), to.lookName("rifles", side));
    for (const type of CARD_TYPES) {
      const [a, b] = [from.cardDef(type, side), to.cardDef(type, side)];
      const full = `${from.SIDES[side].name} ${a.name}`;
      words.set(a.name, b.name);
      words.set(full, `${to.SIDES[side].name} ${b.name}`);
      if (to.theLook(lookOf(type), side) === b.name) people.add(full);
      orders.set(full, new Map(a.actions.map((act) => [act.name, to.actName(type, act.id, side)])));
    }
  }
  data.SCENARIOS.forEach((sc, i) => words.set(sc.name, fields[i].name));
  const any = [...words.keys()].sort((a, b) => b.length - a.length).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  return { words, people, orders, find: new RegExp(`(\\bthe )?(?<![\\p{L}\\d])(${any.join("|")})(?![\\p{L}\\d])`, "gu") };
}
/** What theLook takes for a card. */
const lookOf = (type: CardType): data.Look => data.CARDS[type].kind ?? (type.startsWith("adjutant") ? "adjutant" : (type as data.Look));

let words = world === "middleEarth" ? null : dictionary(NAMES[world], FIELDS[world]);
onWorld(() => (words = world === "middleEarth" ? null : dictionary(NAMES[world], FIELDS[world])));

/**
 * A sentence of the engine (the log, an event) with the names of the world on screen. Its other words stay those of the
 * rules (a path, the reserve): who shows it reads it first (logRows.ts, Toasts.tsx), and what is shown goes through `say`.
 */
export function told(text: string): string {
  if (!words) return text;
  const { words: names, people, orders, find } = words;
  const translate = (s: string) => s.replace(find, (_, the: string | undefined, name: string) => (the && !people.has(name) ? the : "") + names.get(name)!);
  // "Alliance Elf Archers A: Volley at ...": what the card calls its action comes right behind it.
  const [who, rest] = [text.slice(0, text.indexOf(": ")), text.slice(text.indexOf(": ") + 2)];
  const acts = text.includes(": ") ? orders.get(who) : undefined;
  const act = acts && [...acts.keys()].sort((a, b) => b.length - a.length).find((name) => rest.startsWith(name) && !/^[\p{L}\d+]/u.test(rest.slice(name.length)));
  return act ? `${translate(who)}: ${acts!.get(act)!}${translate(rest.slice(act.length))}` : translate(text);
}
