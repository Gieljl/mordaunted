// The trial version: the real game, opened at a chosen moment of a battle. For
// trying out a change on a phone, for screenshots (scripts/shots.mjs) and for
// the test in a real browser (browser.test.ts). It is not part of the site.
//
// The address says what to show (or, in a build, VITE_TRIAL; see README.md):
//   at     bid, wait, orders, foe (online, against a computer called Thoran), computer, tutorial or camp
//   map    the battlefield's id          side   0 the Alliance, 1 the Shadow
//   round  how far the battle is         bar    a bar on top to go to another moment
//   crowd  the units of one hex: now, fan, zoom or panel; the bar then switches between them
import * as React from "react";
import { createRoot } from "react-dom/client";
import { aiAction } from "../src/game/engine/ai";
import type { Side } from "../src/game/engine/data";
import { type Action, applyAction, newGame } from "../src/game/engine/engine";
import { RELEASES } from "../src/game/news";
import { type CrowdLook, setCrowdLook, useCrowdLook } from "../src/game/crowd";
import { useThemeChoice } from "../src/game/theme";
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
};
type Moment = keyof typeof MOMENTS;

const q = new URLSearchParams(location.search.length > 1 ? location.search : ((import.meta.env.VITE_TRIAL as string | undefined) ?? ""));
const asked = q.get("at") as Moment | null;
const first: Moment = asked && asked in MOMENTS ? asked : "orders";
const map = q.get("map") ?? "osgiliath";
const side: Side = q.get("side") === "1" ? 1 : 0;
const round = Number(q.get("round") ?? 3);

const CROWDS: Record<CrowdLook, string> = { fan: "Uitwaaieren", zoom: "Inzoomen", panel: "Paneel", now: "Nu" };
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

/** A battle against the computer, played from its opening to my orders in round `round`: History and Undo work in it. */
function againstComputer() {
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

/** Puts in storage what the game finds there at this moment. */
function prepare(at: Moment) {
  server.stop();
  for (const key of ["mordaunted:v1", "mordaunted:online"]) store.removeItem(key);
  store.setItem("mordaunted:news-seen", RELEASES[0].id);
  if (at === "tutorial") return store.removeItem("mordaunted:tutorial-done");
  store.setItem("mordaunted:tutorial-done", "1");
  if (at === "computer") store.setItem("mordaunted:v1", JSON.stringify(againstComputer()));
  if (at === "camp" || at === "computer") return;
  server.begin(at, side, map, round);
  store.setItem("mordaunted:online", JSON.stringify([server.entry()]));
}

function press(selector: string, text: RegExp): boolean {
  const button = [...document.querySelectorAll<HTMLElement>(selector)].find((b) => text.test(b.textContent!.trim()));
  button?.click();
  return !!button;
}

/** One step from the camp towards the battle: called until the battle is on screen. */
function enter(at: Moment) {
  if (at === "tutorial") press("button", /tutorial/i);
  else if (at === "computer") press(".md-choice", /Continue/);
  else press(".md-choice", new RegExp(`vs ${server.FOE}`)) || press(".md-tab", /^Battles/);
}

async function start() {
  server.install();
  prepare(first);
  // Only now: the game reads its storage and the server's address as it loads.
  const [{ MordauntedGame }, { ErrorBoundary }] = await Promise.all([import("../src/game/MordauntedGame"), import("../src/game/ErrorBoundary")]);

  function Game({ at, onExit }: { at: Moment; onExit: () => void }) {
    React.useEffect(() => {
      if (at === "camp") return;
      let tries = 0;
      const t = window.setInterval(() => {
        if (document.querySelector(".md-game") || ++tries > 60) window.clearInterval(t);
        else enter(at);
      }, 50);
      return () => window.clearInterval(t);
    }, [at]);
    return (
      <ErrorBoundary>
        <MordauntedGame onExit={onExit} />
      </ErrorBoundary>
    );
  }

  function Trial() {
    useThemeChoice();
    const [{ at, n }, setAt] = React.useState({ at: first, n: 0 });
    const go = (to: Moment) => {
      prepare(to);
      setAt({ at: to, n: n + 1 });
      // First the waiting itself; then Thoran gets going.
      if (to === "wait" || to === "foe") server.letFoeMove(12_000);
    };
    const game = <Game key={n} at={at} onExit={() => go(at)} />;
    const crowd = useCrowdLook();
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
