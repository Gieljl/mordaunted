// The trial version: the real game, opened at a chosen moment of a battle. For
// trying out a change on a phone, for screenshots (scripts/shots.mjs) and for
// the test in a real browser (browser.test.ts). It is not part of the site.
//
// The address says what to show (or, in a build, VITE_TRIAL; see README.md). A build that is opened at an address
// without a moment opens as it was built, with what else the address says laid over that:
//   at     bid, wait, orders, foe (online, against a computer called Thoran), computer, tutorial, camp,
//          first (the camp as a new player finds it: nothing of the game on the device yet),
//          news (the camp after an update: What's new opens over it),
//          start (against the computer: a new battle, at its first bid),
//          battles (the camp, with a battle that waits for you, one that waits for Kwok, an invite and one that is lost),
//          away (online: History, at what Thoran did while you were away),
//          dice (against the computer: an attack is thrown as it opens; dice=<how many>, dice=blast for an engine's Blast,
//          dice=foe for an attack of the computer, dice=hand for one that takes a card from my hand, and
//          result=<miss, hit, eliminated...> for what comes of it),
//          supply (against the computer: it takes cards from its reserve),
//          round, reshuffle (against the computer: your last card ends the round, and new ones come out of the draw pile, which
//          has enough of them or runs out),
//          rouse, banner, reserve, joins, pinned, played (against the computer: the Ents in their camp with the Ent Elder in the
//          hand, a banner to take from the enemy, the King with the whole reserve to pick from, and a unit that is not on the
//          map yet, each with its card open; an enemy without infantry; and your last order, with the cards you played this
//          turn beside the hand),
//          end, lost (the last order against the computer, won and lost) or rematch (an online battle that is over);
//          style is no moment but the style sheet: everything the screen is made of (StyleSheet.tsx);
//          sounds is the sound sheet: every sound of the game under a button (SoundSheet.tsx);
//          tiles is the tile sheet: every kind of tile of the map, in each hand it can be drawn in (TileSheet.tsx);
//          stats is the statistics page, with the figures of battles nobody played
//   map    the battlefield's id          side   0 the Alliance, 1 the Shadow
//   world  roman: in the Roman world, ww2: in 1944 (Settings changes it too); without: Middle-earth
//   round  how far the battle is         bar    a bar on top to go to another moment
//   tiles  print: the tiles of the map as a woodcut (Settings changes it too); without: seen from above
//   zoom   hex: a hex whose units come large comes out of the map alone (Settings changes it too); without: the map zooms in on it
//   tap    what to tap once it is open: a CSS selector, more than once for one after the other
//   notify on: this device has notifications on, so that Settings can send a test notification (no push service is
//          behind it: the server in the page takes it); lapsed: the same, and the test fails as for a subscription
//          that its push service no longer knows
//   phones on a computer, the game in phones (an iPhone 13 mini and an iPhone 17, a Galaxy S25 and a Pixel 9) or as
//          wide as the window (Phones.tsx): a build has them without this, and `phones=off` leaves them out of it; a
//          phone always shows the game itself. phones=17 or computer begins with that screen alone, phones=17,pixel-9
//          with those two, phones=androids or all with those, and `turned` with the phones on their side
//
// A build also stands on the site, at /test/ (scripts/test-version.mjs): there it says what is new in it as it opens
// (TestNotes.tsx; `new` in the address shows that again), a device can ask for a notification of a new test version
// (tellMe.ts), and it keeps its own things on the device apart from the game's. On a phone a tab at the edge of the
// screen opens its menu, with the moments to pick from (picks.ts), as the bar of a computer has them.
import * as React from "react";
import { createRoot } from "react-dom/client";
import { aiAction } from "../src/game/engine/ai";
import { type Side, other } from "../src/game/engine/data";
import { type Action, type GameState, applyAction, cardOptions, isHit, isPinned, newGame, unitOf, viewFor } from "../src/game/engine/engine";
import { RELEASES } from "../src/game/news";
import { useThemeChoice } from "../src/game/theme";
import { isTileLook, setTileLook } from "../src/game/tiles/look";
import { setMapLook } from "../src/game/mapLook";
import { isWorld, setWorld } from "../src/game/world";
import { NOTES } from "./notes";
import { type Colours, PHONES, edgesOf, frameOf } from "./screens";
import * as server from "./server";
import { TestNotes } from "./TestNotes";
import "./trial.css";

