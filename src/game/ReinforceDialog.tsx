import * as React from "react";
import { SmallCard } from "./CardPicture";
import { Modal } from "./Modal";
import { Sign } from "./Sign";
import { CARDS, CardType, Side, UnitId, cardDef } from "./engine/data";
import { GameState, reinforceable, strength, unitOf } from "./engine/engine";

/** The cards to take from the reserve. */
export function ReinforceDialog({
  game,
  side,
  title,
  max,
  pool,
  preset,
  onConfirm,
  onClose,
}: {
  game: GameState;
  side: Side;
  title: string;
  max: number;
  pool?: CardType[];
  /** The tutorial's picks: offered as they are, when they can all be had. */
  preset?: CardType[];
  onConfirm: (picks: CardType[]) => void;
  onClose: () => void;
}) {
  const p = game.players[side];
  const open = reinforceable(game, side, pool);
  const fixed =
    preset && preset.length <= max && preset.every((t) => open.includes(t) && preset.filter((x) => x === t).length <= p.reserve[t]) ? preset : null;
  const [picks, setPicks] = React.useState<CardType[]>(fixed ?? []);
  const types = fixed ? [...new Set(fixed)] : open;
  const count = (t: CardType) => picks.filter((x) => x === t).length;
  return (
    <Modal title={`${title}: pick ${max === 1 ? "1 card" : `up to ${max} cards`}`} onClose={onClose} wide>
      {fixed && <p className="md-why">Tutorial: the coach has picked these cards for you. Press Add.</p>}
      <p className="md-muted">
        Picked cards go to your discard pile and join your deck at the next reshuffle. More cards of a unit means it acts more often and survives more hits. A unit that is off the board returns at your camp (the tent mark).
      </p>
      <div className="md-pick-list">
        {types.map((type) => {
          const def = cardDef(type, side);
          const n = count(type);
          return (
            <div key={type} className={n ? "md-pick md-pick-on" : "md-pick"}>
              <SmallCard type={type} side={side} width={54} />
              <div className="md-pick-text">
                <b>{def.name}</b>
                <span>{def.actions.map((a) => a.name).join(" · ")}</span>
                <span className="md-muted">
                  In play {strength(game, side, type)} · reserve {p.reserve[type] - n}
                </span>
                {CARDS[type].role === "unit" && unitOf(game, side, type as UnitId).hex < 0 && (
                  <span className="md-return">
                    Off the board: returns at your camp
                  </span>
                )}
                {CARDS[type].role === "unit" && !!unitOf(game, side, type as UnitId).routed && (
                  <span className="md-return">
                    Routed: rallies where it stands
                  </span>
                )}
              </div>
              <div className="md-stepper">
                <button onClick={() => setPicks((ps) => { const i = ps.indexOf(type); return ps.filter((_, j) => j !== i); })} disabled={!n || !!fixed} aria-label={`Remove ${def.name}`} title={`One ${def.name} card less`}>
                  <Sign of="minus" />
                </button>
                <b>{n}</b>
                <button onClick={() => setPicks((ps) => [...ps, type])} disabled={!!fixed || picks.length >= max || n >= p.reserve[type]} aria-label={`Add ${def.name}`} title={`One ${def.name} card more`}>
                  <Sign of="plus" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
      {/* Kept in view at the foot of the dialog: on a short phone the list runs below the screen. */}
      <div className="md-row md-modal-foot">
        <button className="md-btn" onClick={onClose}>
          Back
        </button>
        <button className="md-btn md-primary" disabled={!picks.length} onClick={() => onConfirm(picks)}>
          {max === 1 ? "Add card" : !picks.length ? "Add cards" : `Add ${picks.length} card${picks.length === 1 ? "" : "s"}`}
        </button>
      </div>
    </Modal>
  );
}
