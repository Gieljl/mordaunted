/** @jsxImportSource ./words */
import * as React from "react";
import { Glyph } from "./Glyph";
import { CARDS, CARD_TYPES, CardType, Side, UnitId, goalOf, other } from "./engine/data";
import { GameState, strength, unitOf } from "./engine/engine";
import { SIDES, cardDef, getScenario, useWorld } from "./world";
import { sideInk } from "./theme";

/** Every unit's cards. Drawn again only when the battle moves on, not on every tap. */
export const Forces = React.memo(
  ForcesTable,
  (a, b) => a.game === b.game && a.viewer === b.viewer && a.deck === b.deck && a.discard === b.discard && a.when === b.when,
);

/** More cards than this of a kind (the supply of Dread): a number and one card. */
const ROW = 5;
/** So many small cards over each other: in play in the colour of their side, blank in reserve, grey and askew when lost. */
export const Cards = ({ n, as }: { n: number; as: "play" | "reserve" | "lost" }) =>
  n > ROW ? (
    <span className="md-many">
      <i className={`md-one md-one-${as}`} />
      {n}
    </span>
  ) : (
    <>
      {Array.from({ length: n }, (_, i) => (
        <i key={i} className={`md-one md-one-${as}`} />
      ))}
    </>
  );

/** A unit or a kind of card of one army: its sign, its name and its cards. `start`: before the battle, when nothing is lost yet. */
export function ForceRow({ game, side, type, start, onInfo }: { game: GameState; side: Side; type: CardType; start?: boolean; onInfo: (t: CardType, side: Side) => void }) {
  const p = game.players[side];
  const [inPlay, reserve, lost] = [strength(game, side, type), p.reserve[type], p.lost[type]];
  // A card this army has never had (such as the siege engine in a battle begun before it came): no row.
  if (!inPlay && !reserve && !lost) return null;
  const unit = CARDS[type].role === "unit" ? unitOf(game, side, type as UnitId) : null;
  const state = unit && unit.hex < 0 ? "off the board" : unit?.routed ? "routed" : null;
  const { name } = cardDef(type, side);
  return (
    <li>
      <button
        className={unit && unit.hex < 0 ? "md-force md-off" : "md-force"}
        onClick={() => onInfo(type, side)}
        aria-label={`${name}: ${inPlay} in play, ${reserve} in reserve${start ? "" : `, ${lost} lost`}${state ? `, ${state}` : ""}`}
        title={state === "routed" ? "Routed: play one of its cards, or reinforce it, to rally it where it stands" : state ? (inPlay ? "Off the board: play one of its cards and it comes to its camp" : "Off the board: reinforce it, then play its card and it comes to its camp") : undefined}
      >
        <span className="md-chip" style={{ background: SIDES[side].color }}>
          <Glyph type={type} side={side} size={18} />
        </span>
        <span className={name.length > 16 ? "md-force-name md-force-long" : "md-force-name"}>
          {name}
          {state && <small>{state}</small>}
        </span>
        <span className="md-force-cards">
          <Cards n={inPlay} as="play" />
          <Cards n={reserve} as="reserve" />
          <Cards n={lost} as="lost" />
        </span>
      </button>
    </li>
  );
}

/**
 * Both armies beside each other, a row for each unit with its cards as small cards. `deck` and `discard`: how many cards
 * the viewer's two piles show. `when`: in Analyse, the moment these forces are from.
 */
export function ForcesTable({ game, viewer, deck, discard, when, onInfo }: { game: GameState; viewer: Side; deck: number; discard: number; when?: string; onInfo: (t: CardType, side: Side) => void }) {
  useWorld();
  const sc = getScenario(game.scenarioId);
  return (
    <div className="md-forces">
      {when && <p className="md-forces-when" role="status">{when}</p>}
      <p className="md-forces-key">
        <span><Cards n={1} as="play" /> In play</span>
        <span><Cards n={1} as="reserve" /> Reserve</span>
        <span><Cards n={1} as="lost" /> Lost</span>
      </p>
      {[viewer, other(viewer)].map((side) => {
        const p = game.players[side];
        const mine = side === viewer;
        return (
          <section key={side} style={{ "--name": sideInk(side), "--side": SIDES[side].color } as React.CSSProperties}>
            <h3>
              {SIDES[side].name} <small>{mine ? "(you)" : "(enemy)"}</small>
            </h3>
            <p className="md-muted">
              {mine ? `Deck ${deck}, discard ${discard}.` : `${p.hand.length} card${p.hand.length === 1 ? "" : "s"} in hand.`}
              {goalOf(sc, side) === null && (sc.roundCap !== undefined ? ` Holds out for ${sc.roundCap} rounds.` : " Wins by pinning.")}
            </p>
            <ul>
              {CARD_TYPES.map((type) => (
                <ForceRow key={type} game={game} side={side} type={type} onInfo={onInfo} />
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