const MOMENTS = {
  bid: "Your bid",
  wait: "Waiting for Thoran's bid",
  orders: "Your orders",
  foe: "Thoran's orders",
  away: "While you were away",
  start: "A new battle",
  computer: "Against the computer",
  rouse: "Rouse the Ents",
  banner: "Raise a banner",
  reserve: "Cards from the reserve",
  joins: "A unit joins",
  pinned: "A pinned enemy",
  played: "Your last order",
  dice: "An attack",
  supply: "The enemy's reserve",
  round: "A new round",
  reshuffle: "A new round, with a shuffle",
  tutorial: "The tutorial",
  camp: "The camp",
  first: "A first visit",
  news: "What's new",
  battles: "Your battles",
  end: "The end: won",
  lost: "The end: lost",
  rematch: "The end, online",
  style: "The style sheet",
  sounds: "The sound sheet",
  tiles: "The tile sheet",
};
export type Moment = keyof typeof MOMENTS;

/** One of the screens a computer shows the trial version in (Phones.tsx), when this page is in it. */
const frame = frameOf(window.name);
const q = new URLSearchParams(frame ? frame.query : location.search);
// The address without a moment: the one the build was made for, with what goes with it. (A page that is loaded again
// for a newer version has only that in its address.)
if (!frame && !q.has("at")) for (const [key, value] of new URLSearchParams((import.meta.env.VITE_TRIAL as string | undefined) ?? "")) if (!q.has(key)) q.append(key, value);
const asked = q.get("at");
const first: Moment = asked && asked in MOMENTS ? (asked as Moment) : "orders";
const side: Side = q.get("side") === "1" ? 1 : 0;
/** The moment `dice`: how many are thrown, or `blast`, or `foe` for an attack of the enemy. */
const dice = q.get("dice") ?? "4";
/** The battlefield; at the end of a battle one that both sides win now and then, and for an attack one that has it. */
const mapAt = (at: Moment) => q.get("map") ?? (at === "dice" && dice === "3" ? "brandywine" : at === "dice" && dice === "blast" ? "entwash" : at === "rouse" ? "wold" : at === "pinned" ? "brandywine" : at === "banner" ? "walledtown" : at === "end" || at === "lost" || at === "rematch" ? "crossroads" : "osgiliath");
const round = Number(q.get("round") ?? 3);

/**
 * A build can stand on the site, beside the game (/test/): on a device that has the player's own battles and settings
 * there. So a build keeps its things under names of its own, and leaves the game's alone. The development server has
 * the game's names: the tests and the pictures put a battle there.
 */
const OWN = import.meta.env.PROD ? "trial/" : "";

/** What the device keeps, when it keeps anything. */
function device(): Storage | null {
  try {
    localStorage.setItem(`${OWN}trial`, "1");
    return localStorage;
  } catch {
    return null;
  }
}

/** A page without storage (an artifact, say) keeps the battle in memory. So does each screen a computer shows: they would write over each other's battle. */
function storage(): Storage {
  const real = device();
  if (real && !frame && !OWN) return real;
  const own = (): string[] => (real ? Object.keys(real).filter((key) => key.startsWith(OWN)) : []);
  const kept = new Map<string, string>();
  // A screen on a computer begins with what the device has kept (its theme, say), and keeps its own from there.
  if (real && frame) for (const key of own()) kept.set(key.slice(OWN.length), real.getItem(key)!);
  const memory: Storage = {
    getItem: (k) => kept.get(k) ?? null,
    setItem: (k, v) => void kept.set(k, String(v)),
    removeItem: (k) => void kept.delete(k),
    key: (i) => [...kept.keys()][i] ?? null,
    clear: () => kept.clear(),
    get length() {
      return kept.size;
    },
  };
  /** The device's own storage, with the names of the trial version. */
  const apart: Storage | null = real && {
    getItem: (k) => real.getItem(OWN + k),
    setItem: (k, v) => real.setItem(OWN + k, String(v)),
    removeItem: (k) => real.removeItem(OWN + k),
    key: (i) => own()[i]?.slice(OWN.length) ?? null,
    clear: () => own().forEach((key) => real.removeItem(key)),
    get length() {
      return own().length;
    },
  };
  const mine = (!frame && apart) || memory;
  Object.defineProperty(window, "localStorage", { configurable: true, value: mine });
  return mine;
}

