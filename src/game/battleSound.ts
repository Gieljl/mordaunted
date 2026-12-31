// The battle's sound and round cues: music, a sound for each event, and the
// start of a round (a banner, the deck shuffled, new cards dealt into the hand).
//
// A sound belongs to what is seen. `timeline` gives each its moment from the
// times of the animations, so that a die is heard where it touches the table
// and a horn as its banner is up. What each thing sounds like is in sounds.ts,
// and which sound a unit has in voices.ts.

import * as React from "react";
import { Side } from "./engine/data";
import { GameEvent, GameState } from "./engine/engine";
import { musicOutput, onAudioUnlocked, unlockAudio, useSoundSettings } from "./audio";
import { ATTACK_END, type AttackEvent, lateBy } from "./attackAnim";
import { CLEARED, still } from "./cardMotion";
import { NewCards, dealTimes, dealtIn } from "./deal";
import { lossesBetween } from "./untilLanded";
import { RAISE_DOWN, RAISE_END, RAISE_UP } from "./bannerAnim";
import { mapLook } from "./mapLook";
import { BattleMusic, THEME, prepareHall } from "./music";
import { type Sounding, playSfx, sounding } from "./playSfx";
import { LAND, returnEnds, returnsBetween } from "./returnAnim";
import type { Sfx } from "./sounds";
import { ALL, type Cue, type Seen, attackCues, moveSound } from "./voices";
import { inWorld, useWorld } from "./world";
import { ROMAN_MUSIC } from "./worlds/romanMusic";
import { WW2_MUSIC } from "./worlds/ww2Music";

type IdleWindow = Window & {
  requestIdleCallback?: (cb: () => void, options?: { timeout: number }) => number;
  cancelIdleCallback?: (id: number) => void;
};

/** Run `fn` at the next quiet moment (at the latest after `timeout` ms); returns a cancel function. */
function whenIdle(fn: () => void, timeout: number): () => void {
  const w = window as IdleWindow;
  if (w.requestIdleCallback && w.cancelIdleCallback) {
    const id = w.requestIdleCallback(fn, { timeout });
    return () => w.cancelIdleCallback!(id);
  }
  const id = window.setTimeout(fn, Math.min(timeout, 300));
  return () => window.clearTimeout(id);
}

/**
 * Get the music's hall ready in quiet moments, one piece of work in each, then
 * call `then` in another. Returns a cancel function.
 */
function withHall(then: (out: { ctx: BaseAudioContext; out: AudioNode }) => void): () => void {
  let cancel = () => {};
  const step = () => {
    const out = musicOutput();
    if (!out) return;
    if (prepareHall(out.ctx, out.out)) then(out);
    else cancel = whenIdle(step, 1000);
  };
  cancel = whenIdle(step, 1000);
  return () => cancel();
}

/** Sound may only start after a tap or a key press: wake it on every one (cheap once awake). */
export function useAudioUnlock() {
  React.useEffect(() => {
    const wake = () => unlockAudio();
    window.addEventListener("pointerdown", wake, true);
    window.addEventListener("keydown", wake, true);
    return () => {
      window.removeEventListener("pointerdown", wake, true);
      window.removeEventListener("keydown", wake, true);
    };
  }, []);
}

/** How long the music of a world sounds when it is chosen while no battle plays, in seconds: the first line of it. */
const TASTE = 8;

/** True for a moment after another world is chosen. */
function useNewWorld(): boolean {
  const world = useWorld();
  const [chosen, setChosen] = React.useState(world);
  React.useEffect(() => {
    if (chosen === world) return;
    const id = window.setTimeout(() => setChosen(world), TASTE * 1000);
    return () => window.clearTimeout(id);
  }, [world, chosen]);
  return chosen !== world;
}

/**
 * Music during a `battle`, each world its own; it fades out when the battle ends or the music is switched off.
 * Another world chosen in Settings takes over at once, and outside a battle lets hear how it begins.
 */
