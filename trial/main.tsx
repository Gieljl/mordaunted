// The trial version: the real game, opened at a chosen moment of a battle. For
// trying out a change on a phone, for screenshots (scripts/shots.mjs) and for
// the test in a real browser (browser.test.ts). It is not part of the site.
//
// The address says what to show (or, in a build, VITE_TRIAL; see README.md):
//   at     bid, wait, orders, foe (online, against a computer called Thoran), computer, tutorial, camp,
//          battles (the camp, with a battle that waits for you, one that waits for Kwok, an invite and one that is lost),
//          away (online: History, at what Thoran did while you were away),
//          dice (against the computer: an attack is thrown as it opens; dice=<how many>, or dice=blast for an engine's Blast),
//          rouse, banner, reserve, pinned (against the computer: the Ents in their camp with the Ent Elder in the hand, a banner to
//          take from the enemy, and the King with the whole reserve to pick from, each with its card open; and an enemy
//          without infantry),
//          end, lost (the last order against the computer, won and lost) or rematch (an online battle that is over);
//          style is no moment but the style sheet: everything the screen is made of (StyleSheet.tsx);
//          stats is the statistics page, with the figures of battles nobody played
//   map    the battlefield's id          side   0 the Alliance, 1 the Shadow
//   world  roman: in the Roman world (Settings changes it too); without: Middle-earth
//   round  how far the battle is         bar    a bar on top to go to another moment
//   tap    what to tap once it is open: a CSS selector, more than once for one after the other
import * as React from "react";
import { createRoot } from "react-dom/client";
import { aiAction } from "../src/game/engine/ai";
import { type Side, other } from "../src/game/engine/data";
import { type Action, type GameState, applyAction, cardOptions, isHit, isPinned, newGame, unitOf } from "../src/game/engine/engine";
import { RELEASES } from "../src/game/news";
import { useThemeChoice } from "../src/game/theme";
import { type DiceLook, diceLook, setDiceLook } from "../src/game/diceLook";
import { setWorld } from "../src/game/world";
import * as server from "./server";
import "./trial.css";

const MOMENTS = {
  bid: "Your bid",
  wait: "Waiting for Thoran's bid",
  orders: "Your orders",
  foe: "Thoran's orders",
  away: "While you were away",
  computer: "Against the computer",
  rouse: "Rouse the Ents",
  banner: "Raise a banner",
  reserve: "Cards from the reserve",
  pinned: "A pinned enemy",
  dice: "An attack",
  tutorial: "The tutorial",
  camp: "The camp",
  battles: "Your battles",
  end: "The end: won",
  lost: "The end: lost",
  rematch: "The end, online",
  style: "The style sheet",
};
export type Moment = keyof typeof MOMENTS;

const q = new URLSearchParams(location.search.length > 1 ? location.search : ((import.meta.env.VITE_TRIAL as string | undefined) ?? ""));
const asked = q.get("at");
const first: Moment = asked && asked in MOMENTS ? (asked as Moment) : "orders";
const side: Side = q.get("side") === "1" ? 1 : 0;
/** The battlefield; at the end of a battle one that both sides win now and then. */
const mapAt = (at: Moment) => q.get("map") ?? (at === "dice" ? (diceAsked() === "3" ? "brandywine" : diceAsked() === "blast" ? "entwash" : "osgiliath") : at === "rouse" ? "wold" : at === "pinned" ? "brandywine" : at === "end" || at === "lost" || at === "rematch" ? "crossroads" : "osgiliath");
const round = Number(q.get("round") ?? 3);

/** A page without storage (an artifact, say) keeps the battle in memory. */
function storage(): Storage {
  try {
    localStorage.setItem("trial", "1");
    return localStorage;
  } catch {
    const kept = new Map<string, string>();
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
    Object.defineProperty(window, "localStorage", { configurable: true, value: memory });
    return memory;
  }
}
const store = storage();
setDiceLook((q.get("look") as DiceLook | null) ?? "now");
if (q.has("world")) setWorld(q.get("world") === "roman" ? "roman" : "middleEarth");

/** The last order of the battle that is on screen: the moments at the end begin just before it. */
let lastOrder: { card: string; act: string } | null = null;

/** The card that opens by itself at this moment. */
let opens: string | null = null;