/**
 * On the site the game's service worker has this page too (its scope is the whole site), and its notifications and the
 * badge on its icon are the player's own. The game in a build finds none of them: it could turn the notifications off.
 * (`notify` gives it notifications of its own, which go nowhere: server.ts.)
 *
 * The test version has one notification of its own, of a new test version, with a worker of its own that has /test/
 * alone (tellMe.ts, app/sw.js). That took the device's own as the page loaded, before these stand-ins, and the game in
 * the build finds nothing of it either.
 */
function leaveTheGameAlone() {
  if (!import.meta.env.PROD) return;
  const set = (on: object, name: string, value: unknown) => Object.defineProperty(on, name, { configurable: true, value });
  for (const badge of ["setAppBadge", "clearAppBadge"]) if (badge in navigator) set(navigator, badge, async () => undefined);
  if (!("serviceWorker" in navigator)) return;
  set(navigator.serviceWorker, "getRegistration", async () => undefined);
  set(navigator.serviceWorker, "register", async () => {
    throw new Error("A trial version has no notifications of its own.");
  });
}
const store = storage();
leaveTheGameAlone();
// The hand the tiles of the map are drawn in.
const tiles = q.get("tiles");
if (isTileLook(tiles)) setTileLook(tiles);
// How a hex comes large: the hex alone out of the map, or the map itself zooming in on it.
const zoom = q.get("zoom");
if (zoom === "hex" || zoom === "map") setMapLook({ near: zoom === "map" });
if (isWorld(q.get("world"))) setWorld(q.get("world") as Parameters<typeof setWorld>[0]);

/** The last order of the battle that is on screen: the moments at the end begin just before it. */
let lastOrder: { card: string; act: string } | null = null;

/** The card that opens by itself at this moment. */
let opens: string | null = null;

/** An attack that this moment throws by itself: the action and the hex to tap. */
let throws: { act: string; hex: number } | null = null;
/** My last card is laid aside by itself, which ends the round. */
let holds = false;
/** An attack with as many dice as asked, of which some hit and some do not (or with the `result` asked for). */
function attackIn(game: GameState): { card: Cards[number]; act: string; hex: number } | null {
  const blast = dice === "blast";
  const result = q.get("result");
  for (const card of game.players[side].hand)
    for (const o of cardOptions(game, side, card)) {
      if (!o.enabled || !o.targets || !(blast ? o.act === "blast" : ["shoot", "suppress", "fell"].includes(o.act) && (o.spec.dice ?? 1) === Number(dice))) continue;
      for (const hex of o.targets) {
        const there = game.units.filter((u) => u.hex === hex);
        if (blast ? there.length < 2 : there.length !== 1) continue;
        const next = applyAction(game, { t: "play", side, cardId: card.id, act: o.act, ...(blast ? { hex } : { target: there[0].id }) } as Action);
        const attacks = next.events.flatMap((e) => (e.kind === "attack" && e.n > game.eventCount ? [e] : []));
        const hits = attacks.flatMap((e) => e.rolls.map((r) => isHit(r, e.need)));
        if (next.phase === "over") continue;
        if (result ? attacks.some((e) => e.result === result) : blast || (hits.includes(true) && (hits.length === 1 || hits.includes(false)))) return { card, act: o.act, hex };
      }
    }
  return null;
}

type Cards = GameState["players"][0]["hand"];
/** The cards in my hand that this moment is about. */
const ABOUT: Partial<Record<Moment, (game: GameState) => Cards>> = {
  // Three Ents together that can go.
  rouse: (game) => game.players[side].hand.filter((c) => c.type === "giantCommander" && cardOptions(game, side, c).some((o) => o.enabled && o.movers?.length === 3)),
  // A command that takes cards from the whole reserve.
  reserve: (game) => game.players[side].hand.filter((c) => c.type === "major"),
  // A unit that is not on the map yet, and that can go somewhere from its camp.
  joins: (game) => game.players[side].hand.filter((c) => game.units.some((u) => u.side === side && u.id === c.type && u.hex < 0) && cardOptions(game, side, c).some((o) => o.act === "move" && o.enabled)),
  // An attack to throw.
  dice: (game) => {
    // Not right after another attack: its dice would still be on screen.
    if (game.events.some((e) => e.kind === "attack")) return [];
    const found = attackIn(game);
    throws = found;
    return found ? [found.card] : [];
  },
  // The enemy's banner on an objective, and it does not end the battle.
  banner: (game) =>
    game.players[side].hand.filter((c) =>
      cardOptions(game, side, c).some((o) => o.act === "capture" && o.enabled && game.flags[unitOf(game, side, c.type as "riflesA").hex] === other(side) && applyAction(game, { t: "play", side, cardId: c.id, act: "capture" }).phase !== "over"),
    ),
};

