import * as React from "react";
import { Glyph } from "./Glyph";
import { CARDS, CARD_TYPES, CardType, SIDES, Side, UnitId, cardDef, getScenario, goalOf, other } from "./engine/data";
import { GameState, strength, unitOf } from "./engine/engine";
import { sideInk } from "./theme";

/** Every unit's cards. Drawn again only when the battle moves on, not on every tap. */
export const Forces = React.memo(
  ForcesTable,
  (a, b) => a.game === b.game && a.viewer === b.viewer && a.when === b.when,
);

/** `when`: in Analyse, the moment these forces are from. */
export function ForcesTable({ game, viewer, when, onInfo }: { game: GameState; viewer: Side; when?: string; onInfo: (t: CardType, side: Side) => void }) {
  const sc = getScenario(game.scenarioId);
  return (
    <div className="md-forces">
      {when && <p className="md-forces-when" role="status">{when}</p>}
      {[viewer, other(viewer)].map((side) => {
        const p = game.players[side];
        const mine = side === viewer;
        return (
          <section key={side}>
            <h3 style={{ color: sideInk(side) }}>
              {SIDES[side].name} {mine ? "(you)" : "(enemy)"}
            </h3>
            <p className="md-muted">
              {mine ? `Deck ${p.deck.length}, discard ${p.discard.length}.` : `${p.hand.length} card${p.hand.length === 1 ? "" : "s"} in hand.`}
              {goalOf(sc, side) === null && (sc.roundCap !== undefined ? ` Holds out for ${sc.roundCap} rounds.` : " Wins by pinning.")}
            </p>
            <table>
              <thead>
                <tr>
                  <th>Card</th>
                  <th title="Cards in deck, hand and discard">In play</th>
                  <th title="Reinforcements still available; for Dread, the supply">Reserve</th>
                  <th>Lost</th>
                </tr>
              </thead>
              <tbody>
                {CARD_TYPES.map((type) => {
                  const inPlay = strength(game, side, type);
                  // A card this army has never had (such as the siege engine in a battle begun before it came): no row.
                  if (!inPlay && !p.reserve[type] && !p.lost[type]) return null;
                  const off = CARDS[type].role === "unit" && unitOf(game, side, type as UnitId).hex < 0;
                  const routed = CARDS[type].role === "unit" && !!unitOf(game, side, type as UnitId).routed;
                  return (
                    <tr key={type} className={off ? "md-off" : undefined} onClick={() => onInfo(type, side)}>
                      <td>
                        <span className="md-chip" style={{ background: SIDES[side].color }}>
                          <Glyph type={type} side={side} size={18} />
                        </span>
                        {/* The whole row takes a tap; the keyboard needs a button. */}
                        <button className="md-force-name">{cardDef(type, side).name}</button>
                      </td>
                      <td>
                        {inPlay}
                        {off && <span className="md-off-tag" title="Off the board: play one of its cards, or reinforce it, to return at the camp">off</span>}
                        {routed && <span className="md-off-tag" title="Routed: play one of its cards, or reinforce it, to rally it where it stands">routed</span>}
                      </td>
                      <td className={p.reserve[type] > 0 ? "md-reserve" : undefined}>
                        {p.reserve[type]}
                      </td>
                      <td>{p.lost[type]}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </section>
        );
      })}
    </div>
  );
}
