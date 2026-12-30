// The battle's sound and round cues: music, a sound for each event, and the
// start of a round (a banner, the deck shuffled, new cards dealt into the hand).

import * as React from "react";
import { HAND_SIZE, Side } from "./engine/data";
import { GameEvent, GameState } from "./engine/engine";
import { Sfx, musicOutput, onAudioUnlocked, playSfx, unlockAudio, useSoundSettings } from "./audio";
import { ATTACK_END, DICE_ROLL, DICE_STEP, lateBy } from "./attackAnim";
import { CLEARED, still } from "./cardMotion";
import { RAISE_END } from "./bannerAnim";
import { BattleMusic, THEME, prepareHall } from "./music";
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
const LENGTH: Partial<Record<Sfx, number>> = { march: 0.45, flip: 0.25, capture: 0.9, reinforce: 0.7, deal: 0.12, tap: 0.1 };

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

/** The sound of each new event: cards turned over, marching feet, dice, blows and horn calls. */
export function useEventSounds(events: Array<GameEvent & { n: number }>, live: boolean) {
  const last = React.useRef(-1);
  React.useEffect(() => {
    const top = events.reduce((m, e) => Math.max(m, e.n), 0);
    if (last.current < 0 || !live) {
      // The events already on screen when the battle opens make no sound.
      last.current = Math.max(last.current, top);
      return;
    }
    const fresh = events.filter((e) => e.n > last.current);
    last.current = Math.max(last.current, top);
    for (const [sfx, at] of timeline(fresh).sounds) playSfx(sfx, at);
  }, [events, live]);
}

/** Time to read the end of a round on the banner before the next round opens. */
const READ_SCORE = 1.1;

/**
 * The sounds of a batch of events, one after the other, and when everything
 * they show has played out, in seconds: an attack or a banner until the map is still again.
 */
export function timeline(events: GameEvent[]): { sounds: [Sfx, number][]; done: number } {
  const sounds: [Sfx, number][] = [];
  let at = 0;
  let done = 0;
  for (const ev of events) {
    if (ev.kind === "attack") {
      sounds.push(["dice", at]);
      const result: Sfx = ev.result === "miss" ? "miss" : ev.result === "eliminated" || ev.result === "routed" ? "eliminated" : ev.result === "cover" ? "cover" : "hit";
      const late = lateBy([ev]);
      // Of more than one every die knocks as it comes to rest.
      if (ev.rolls.length > 1) ev.rolls.forEach((_, i) => sounds.push(["tap", at + DICE_ROLL + i * DICE_STEP]));
      sounds.push([result, at + late + DICE_ROLL]);
      done = Math.max(done, at + late + ATTACK_END);
      at += late + 1.4;
      continue;
    }
    const sfx: Sfx | undefined =
      ev.kind === "bid" ? "flip" : ev.kind === "move" ? "march" : ev.kind === "capture" ? "capture" : ev.kind === "other" && ev.act ? OTHER[ev.act] : undefined;
    if (!sfx) continue;
    sounds.push([sfx, at]);
    if (ev.kind === "capture") done = Math.max(done, at + RAISE_END);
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

/**
 * Cards that just came into the viewer's hand, in the order they are dealt
 * (they fly in from the deck), and the banner when a new round starts. Both
 * are worked out while rendering, so a new card is drawn with its animation
 * from the very first frame. The sounds follow in an effect.
 */
export function useRoundCues(game: GameState | null, viewer: Side, key: string, justStarted: boolean, live: boolean) {
  const seen = React.useRef<{ key: string; ids: Set<number>; deck: number; round: number } | null>(null);
  const dealt = React.useRef<{ batch: number; order: Map<number, number>; delayed: boolean; banner: RoundBanner | null; wait: number; ending: GameState["events"] }>({ batch: 0, order: new Map(), delayed: false, banner: null, wait: 0, ending: [] });
  if (game && live) {
    const p = game.players[viewer];
    const ids = p.hand.map((c) => c.id);
    const prev = seen.current;
    if (!prev || prev.key !== key) {
      // Another battle (or the other player of a pass-and-play battle): no cards fly in,
      // except at the very start of a battle, which opens with round 1.
      const opening = justStarted && game.round === 1 && game.phase === "bid" && !game.bidReady[viewer];
      dealt.current = {
        batch: dealt.current.batch + 1,
        order: opening ? new Map(ids.map((id, i) => [id, i])) : new Map(),
        delayed: opening,
        banner: opening ? { n: dealt.current.batch + 1, round: 1, reshuffled: false, first: true } : null,
        wait: 0,
        ending: [],
      };
    } else {
      const fresh = ids.filter((id) => !prev.ids.has(id));
      if (fresh.length) {
        const newRound = game.round > prev.round;
        dealt.current = {
          batch: dealt.current.batch + 1,
          order: new Map(fresh.map((id, i) => [id, i])),
          delayed: newRound,
          banner: newRound ? { n: dealt.current.batch + 1, round: game.round, reshuffled: prev.deck < Math.min(fresh.length, HAND_SIZE), first: false } : null,
          // The action that ended the round plays out first: its dice, its result, the end of the round.
          // Of the player's own turn also the cards, on their way to the discard pile.
          wait: newRound ? Math.max(roundWait(game.events), prev.ids.size && !still() ? CLEARED : 0) : 0,
          // What ended the round stays on screen meanwhile, even once the next round's bids clear it.
          ending: newRound ? game.events : [],
        };
      }
    }
    seen.current = { key, ids: new Set(ids), deck: p.deck.length, round: game.round };
  }
  const { batch, order, delayed, banner, wait, ending } = dealt.current;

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
    let at = wait;
    if (banner) {
      playSfx("round", at);
      at += 0.55;
      if (banner.reshuffled) {
        playSfx("shuffle", at);
        at += 0.6;
      }
    }
    for (let i = 0; i < order.size; i++) playSfx("deal", at + i * 0.1);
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
  }, [batch, banner, order, wait]);
  React.useEffect(() => () => window.clearTimeout(pending.current), []);
  React.useEffect(() => {
    if (!shown) return;
    const t = window.setTimeout(() => setShown(null), 2600);
    return () => window.clearTimeout(t);
  }, [shown]);

  // From the first frame of the new round (before the effect above has run) until the last one has played out.
  const waits = !!banner && wait > 0 && order.size > 0 && (played.current !== batch || holding === batch);
  return {
    dealt: order,
    dealDelay: delayed ? wait + 0.55 + (banner?.reshuffled ? 0.6 : 0) : 0,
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
