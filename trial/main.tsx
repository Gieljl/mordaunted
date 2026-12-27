// The trial version: the real game, opened at a chosen moment of a battle. For
// trying out a change on a phone, for screenshots (scripts/shots.mjs) and for
// the test in a real browser (browser.test.ts). It is not part of the site.
//
// The address says what to show (or, in a build, VITE_TRIAL; see README.md):
//   at     bid, wait, orders, foe (online, against a computer called Thoran), computer, tutorial, camp,
//          end, lost (the last order against the computer, won and lost) or rematch (an online battle that is over);
//          style is no moment but the style sheet: everything the screen is made of (StyleSheet.tsx)
//   map    the battlefield's id          side   0 the Alliance, 1 the Shadow
//   round  how far the battle is         bar    a bar on top to go to another moment
//   tap    what to tap once it is open: a CSS selector, more than once for one after the other
//   proof  the proof of the style "Uit de doos" over the game, with its own bar (proof/choices.ts)
//   crowd  the units of one hex: now, tile, fan, zoom or panel; the bar then switches between them
import * as React from "react";
import { createRoot } from "react-dom/client";
import { aiAction } from "../src/game/engine/ai";
import { type Side, other } from "../src/game/engine/data";
import { type Action, applyAction, newGame } from "../src/game/engine/engine";
import { RELEASES } from "../src/game/news";
import { type CrowdLook, setCrowdLook, useCrowdLook } from "../src/game/crowd";
import { useThemeChoice } from "../src/game/theme";
import { Proof } from "./proof/Proof";
import { SCREENS, wear } from "./proof/choices";
import * as server from "./server";
import "./trial.css";

const MOMENTS = {
  bid: "Your bid",
  wait: "Waiting for Thoran's bid",
  orders: "Your orders",
  foe: "Thoran's orders",
  computer: "Against the computer",
  tutorial: "The tutorial",
  camp: "The camp",
  end: "The end: won",
  lost: "The end: lost",
  rematch: "The end, online",
  style: "The style sheet",
};
export type Moment = keyof typeof MOMENTS;

const q = new URLSearchParams(location.search.length > 1 ? location.search : ((import.meta.env.VITE_TRIAL as string | undefined) ?? ""));
const asked = q.get("at");
const proof = q.get("proof");
// Beside the moments the screens of the proof have a name too: battle (with a card open), settings, forces, history.
const screen = SCREENS.find((s) => s.id === asked);
const first: Moment = screen?.at ?? (asked && asked in MOMENTS ? (asked as Moment) : "orders");
const side: Side = q.get("side") === "1" ? 1 : 0;
/** The battlefield; at the end of a battle one that both sides win now and then. */
const mapAt = (at: Moment) => q.get("map") ?? (at === "end" || at === "lost" || at === "rematch" ? "crossroads" : "osgiliath");
const round = Number(q.get("round") ?? 3);

const CROWDS: Record<CrowdLook, string> = { tile: "Groot vak", fan: "Waaier", zoom: "Zoom", panel: "Paneel", now: "Nu" };
const crowds = Object.keys(CROWDS) as CrowdLook[];
setCrowdLook(crowds.find((c) => c === q.get("crowd")) ?? "now");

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

/** The last order of the battle that is on screen: the moments at the end begin just before it. */
let lastOrder: { card: string; act: string } | null = null;

