/** @jsxImportSource ./words */
// What both armies bring to a battlefield, before a battle there: the table of Forces, as a battle shows it.
import * as React from "react";
import { Cards, ForceRow } from "./ForcesTable";
import { CARD_TYPES, CardType, Side } from "./engine/data";
import { newGame } from "./engine/engine";
import { sideInk } from "./theme";
import { SIDES, getScenario, useWorld } from "./world";

/**
 * Both armies beside each other as they start on a battlefield: the cards of each deck in the colour of their side, the
 * reserve blank, and under a unit's name whether it is off the board at the start. `reinforcements`: with the giants.
 */
export function FieldForces({ scenario, reinforcements, onInfo }: { scenario: string; reinforcements: boolean; onInfo: (t: CardType, side: Side) => void }) {
  useWorld();
  const game = React.useMemo(() => newGame(scenario, 1, { reinforcements }), [scenario, reinforcements]);
  const count = (cards: Partial<Record<CardType, number>>) => CARD_TYPES.reduce((n, type) => n + (cards[type] ?? 0), 0);
  return (
    <div className="md-forces md-forces-start">
      <p className="md-forces-when">
        <b>{getScenario(scenario).name}.</b> Both armies as the battle starts.
      </p>
      <p className="md-forces-key">
        <span><Cards n={1} as="play" /> In play</span>
        <span><Cards n={1} as="reserve" /> Reserve</span>
      </p>
      {([0, 1] as Side[]).map((side) => {
        const p = game.players[side];
        return (
          <section key={side} style={{ "--name": sideInk(side), "--side": SIDES[side].color } as React.CSSProperties}>
            <h3>{SIDES[side].name}</h3>
            <p className="md-muted">{`${p.deck.length + p.hand.length} cards in play, ${count(p.reserve)} in reserve.`}</p>
            <ul>
              {CARD_TYPES.map((type) => (
                <ForceRow key={type} game={game} side={side} type={type} start onInfo={onInfo} />
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
