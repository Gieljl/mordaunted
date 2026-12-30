/** @jsxImportSource ./words */
import * as React from "react";
import { SmallCard } from "./CardPicture";
import { OrderCard, OrderLine, OrderNote } from "./OrderCard";
import { CARDS, CardType, Side, UnitId } from "./engine/data";
import { GameState, reinforceable, strength, unitOf } from "./engine/engine";
import { cardDef } from "./world";

/** The picks after a tap on a card: one more of it, or none once there is no room or no card for another. */
export function tapped(picks: CardType[], type: CardType, max: number, reserve: number): CardType[] {
  const n = picks.filter((t) => t === type).length;
  if (picks.length < max && n < reserve) return [...picks, type];
  if (n) return picks.filter((t) => t !== type);
  // Room for one card only: it takes the place of the other.
  return max === 1 ? [type] : picks;
}

/** The order to take cards from the reserve (Summon, Entmoot, ...): the reserve lies on the card itself, and a tap picks from it. */
export function ReinforceOrder({ game, side, role, name, who, max, pool, preset, onConfirm, onBack }: {
  game: GameState;
  side: Side;
  role: string;
  name: string;
  who: string;
  max: number;
  pool?: CardType[];
  /** The tutorial's picks: offered as they are, when they can all be had. */
  preset?: CardType[];
  onConfirm: (picks: CardType[]) => void;
  onBack: () => void;
}) {
  const { reserve } = game.players[side];
  const open = reinforceable(game, side, pool);
  const count = (picks: CardType[], t: CardType) => picks.filter((x) => x === t).length;
  const fixed = preset && preset.length <= max && preset.every((t) => open.includes(t) && count(preset, t) <= reserve[t]) ? preset : null;
  const [picks, setPicks] = React.useState<CardType[]>(fixed ?? []);
  const chosen = [...new Set(picks)];
  const called = (t: CardType) => cardDef(t, side).name;
  /** Units off the board join once their card is played, routed ones rally. */
  const unit = (t: CardType) => (CARDS[t].role === "unit" ? unitOf(game, side, t as UnitId) : null);
  const back = chosen.filter((t) => (unit(t)?.hex ?? 0) < 0);
  const rally = chosen.filter((t) => !!unit(t)?.routed);
  const full = picks.length >= max;
  const last = picks[picks.length - 1];
  const units = (n: CardType[], one: string, more: string) => (n.length === 1 ? `${called(n[0])} ${one}` : `${n.length} units ${more}`);
  // A tutorial begun before GameState.joinOnPlay still puts them in the camp at once.
  const later = !!game.joinOnPlay;
  const note = back.length && rally.length
    ? later
      ? `${units(rally, "rallies now.", "rally now.")} ${units(back, "comes once you play its card.", "come once you play their cards.")}`
      : `${back.length + rally.length} units come back at your camp or rally.`
    : back.length
      ? later
        ? units(back, "comes to your camp once you play its card.", "come to your camp once you play their cards.")
        : units(back, "comes back at your camp.", "come back at your camp.")
      : rally.length
        ? units(rally, "rallies on the spot.", "rally on the spot.")
        : !last
          ? "From your reserve to your discard pile."
          : !full && count(picks, last) < reserve[last]
            ? "Tap a card again for one more of it."
            : "Tap a picked card again to put it back.";
  return (
    <OrderCard
      act="reinforce"
      side={side}
      role={role}
      name={name}
      who={who}
      back={{ label: "Back", title: "Choose another action", onClick: onBack }}
      confirm={{ title: "Take these cards", disabled: !picks.length, onClick: () => onConfirm(picks) }}
      above={
        <div className="md-reserve" role="group" aria-label="Your reserve">
          {(fixed ? chosen : open).map((type) => {
            const n = count(picks, type);
            const inPlay = strength(game, side, type);
            const off = (unit(type)?.hex ?? 0) < 0;
            return (
              <button
                key={type}
                data-type={type}
                className={`md-reserve-card${reserve[type] - n > 1 ? " md-reserve-more" : ""}`}
                aria-pressed={n > 0}
                aria-disabled={(full && !n && max > 1) || !!fixed || undefined}
                aria-label={`${called(type)}: ${n ? `${n} picked, ` : ""}${reserve[type]} in reserve, ${inPlay} in play${off ? ", off the board" : ""}`}
                title={`${called(type)}: ${cardDef(type, side).actions.map((a) => a.name).join(", ")}. ${reserve[type]} in reserve.`}
                onClick={() => !fixed && setPicks(tapped(picks, type, max, reserve[type]))}
              >
                <SmallCard type={type} side={side} />
                <span className="md-reserve-in">{off ? "off" : `${inPlay} in play`}</span>
                {n > 0 && <b className="md-reserve-n">+{n}</b>}
              </button>
            );
          })}
        </div>
      }
    >
      {/* Short, whatever is picked: the words keep one height (order.css), so that the cards stay under your finger. */}
      <OrderLine>
        {fixed ? "The coach has picked these cards for you." : picks.length ? `${picks.length} of ${max} card${max === 1 ? "" : "s"} picked.` : `Pick ${max === 1 ? "a card" : `up to ${max} cards`}.`}
      </OrderLine>
      {!fixed && <OrderNote>{note}</OrderNote>}
    </OrderCard>
  );
}