export function useBattleMusic(battle: boolean, intensity: number) {
  const { music } = useSoundSettings();
  const world = useWorld();
  const isNew = useNewWorld();
  const playing = battle || isNew;
  const [ready, setReady] = React.useState(false);
  React.useEffect(() => onAudioUnlocked(() => setReady(true)), []);
  const current = React.useRef<BattleMusic | null>(null);
  const level = React.useRef(intensity);
  level.current = intensity;
  // A world that was just chosen is heard from its first note.
  const newWorld = React.useRef(isNew);
  newWorld.current = isNew;
  // Build the music's hall once sound is on, in quiet moments: not while a battle is being set up.
  React.useEffect(() => {
    if (!ready || !music) return;
    return withHall(() => {});
  }, [ready, music]);
  React.useEffect(() => {
    if (!ready || !playing || !music) return;
    let m: BattleMusic | null = null;
    // Start once the battle screen is drawn and the hall is ready: the music fades in anyway.
    const cancel = withHall((out) => {
      m = new BattleMusic(out.ctx, out.out, undefined, inWorld({ middleEarth: THEME, roman: ROMAN_MUSIC, ww2: WW2_MUSIC }));
      m.intensity = level.current;
      current.current = m;
      m.play(newWorld.current ? 0.4 : undefined);
    });
    return () => {
      cancel();
      if (!m) return;
      m.stop();
      if (current.current === m) current.current = null;
    };
  }, [ready, playing, music, world]);
  React.useEffect(() => {
    if (current.current) current.current.intensity = intensity;
  }, [intensity]);
}

/** Roughly how long each sound takes, so the sounds of one action follow each other. */
const LENGTH: Partial<Record<Sfx, number>> = { march: 0.45, stomp: 0.7, wheels: 0.7, tracks: 0.8, flip: 0.25, capture: 0.9, reinforce: 0.7, deal: 0.12, tap: 0.1 };

const OTHER: Partial<Record<string, Sfx>> = {
  reinforce: "reinforce",
  rally: "deal",
  push: "flip",
  fix: "flip",
  conceal: "flip",
  guide: "march",
  hold: "tap",
  fallback: "flip",
  recover: "tap",
};

/** Whether this device asks for no movement: then nothing is played out, and no sound waits for it. */
const noMotion = () => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
/** What of an attack or a banner this device shows now. */
export const seenNow = (): Seen => ({ rolls: !noMotion(), plays: mapLook().attacks && !noMotion() });

const play = (cues: Cue[]) => cues.forEach(([sfx, at, level]) => playSfx(sfx, at, level));

/**
 * The sounds of what the screen plays out between two positions that follow on each other, from now on: the `events`
 * that led from `before` to `game`, and the units that are put back on the board with them.
 */
function soundsBetween(before: GameState | null, game: GameState, events: GameEvent[], seen: Seen): { sounds: Cue[]; done: number } {
  // Units that come back are put down first; one that attacks at once is there before its weapon flies.
  const attacks = events.filter((e): e is AttackEvent => e.kind === "attack");
  const back = before ? returnsBetween(before, game, attacks.length ? { events: attacks } : null) : [];
  const now = performance.now();
  const lands = back.map((r): Cue => ["land", seen.plays ? (r.start - now) / 1000 + LAND / r.rate : 0]);
  const there = seen.plays ? Math.max(0, ...back.filter((r) => r.rate === 1).map((r) => (returnEnds(r) - now) / 1000)) : 0;
  const { sounds, done } = timeline(events, seen, there);
  return { sounds: [...lands, ...sounds], done };
}

/**
 * The sound of what happens in the battle on screen: each new event (cards turned over, marching feet, dice, blows and
 * horn calls), a unit that is put back on the board, and two notes when it is the player's move again.
 *
 * `battle` tells one battle from another, whoever looks at it. What is on screen when a battle opens makes no sound, and
 * neither does an order that is taken back.
 */