/** A battle against the computer, played from its opening to my orders in round `round`: History and Undo work in it. */
function againstComputer() {
  const map = mapAt("computer");
  for (let seed = 7; seed < 80; seed++) {
    const start = newGame(map, seed);
    const actions: Action[] = [];
    let game = start;
    while (game.phase !== "over" && actions.length < 400) {
      if (game.round >= round && game.phase === "play" && game.active === side && game.players[side].hand.length === 3 && !game.retreat?.length) {
        const now = Date.now();
        return { mode: "ai", ai: "veteran", me: side, start, actions, game, startedAt: now - actions.length * 20_000, times: actions.map((_, i) => now - (actions.length - i) * 20_000) };
      }
      const action = aiAction(game, game.phase === "bid" ? (game.bidReady[0] ? 1 : 0) : game.active);
      if (!action) break;
      game = applyAction(game, action);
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

/** Puts in storage what the game finds there at this moment. */
function prepare(at: Moment) {
  server.stop();
  for (const key of ["mordaunted:v1", "mordaunted:online"]) store.removeItem(key);
  store.setItem("mordaunted:news-seen", RELEASES[0].id);
  if (at === "tutorial") return store.removeItem("mordaunted:tutorial-done");
  store.setItem("mordaunted:tutorial-done", "1");
  if (at === "computer") store.setItem("mordaunted:v1", JSON.stringify(againstComputer()));
  if (at === "end" || at === "lost") store.setItem("mordaunted:v1", JSON.stringify(beforeTheEnd(at === "end" ? side : other(side))));
  if (at === "camp" || at === "style" || at === "computer" || at === "end" || at === "lost") return;
  server.begin(at === "rematch" ? "over" : at, side, mapAt(at), round);
  store.setItem("mordaunted:online", JSON.stringify([server.entry()]));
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
  else if (at === "computer" || at === "end" || at === "lost") press(".md-choice", /Continue/);
  else press(".md-choice", new RegExp(`vs ${server.FOE}`)) || press(".md-tab", /^Battles/);
}

/** Taps these one after the other, each as soon as it is there. Returns how to stop. */
function tapAll(selectors: string[]): () => void {
  const left = [...selectors];
  let tries = 0;
  const t = window.setInterval(() => {
    const target = left[0] && [...document.querySelectorAll<HTMLElement>(left[0])].find((e) => e.checkVisibility({ visibilityProperty: true }));
    if (target) {
      left.shift();
      target.click();
    }
    if (!left.length || ++tries > 100) window.clearInterval(t);
  }, 80);
  return () => window.clearInterval(t);
}

async function start() {
  server.install();
  prepare(first);
  if (proof !== null) wear(proof);
  // Only now: the game reads its storage and the server's address as it loads.
  const [{ MordauntedGame }, { ErrorBoundary }] = await Promise.all([import("../src/game/MordauntedGame"), import("../src/game/ErrorBoundary")]);
  // After the game, whose styles it shows.
  const { StyleSheet } = await import("./StyleSheet");

  function Game({ at, taps, onExit }: { at: Moment; taps: string[]; onExit: () => void }) {
    React.useEffect(() => {
      if (at === "camp") return tapAll(taps);
      let tries = 0;
      let stop: (() => void) | undefined;
      const t = window.setInterval(() => {
        if (++tries > 100) window.clearInterval(t);
        else if (!document.querySelector(".md-game")) enter(at);
        else if (at !== "end" || finish(tries)) {
          window.clearInterval(t);
          stop = tapAll(taps);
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
    const [{ at, taps, n }, setAt] = React.useState({ at: first, taps: screen?.taps ?? q.getAll("tap"), n: 0 });
    const go = (to: Moment, taps: string[] = []) => {
      prepare(to);
      setAt({ at: to, taps, n: n + 1 });
      // First the waiting itself; then Thoran gets going.
      if (to === "wait" || to === "foe") server.letFoeMove(12_000);
    };
    const crowd = useCrowdLook();
    const game = at === "style" ? <StyleSheet /> : <Game key={n} at={at} taps={taps} onExit={() => go(at)} />;
    if (proof !== null && q.has("bar")) return <Proof wearing={proof} screen={screen?.id} go={go}>{game}</Proof>;
    if (!q.has("bar")) return game;
    if (q.has("crowd"))
      return (
        <>
          <div className="trial-bar trial-choice md-root" role="group" aria-label="Voorstel">
            {crowds.map((c) => (
              <button key={c} aria-pressed={crowd === c} onClick={() => setCrowdLook(c)}>
                {CROWDS[c]}
              </button>
            ))}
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