/** An attack that this moment throws by itself: the action and the hex to tap. */
let throws: { act: string; hex: number } | null = null;
const diceAsked = () => q.get("dice") ?? "4";
/** An attack with as many dice as asked, of which some hit and some do not: what the moment `dice` shows. */
function attackIn(game: GameState): { card: Cards[number]; act: string; hex: number } | null {
  const blast = diceAsked() === "blast";
  for (const card of game.players[side].hand)
    for (const o of cardOptions(game, side, card)) {
      if (!o.enabled || !o.targets || !(blast ? o.act === "blast" : ["shoot", "suppress", "fell"].includes(o.act) && (o.spec.dice ?? 1) === Number(diceAsked()))) continue;
      for (const hex of o.targets) {
        const there = game.units.filter((u) => u.hex === hex);
        if (blast ? there.length < 2 : there.length !== 1) continue;
        const next = applyAction(game, { t: "play", side, cardId: card.id, act: o.act, ...(blast ? { hex } : { target: there[0].id }) } as Action);
        const rolls = next.events.filter((e) => e.kind === "attack" && e.n > game.eventCount).flatMap((e) => (e.kind === "attack" ? e.rolls.map((r) => isHit(r, e.need)) : []));
        const hits = rolls.filter(Boolean).length;
        if (q.has("result") && !next.events.some((e) => e.kind === "attack" && e.n > game.eventCount && e.result === q.get("result"))) continue;
        if (next.phase !== "over" && (q.has("result") || blast ? true : rolls.length > 1 ? hits > 0 && hits < rolls.length : hits === 1)) return { card, act: o.act, hex };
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
  // An attack to throw.
  dice: (game) => {
    if (diceAsked() === "foe") return [];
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

/** A battle against the computer, played from its opening to my orders in round `round`: History and Undo work in it. */
function againstComputer(at: Moment) {
  const map = mapAt(at);
  const about = ABOUT[at];
  const there = (game: GameState) => (at === "pinned" ? isPinned(game, other(side)) : !about || about(game).length > 0);
  /** Not my orders but the enemy's: it is about to throw two dice or more. */
  const foe = at === "dice" && diceAsked() === "foe";
  for (let seed = 7; seed < (at === "dice" ? 400 : 80); seed++) {
    const start = newGame(map, seed);
    const actions: Action[] = [];
    let game = start;
    while (game.phase !== "over" && actions.length < 400) {
      if (game.round >= round && game.phase === "play" && game.active === side && game.players[side].hand.length === 3 && !game.retreat?.length && there(game)) {
        opens = about?.(game)[0].type ?? null;
        const now = Date.now();
        return { mode: "ai", ai: "veteran", me: side, start, actions, game, startedAt: now - actions.length * 20_000, times: actions.map((_, i) => now - (actions.length - i) * 20_000) };
      }
      const action = aiAction(game, game.phase === "bid" ? (game.bidReady[0] ? 1 : 0) : game.active);
      if (!action) break;
      const next = applyAction(game, action);
      if (foe && game.round >= round && game.active === other(side) && next.events.some((e) => e.kind === "attack" && e.side !== side && e.rolls.length > 1 && e.n > game.eventCount)) {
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

/** Puts in storage what the game finds there at this moment. */
function prepare(at: Moment) {
  server.stop();
  for (const key of ["mordaunted:v1", "mordaunted:online"]) store.removeItem(key);
  store.setItem("mordaunted:news-seen", RELEASES[0].id);
  if (at === "tutorial") return store.removeItem("mordaunted:tutorial-done");
  store.setItem("mordaunted:tutorial-done", "1");
  opens = null;
  throws = null;
  if (at === "computer" || at === "rouse" || at === "banner" || at === "reserve" || at === "pinned" || at === "dice") store.setItem("mordaunted:v1", JSON.stringify(againstComputer(at)));
  if (at === "end" || at === "lost") store.setItem("mordaunted:v1", JSON.stringify(beforeTheEnd(at === "end" ? side : other(side))));
  if (at === "camp" || at === "style" || at === "computer" || at === "rouse" || at === "banner" || at === "reserve" || at === "pinned" || at === "dice" || at === "end" || at === "lost") return;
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
  else if (at === "computer" || at === "pinned" || at in ABOUT || at === "end" || at === "lost") press("[data-battle=skirmish]", /./);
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

/** The statistics page, without the game: the two are never one page on the site, and both have styles for `.st`. */
async function startStats() {
  store.setItem("mordaunted:stats-token", "trial");
  // The page has its own ground, not that of the game.
  document.body.style.background = "";
  const { StatsPage } = await import("../src/stats/StatsPage");
  createRoot(document.getElementById("root")!).render(<StatsPage />);
}

async function start() {
  server.install();
  if (asked === "stats") return startStats();
  prepare(first);
  // Only now: the game reads its storage and the server's address as it loads.
  const [{ MordauntedGame }, { ErrorBoundary }] = await Promise.all([import("../src/game/MordauntedGame"), import("../src/game/ErrorBoundary")]);
  // After the game, whose styles it shows.
  const { StyleSheet } = await import("./StyleSheet");

  function Game({ at, taps, onExit }: { at: Moment; taps: string[]; onExit: () => void }) {
    React.useEffect(() => {
      if (at === "camp" || at === "battles") return tapAll(taps);
      let tries = 0;
      let stop: (() => void) | undefined;
      const t = window.setInterval(() => {
        if (++tries > 100) window.clearInterval(t);
        else if (!document.querySelector(".md-game")) enter(at);
        else if (at !== "end" || finish(tries)) {
          window.clearInterval(t);
          stop = tapAll([...(opens ? [`.md-hand [data-card="${opens}"]`] : []), ...(throws ? throwing(throws) : []), ...taps]);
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
    const game = at === "style" ? <StyleSheet /> : <Game key={n} at={at} taps={taps} onExit={() => go(at)} />;
    if (!q.has("bar")) return game;
    if (first === "dice")
      return (
        <>
          <div className="trial-bar md-root">
            <select aria-label="Voorstel" value={diceLook()} onChange={(e) => (setDiceLook(e.target.value as DiceLook), go("dice"))}>
              <option value="field">1. Slagveld</option>
              <option value="tray">2. Bakje</option>
              <option value="ruler">3. Lat</option>
              <option value="now">Nu in het spel</option>
            </select>
            <select aria-label="Dobbelstenen" value={diceAsked()} onChange={(e) => (q.set("dice", e.target.value), go("dice"))}>
              <option value="1">1 steen</option>
              <option value="2">2 stenen</option>
              <option value="3">3 stenen</option>
              <option value="4">4 stenen</option>
              <option value="blast">Katapult</option>
              <option value="foe">Vijand gooit</option>
            </select>
            <button onClick={() => go("dice")}>Gooi</button>
          </div>
          <div className="trial-game">{game}</div>
        </>
      );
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