export function useBattleSounds(game: GameState | null, live: boolean, battle: string, viewer: Side | null) {
  const heard = React.useRef<{ battle: string; game: GameState | null; viewer: Side | null }>({ battle: "", game: null, viewer });
  React.useEffect(() => {
    const was = heard.current;
    heard.current = { battle, game, viewer };
    if (!game || !live || !was.game || was.battle !== battle || was.game === game || game.eventCount <= was.game.eventCount) return;
    const before = was.game.eventCount;
    const { sounds, done } = soundsBetween(was.game, game, game.events.filter((e) => e.n > before), seenNow());
    play(sounds);
    // The move comes to the player at this screen: said when the order that led to it has played out.
    const mine = (g: GameState) => viewer !== null && g.phase === "play" && g.active === viewer;
    if (mine(game) && was.viewer === viewer && !mine(was.game)) playSfx("yourMove", done + 0.15);
  }, [game, live, battle, viewer]);
}

/** Steps of History that follow each other faster than this (seconds) are run along, as with the frame dragged over the timeline. */
const RUN = 0.12;

/**
 * The sound of History: every order that comes on screen there plays out again (AttackFx.tsx), also after a step back or
 * a jump, and is heard as it does. `shown` is the position on screen, `previous` the one before it, `step` which one it
 * is, `on` while History is open.
 *
 * An order that leaves the screen is cut off, with what was still to come of it. Steps that are run along are silent:
 * the one the run rests on is heard from where it is by then, since no sound comes later than what it belongs to.
 */