/** The moments at which the computer is about to give an order: what comes of that. */
const THEIRS: Partial<Record<Moment, (before: GameState, after: GameState) => boolean>> = {
  // It throws two dice or more.
  dice: (before, after) => {
    const result = q.get("result");
    // One card is lost, the one out of my hand: a Blast can hit more units.
    if (dice === "hand") return after.players[side].hand.length < before.players[side].hand.length && after.events.filter((e) => e.kind === "attack" && e.result === "hit").length === 1;
    return after.events.some((e) => e.kind === "attack" && e.side !== side && e.n > before.eventCount && (result ? e.result === result : e.rolls.length > 1));
  },
  supply: (before, after) => after.players[other(side)].discard.length > before.players[other(side)].discard.length + 1 && after.active !== side,
};
const theirs = (at: Moment) => (at === "dice" && dice !== "foe" && dice !== "hand" ? undefined : THEIRS[at]);
/** Then it is the simple computer, which knows what is on the table only: so this page can tell what it will do. */
const simple = (game: GameState, of: Side) => aiAction(viewFor(game, of), of);
class SimpleWorker {
  onmessage: ((e: { data: { id: number; action: Action | null } }) => void) | null = null;
  postMessage = ({ id, state, side }: { id: number; state: GameState; side: Side }) => void window.setTimeout(() => this.onmessage?.({ data: { id, action: aiAction(state, side) } }));
}

/** A battle against the computer, played from its opening to my orders in round `round`: History and Undo work in it. */
function againstComputer(at: Moment) {
  const map = mapAt(at);
  const about = ABOUT[at];
  const newRound = at === "round" || at === "reshuffle";
  /** My last card, with which the round ends; the draw pile then has enough cards, or not. */
  const ends = (game: GameState) => {
    const [me, foe] = [game.players[side], game.players[other(side)]];
    if (foe.hand.length || (at === "reshuffle" ? me.deck.length > 2 || foe.deck.length < 4 : me.deck.length < 4 || foe.deck.length < 4) || me.played.length < 2 || game.events.some((e) => e.kind === "attack")) return false;
    const next = applyAction(game, { t: "play", side, cardId: me.hand[0].id, act: "hold" });
    return next.phase === "bid" && next.round > game.round;
  };
  const there = (game: GameState) => (newRound ? ends(game) : at === "pinned" ? isPinned(game, other(side)) : !about || about(game).length > 0);
  /** Not my orders but the enemy's. */
  const foe = theirs(at);
  if (foe) window.Worker = SimpleWorker as unknown as typeof Worker;
  for (let seed = 7; seed < (at === "dice" ? 400 : 80); seed++) {
    const start = newGame(map, seed);
    const actions: Action[] = [];
    let game = start;
    while (game.phase !== "over" && actions.length < 400) {
      if (!foe && game.round >= round && game.phase === "play" && game.active === side && game.players[side].hand.length === (at === "played" || newRound ? 1 : 3) && !game.retreat?.length && there(game)) {
        opens = about?.(game)[0].type ?? (newRound ? game.players[side].hand[0].type : null);
        holds = newRound;
        const now = Date.now();
        return { mode: "ai", ai: "veteran", me: side, start, actions, game, startedAt: now - actions.length * 20_000, times: actions.map((_, i) => now - (actions.length - i) * 20_000) };
      }
      const turn = game.phase === "bid" ? (game.bidReady[0] ? 1 : 0) : game.active;
      const action = foe && turn !== side ? simple(game, turn) : aiAction(game, turn);
      if (!action) break;
      const next = applyAction(game, action);
      // (Not the first order of its turn: what it played before lies there already.)
      if (foe && game.round >= round && game.phase === "play" && turn !== side && game.players[turn].played.length > 0 && !game.events.some((e) => e.kind === "attack") && foe(game, next)) {
        const now = Date.now();
        return { mode: "ai", ai: "veteran", me: side, start, actions, game, startedAt: now - actions.length * 20_000, times: actions.map((_, i) => now - (actions.length - i) * 20_000) };
      }
      game = next;
      actions.push(action);
    }
  }
  throw new Error(`No battle on ${map} gets to your orders in round ${round}.`);
}

