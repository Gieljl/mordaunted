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

/** PROPOSALS, only until one is chosen (trial/main.tsx has the switch): how the cards of a unit are shown. */
export const LOOKS = { nu: "Streepjes", rij: "Kaartjes", getal: "Met getal", score: "Als score" };
export type Look = keyof typeof LOOKS;
let look: Look = "nu";
const listeners = new Set<() => void>();
export const setLook = (to: Look) => ((look = to), listeners.forEach((l) => l()));
const useLook = () => React.useSyncExternalStore((l) => (listeners.add(l), () => void listeners.delete(l)), () => look);
type Kind = "play" | "reserve" | "lost";
const Row = ({ n, as }: { n: number; as: Kind }) => (n > 6 ? <><i className={`fl-card fl-${as}`} /><b className="fl-times">{n}</b></> : <>{Array.from({ length: n }, (_, i) => <i key={i} className={`fl-card fl-${as}`} />)}</>);
const Num = ({ n, as }: { n: number; as: Kind }) => <i className={`fl-num fl-${as}${n ? "" : " fl-none"}`}>{n || ""}</i>;
function Proposal({ look, play, reserve, lost }: { look: Look; play: number; reserve: number; lost: number }) {
  if (look === "rij") return <span className="fl-row"><Row n={play} as="play" /><Row n={reserve} as="reserve" /><Row n={lost} as="lost" /></span>;
  if (look === "getal") return <span className="fl-nums"><Num n={play} as="play" /><Num n={reserve} as="reserve" /><Num n={lost} as="lost" /></span>;
  return <span className="fl-score">{lost > 0 && <s className="fl-gone">{lost}</s>}<b>{play}</b><small>/{play + reserve + lost}</small></span>;
}
const ProposalKey = ({ look }: { look: Look }) =>
  look === "score" ? (
    <><span><span className="fl-score"><b>3</b><small>/5</small></span> In play, of all</span><span><span className="fl-score"><s className="fl-gone">1</s></span> Lost</span></>
  ) : (
    <>{(["play", "reserve", "lost"] as const).map((as, i) => <span key={as}>{look === "rij" ? <i className={`fl-card fl-${as}`} /> : <i className={`fl-num fl-${as}`}>{i ? i : 3}</i>} {["In play", "Reserve", "Lost"][i]}</span>)}</>
  );

/** More cards than this of a kind (the supply of Dread): a number and one card. */
const ROW = 5;
/** So many small cards beside each other: those in play are printed, those in reserve lie blank, a lost one is struck out. */
const Cards = ({ n, as }: { n: number; as: "play" | "reserve" | "lost" }) =>
  n > ROW ? (
    <span className="md-many">
      {n}
      <i className={`md-one md-one-${as}`} />
    </span>
  ) : (
    <>
      {Array.from({ length: n }, (_, i) => (
        <i key={i} className={`md-one md-one-${as}`} />
      ))}
    </>
  );

/**
 * Both armies beside each other, a row for each unit with its cards as small cards. `when`: in Analyse, the moment
 * these forces are from.
 */
export function ForcesTable({ game, viewer, when, onInfo }: { game: GameState; viewer: Side; when?: string; onInfo: (t: CardType, side: Side) => void }) {
  const sc = getScenario(game.scenarioId);
  const look = useLook();
  return (
    <div className={`md-forces fl-is-${look}`}>
      {when && <p className="md-forces-when" role="status">{when}</p>}
      <p className="md-forces-key">
        {look !== "nu" ? <ProposalKey look={look} /> : <>
        <span><Cards n={1} as="play" /> In play</span>
        <span><Cards n={1} as="reserve" /> Reserve</span>
        <span><Cards n={1} as="lost" /> Lost</span>
        </>}
      </p>
      {[viewer, other(viewer)].map((side) => {
        const p = game.players[side];
        const mine = side === viewer;
        return (
          <section key={side} style={{ "--name": sideInk(side) } as React.CSSProperties}>
            <h3>
              {SIDES[side].name} <small>{mine ? "(you)" : "(enemy)"}</small>
            </h3>
            <p className="md-muted">
              {mine ? `Deck ${p.deck.length}, discard ${p.discard.length}.` : `${p.hand.length} card${p.hand.length === 1 ? "" : "s"} in hand.`}
              {goalOf(sc, side) === null && (sc.roundCap !== undefined ? ` Holds out for ${sc.roundCap} rounds.` : " Wins by pinning.")}
            </p>
            <ul>
              {CARD_TYPES.map((type) => {
                const [inPlay, reserve, lost] = [strength(game, side, type), p.reserve[type], p.lost[type]];
                // A card this army has never had (such as the siege engine in a battle begun before it came): no row.
                if (!inPlay && !reserve && !lost) return null;
                const unit = CARDS[type].role === "unit" ? unitOf(game, side, type as UnitId) : null;
                const state = unit && unit.hex < 0 ? "off the board" : unit?.routed ? "routed" : null;
                const { name } = cardDef(type, side);
                return (
                  <li key={type}>
                    <button
                      className={unit && unit.hex < 0 ? "md-force md-off" : "md-force"}
                      onClick={() => onInfo(type, side)}
                      aria-label={`${name}: ${inPlay} in play, ${reserve} in reserve, ${lost} lost${state ? `, ${state}` : ""}`}
                      title={state === "routed" ? "Routed: play one of its cards, or reinforce it, to rally it where it stands" : state ? "Off the board: play one of its cards, or reinforce it, to return at the camp" : undefined}
                    >
                      <span className="md-chip" style={{ background: SIDES[side].color }}>
                        <Glyph type={type} side={side} size={18} />
                      </span>
                      <span className="md-force-name">
                        {look === "getal" ? <>{name.replace(/ [ABC]$/, "")}<span className="fl-letter">{name.match(/ [ABC]$/)?.[0]}</span></> : name}
                        {state && <small>{state}</small>}
                      </span>
                      <span className="md-force-cards">
                        {look !== "nu" ? <Proposal look={look} play={inPlay} reserve={reserve} lost={lost} /> : <>
                        <Cards n={inPlay} as="play" />
                        <Cards n={reserve} as="reserve" />
                        <Cards n={lost} as="lost" />
                        </>}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
