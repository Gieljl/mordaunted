/** @jsxImportSource ./words */
// The cards of the enemy on the table: what it played this turn, open, and its two piles, both closed.
import * as React from "react";
import { CardBack, SmallCard } from "./CardPicture";
import { REST, still } from "./cardMotion";
import { Side } from "./engine/data";
import { Card, GameState } from "./engine/engine";
import { SIDES } from "./world";

/** How long the cards of a finished turn take to their discard pile (ms). */
const AWAY = 480;
/** How long a card takes to its place beside the piles (ms). */
const LAYS = 600;

interface FoeTable { deck: number; discard: number; played: Card[]; /** The turn is over: they are on their way to the discard pile. */ leaves: boolean }

/** How many cards the enemy has on each pile. Online its bid is among its closed cards until both are turned over. */
export const foeTable = (game: GameState, foe: Side, online: boolean): FoeTable => {
  const p = game.players[foe];
  return { deck: p.deck.length - (online && game.phase === "bid" && game.bidReady[foe] ? 1 : 0), discard: p.discard.length, played: p.played, leaves: false };
};

/** The enemy's cards as they lie on the table: after its last order all of them lie there a moment, and then go to the discard pile together. */
export function useFoeTable(game: GameState | null, foe: Side, key: string, { live, online }: { live: boolean; online: boolean }): FoeTable | null {
  const seen = React.useRef<{ key: string; game: GameState | null }>({ key: "", game: null });
  /** The table at the end of its turn, until it is cleared. */
  const end = React.useRef<{ id: number; table: FoeTable } | null>(null);
  const [, again] = React.useReducer((n: number) => n + 1, 0);
  if (game && seen.current.game !== game) {
    const { key: was, game: old } = seen.current;
    seen.current = { key, game };
    if (!live || was !== key || !old || still()) end.current = null;
    else {
      const [a, b] = [old.players[foe], game.players[foe]];
      if (b.played.length) end.current = null;
      else if (a.played.length) {
        // The last card goes with them: it came last to the discard pile, or (once that is shuffled) it is the one that left the hand.
        const known = new Set([...a.discard, ...a.played].map((c) => c.id));
        const last = b.discard.filter((c) => !known.has(c.id)).at(-1) ?? a.hand.find((c) => c.id > 0 && !b.hand.some((d) => d.id === c.id));
        end.current = { id: (end.current?.id ?? 0) + game.eventCount, table: { ...foeTable(old, foe, online), played: last ? [...a.played, last] : a.played } };
      }
    }
  }
  const id = end.current?.id;
  React.useEffect(() => {
    if (id === undefined) return;
    const go = window.setTimeout(() => {
      if (end.current?.id === id) end.current.table = { ...end.current.table, leaves: true };
      again();
    }, LAYS + REST);
    const done = window.setTimeout(() => {
      if (end.current?.id === id) end.current = null;
      again();
    }, LAYS + REST + AWAY);
    return () => (window.clearTimeout(go), window.clearTimeout(done));
  }, [id]);
  return game && (end.current?.table ?? foeTable(game, foe, online));
}

const ASKEW = [1.5, -2, 2.5, -1];

/** One of its piles, closed: the draw pile a neat stack, the discard pile laid down loosely. */
const Pile = ({ of, n, side }: { of: "deck" | "discard"; n: number; side: Side }) => {
  const text = `${SIDES[side].name}: ${of === "deck" ? "draw" : "discard"} pile, ${n} card${n === 1 ? "" : "s"}, closed`;
  return (
    <div className={`md-foe-pile md-foe-${of}${n ? "" : " md-foe-none"}`} role="img" aria-label={text} title={text}>
      <b>{n}</b>
      <i>
        {Array.from({ length: Math.min(3, Math.max(1, n)) }, (_, i) => (
          <span key={i}>{n > 0 && <CardBack side={side} />}</span>
        ))}
      </i>
    </div>
  );
};

export function FoeCards({ table, side, away, open, onOpen }: { table: FoeTable; side: Side; away?: boolean; open: boolean; onOpen: () => void }) {
  const { deck, discard, played, leaves } = table;
  const n = played.length;
  return (
    <div className={`md-foe${away ? " md-map-piles-away" : ""}`} data-side={side} style={{ "--n": n } as React.CSSProperties}>
      {n > 0 && (
        <button className={leaves ? "md-foe-played md-foe-leaves" : "md-foe-played"} onClick={onOpen} aria-expanded={open} aria-label={`${SIDES[side].name} played ${n} card${n === 1 ? "" : "s"}. ${open ? "Close" : "Look at them"}`} title="The cards the enemy played this turn: tap to look at them">
          {played.map((c, i) => (
            <span key={c.id} style={{ rotate: `${ASKEW[i % 4]}deg`, "--i": n - 1 - i, "--k": i } as React.CSSProperties}>
              <SmallCard type={c.type} side={side} />
              <span className="md-foe-back"><CardBack side={side} /></span>
            </span>
          ))}
        </button>
      )}
      <div className="md-foe-piles">
        <Pile of="discard" n={discard} side={side} />
        <Pile of="deck" n={deck} side={side} />
      </div>
    </div>
  );
}