export function useStepSounds(shown: GameState | null, previous: GameState | null, step: number, on: boolean) {
  const heard = React.useRef<{ step: number; at: number; of: Sounding | null; wait: number }>({ step: -1, at: -Infinity, of: null, wait: 0 });
  const hush = () => {
    window.clearTimeout(heard.current.wait);
    heard.current.of?.stop();
    heard.current.of = null;
  };
  React.useEffect(() => {
    const was = heard.current;
    if (!on || !shown) {
      hush();
      was.step = -1;
      return;
    }
    if (was.step === step) return;
    hush();
    const now = performance.now();
    const run = (now - was.at) / 1000 < RUN;
    was.step = step;
    was.at = now;
    const events = previous ? shown.events.filter((e) => e.n > previous.eventCount) : shown.events;
    const { sounds } = soundsBetween(previous, shown, events, seenNow());
    const of = (was.of = sounding());
    if (!run) return sounds.forEach(([sfx, at, level]) => of.play(sfx, at, level));
    // Still there after a moment: the run rests here. What has been by then is not made up for.
    was.wait = window.setTimeout(() => {
      const late = (performance.now() - now) / 1000;
      for (const [sfx, at, level] of sounds) if (at >= late) of.play(sfx, at - late, level);
    }, RUN * 1000);
    // Only another step sounds, not another look at the same one.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, on]);
  React.useEffect(() => hush, []);
}

/** Time to read the end of a round on the banner before the next round opens. */
const READ_SCORE = 1.1;
/** The horn of a banner has its long note 0.24 s in (sounds.ts): it falls as the new banner is up. */
const CALL_LEAD = 0.24;
/** After an attack the next thing is heard this much later than it landed. */
const AFTER_ATTACK = 1.4;

/**
 * The sounds of a batch of events, one after the other, and when everything
 * they show has played out, in seconds: an attack or a banner until the map is still again.
 *
 * `seen`: what of it this device shows (all of it, unless told otherwise). `there`: when the units that come back in
 * this batch are on the board: only then one of them marches on.
 */
export function timeline(events: GameEvent[], seen: Seen = ALL, there = 0): { sounds: Cue[]; done: number } {
  const sounds: Cue[] = [];
  let at = 0;
  let done = 0;
  let raised = 0;
  for (let i = 0; i < events.length; i++) {
    const ev = events[i];
    if (ev.kind === "attack") {
      // A Blast is one throw at every unit of the hex: its dice roll together, and it lands once.
      const thrown = [ev];
      for (let next = events[i + 1]; next?.kind === "attack" && next.side === ev.side && next.unit === ev.unit; next = events[i + 1]) {
        thrown.push(next);
        i++;
      }
      const late = lateBy(thrown);
      for (const [sfx, t, level] of attackCues(thrown, seen)) sounds.push([sfx, at + t, level]);
      done = Math.max(done, at + late + ATTACK_END);
      at += late + AFTER_ATTACK;
      continue;
    }
    if (ev.kind === "capture") {
      // The banner goes up from the moment of the order, or once the unit that raises it is back on the board
      // (bannerAnim.ts), each next one a little later.
      const from = there + raised++ * 0.3;
      if (seen.plays) sounds.push(["hoist", from + RAISE_DOWN], ["capture", from + RAISE_UP - CALL_LEAD]);
      else sounds.push(["capture", at]);
      done = Math.max(done, at + RAISE_END);
      at += LENGTH.capture!;
      continue;
    }
    if (ev.kind === "move") at = Math.max(at, there);
    const sfx: Sfx | undefined = ev.kind === "bid" ? "flip" : ev.kind === "move" ? moveSound(ev.side, ev.unit) : ev.kind === "other" && ev.act ? OTHER[ev.act] : undefined;
    if (!sfx) continue;
    sounds.push([sfx, at]);
    at += LENGTH[sfx] ?? 0.3;
  }
  return { sounds, done: Math.max(done, at) };
}

/**
 * How long a new round waits after the action that ended the last one: until
 * that action has played out (dice rolled, moves and captures heard) and the
 * end of the round could be read. The message about it is there from the start,
 * so both go on at once: an attack or a banner takes long enough to read it too.
 */
export function roundWait(events: GameEvent[]): number {
  const end = events.findIndex((e) => e.kind === "score");
  if (end < 0) return 0;
  const before = events.slice(0, end);
  const { done } = timeline(before);
  return before.some((e) => e.kind === "attack" || e.kind === "capture") ? Math.max(done, READ_SCORE) : done + READ_SCORE;
}

export interface RoundBanner {
  /** Changes every time, so the banner plays again. */
  n: number;
  round: number;
  /** The discard pile was shuffled into a new deck to draw these cards. */
  reshuffled: boolean;
  /** The first round of a new battle. */
  first: boolean;
}

/** The banner of a new round comes first, and then its cards; cards from an order wait until its own card is on its way (s). */
const BANNER = 0.55;
const DRAWS = 0.3;
const NO_CARDS: NewCards = { batch: 0, order: new Map(), first: 0, start: 0, newRound: false, back: false };

/**
 * Cards that just came into the viewer's hand, in the order they are dealt
 * (they fly in from the draw pile: deal.ts), and the banner when a new round
 * starts. Both are worked out while rendering, so a new card is not seen in the
 * hand before it has come there. The sounds follow in an effect.
 */
export function useRoundCues(game: GameState | null, viewer: Side, key: string, justStarted: boolean, live: boolean) {
  const seen = React.useRef<{ key: string; game: GameState } | null>(null);
  const dealt = React.useRef<{ cards: NewCards; banner: RoundBanner | null; wait: number; ending: GameState["events"] }>({ cards: NO_CARDS, banner: null, wait: 0, ending: [] });
  if (game && live && (seen.current?.game !== game || seen.current.key !== key)) {
    const ids = game.players[viewer].hand.map((c) => c.id);
    const prev = seen.current;
    const batch = dealt.current.cards.batch + 1;
    const inOrder = (list: number[]) => new Map(list.map((id, i) => [id, i]));
    if (!prev || prev.key !== key) {
      // Another battle (or the other player of a pass-and-play battle): no cards fly in,
      // except at the very start of a battle, which opens with round 1.
      const opening = justStarted && game.round === 1 && game.phase === "bid" && !game.bidReady[viewer];
      dealt.current = {
        cards: opening ? { batch, order: inOrder(ids), first: ids.length, start: BANNER, newRound: true, back: false } : { ...NO_CARDS, batch },
        banner: opening ? { n: batch, round: 1, reshuffled: false, first: true } : null,
        wait: 0,
        ending: [],
      };
    } else {
      const was = prev.game.players[viewer];
      const [held, played] = [was.hand, was.played].map((cards) => new Set(cards.map((c) => c.id)));
      const fresh = ids.filter((id) => !held.has(id));
      if (fresh.length) {
        const newRound = game.round > prev.game.round;
        // What a hit took from the draw pile in the same order is not drawn.
        const first = was.deck.length - (lossesBetween(prev.game, game)?.[viewer].deck.length ?? 0);
        const back = !newRound && fresh.some((id) => played.has(id));
        // The action that ended the round plays out first: its dice, its result, the end of the round.
        // Of the player's own turn also the cards, on their way to the discard pile.
        const wait = newRound ? Math.max(roundWait(game.events), held.size && !still() ? CLEARED : 0) : 0;
        dealt.current = {
          cards: { batch, order: inOrder(fresh), first: back ? fresh.length : first, start: newRound ? wait + BANNER : back ? 0 : DRAWS, newRound, back },
          banner: newRound ? { n: batch, round: game.round, reshuffled: first < fresh.length, first: false } : null,
          wait,
          // What ended the round stays on screen meanwhile, even once the next round's bids clear it.
          ending: newRound ? game.events : [],
        };
      }
    }
    seen.current = { key, game };
  }
  const { cards, banner, wait, ending } = dealt.current;
  const { batch, order } = cards;

  const [shown, setShown] = React.useState<RoundBanner | null>(null);
  /** The batch whose round banner is still waiting for the last round to play out. */
  const [holding, setHolding] = React.useState(0);
  const played = React.useRef(0);
  const pending = React.useRef(0);
  React.useEffect(() => {
    if (!batch || played.current === batch) return;
    const first = played.current === 0 && !banner;
    played.current = batch;
    if (first || !order.size) return;
    if (banner) playSfx("round", wait);
    const { leaves, mixes } = dealTimes(order.size, cards.first);
    if (mixes !== null) playSfx("shuffle", cards.start + mixes);
    for (const at of leaves) playSfx("deal", cards.start + at);
    window.clearTimeout(pending.current);
    setHolding(0);
    if (!banner) return;
    if (!wait) {
      setShown(banner);
      return;
    }
    // The banner waits too, until the last round has played out; a newer batch takes its place.
    setHolding(batch);
    pending.current = window.setTimeout(() => {
      setHolding(0);
      setShown(banner);
    }, wait * 1000);
  }, [batch, banner, cards, wait]);
  React.useEffect(() => () => window.clearTimeout(pending.current), []);
  React.useEffect(() => {
    if (!shown) return;
    const t = window.setTimeout(() => setShown(null), 2600);
    return () => window.clearTimeout(t);
  }, [shown]);

  // From the first frame of the new round (before the effect above has run) until the last one has played out.
  const waits = !!banner && wait > 0 && order.size > 0 && (played.current !== batch || holding === batch);
  return {
    cards,
    /** From then on the last of the new cards lies in the hand (s after they came). */
    dealtBy: cards.start + dealtIn(order.size, cards.first),
    banner: shown,
    /** The events that ended the last round, while the next round waits for them to play out. */
    ending: waits && ending.length ? ending : null,
  };
}

/** A fanfare at the end of the battle, once. */
export function useEndSound(over: boolean, won: boolean | null, live: boolean) {
  const was = React.useRef(over);
  React.useEffect(() => {
    if (over && !was.current && live) playSfx(won === false ? "defeat" : "victory");
    was.current = over;
  }, [over, won, live]);
}