/** A battle against the computer, one order before `winner` wins it by raising a banner. */
function beforeTheEnd(winner: Side) {
  const map = mapAt("end");
  for (let seed = 7; seed < 200; seed++) {
    const start = newGame(map, seed);
    const actions: Action[] = [];
    let game = start;
    while (actions.length < 400) {
      const action = aiAction(game, game.phase === "bid" ? (game.bidReady[0] ? 1 : 0) : game.active);
      if (!action) break;
      const next = applyAction(game, action);
      if (next.phase === "over") {
        if (next.winner !== winner || action.t !== "play" || action.act !== "capture") break;
        lastOrder = { card: game.players[winner].hand.find((c) => c.id === action.cardId)!.type, act: action.act };
        const now = Date.now();
        // The strongest computer: it does not let its win go by.
        return { mode: "ai", ai: "commander", me: side, start, actions, game, startedAt: now - actions.length * 20_000, times: actions.map((_, i) => now - (actions.length - i) * 20_000) };
      }
      game = next;
      actions.push(action);
    }
  }
  throw new Error(`No battle on ${map} is won with a banner by side ${winner}.`);
}

/** The battles of the moment `battles`. */
const BATTLES: [stage: server.Stage | "invite" | "lost", side: Side, map: string, round: number, foe?: string][] = [
  ["orders", 1, "osgiliath", 4, "Kwok"],
  ["foe", 0, "osgiliath", 2, "Thoran"],
  ["invite", 1, "walledtown", 1],
  ["lost", 0, "brandywine", 6, "Kwok"],
];

/** A battle against the computer that has just begun: both sides are to bid. */
function newBattle() {
  const start = newGame(mapAt("start"), 7);
  return { mode: "ai", ai: "veteran", me: side, start, actions: [], game: start, startedAt: Date.now(), times: [] };
}

/** Puts in storage what the game finds there at this moment. */
function prepare(at: Moment) {
  server.stop();
  for (const key of ["mordaunted:v1", "mordaunted:online"]) store.removeItem(key);
  // A new player has nothing of the game on the device: no settings either, and no news that was seen.
  if (at === "first") return void Array.from({ length: store.length }, (_, i) => store.key(i)!).filter((key) => key.startsWith("mordaunted:")).forEach((key) => store.removeItem(key));
  // After an update the newest release has not been seen: the one before it has, when there is one.
  if (at === "news" && RELEASES[1]) store.setItem("mordaunted:news-seen", RELEASES[1].id);
  else store.setItem("mordaunted:news-seen", RELEASES[0].id);
  if (at === "tutorial") return store.removeItem("mordaunted:tutorial-done");
  store.setItem("mordaunted:tutorial-done", "1");
  opens = null;
  throws = null;
  holds = false;
  if (at === "start") store.setItem("mordaunted:v1", JSON.stringify(newBattle()));
  if (at === "computer" || at === "rouse" || at === "banner" || at === "reserve" || at === "joins" || at === "pinned" || at === "played" || at === "dice" || at === "supply" || at === "round" || at === "reshuffle") store.setItem("mordaunted:v1", JSON.stringify(againstComputer(at)));
  if (at === "end" || at === "lost") store.setItem("mordaunted:v1", JSON.stringify(beforeTheEnd(at === "end" ? side : other(side))));
  if (at === "camp" || at === "news" || at === "start" || at === "style" || at === "tiles" || at === "sounds" || at === "computer" || at === "rouse" || at === "banner" || at === "reserve" || at === "joins" || at === "pinned" || at === "played" || at === "dice" || at === "supply" || at === "round" || at === "reshuffle" || at === "end" || at === "lost") return;
  if (at === "battles") {
    const list = BATTLES.map(([stage, side, map, round, foe]) => {
      if (stage === "invite") server.invite(side, map);
      else server.begin(stage === "lost" ? "orders" : stage, side, map, round, foe);
      if (stage === "lost") server.iResign();
      return server.entry();
    });
    return store.setItem("mordaunted:online", JSON.stringify(list));
  }
  server.begin(at === "rematch" ? "over" : at, side, mapAt(at), round);
  store.setItem("mordaunted:online", JSON.stringify([server.entry(at === "away")]));
}

function press(selector: string, text: RegExp): boolean {
  const button = [...document.querySelectorAll<HTMLElement>(selector)].find((b) => text.test(b.textContent!.trim()));
  button?.click();
  return !!button;
}

/** Gives my last order as a player does: the card, and once that has opened its action. True once it is given. */
function finish(tries: number): boolean {
  if (!lastOrder || tries % 15) return !lastOrder;
  const order = document.querySelector<HTMLElement>(`.md-risen .md-opt[data-act="${lastOrder.act}"]`);
  (order ?? document.querySelector<HTMLElement>(`.md-hand [data-card="${lastOrder.card}"]`))?.click();
  if (order) lastOrder = null;
  return !lastOrder;
}

/** One step from the camp towards the battle: called until the battle is on screen. */
function enter(at: Moment) {
  if (at === "tutorial") press("button", /tutorial/i);
  else if (at === "start" || at === "computer" || at === "pinned" || at === "played" || at === "supply" || at === "round" || at === "reshuffle" || at in ABOUT || at === "end" || at === "lost") press("[data-battle=skirmish]", /./);
  else press("[data-battle]", new RegExp(server.FOE)) || press(".md-tab", /^Battles/);
}

/** What a player taps to give the order of an attack, once its card is open. */
const throwing = ({ act, hex }: NonNullable<typeof throws>) => [`.md-opt[data-act="${act}"]`, ...(act === "blast" ? [] : [`.md-hex[data-hex="${hex}"]`]), '[data-tut="confirm"]:enabled'];

/** Taps these one after the other, each as soon as it is there. Returns how to stop. */
function tapAll(selectors: string[]): () => void {
  const left = [...selectors];
  let tries = 0;
  const t = window.setInterval(() => {
    const target = left[0] && [...document.querySelectorAll<HTMLElement>(left[0])].find((e) => e.checkVisibility({ visibilityProperty: true }));
    if (target) {
      left.shift();
      // (A hex of the map is a drawing, which has no click() of its own.)
      target.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    }
    if (!left.length || ++tries > 100) window.clearInterval(t);
  }, 80);
  return () => window.clearInterval(t);
}

/** In an iPhone that a computer shows: the edges of its screen, which are other ones when it lies on its side. */
function asPhone(id: string) {
  const phone = PHONES.find((p) => p.id === id);
  if (!phone) return;
  const root = document.documentElement;
  root.classList.add("trial-phone");
  // (trial/vite.config.ts: the styles read these in place of the screen's own.)
  const edges = () => {
    for (const [edge, px] of Object.entries(edgesOf(phone, innerWidth > innerHeight))) root.style.setProperty(`--trial-inset-${edge}`, `${px}px`);
  };
  edges();
  window.addEventListener("resize", edges);
}

/** Tells the page around this one which colours a phone takes from it, now and when the theme changes. */
function tellColours() {
  const root = document.documentElement;
  const tell = () => {
    const style = getComputedStyle(root);
    const colours: Colours = { trial: "colours", bar: style.getPropertyValue("--vellum").trim(), ink: style.getPropertyValue("--ink").trim() };
    window.parent.postMessage(colours, "*");
  };
  new MutationObserver(tell).observe(root, { attributes: true, attributeFilter: ["data-theme"] });
  tell();
}

/** The statistics page, without the game: the two are never one page on the site, and both have styles for `.st`. */
async function startStats() {
  store.setItem("mordaunted:stats-token", "trial");
  // The page has its own ground, not that of the game.
  document.body.style.background = "";
  const { StatsPage } = await import("../src/stats/StatsPage");
  createRoot(document.getElementById("root")!).render(<StatsPage />);
  if (frame) tellColours();
}

/** What the address says of the battle besides its moment: a moment that no battle gets to with these is opened without. */
const OF_BATTLE = ["map", "side", "round"];

async function start() {
  // On a computer: the screens of Phones.tsx, each of which opens this page again.
  const phones = !frame && (q.has("phones") ? q.get("phones") !== "off" : import.meta.env.PROD) && window.matchMedia("(min-width: 500px) and (not (pointer: coarse))").matches;
  // A test version says what is new in it: over this page, not in each screen a computer shows. On a phone that is its
  // menu too, with the moments that the bar of a computer has.
  if (!frame && NOTES) createRoot(document.body.appendChild(document.createElement("div"))).render(<TestNotes notes={NOTES} menu={!phones} at={q} />);
  if (phones) {
    const { Phones } = await import("./Phones");
    return createRoot(document.getElementById("root")!).render(<Phones query={q} />);
  }
  if (frame) asPhone(frame.id);
  server.install();
  const notify = q.get("notify");
  if (notify === "on" || notify === "lapsed") server.deviceNotifies(notify);
  if (asked === "stats") return startStats();
  try {
    prepare(first);
  } catch (e) {
    // No battle gets to this moment on the battlefield or the side that was picked with it (picks.ts): then on its own.
    const own = new URLSearchParams(location.search);
    if (frame || !OF_BATTLE.some((key) => own.has(key))) throw e;
    for (const key of OF_BATTLE) own.delete(key);
    return location.replace(`${location.pathname}?${own}`);
  }
  // Only now: the game reads its storage and the server's address as it loads.
  const [{ MordauntedGame }, { ErrorBoundary }] = await Promise.all([import("../src/game/MordauntedGame"), import("../src/game/ErrorBoundary")]);
  // After the game, whose styles it shows.
  const [{ StyleSheet }, { SoundSheet }, { TileSheet }] = await Promise.all([import("./StyleSheet"), import("./SoundSheet"), import("./TileSheet")]);
  if (frame) tellColours();

  function Game({ at, taps, onExit }: { at: Moment; taps: string[]; onExit: () => void }) {
    React.useEffect(() => {
      if (at === "camp" || at === "first" || at === "news" || at === "battles") return tapAll(taps);
      let tries = 0;
      let stop: (() => void) | undefined;
      const t = window.setInterval(() => {
        if (++tries > 100) window.clearInterval(t);
        else if (!document.querySelector(".md-game")) enter(at);
        else if (at !== "end" || finish(tries)) {
          window.clearInterval(t);
          stop = tapAll([...(opens ? [`.md-hand [data-card="${opens}"]`] : []), ...(throws ? throwing(throws) : []), ...(holds ? ['.md-opt[data-act="hold"]'] : []), ...taps]);
        }
      }, 50);
      return () => {
        window.clearInterval(t);
        stop?.();
      };
    }, [at, taps]);
    return (
      <ErrorBoundary>
        <MordauntedGame onExit={onExit} />
      </ErrorBoundary>
    );
  }

  function Trial() {
    useThemeChoice();
    const [{ at, taps, n }, setAt] = React.useState({ at: first, taps: q.getAll("tap"), n: 0 });
    const go = (to: Moment, taps: string[] = []) => {
      prepare(to);
      setAt({ at: to, taps, n: n + 1 });
      // First the waiting itself; then Thoran gets going.
      if (to === "wait" || to === "foe") server.letFoeMove(12_000);
    };
    const game = at === "style" ? <StyleSheet /> : at === "tiles" ? <TileSheet only={isTileLook(tiles) ? tiles : null} /> : at === "sounds" ? <SoundSheet /> : <Game key={n} at={at} taps={taps} onExit={() => go(at)} />;
    if (!q.has("bar")) return game;
    return (
      <>
        <div className="trial-bar md-root">
          <label htmlFor="moment">Moment</label>
          <select id="moment" value={at} onChange={(e) => go(e.target.value as Moment)}>
            {Object.entries(MOMENTS).map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </div>
        <div className="trial-game">{game}</div>
      </>
    );
  }
  createRoot(document.getElementById("root")!).render(<Trial />);
}

// For scripts: trial.foeResigns(), trial.setTime(ms), trial.drop() and the like.
(window as { trial?: typeof server }).trial = server;
void start();
