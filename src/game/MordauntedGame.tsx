import * as React from "react";
import "./mordaunted.css";
import {
  ActionId,
  ActionSpec,
  CARDS,
  ARMOR,
  CARD_TYPES,
  KIND_NAME,
  SQUAD_COLOR_NAMES,
  SQUADS,
  actName,
  cardDef,
  lookName,
  ROUND_CAP,
  START_DECK,
  START_RESERVE,
  STATIC_TOTAL,
  totalVp,
  CardType,
  DIE,
  SCENARIOS,
  SIDES,
  Side,
  TERRAIN,
  UNIT_IDS,
  UnitId,
  distance,
  getScenario,
  kindOf,
  other,
} from "./engine/data";
import {
  Action,
  Card,
  GameEvent,
  GameState,
  Option,
  actingUnit,
  applyAction,
  attackOdds,
  cardOptions,
  isHit,
  isPinned,
  newGame,
  newPaths,
  reinforceable,
  scoutCost,
  strength,
  unitsAt,
  unitOf,
} from "./engine/engine";
import { aiAction } from "./engine/ai";
import { FactionMark, Glyph, MordauntedLogo, PennantIcon, AnalyseIcon, ChatIcon, ClockIcon, LogIcon } from "./Glyph";
import { MapView } from "./MapView";
import { TUTORIAL, TutorialStep, cardTypeOf, newTutorialGame } from "./tutorial";
import { Spotlight } from "./Spotlight";
import {
  CLOCKS,
  Clock,
  ChatMessage,
  LinkCode,
  LinkStatus,
  MatchView,
  OnlineEntry,
  api,
  clearUrl,
  connect,
  forgetGame,
  gameFromUrl,
  inviteUrl,
  isStandalone,
  lastFoeChat,
  linkFromUrl,
  listGames,
  markChatSeen,
  noteView,
  onlineAvailable,
  playerName,
  refreshGames,
  registerWorker,
  reusePush,
  saveGame,
  setPlayerName,
  sharedToApp,
  sortGames,
  timeLeft,
  unreadChat,
  watchGames,
} from "./online";
import { FeedbackForm, FeedbackIcon } from "./Feedback";
import { ChatPanel, chatName } from "./Chat";
import { JoinBox, JoinScreen, Lobby, OnlineList, OnlineOptions, PushSwitch, SeatLink, SeatScreen } from "./OnlineScreens";
import { BookIcon, ButtonGuide, GearIcon, SettingsPanel, View } from "./Settings";
import { useAudioUnlock, useBattleMusic, useEndSound, useEventSounds, useRoundCues } from "./battleSound";

type Mode = "ai" | "hotseat" | "online";

/** What starting a battle asks for; clock and side only matter online. */
interface StartChoice {
  scenario: string;
  mode: Mode;
  clock: Clock;
  side: Side | "random";
}

interface Saved {
  mode: Mode;
  /** Position before the first action; with `actions` it rebuilds any earlier position. */
  start: GameState;
  actions: Action[];
  game: GameState;
  /** Tutorial progress: current step, and the number of actions when the last waiting step was done. */
  tutorial?: { step: number; mark: number };
}

const commit = (prev: Saved, action: Action): Saved => ({
  ...prev,
  game: applyAction(prev.game, action),
  actions: [...prev.actions, action],
});

const STORAGE_KEY = "mordaunted:v1";
const VIEW_KEY = "mordaunted:view";

const loadView = (): View => {
  try {
    return localStorage.getItem(VIEW_KEY) === "beginner" ? "beginner" : "advanced";
  } catch {
    return "advanced";
  }
};

/** A number per battle start, so that a new battle (even the same tutorial again) is told apart from the last one. */
const startIds = new WeakMap<object, number>();
let nextStartId = 1;
const startId = (start: object) => {
  let id = startIds.get(start);
  if (!id) {
    id = nextStartId++;
    startIds.set(start, id);
  }
  return id;
};
const NO_EVENTS: GameState["events"] = [];

function loadSaved(): Saved | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const saved = JSON.parse(raw) as Saved;
    if (!saved.start || !Array.isArray(saved.actions) || !Array.isArray(saved.game?.events) || !Array.isArray(saved.game?.paths)) return null;
    return saved;
  } catch {
    return null;
  }
}

/** Set once the player has gone through the whole tutorial on this device. */
const TUTORIAL_DONE_KEY = "mordaunted:tutorial-done";
const loadTutorialDone = () => {
  try {
    return localStorage.getItem(TUTORIAL_DONE_KEY) === "1";
  } catch {
    return false;
  }
};

/** Opened as …/play/?tutorial, the homepage's tutorial link: go straight into the tutorial. */
const OPENED_FOR_TUTORIAL = typeof location !== "undefined" && new URLSearchParams(location.search).has("tutorial");
/** Text shared to the app (Android's share sheet) that holds no invite: say so on the online tab. */
const SHARED_NO_LINK = typeof location !== "undefined" && onlineAvailable && sharedToApp() && !linkFromUrl();

/** A fresh tutorial battle. */
function newTutorialSave(): Saved {
  const start = newTutorialGame();
  return { mode: "ai", start, actions: [], game: start, tutorial: { step: 0, mark: 0 } };
}

/** A tutorial with steps still to go. */
const inTutorial = (s: Saved | null) => !!s?.tutorial && s.tutorial.step < TUTORIAL.length && s.game.phase !== "over";

/**
 * What the game opens with. From the tutorial link: an unfinished tutorial
 * goes on, a battle in progress is not thrown away without asking, and
 * otherwise a new tutorial starts at once. Without it: the start screen.
 */
function opening(): { saved: Saved | null; inSetup: boolean; askTutorial: boolean } {
  const saved = loadSaved();
  if (!OPENED_FOR_TUTORIAL) return { saved, inSetup: true, askTutorial: false };
  if (inTutorial(saved)) return { saved, inSetup: false, askTutorial: false };
  if (saved && saved.game.phase !== "over") return { saved, inSetup: true, askTutorial: true };
  return { saved: newTutorialSave(), inSetup: false, askTutorial: false };
}

const pct = (x: number) => `${Math.round(x * 100)}%`;

// ------------------------------------------------------------ small parts

function Modal({ title, onClose, children, wide }: { title: string; onClose?: () => void; children: React.ReactNode; wide?: boolean }) {
  return (
    <div className="md-backdrop" onClick={onClose}>
      <div className={wide ? "md-modal md-modal-wide" : "md-modal"} role="dialog" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <header>
          <h2>{title}</h2>
          {onClose && (
            <button className="md-icon" onClick={onClose} aria-label="Close" title="Close">
              ✕
            </button>
          )}
        </header>
        <div className="md-modal-body">{children}</div>
      </div>
    </div>
  );
}

/**
 * A panel that slides in over the map (from the bottom or the left) and slides
 * back out when closed. While it slides out it keeps showing its last content.
 */
function Slide({ show, from, className, children }: { show: boolean; from: "bottom" | "left"; className?: string; children?: React.ReactNode }) {
  const last = React.useRef<React.ReactNode>(children);
  if (show) last.current = children;
  const [mounted, setMounted] = React.useState(show);
  const [open, setOpen] = React.useState(false);
  React.useEffect(() => {
    if (show) {
      setMounted(true);
      let inner = 0;
      const outer = requestAnimationFrame(() => {
        inner = requestAnimationFrame(() => setOpen(true));
      });
      return () => {
        cancelAnimationFrame(outer);
        cancelAnimationFrame(inner);
      };
    }
    setOpen(false);
    const t = window.setTimeout(() => setMounted(false), 280);
    return () => window.clearTimeout(t);
  }, [show]);
  if (!mounted && !show) return null;
  return (
    <div className={`md-slide md-slide-${from}${open && show ? " md-slide-open" : ""}${className ? ` ${className}` : ""}`} aria-hidden={!show}>
      {show ? children : last.current}
    </div>
  );
}

/** A small d10 for dice counts. */
const DieIcon = () => (
  <svg viewBox="0 0 12 12" width="11" height="11" aria-hidden="true">
    <path d="M6 .8L11 4.6 6 11.2 1 4.6z" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
    <path d="M1 4.6L6 6.4 11 4.6M6 6.4v4.8" fill="none" stroke="currentColor" strokeWidth="1" />
  </svg>
);
/** A small card for card counts. */
const CardIcon = () => (
  <svg viewBox="0 0 12 12" width="11" height="11" aria-hidden="true">
    <rect x="2.5" y="1" width="7" height="10" rx="1.2" fill="none" stroke="currentColor" strokeWidth="1.4" />
  </svg>
);
/** A small hex for move distances. */
const HexIcon = () => (
  <svg viewBox="0 0 12 12" width="11" height="11" aria-hidden="true">
    <path d="M6 .8l4.6 2.6v5.2L6 11.2 1.4 8.6V3.4z" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
  </svg>
);

/** The one number worth showing next to an action's name: dice rolled, cards gained, or hexes moved. */
function ActChip({ spec }: { spec: ActionSpec }) {
  let icon: React.ReactNode = null;
  let n = 0;
  let label = "";
  if (spec.dice) {
    icon = <DieIcon />;
    n = spec.dice;
    label = `${n} dice`;
  } else if ((spec.id === "reinforce" || spec.id === "rally") && spec.n) {
    icon = <CardIcon />;
    n = spec.n;
    label = `${n} cards`;
  } else if ((spec.id === "move" || spec.id === "guide") && spec.n && spec.n > 1) {
    icon = <HexIcon />;
    n = spec.n;
    label = `${n} hexes`;
  }
  if (!icon) return null;
  return (
    <span className="md-actchip" title={label} aria-label={label}>
      {n}
      {icon}
    </span>
  );
}

function CardFace({ card, side, selected, tag, dim, easy, deal, onClick }: { card: Card; side: Side; selected?: boolean; tag?: string; dim?: boolean; easy?: boolean; deal?: number; onClick?: () => void }) {
  const def = cardDef(card.type, side);
  const style = { "--side": SIDES[side].color, ...(deal !== undefined ? { "--deal": deal } : {}) } as React.CSSProperties;
  return (
    <button
      className={`md-card md-role-${def.role}${selected ? " md-card-sel" : ""}${dim ? " md-card-dim" : ""}${deal !== undefined ? " md-card-dealt" : ""}`}
      style={style}
      onClick={onClick}
      aria-pressed={selected}
      aria-label={`${def.name}, initiative ${def.initiative}`}
      title={tag ? `${def.name}: ${tag.toLowerCase()}` : `${def.name} · initiative ${def.initiative}${def.actions.length ? ` · ${def.actions.map((a) => a.name).join(", ")}` : " · no actions"}`}
      data-card={card.type}
    >
      <span className="md-init">{def.initiative}</span>
      <span className="md-card-glyph">
        <Glyph type={card.type} side={side} size={30} />
      </span>
      <span className="md-card-name">{def.name}</span>
      {easy && <span className="md-card-acts">{def.actions.map((a) => a.name).join(" · ") || "No action"}</span>}
      {tag && <span className="md-card-tag">{tag}</span>}
    </button>
  );
}

function CardInfo({ type, side }: { type: CardType; side: Side }) {
  const def = cardDef(type, side);
  return (
    <div className="md-info">
      <p className="md-info-stats">
        <span className="md-initbox">{def.initiative}</span> initiative
        {def.role === "unit" && (
          <>
            <span className="md-shieldbox">{ARMOR[type as UnitId]}</span> armour
          </>
        )}
      </p>
      <p className="md-muted">{def.blurb}</p>
      <dl className="md-info-acts">
        {def.actions.map((a) => (
          <React.Fragment key={a.id}>
            <dt>
              {a.name} <ActChip spec={a} />
            </dt>
            <dd>{a.text}</dd>
          </React.Fragment>
        ))}
      </dl>
      {!def.actions.length && <p>No actions. Bid it for initiative or discard it.</p>}
      {def.actions.length > 0 && <p className="md-muted md-info-foot">Instead of an action you can always discard the card, or let it fall back to your reserve. As a bid, only the initiative number counts.</p>}
    </div>
  );
}

/** Every unit's cards. Drawn again only when the battle moves on, not on every tap. */
const Forces = React.memo(
  ForcesTable,
  (a, b) => a.game === b.game && a.viewer === b.viewer,
);

function ForcesTable({ game, viewer, onInfo }: { game: GameState; viewer: Side; onInfo: (t: CardType, side: Side) => void }) {
  const sc = getScenario(game.scenarioId);
  return (
    <div className="md-forces">
      {[viewer, other(viewer)].map((side) => {
        const p = game.players[side];
        const mine = side === viewer;
        return (
          <section key={side}>
            <h3 style={{ color: SIDES[side].ink }}>
              {SIDES[side].name} {mine ? "(you)" : "(enemy)"}
            </h3>
            <p className="md-muted">
              Controls {p.vp} of {totalVp(sc)} VP (goal {sc.target})
              {mine ? ` · deck ${p.deck.length} · discard ${p.discard.length} · played ${p.played.length}` : ` · ${p.hand.length} in hand`}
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
                  const off = CARDS[type].role === "unit" && unitOf(game, side, type as UnitId).hex < 0;
                  return (
                    <tr key={type} className={off ? "md-off" : undefined} onClick={() => onInfo(type, side)}>
                      <td>
                        <span className="md-chip" style={{ background: SIDES[side].color }}>
                          <Glyph type={type} side={side} size={18} />
                        </span>
                        {cardDef(type, side).name}
                      </td>
                      <td>
                        {inPlay}
                        {off && <span className="md-off-tag" title="Off the board: reinforce to return at the camp">off</span>}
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

const LogList = React.memo(function LogList({ game }: { game: GameState }) {
  return (
    <ol className="md-log">
      {game.log
        .slice(-60)
        .reverse()
        .map((entry, i) => (
          <li key={game.log.length - i} style={entry.side === null ? undefined : { borderColor: SIDES[entry.side].color }}>
            <span className="md-muted">R{entry.round}</span> {entry.text}
          </li>
        ))}
    </ol>
  );
});

/** One attack: the d10s tumble for a moment, then show their result. */
function AttackRow({ ev }: { ev: Extract<GameEvent, { kind: "attack" }> }) {
  const reduce = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const [rolling, setRolling] = React.useState(!reduce);
  const [faces, setFaces] = React.useState(() => ev.rolls.map(() => Math.floor(Math.random() * DIE)));
  React.useEffect(() => {
    if (!rolling) return;
    const spin = window.setInterval(() => setFaces(ev.rolls.map(() => Math.floor(Math.random() * DIE))), 80);
    const stop = window.setTimeout(() => setRolling(false), 900);
    return () => {
      window.clearInterval(spin);
      window.clearTimeout(stop);
    };
  }, [rolling, ev.rolls]);
  const label = { miss: "Miss", hit: "Hit: card removed", eliminated: "Hit: unit off the board", cover: "Hit: takes cover" }[ev.result];
  return (
    <>
      <span>
        <b style={{ color: SIDES[ev.side].ink }}>{SIDES[ev.side].name} {cardDef(ev.unit, ev.side).name}</b>: {actName(ev.unit, ev.suppress ? "suppress" : "shoot", ev.side)} at {cardDef(ev.target, other(ev.side)).name}
      </span>
      <span className="md-dice" aria-label={rolling ? "Rolling" : `Rolled ${ev.rolls.join(", ")}`}>
        {(rolling ? faces : ev.rolls).map((r, i) => (
          <i key={i} className={rolling ? "md-die md-die-rolling" : isHit(r, ev.need) ? "md-die md-die-hit" : "md-die"}>{r}</i>
        ))}
        <span className="md-muted">need {ev.need}+ or 0</span>
      </span>
      <b className={rolling ? "md-muted" : ev.result === "miss" ? "md-miss" : "md-hit"}>{rolling ? "Rolling…" : label}</b>
    </>
  );
}

function ReinforceDialog({ game, side, title, max, pool, onConfirm, onClose }: { game: GameState; side: Side; title: string; max: number; pool?: CardType[]; onConfirm: (picks: CardType[]) => void; onClose: () => void }) {
  const [picks, setPicks] = React.useState<CardType[]>([]);
  const p = game.players[side];
  const types = reinforceable(game, side, pool);
  const count = (t: CardType) => picks.filter((x) => x === t).length;
  const isOff = (t: CardType) => CARDS[t].role === "unit" && unitOf(game, side, t as UnitId).hex < 0;
  return (
    <Modal title={`${title}: pick up to ${max}`} onClose={onClose} wide>
      <p className="md-muted">
        Picked cards go to your discard pile and join your deck at the next reshuffle. More cards of a unit means it acts more often and survives more hits. A unit that is off the board returns at your camp (the tent mark).
      </p>
      <div className="md-pick-list">
        {types.map((type) => {
          const def = cardDef(type, side);
          const n = count(type);
          return (
            <div key={type} className={n ? "md-pick md-pick-on" : "md-pick"}>
              <span className="md-chip md-chip-lg" style={{ background: SIDES[side].color }}>
                <Glyph type={type} side={side} size={26} />
              </span>
              <div className="md-pick-text">
                <b>
                  {def.name} <span className="md-muted">· initiative {def.initiative}</span>
                </b>
                <span>{def.actions.map((a) => a.name).join(" · ")}</span>
                <span className="md-muted">
                  In play {strength(game, side, type)} · reserve {p.reserve[type] - n}
                </span>
                {CARDS[type].role === "unit" && unitOf(game, side, type as UnitId).hex < 0 && (
                  <span className="md-return">
                    Off the board: returns at your camp
                  </span>
                )}
              </div>
              <div className="md-stepper">
                <button onClick={() => setPicks((ps) => { const i = ps.indexOf(type); return ps.filter((_, j) => j !== i); })} disabled={!n} aria-label={`Remove ${def.name}`} title={`One ${def.name} card less`}>
                  −
                </button>
                <b>{n}</b>
                <button onClick={() => setPicks((ps) => [...ps, type])} disabled={picks.length >= max || n >= p.reserve[type]} aria-label={`Add ${def.name}`} title={`One ${def.name} card more`}>
                  +
                </button>
              </div>
            </div>
          );
        })}
      </div>
      <div className="md-row">
        <button className="md-btn" onClick={onClose}>
          Back
        </button>
        <button className="md-btn md-primary" disabled={!picks.length} onClick={() => onConfirm(picks)}>
          Add {picks.length} card{picks.length === 1 ? "" : "s"}
        </button>
      </div>
    </Modal>
  );
}

/** "4 of the 6 victory points" for a map. */
const goalText = (id: string) => {
  const sc = getScenario(id);
  return `${sc.target} of the ${totalVp(sc)} victory points`;
};

/** A name for both factions at once: "Spearmen | Orc Warband", or one name when they agree. */
const both = (a: string, b: string) => (a === b ? a : `${a} | ${b}`);
/** Both factions' names for one action of a card type. */
const bothAct = (type: CardType, act: ActionId) => both(actName(type, act, 0), actName(type, act, 1));
/** Cards of a type per side at the start: in the deck plus the reserve. */
const cardsOf = (type: CardType) => (START_DECK[type] ?? 0) + (START_RESERVE[type] ?? 0);

/** The rulebook's chapters, for the contents at the top. */
const CHAPTERS: [string, string][] = [
  ["rb-round", "Each round"],
  ["rb-units", "Cards and units"],
  ["rb-control", "Control"],
  ["rb-end", "End of the battle"],
  ["rb-paths", "Paths"],
  ["rb-attacks", "Attacks"],
  ["rb-fallback", "Fall Back"],
  ["rb-camp", "Camp"],
  ["rb-dread", "Cover and Dread"],
  ["rb-terrain", "Terrain"],
  ["rb-buttons", "The buttons"],
];

function Rules() {
  const look = (l: Parameters<typeof lookName>[0]) => both(lookName(l, 0), lookName(l, 1));
  const go = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  return (
    <div className="md-rules">
      <section className="md-brief" aria-labelledby="rb-brief">
        <h3 id="rb-brief">The rules in brief</h3>
        <ol>
          <li>
            <b>Bid.</b> Each round both sides draw 4 cards and secretly bid one. The higher initiative gives orders first.
          </li>
          <li>
            <b>Orders.</b> Play your other cards one at a time: march, attack, open paths with your scouts, call up the reserves.
          </li>
          <li>
            <b>Win.</b> Capture objectives with your infantry. Control the goal and you win at once; an enemy with no infantry on the board at the end of a round is pinned and loses.
          </li>
        </ol>
      </section>
      <nav className="md-toc" aria-label="Chapters">
        {CHAPTERS.map(([id, name]) => (
          <button key={id} onClick={() => go(id)}>
            {name}
          </button>
        ))}
      </nav>
      <p>
        The {SIDES[0].full} and the {SIDES[1].full} fight over the objectives of a small vale. Both sides play by exactly the same rules; only their names and looks differ. Your deck of cards is both your orders and the strength of your host.
      </p>
      <h3 id="rb-round">Each round</h3>
      <ol>
        <li><b>Bid.</b> Both players draw 4 cards and secretly bid one. The higher initiative number goes first and takes the initiative (the button in the middle of the top bar, in the holder's colour). On a tie, the holder keeps it and goes first. Bid cards are discarded. In round 1 the token goes to a random player.</li>
        <li><b>Orders.</b> The leader plays all remaining cards one at a time, choosing one action per card (or discarding it, or letting it fall back). Then the other player does the same.</li>
      </ol>
      <h3 id="rb-units">Cards and units</h3>
      <p>Your host has three companies, A, B and C, each with {KIND_NAME.rifles.toLowerCase()}, {KIND_NAME.pathfinder.toLowerCase()} and {KIND_NAME.heavy.toLowerCase()}, plus one {KIND_NAME.marksman.toLowerCase()}. A unit card orders the matching token on the map. Only infantry can capture objectives. Names are given as Alliance | Shadow.</p>
      <ul>
        <li><b>{KIND_NAME.rifles}: {look("rifles")}</b> (initiative {CARDS.riflesA.initiative}, {cardsOf("riflesA")} cards per company): {bothAct("riflesA", "move")} 1 hex, {bothAct("riflesA", "shoot")} with 2 dice, or {bothAct("riflesA", "capture")} to capture the objective it stands on.</li>
        <li><b>{KIND_NAME.pathfinder}: {look("pathfinder")}</b> (initiative {CARDS.pathA.initiative}, {cardsOf("pathA")} cards per company): {bothAct("pathA", "move")} up to 2 hexes and open paths, {bothAct("pathA", "shoot")} with 1 die, {bothAct("pathA", "fix")} (remove 1 Dread in your hand from the game and draw 1 card) or {bothAct("pathA", "conceal")} (put 1 Dread from the enemy's supply on the enemy's discard pile).</li>
        <li><b>{KIND_NAME.heavy}: {look("heavy")}</b> (initiative {CARDS.heavyA.initiative}, {cardsOf("heavyA")} cards per company): {bothAct("heavyA", "move")} 1 hex, {bothAct("heavyA", "shoot")} with 2 dice, or {bothAct("heavyA", "suppress")} with 4 dice (a hit removes no card but drives the target into cover).</li>
        <li><b>{KIND_NAME.marksman}: {look("marksman")}</b> (initiative {CARDS.marksman.initiative}, {cardsOf("marksman")} cards): {bothAct("marksman", "move")} 1 hex, also without a path, or {bothAct("marksman", "shoot")} with 3 dice.</li>
      </ul>
      <p>Command cards have no token:</p>
      <ul>
        <li><b>{look("major")}</b> (initiative {CARDS.major.initiative}, 1 card): {bothAct("major", "reinforce")}: add 3 cards of your choice from your reserve, or {bothAct("major", "rally")}: draw 2 cards now and play them this turn.</li>
        <li><b>{look("captain")}</b> (initiative {CARDS.captain.initiative}, 1 card): {bothAct("captain", "reinforce")}: add 1 card of your choice, or {bothAct("captain", "guide")}: move any one of your units (not taking cover) 1 hex.</li>
        <li><b>{look("adjutant")} A, B, C</b> (initiative {CARDS.adjutantA.initiative}, 1 per company): {bothAct("adjutantA", "reinforce")}: add 2 cards of its own company, or {bothAct("adjutantA", "push")}: take 1 card of its company that you played this round (not your bid) back into your hand, to play it again.</li>
      </ul>
      <p>
        Your starting deck holds the command cards, 1 infantry and 1 scouts card for companies A and B, and {START_DECK.static} Dread. All other unit cards wait in your reserve, ready to be called in. Only the infantry and scouts of companies A and B start on the map, each company together on one hex; company C, the archers and the hero join at your camp (the tent mark) when you reinforce them ({look("adjutant")} C brings in company C). Tokens are parchment counters with a rim in their side's colour: round for the {SIDES[0].name}, a square with cut corners for the {SIDES[1].name}. The emblem sits on the top half; below it the letter on the coloured disc shows the company and the shield its armour. Companies: {SQUADS.map((q) => `${q} ${SQUAD_COLOR_NAMES[q]}`).join(", ")}.
      </p>
      <h3 id="rb-control">Control</h3>
      <p>Capturing an objective raises your banner on it: its pennant takes your colour, you control it and its value counts as your victory points. It stays yours when your units leave. The enemy can take control by capturing the hex with its own infantry, even while your units stand on it: the pennant changes colour and you lose those points. Units may move onto and through hexes with enemy units.</p>
      <p>Goals: {SCENARIOS.map((sc) => `on ${sc.name} control ${goalText(sc.id)}`).join("; ")}.</p>
      <h3 id="rb-end">End of the battle</h3>
      <p>The battle ends in one of two ways:</p>
      <ul>
        <li><b>The goal.</b> Your victory points are the values of the objectives you control right now (the numbers on their pennants). As soon as you control the goal or more, you win at once, without completing the round.</li>
        <li><b>Pinning the enemy.</b> If your opponent has no infantry ({look("rifles")}) on the board at the end of a round, you have pinned the enemy and you win. Infantry knocked off the board can still return at the camp through Reinforce before the round ends. If both sides are pinned, the side with the most victory points wins; on a tie, the holder of the initiative.</li>
      </ul>
      <p>Should neither happen, the battle stops after round {ROUND_CAP} and the side controlling the most victory points wins.</p>
      <h3 id="rb-paths">Paths</h3>
      <p>Scouts ({look("pathfinder")}) move freely. Infantry and archers may only enter hexes on your paths, marked in your colour with boot prints for the {SIDES[0].name} and a jagged spearhead for the {SIDES[1].name}. The hero ({look("marksman")}) does not need a path either, but does not make one. You start with paths on your start hexes, your camp and every hex next to them; every hex your scouts enter (their route included) joins them for good. For each new path marker your scouts place, take 1 Dread from your own supply and put it on your discard pile; if the supply runs short, take as many as are left.</p>
      <h3 id="rb-attacks">Attacks</h3>
      <p>Roll the listed number of ten-sided dice (d10, numbered 0 to 9). A die hits when it rolls the target's defence or higher, and a 0 always hits, whatever the defence. Defence is the unit's armour (5, or 6 for scouts and heroes), plus the cover of its hex, plus the distance: count the hexes up to and including the defender's hex, not the attacker's own hex (adjacent is +1, two hexes away +2). Any enemy unit can be attacked: there is no range limit. A hit removes one of that unit's cards for good: from the hand if there is one, otherwise from the discard pile, otherwise from the deck. Cards played this round are safe: they only reach the discard pile at the end of the round. If no card can be taken, the unit leaves the board. The dots along the bottom of a token's rim show how many cards it has.</p>
      <h3 id="rb-fallback">Fall Back</h3>
      <p>Instead of an action, any card except Dread can <b>Fall Back</b>: return it to your reserve. It leaves your deck until a {bothAct("captain", "reinforce")} action brings it in again, so your deck gets thinner and your other cards come round more often. A unit card that falls back also weakens that unit; if it was the unit's last card, the token leaves the board and returns at your camp when reinforced. Take care with cards that reinforce (the {look("major")}, the {look("captain")} and the {look("adjutant")}s): once they fall back, you may have no card left that can bring them in again.</p>
      <h3 id="rb-camp">Camp</h3>
      <p>Each side has a camp (the tent mark) at its edge of the map. When you reinforce a unit that is off the board, it returns there (as long as no enemy stands on it). You lose when you have no units on the board and none can return.</p>
      <h3 id="rb-dread">Taking cover and Dread</h3>
      <p>A unit hit by {bothAct("heavyA", "suppress")} takes cover: it must spend its next card to regroup. Each side has {STATIC_TOTAL} Dread cards: {START_DECK.static} in the starting deck and {START_RESERVE.static} in the supply. Dread has no unit and no actions: it clogs your deck when your own scouts mark new paths, or when enemy scouts sow it ({bothAct("pathA", "conceal")}). You can only bid it (initiative 1) or discard it, or remove it from your hand with your scouts' {bothAct("pathA", "fix")}: it then leaves the game for good.</p>
      <h3 id="rb-terrain">Terrain</h3>
      <ul>
        {Object.values(TERRAIN).map((t) => (
          <li key={t.name}><b>{t.name}:</b> {t.note}</li>
        ))}
      </ul>
      <p className="md-muted">Streams and their old bridges are decoration only: they can be crossed anywhere and give no cover. Any number of units can share a hex, enemies included. Enemy units never stop a move or block an attack.</p>
      <h3 id="rb-buttons">The buttons</h3>
      <ButtonGuide />
    </div>
  );
}

/** The tutorial coach: one step of explanation at a time. */
function Coach({ step, index, compact, onNext, onSkip, onEnd, onFinish }: { step: TutorialStep; index: number; compact?: boolean; onNext: () => void; onSkip: () => void; onEnd: () => void; onFinish: () => void }) {
  const waits = !!(step.expect || step.when);
  const last = index === TUTORIAL.length - 1;
  return (
    <section className={compact ? "md-coach md-coach-compact" : "md-coach"} aria-live="polite" aria-label="Tutorial">
      <header>
        <span className="md-muted">
          Tutorial · step {index + 1} of {TUTORIAL.length}
        </span>
        <button className="md-link" onClick={onEnd}>
          End tutorial
        </button>
      </header>
      <h3>{step.title}</h3>
      <p>{step.text}</p>
      <div className="md-row">
        {waits ? (
          <>
            <em className="md-muted">{step.expect ? "Do this to continue." : "Wait for it…"}</em>
            <button className="md-btn" onClick={onSkip}>
              Skip step
            </button>
          </>
        ) : (
          <button className="md-btn md-primary" onClick={last ? onFinish : onNext}>
            {last ? "Finish tutorial" : "Next"}
          </button>
        )}
      </div>
    </section>
  );
}

/** What the "in progress" card says about the battle saved on this device. */
interface SavedSummary {
  mode: Mode;
  tutorial: boolean;
  scenarioId: string;
  round: number;
  vp: [number, number];
}

/** A battlefield picker: a dropdown, the map as it looks at the start, and the goal. */
function BattlefieldPicker({ scenario, setScenario }: { scenario: string; setScenario: (id: string) => void }) {
  const sc = getScenario(scenario);
  // The opening position, only to show the map: tokens on their start hexes.
  const preview = React.useMemo(() => newGame(scenario, 1), [scenario]);
  const id = React.useId();
  return (
    <div className="md-field">
      <label className="md-field-label" htmlFor={id}>
        Battlefield
      </label>
      <select id={id} className="md-select" value={scenario} onChange={(e) => setScenario(e.target.value)}>
        {SCENARIOS.map((s) => (
          <option key={s.id} value={s.id}>
            {s.name}
          </option>
        ))}
      </select>
      <div className="md-map-preview" aria-hidden="true">
        <MapView state={preview} scenario={sc} targets={[]} targetKind={null} chosenHex={null} focusHex={null} inspectHex={null} onHexTap={() => undefined} />
      </div>
      <p className="md-field-note">
        {sc.blurb} <span className="md-muted">Control {sc.target} of {totalVp(sc)} VP to win.</span>
      </p>
    </div>
  );
}

type Area = "skirmish" | "online";

/** A signpost: the guided first battle. */
function TutorialIcon() {
  return (
    <svg className="md-tut-icon" viewBox="0 0 40 40" width="46" height="46" aria-hidden="true">
      <path d="M19 5h2.4v31H19z" fill="currentColor" />
      <path d="M6.5 8H29l5 4.5-5 4.5H6.5z" fill="currentColor" />
      <path d="M33.5 20.5H12l-4.6 4.2 4.6 4.3h21.5z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
      <path d="M12 36.5h16" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}

function Setup({
  onStart,
  onTutorial,
  tutorialDone,
  onRules,
  onSettings,
  onExit,
  current,
  onResume,
  online,
  onOpenOnline,
  onForgetOnline,
  onLink,
  busy,
  error,
  name,
  setName,
  now,
  initialMode,
}: {
  onStart: (choice: StartChoice) => void;
  /** Start the tutorial from the first step. */
  onTutorial: () => void;
  /** The player went through the whole tutorial on this device. */
  tutorialDone: boolean;
  onRules: () => void;
  onSettings: () => void;
  onExit: () => void;
  /** The unfinished skirmish (or tutorial) saved on this device, if any. */
  current: SavedSummary | null;
  onResume: () => void;
  online: OnlineEntry[];
  onOpenOnline: (e: OnlineEntry) => void;
  onForgetOnline: (e: OnlineEntry) => void;
  /** An invite (or seat) link pasted on the online tab. */
  onLink: (code: LinkCode) => void;
  busy: boolean;
  error: string | null;
  name: string;
  setName: (n: string) => void;
  now: number;
  initialMode: Mode;
}) {
  const [scenario, setScenario] = React.useState(SCENARIOS[0].id);
  const [area, setArea] = React.useState<Area>(initialMode === "online" && onlineAvailable ? "online" : "skirmish");
  const [opponent, setOpponent] = React.useState<"ai" | "hotseat">(initialMode === "hotseat" ? "hotseat" : "ai");
  const [clock, setClock] = React.useState<Clock>("realtime");
  const [side, setSide] = React.useState<Side | "random">("random");
  const newGameRef = React.useRef<HTMLElement>(null);
  const [feedback, setFeedback] = React.useState(false);
  // "New online battle" from inside a battle: show the new game area right away.
  React.useEffect(() => {
    if (initialMode === "online") newGameRef.current?.scrollIntoView({ block: "start" });
  }, [initialMode]);
  const waiting = online.filter((g) => g.myMove && !g.gone).length;
  // An unfinished tutorial has its own place at the top; the list holds the other battles.
  const tutorialOn = !!current?.tutorial;
  const skirmish = current && !current.tutorial ? current : null;
  const inProgress = !!skirmish || online.length > 0;
  const currentSc = skirmish ? getScenario(skirmish.scenarioId) : null;
  return (
    <div className="md-setup">
      <div className="md-setup-card">
        <div className="md-setup-tools">
          <button className="md-icon md-top-btn" onClick={onRules} aria-label="Rulebook" title="Rulebook">
            <BookIcon size={20} />
          </button>
          <button className="md-icon md-top-btn" onClick={onSettings} aria-label="Settings" title="Settings: view, music and sound">
            <GearIcon size={20} />
          </button>
        </div>
        <h1>
          <MordauntedLogo size={44} /> Mordaunted
        </h1>
        <p className="md-tagline">Elves and Men against the armies of the Shadow</p>
        {(tutorialOn || !tutorialDone) && (
          <section className="md-tut-card" aria-labelledby="md-tut">
            <TutorialIcon />
            <div>
              <h2 id="md-tut">{tutorialOn ? "Your tutorial" : "New to Mordaunted?"}</h2>
              <p>
                {tutorialOn
                  ? "Pick up the guided battle where you left it, or start it again."
                  : "Learn the game in a short battle against the computer. A coach explains each step and points at what to tap."}
              </p>
              <div className="md-tut-acts">
                {tutorialOn ? (
                  <>
                    <button className="md-btn md-primary md-tut-go" onClick={onResume}>
                      Continue the tutorial
                    </button>
                    <button className="md-btn" onClick={onTutorial}>
                      Start again
                    </button>
                  </>
                ) : (
                  <button className="md-btn md-primary md-tut-go" onClick={onTutorial}>
                    Start the tutorial
                  </button>
                )}
              </div>
            </div>
          </section>
        )}
        {!inProgress && (
          <section className="md-brief md-brief-setup" aria-labelledby="md-how">
            <h2 id="md-how">How it plays</h2>
            <ol>
              <li>
                <b>Bid.</b> Each round both sides draw 4 cards and secretly bid one. The higher initiative gives orders first.
              </li>
              <li>
                <b>Orders.</b> Play your other cards one at a time: march, attack, open paths with your scouts, call up the reserves.
              </li>
              <li>
                <b>Win.</b> Capture objectives with your infantry and control enough of them, or leave the enemy without infantry.
              </li>
            </ol>
            <div className="md-brief-acts">
              <button className="md-btn md-brief-link" onClick={onRules}>
                Read the rulebook
              </button>
            </div>
          </section>
        )}

        {inProgress && (
          <section className="md-area" aria-labelledby="md-progress">
            <h2 id="md-progress">
              Games in progress
              {waiting > 0 && <span className="md-badge" aria-label={`${waiting} waiting for your move`}>{waiting}</span>}
            </h2>
            {skirmish && currentSc && (
              <ul className="md-online-list">
                <li>
                  <button className="md-choice md-choice-on" onClick={onResume}>
                    <b>{skirmish.mode === "hotseat" ? "Skirmish · pass and play" : "Skirmish vs computer"}</b>
                    <span>
                      {currentSc.name} · round {skirmish.round} ·{" "}
                      <span className="md-vp" style={{ color: SIDES[0].ink }}>{SIDES[0].name} {skirmish.vp[0]}</span> : <span className="md-vp" style={{ color: SIDES[1].ink }}>{skirmish.vp[1]} {SIDES[1].name}</span>
                    </span>
                    <span className="md-list-move">Continue</span>
                  </button>
                </li>
              </ul>
            )}
            <OnlineList games={online} now={now} title="" onOpen={onOpenOnline} onForget={onForgetOnline} />
          </section>
        )}

        <section className="md-area" aria-labelledby="md-new" ref={newGameRef}>
          <h2 id="md-new">New game</h2>
          <div className="md-tabs" role="tablist" aria-label="Kind of game">
            <button role="tab" aria-selected={area === "skirmish"} className={area === "skirmish" ? "md-tab md-tab-on" : "md-tab"} onClick={() => setArea("skirmish")}>
              <b>Skirmish</b>
              <span>vs computer or pass and play</span>
            </button>
            <button
              role="tab"
              aria-selected={area === "online"}
              className={area === "online" ? "md-tab md-tab-on" : "md-tab"}
              onClick={() => setArea("online")}
              disabled={!onlineAvailable}
              title={onlineAvailable ? undefined : "Online play needs the Mordaunted server, which is not set up for this site."}
            >
              <b>Online</b>
              <span>{onlineAvailable ? "1 versus 1 with an invite link" : "not available"}</span>
            </button>
          </div>

          <div className="md-tab-panel" role="tabpanel">
            {area === "skirmish" ? (
              <>
                <h3>Opponent</h3>
                <div className="md-seg" role="group" aria-label="Opponent">
                  <button aria-pressed={opponent === "ai"} className={opponent === "ai" ? "md-seg-on" : undefined} onClick={() => setOpponent("ai")}>
                    Computer
                  </button>
                  <button aria-pressed={opponent === "hotseat"} className={opponent === "hotseat" ? "md-seg-on" : undefined} onClick={() => setOpponent("hotseat")}>
                    Pass and play
                  </button>
                </div>
                <p className="md-muted md-note">
                  {opponent === "ai"
                    ? `You command the ${SIDES[0].full} against the ${SIDES[1].full}, played by the computer.`
                    : `Two players share this device: one leads the ${SIDES[0].name}, the other the ${SIDES[1].name}.`}
                </p>
                <BattlefieldPicker scenario={scenario} setScenario={setScenario} />
                <button className="md-btn md-primary md-block" onClick={() => onStart({ scenario, mode: opponent, clock, side })}>
                  Start skirmish
                </button>
                {current && <p className="md-muted md-note">This replaces your {current.tutorial ? "tutorial" : "skirmish"} in progress.</p>}
              </>
            ) : (
              <>
                <JoinBox onLink={onLink} />
                <h3>Create an invite</h3>
                <OnlineOptions clock={clock} setClock={setClock} side={side} setSide={setSide} name={name} setName={setName} />
                <BattlefieldPicker scenario={scenario} setScenario={setScenario} />
                {error && <p className="md-error">{error}</p>}
                <button className="md-btn md-primary md-block" disabled={busy} onClick={() => onStart({ scenario, mode: "online", clock, side })}>
                  {busy ? "Creating…" : "Create invite"}
                </button>
              </>
            )}
            {area === "skirmish" && error && <p className="md-error">{error}</p>}
          </div>
        </section>

        {tutorialDone && !tutorialOn && (
          <button className="md-btn md-block md-tut-start" onClick={onTutorial}>
            Play the tutorial again
          </button>
        )}
        <button className="md-btn md-block" onClick={onExit}>
          ← Back to the homepage
        </button>
        <p className="md-center">
          <button className="md-feedback-link" onClick={() => setFeedback(true)}>
            <FeedbackIcon /> Feedback or found a bug?
          </button>
        </p>
      </div>
      {feedback && (
        <Modal title="Send feedback" onClose={() => setFeedback(false)}>
          <FeedbackForm details={{ Screen: "Start", ...deviceDetails() }} onClose={() => setFeedback(false)} />
        </Modal>
      )}
    </div>
  );
}

/** What every feedback report says about the device, besides the game. */
function deviceDetails(): Record<string, string> {
  return {
    Viewport: `${window.innerWidth}×${window.innerHeight}`,
    Browser: navigator.userAgent,
  };
}

// ------------------------------------------------------------ main screen

export function MordauntedGame({ onExit }: { onExit: () => void }) {
  const [open] = React.useState(opening);
  const [saved, setSaved] = React.useState<Saved | null>(open.saved);
  const [inSetup, setInSetup] = React.useState(open.inSetup || SHARED_NO_LINK);
  const [tutorialDone, setTutorialDoneState] = React.useState(loadTutorialDone);
  const setTutorialDone = (done: boolean) => {
    setTutorialDoneState(done);
    try {
      localStorage.setItem(TUTORIAL_DONE_KEY, done ? "1" : "0");
    } catch {
      /* no storage: it lasts this visit */
    }
  };
  const [sel, setSel] = React.useState<number | null>(null);
  const [pending, setPending] = React.useState<Option | null>(null);
  const [chosenHex, setChosenHex] = React.useState<number | null>(null);
  const [reinforce, setReinforce] = React.useState<Option | null>(null);
  const [inspect, setInspect] = React.useState<number | null>(null);
  const [drawer, setDrawer] = React.useState(false);
  const [menu, setMenu] = React.useState(false);
  const [dialog, setDialog] = React.useState<null | "rules" | "settings" | "guide" | "tutorial" | "new" | "init" | "resign" | "notify" | "move" | "battles" | "feedback" | { pinned: Side }>(
    open.askTutorial ? "tutorial" : null,
  );
  // The tutorial link (or shared text without an invite) has done its work: a reload shows the game as it is.
  React.useEffect(() => {
    if (OPENED_FOR_TUTORIAL || SHARED_NO_LINK) clearUrl();
  }, []);
  const [view, setView] = React.useState<View>(loadView);
  const easy = view === "beginner";
  React.useEffect(() => {
    try {
      localStorage.setItem(VIEW_KEY, view);
    } catch {
      /* no storage: the choice lasts this visit */
    }
  }, [view]);
  /** Why a greyed-out action cannot be used, shown after tapping it. */
  const [why, setWhy] = React.useState<string | null>(null);
  const [info, setInfo] = React.useState<{ type: CardType; side: Side } | null>(null);
  const [handover, setHandover] = React.useState<Side>(0);
  const [overSeen, setOverSeen] = React.useState(false);
  const [chosenTarget, setChosenTarget] = React.useState<UnitId | null>(null);
  const [logOpen, setLogOpen] = React.useState(false);
  const [chatOpen, setChatOpen] = React.useState(false);
  /** The opponent's newest line, shown briefly over the map while the chat is closed. */
  const [chatToast, setChatToast] = React.useState<ChatMessage | null>(null);
  /** Online: every earlier position of the open battle, fetched for analysis. */
  const [netHistory, setNetHistory] = React.useState<{ id: string; version: number; steps: GameState[] } | null>(null);
  const [analyseBusy, setAnalyseBusy] = React.useState(false);
  /** Index into the replay steps, or null when playing live. */
  const [replay, setReplay] = React.useState<number | null>(null);

  // ---- online play: the open battle, its live link and this device's list of battles
  const [net, setNet] = React.useState<{ entry: OnlineEntry; view: MatchView } | null>(null);
  const [link, setLink] = React.useState<LinkStatus>("connecting");
  const [onlineList, setOnlineList] = React.useState<OnlineEntry[]>(() => sortGames(listGames()));
  const [name, setNameState] = React.useState(playerName);
  const setName = (n: string) => {
    setNameState(n);
    setPlayerName(n);
  };
  /** The opponent choice the setup screen opens with ("New online battle" opens it on online). */
  const [startMode, setStartMode] = React.useState<Mode>(SHARED_NO_LINK ? "online" : "ai");
  const [netBusy, setNetBusy] = React.useState(false);
  const [netError, setNetError] = React.useState<string | null>(SHARED_NO_LINK ? "What you shared holds no Mordaunted invite link. Copy the link from the message and paste it under Join a battle." : null);
  // The link the page was opened with: an invite, or this player's own seat from another device.
  const [openedLink] = React.useState(linkFromUrl);
  const [invite, setInvite] = React.useState(() => (openedLink?.kind === "join" ? { id: openedLink.id, invite: openedLink.invite } : null));
  const [invitePreview, setInvitePreview] = React.useState<Awaited<ReturnType<typeof api.preview>> | null>(null);
  const [seat, setSeat] = React.useState(() => (openedLink?.kind === "seat" ? openedLink : null));
  const [seatView, setSeatView] = React.useState<MatchView | null>(null);
  const [now, setNow] = React.useState(Date.now);
  const errText = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong.");

  /** Take a newer view of the open battle (views can arrive by request and by WebSocket). */
  const takeView = React.useCallback((view: MatchView) => {
    setNet((prev) => (prev && prev.entry.id === view.id && view.version >= prev.view.version ? { ...prev, view } : prev));
    noteView(view);
    setOnlineList(sortGames(listGames()));
  }, []);

  /** Open another battle from inside one (or from a local game). */
  const switchTo = (entry: OnlineEntry) => {
    setDialog(null);
    setMenu(false);
    setDrawer(false);
    void openOnline(entry);
  };

  const openOnline = React.useCallback(
    async (entry: OnlineEntry) => {
      setNetBusy(true);
      setNetError(null);
      try {
        const view = await api.get(entry);
        noteView(view);
        setOnlineList(sortGames(listGames()));
        setNet({ entry, view });
        setOverSeen(false);
        setSel(null);
        setPending(null);
        setChosenHex(null);
        setChosenTarget(null);
        setReinforce(null);
        setReplay(null);
        setInSetup(false);
      } catch (e) {
        setNetError(errText(e));
      } finally {
        setNetBusy(false);
      }
    },
    [],
  );

  const leaveOnline = () => {
    setNet(null);
    setNetError(null);
    setInSetup(true);
    setOnlineList(sortGames(listGames()));
  };

  // The service worker shows notifications; register it early so a tap on one can find the app.
  React.useEffect(() => {
    if (onlineAvailable) registerWorker()?.catch(() => undefined);
  }, []);

  // Opened from a notification (?game=…): go straight to that battle.
  React.useEffect(() => {
    const id = gameFromUrl();
    if (!id) return;
    clearUrl();
    const entry = listGames().find((e) => e.id === id);
    if (entry) void openOnline(entry);
  }, [openOnline]);

  // Opened from an invite link (?join=…): look the invite up.
  React.useEffect(() => {
    if (!invite) return;
    const mine = listGames().find((e) => e.id === invite.id);
    if (mine) {
      // Our own invite, or one already accepted on this device.
      clearUrl();
      setInvite(null);
      void openOnline(mine);
      return;
    }
    setNetError(null);
    api.preview(invite.id, invite.invite).then(setInvitePreview, (e) => setNetError(errText(e)));
  }, [invite, openOnline]);

  // Opened with a seat link (?seat=…, or pasted): this player's own battle, carried over from another device.
  React.useEffect(() => {
    if (!seat) return;
    const known = listGames().find((e) => e.id === seat.id);
    if (known) {
      if (known.token === seat.token) {
        clearUrl();
        setSeat(null);
        void openOnline(known);
      } else {
        setNetError("You already lead the other side of this battle on this device.");
      }
      return;
    }
    setNetError(null);
    // A link given up on (or replaced by another) while it was being looked up is ignored.
    let live = true;
    api.get(seat).then(
      (view) => live && setSeatView(view),
      (e) => live && setNetError(errText(e)),
    );
    return () => {
      live = false;
    };
  }, [seat, openOnline]);

  // A battle accepted in another tab, or in the browser while this is the installed app, joins the list.
  React.useEffect(() => {
    const sync = () => setOnlineList(sortGames(listGames()));
    const visible = () => {
      if (document.visibilityState === "visible") sync();
    };
    const stop = watchGames(sync);
    document.addEventListener("visibilitychange", visible);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", visible);
    };
  }, []);

  // Live link to the open battle.
  const netKey = net ? `${net.entry.id}:${net.entry.token}` : null;
  React.useEffect(() => {
    if (!net) return;
    return connect(net.entry, takeView, setLink);
    // Reconnect only when another battle is opened.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [netKey, takeView]);

  // Chat: read while the chat is open; a new line from the opponent pops up briefly otherwise.
  const foeChat = net ? lastFoeChat(net.view) : 0;
  const chatSeenRef = React.useRef<{ key: string | null; id: number }>({ key: null, id: 0 });
  React.useEffect(() => {
    if (!net) return;
    const prev = chatSeenRef.current;
    chatSeenRef.current = { key: netKey, id: foeChat };
    if (chatOpen) {
      markChatSeen(net.entry.id, foeChat);
      setOnlineList(sortGames(listGames()));
      setChatToast(null);
      return;
    }
    // Only lines that arrive while the battle is on screen, not the ones it opened with.
    if (prev.key !== netKey || foeChat <= prev.id || net.view.muted) return;
    const line = net.view.chat?.find((c) => c.id === foeChat) ?? null;
    setChatToast(line);
    const t = window.setTimeout(() => setChatToast(null), 6000);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [netKey, foeChat, chatOpen]);
  React.useEffect(() => {
    setChatOpen(false);
    setChatToast(null);
  }, [netKey]);

  // The clocks tick once a second, for the open battle and the list of battles.
  const ticking = onlineAvailable && (!!net || onlineList.some((e) => e.myMove && e.deadline));
  React.useEffect(() => {
    if (!ticking) return;
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [ticking]);

  // All of this device's battles are checked in one request: on start, every
  // 30 seconds while the app is on screen, and when it comes back on screen.
  // That keeps "your move" in the list right while another battle is open.
  const haveOnline = onlineList.length > 0;
  React.useEffect(() => {
    if (!onlineAvailable || !haveOnline) return;
    let stop = false;
    const refresh = () => {
      if (document.visibilityState !== "visible") return;
      refreshGames().then((list) => !stop && setOnlineList(list), () => undefined);
    };
    refresh();
    const t = window.setInterval(refresh, 30_000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      stop = true;
      window.clearInterval(t);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [haveOnline, inSetup]);

  const createOnline = async (choice: StartChoice) => {
    setNetBusy(true);
    setNetError(null);
    try {
      const res = await api.create(choice.scenario, choice.clock, choice.side, name);
      const entry: OnlineEntry = { id: res.id, token: res.token, side: res.side, scenarioId: choice.scenario, clock: choice.clock, invite: res.invite, createdAt: Date.now(), status: "waiting" };
      saveGame(entry);
      setOnlineList(sortGames(listGames()));
      // This browser may already have notifications on for another battle.
      const withPush = await reusePush(entry).catch(() => null);
      setNet({ entry, view: withPush ?? res.view });
      setOverSeen(false);
      setInSetup(false);
    } catch (e) {
      setNetError(errText(e));
    } finally {
      setNetBusy(false);
    }
  };

  const acceptInvite = async () => {
    if (!invite || !invitePreview) return;
    setNetBusy(true);
    setNetError(null);
    try {
      const res = await api.join(invite.id, invite.invite, name);
      const entry: OnlineEntry = { id: invite.id, token: res.token, side: res.side, scenarioId: invitePreview.scenarioId, clock: invitePreview.clock, createdAt: Date.now(), status: "playing" };
      saveGame(entry);
      noteView(res.view);
      setOnlineList(sortGames(listGames()));
      clearUrl();
      setInvite(null);
      setInvitePreview(null);
      const withPush = await reusePush(entry).catch(() => null);
      setNet({ entry, view: withPush ?? res.view });
      setOverSeen(false);
      setSel(null);
      setReplay(null);
      setInSetup(false);
    } catch (e) {
      setNetError(errText(e));
    } finally {
      setNetBusy(false);
    }
  };

  /** Go on with a battle from another device on this one, from its seat link. */
  const takeSeat = async () => {
    if (!seat || !seatView) return;
    const view = seatView;
    const entry: OnlineEntry = {
      id: seat.id,
      token: seat.token,
      side: view.side,
      scenarioId: view.scenarioId,
      clock: view.clock,
      ...(seat.invite ? { invite: seat.invite } : {}),
      createdAt: Date.now(),
      status: view.status,
    };
    saveGame(entry);
    noteView(view);
    setNetBusy(true);
    // Notifications already on for other battles on this device cover this one too.
    const withPush = await reusePush(entry).catch(() => null);
    setNetBusy(false);
    setOnlineList(sortGames(listGames()));
    clearUrl();
    setSeat(null);
    setSeatView(null);
    setNet({ entry, view: withPush ?? view });
    setOverSeen(false);
    setSel(null);
    setReplay(null);
    setInSetup(false);
  };

  /** A link pasted on the online tab: an invite to look up, or a seat to carry over. */
  const openLink = (code: LinkCode) => {
    setNetError(null);
    if (code.kind === "join") {
      setInvitePreview(null);
      setInvite({ id: code.id, invite: code.invite });
    } else {
      setSeatView(null);
      setSeat(code);
    }
  };

  React.useEffect(() => {
    try {
      if (saved) localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
    } catch {
      /* storage full or unavailable: play on without saving */
    }
  }, [saved]);

  const clearChoice = () => {
    setPending(null);
    setChosenHex(null);
    setChosenTarget(null);
    setReinforce(null);
    setWhy(null);
  };

  /** Start the tutorial from its first step; the battle saved on this device makes way. */
  const startTutorial = () => {
    setNet(null);
    setSaved(newTutorialSave());
    setReplay(null);
    setOverSeen(false);
    setSel(null);
    clearChoice();
    setDialog(null);
    setInSetup(false);
  };
  /** The tutorial buttons: ask first when the tutorial would end a battle in progress. */
  const offerTutorial = () => {
    if (saved && saved.game.phase !== "over" && !inTutorial(saved)) setDialog("tutorial");
    else startTutorial();
  };

  const dispatch = (action: Action) => {
    if (net) {
      // Online: the server checks the action and answers with the new view.
      const entry = net.entry;
      setNetBusy(true);
      setNetError(null);
      api
        .act(entry, action)
        .then(takeView, (e) => {
          setNetError(errText(e));
          api.get(entry).then(takeView, () => undefined);
        })
        .finally(() => setNetBusy(false));
      setSel(null);
      clearChoice();
      setInspect(null);
      return;
    }
    setSaved((prev) => {
      if (!prev) return prev;
      try {
        return commit(prev, action);
      } catch {
        return prev;
      }
    });
    setSel(null);
    clearChoice();
    setInspect(null);
  };

  // An open online battle is shown like a saved one, without its history.
  const session: Saved | null = net ? { mode: "online", start: net.view.game, actions: [], game: net.view.game } : saved;
  const game = session?.game ?? null;
  const mode = session?.mode ?? "ai";

  // Computer opponent: bids at once (hidden), then plays one order at a time
  // with a pause so the player can follow what happens.
  React.useEffect(() => {
    if (!game || mode !== "ai" || inSetup || replay !== null || game.phase === "over") return;
    const step = () =>
      setSaved((prev) => {
        if (!prev) return prev;
        const action = aiAction(prev.game, 1);
        return action ? commit(prev, action) : prev;
      });
    if (game.phase === "bid" && !game.bidReady[1]) {
      step();
      return;
    }
    if (game.phase === "play" && game.active === 1) {
      const timer = window.setTimeout(step, 1500);
      return () => window.clearTimeout(timer);
    }
  }, [game, mode, inSetup, replay]);

  // Analysis: the engine is deterministic, so every earlier position can be
  // rebuilt from the start state and the list of actions. Online the server
  // does that and sends each position as this player saw it.
  const replaySteps = React.useMemo(() => {
    if (replay === null || !session) return [];
    if (net) return netHistory?.id === net.entry.id ? netHistory.steps : [];
    const steps: GameState[] = [];
    let s = session.start;
    for (const action of session.actions) {
      s = applyAction(s, action);
      if (s.events.length) steps.push(s);
    }
    return steps;
  }, [replay, session, net, netHistory]);

  // Tutorial: move on once the player did what the step asks, or the game got there.
  React.useEffect(() => {
    const tut = saved?.tutorial;
    if (!saved || !tut || inSetup || net) return;
    const step = TUTORIAL[tut.step];
    if (!step || !(step.expect || step.when)) return;
    const fresh = saved.actions.slice(tut.mark);
    const did = !!step.expect && fresh.some((a) => step.expect!(a, cardTypeOf(saved.game, a.side, a.cardId)));
    if (did || step.when?.(saved.game)) {
      setSaved((prev) => (prev?.tutorial ? { ...prev, tutorial: { step: prev.tutorial.step + 1, mark: prev.actions.length } } : prev));
    }
  }, [saved, inSetup, net]);

  // ---- sound and round cues (hooks: before any early return)
  useAudioUnlock();
  const replaying = replay !== null && replaySteps.length > 0;
  const battleOn = !!game && !inSetup && !(invite && !net) && !(net && net.view.status === "waiting");
  const viewer: Side = !game
    ? 0
    : net
      ? net.view.side
      : mode === "ai" ? 0 : game.phase === "bid" ? (game.bidReady[0] ? 1 : 0) : game.phase === "play" ? game.active : handover;
  const liveCues = battleOn && !replaying;
  // The music grows fiercer while the enemy gives orders, and a little with every round.
  const intensity = !game
    ? 0.5
    : Math.min(1, (game.phase === "play" ? (game.active === viewer ? 0.55 : 0.85) : 0.4) + Math.min(0.15, game.round * 0.02));
  useBattleMusic(battleOn && game?.phase !== "over", intensity);
  useEventSounds(game?.events ?? NO_EVENTS, liveCues);
  const cueKey = !session ? "none" : net ? `net:${net.entry.id}:${viewer}` : `local:${startId(session.start)}:${viewer}`;
  const justStarted = net ? net.view.version === 0 : !!session && session.actions.length === 0;
  const cues = useRoundCues(battleOn ? game : null, viewer, cueKey, justStarted, liveCues);
  useEndSound(game?.phase === "over", !game || game.winner === null ? null : mode === "hotseat" ? true : game.winner === viewer, liveCues);

  /** The rulebook and the settings, on the start screen as in a battle. */
  const sharedDialogs = (
    <>
      {dialog === "rules" && (
        <Modal title="Rulebook" onClose={() => setDialog(null)} wide>
          <Rules />
        </Modal>
      )}
      {dialog === "settings" && (
        <Modal title="Settings" onClose={() => setDialog(null)}>
          <SettingsPanel view={view} setView={setView} onGuide={() => setDialog("guide")} />
        </Modal>
      )}
      {dialog === "guide" && (
        <Modal title="The buttons" onClose={() => setDialog(null)} wide>
          <ButtonGuide />
        </Modal>
      )}
      {dialog === "tutorial" && (
        <Modal title="Start the tutorial?" onClose={() => setDialog(null)}>
          <p>The tutorial takes the place of your battle in progress on this device.</p>
          <div className="md-row">
            <button className="md-btn" onClick={() => setDialog(null)}>
              Keep my battle
            </button>
            <button className="md-btn md-primary" onClick={startTutorial}>
              Start the tutorial
            </button>
          </div>
        </Modal>
      )}
    </>
  );

  if (seat && !net) {
    return (
      <div className="md-root">
        <SeatScreen
          view={seatView}
          error={netError}
          busy={netBusy}
          onOpen={() => void takeSeat()}
          onCancel={() => {
            clearUrl();
            setSeat(null);
            setSeatView(null);
            setNetError(null);
          }}
        />
      </div>
    );
  }

  if (invite && !net) {
    return (
      <div className="md-root">
        <JoinScreen
          preview={invitePreview}
          link={inviteUrl(invite.id, invite.invite)}
          error={netError}
          busy={netBusy}
          name={name}
          setName={setName}
          onAccept={acceptInvite}
          onCancel={() => {
            clearUrl();
            setInvite(null);
            setInvitePreview(null);
            setNetError(null);
          }}
        />
      </div>
    );
  }

  if (net && net.view.status === "waiting") {
    return (
      <div className="md-root">
        <Lobby entry={net.entry} view={net.view} onView={takeView} onLeave={leaveOnline} />
      </div>
    );
  }

  if (!game || !session || inSetup) {
    return (
      <div className="md-root">
        <Setup
          online={onlineList}
          onOpenOnline={(entry) => void openOnline(entry)}
          onForgetOnline={(entry) => {
            forgetGame(entry.id);
            setOnlineList(sortGames(listGames()));
          }}
          onLink={openLink}
          busy={netBusy}
          error={netError}
          name={name}
          setName={setName}
          now={now}
          initialMode={startMode}
          current={
            saved && saved.game.phase !== "over"
              ? {
                  mode: saved.mode,
                  tutorial: !!saved.tutorial && saved.tutorial.step < TUTORIAL.length,
                  scenarioId: saved.game.scenarioId,
                  round: saved.game.round,
                  vp: [saved.game.players[0].vp, saved.game.players[1].vp],
                }
              : null
          }
          onResume={() => {
            setNet(null);
            setInSetup(false);
          }}
          onExit={onExit}
          onRules={() => setDialog("rules")}
          onSettings={() => setDialog("settings")}
          tutorialDone={tutorialDone}
          onTutorial={offerTutorial}
          onStart={({ scenario, mode: m, clock, side }) => {
            if (m === "online") {
              void createOnline({ scenario, mode: m, clock, side });
              return;
            }
            setNet(null);
            const start = newGame(scenario, (Math.random() * 2 ** 31) | 0);
            setSaved({ mode: m, start, actions: [], game: start });
            setReplay(null);
            setHandover(0);
            setOverSeen(false);
            setSel(null);
            clearChoice();
            setInSetup(false);
          }}
        />
        {sharedDialogs}
      </div>
    );
  }

  const live = session.game;
  const inReplay = replaying;
  const replayIndex = inReplay ? Math.min(replay!, replaySteps.length - 1) : 0;
  const shown = inReplay ? replaySteps[replayIndex] : live;
  const sc = getScenario(game.scenarioId);
  /** Other online battles waiting for my move. */
  const othersWaiting = onlineList.filter((e) => e.myMove && !e.gone && e.id !== net?.entry.id).length;
  /** Other online battles to switch to (the one on screen does not count). */
  const hasOthers = onlineList.some((e) => e.id !== net?.entry.id);
  const netStored = net ? onlineList.find((e) => e.id === net.entry.id) : undefined;
  const chatUnread = !!net && !chatOpen && !!netStored && unreadChat(netStored);
  const needHandover = mode === "hotseat" && game.phase !== "over" && handover !== viewer;
  const me = game.players[viewer];
  const foe = other(viewer);
  const myTurn = (game.phase === "bid" ? !game.bidReady[viewer] : game.phase === "play" && game.active === viewer) && !(net && netBusy);
  const hand = me.hand;
  const selCard = hand.find((c) => c.id === sel) ?? null;
  const selDef = selCard ? cardDef(selCard.type, viewer) : null;
  const selUnit = selCard && selDef!.role === "unit" ? unitOf(game, viewer, selCard.type as UnitId) : null;
  // Tutorial: the step may ask for one card and certain actions only.
  const tutIndex = session.tutorial?.step ?? TUTORIAL.length;
  const tutStep = !inReplay && game.phase !== "over" ? TUTORIAL[tutIndex] : undefined;
  const lockCard = tutStep?.card && hand.some((c) => c.type === tutStep.card) ? tutStep.card : null;
  const setTutorial = (step: number, keepMark = true) =>
    setSaved((prev) => (prev?.tutorial ? { ...prev, tutorial: { step, mark: keepMark ? prev.tutorial.mark : prev.actions.length } } : prev));
  const options = (selCard ? cardOptions(game, viewer, selCard) : []).map((o) =>
    tutStep?.acts && selCard?.type === lockCard && o.enabled && !tutStep.acts.includes(o.act)
      ? { ...o, enabled: false, reason: "Tutorial: try the action the coach suggests first." }
      : o,
  );
  const pendingAct = pending ? pending.act : null;
  const isAttack = pendingAct === "shoot" || pendingAct === "suppress";
  /** The unit the pending action moves or fires with (a guided unit or the card's own unit). */
  const actor = selCard && pending ? actingUnit(game, viewer, selCard, pending) : selUnit;

  const pickOption = (o: Option) => {
    if (!selCard) return;
    if (!o.enabled) {
      setWhy(o.reason ?? null);
      return;
    }
    if (o.needs === "hex") {
      setPending(o);
      setChosenHex(null);
      setInspect(null);
    } else if (o.needs === "picks") setReinforce(o);
    else dispatch({ t: "play", side: viewer, cardId: selCard.id, act: o.act, back: o.back, mover: o.mover });
  };

  const targetsAt = (hex: number) =>
    pending?.units ? unitsAt(game, hex).filter((u) => u.side === foe && pending.units!.includes(u.id)) : [];

  const onHexTap = (hex: number) => {
    if (inReplay) {
      setInspect(hex === inspect ? null : hex);
      return;
    }
    if (pending?.targets?.includes(hex)) {
      setChosenHex(hex);
      setChosenTarget(targetsAt(hex)[0]?.id ?? null);
      return;
    }
    if (pending) return;
    setInspect(hex === inspect ? null : hex);
  };

  const confirmHex = () => {
    if (!selCard || !pending || chosenHex === null) return;
    const base = { t: "play" as const, side: viewer, cardId: selCard.id, act: pending.act, mover: pending.mover };
    if (pending.units) {
      if (chosenTarget) dispatch({ ...base, target: chosenTarget });
    } else {
      dispatch({ ...base, hex: chosenHex });
    }
  };

  // ---- prompt: one clear instruction per moment
  let prompt: string;
  if (inReplay) prompt = easy ? `Analyse: step ${replayIndex + 1} of ${replaySteps.length} · round ${shown.round}` : `Analyse · round ${shown.round}`;
  else if (game.phase === "over") prompt = easy ? `${SIDES[game.winner!].name} wins the battle.` : `${SIDES[game.winner!].name} wins`;
  else if (net && netBusy) prompt = easy ? "Sending your orders…" : "Sending…";
  else if (game.phase === "bid") prompt = myTurn ? (easy ? "Pick one card to bid for initiative" : "Bid a card") : easy ? "Waiting for the enemy bid…" : "Enemy is bidding…";
  else if (!myTurn) prompt = easy ? `${SIDES[game.active].name} is giving orders…` : `${SIDES[game.active].name} gives orders…`;
  else if (pending && chosenHex === null) prompt = easy ? `${pending.spec.name}: tap a highlighted hex` : `${pending.spec.name}: tap a hex`;
  else if (pending) prompt = easy ? `${pending.spec.name}: confirm or pick another hex` : `${pending.spec.name}: confirm`;
  else if (selCard) prompt = easy ? `Choose an action for ${selDef!.name}` : "Choose an action";
  else prompt = easy ? `Your orders: play a card (${hand.length} left)` : `Play a card · ${hand.length} left`;
  const step = game.phase === "bid" ? 0 : game.phase === "play" ? 1 : 2;

  // ---- event banner: one row per thing that just happened
  const rows = shown.events
    .map((ev) => {
      let row: React.ReactNode = null;
      if (ev.kind === "attack") {
        row = <AttackRow ev={ev} />;
      } else if (ev.kind === "bid") {
        const you = ev.winner === viewer && !inReplay && mode === "ai";
        row = (
          <>
            <span className="md-banner-bid">
              <FactionMark side={0} size={15} />
              <b style={{ color: SIDES[0].ink }}>{ev.types[0] ? CARDS[ev.types[0]!].initiative : 0}</b>
              :
              <b style={{ color: SIDES[1].ink }}>{ev.types[1] ? CARDS[ev.types[1]!].initiative : 0}</b>
              <FactionMark side={1} size={15} />
            </span>
            <b>
              {you ? "You go first" : `${SIDES[ev.winner].name} goes first`}
              {easy
                ? ev.tie
                  ? " (tie: the initiative holder goes first)"
                  : ev.changed
                    ? you ? " and take the initiative" : " and takes the initiative"
                    : ""
                : ev.tie
                  ? <span className="md-muted"> (tie)</span>
                  : null}
            </b>
          </>
        );
      } else if (ev.kind === "score") {
        row = (
          <>
            {easy ? "End of round, control: " : "End of round · "}
            <b style={{ color: SIDES[0].ink }}>{easy ? `${SIDES[0].name} ` : ""}{ev.held[0]}</b> : <b style={{ color: SIDES[1].ink }}>{ev.held[1]}{easy ? ` ${SIDES[1].name}` : ""}</b> VP
          </>
        );
      } else if (ev.kind === "move") {
        if (ev.side !== viewer || inReplay) row = `${SIDES[ev.side].name} ${cardDef(ev.unit, ev.side).name} moves.`;
      } else if (ev.kind === "capture") {
        row = `${SIDES[ev.side].name} ${cardDef(ev.unit, ev.side).name} raises the banner on an objective worth ${sc.objectives[ev.to]} VP.`;
      } else {
        row = ev.text;
      }
      return row ? <div key={ev.n}>{row}</div> : null;
    })
    .filter(Boolean);
  const bannerKey = shown.events[0]?.n ?? 0;

  // ---- inspect box
  let inspectBox: React.ReactNode = null;
  if (inspect !== null) {
    const terrain = TERRAIN[sc.terrain[inspect]!];
    const here = unitsAt(shown, inspect);
    const value = sc.objectives[inspect];
    const owner = shown.flags[inspect];
    inspectBox = (
      <div className="md-inspect">
        <button className="md-icon" onClick={() => setInspect(null)} aria-label="Close" title="Close">✕</button>
        <b>{terrain.name}</b>
        {easy ? <span className="md-muted"> {terrain.note}</span> : terrain.cover > 0 && <span className="md-muted"> · cover +{terrain.cover}</span>}
        {value !== undefined &&
          (easy ? (
            <div>
              <PennantIcon value={value} owner={owner} size={16} /> Objective worth {value} VP ·{" "}
              {owner === undefined ? "unclaimed" : <>
                controlled by the <b style={{ color: SIDES[owner].ink }}>{SIDES[owner].name}</b>
              </>}
            </div>
          ) : (
            <div><PennantIcon value={value} owner={owner} size={16} /> {value} VP · {owner === undefined ? <span className="md-muted">unclaimed</span> : <b style={{ color: SIDES[owner].ink }}>{SIDES[owner].name}</b>}</div>
          ))}
        {here.map((unit) => (
          <button key={unit.side + unit.id} className="md-inspect-unit" onClick={() => setInfo({ type: unit.id, side: unit.side })}>
            <span className="md-chip" style={{ background: SIDES[unit.side].color }}>
              <Glyph type={unit.id} side={unit.side} size={18} />
            </span>
            <b style={{ color: SIDES[unit.side].ink }}>{cardDef(unit.id, unit.side).name}</b>
            <span className="md-muted">
              {" "}
              {easy ? `armour ${ARMOR[unit.id]} · ${strength(shown, unit.side, unit.id)} card(s) left` : <>{strength(shown, unit.side, unit.id)} <CardIcon /></>}
              {unit.takingCover ? " · taking cover" : ""}
            </span>
            {easy && <span className="md-inspect-acts">{cardDef(unit.id, unit.side).actions.map((a) => a.name).join(" · ")}</span>}
          </button>
        ))}
      </div>
    );
  }

  // ---- action panel for the selected card: name, actions as buttons, details on demand (ⓘ)
  let panel: React.ReactNode = null;
  if (selCard && selDef) {
    let body: React.ReactNode;
    if (pending) {
      let detail: React.ReactNode = <span className="md-muted">{easy ? (isAttack ? "Tap a highlighted hex with an enemy unit." : "Tap a highlighted hex on the map.") : "Tap a highlighted hex."}</span>;
      if (chosenHex !== null && isAttack && actor) {
        const choices = targetsAt(chosenHex);
        const target = choices.find((u) => u.id === chosenTarget) ?? choices[0];
        const o = attackOdds(game, actor, target, pendingAct as "shoot" | "suppress");
        detail = (
          <>
            {easy ? (
              <span>
                Target <b>{cardDef(target.id, foe).name}</b>: {o.dice} d10, need <b>{o.need}+</b> or a 0 · <b>{pct(o.chance)}</b> to {pendingAct === "suppress" ? "drive it into cover" : "hit"}
                <span className="md-muted"> (armour {o.armor} + cover {o.cover} + distance {o.dist})</span>
              </span>
            ) : (
              <>
                <b>{cardDef(target.id, foe).name}</b> · {o.dice} <DieIcon /> need <b>{o.need}+</b> · <b>{pct(o.chance)}</b>
                <span className="md-muted" title="Defence: armour + cover + distance. A 0 always hits.">
                  {" "}
                  ({o.armor}+{o.cover}+{o.dist})
                </span>
              </>
            )}
            {choices.length > 1 && (
              <span className="md-unit-pick">
                {choices.map((u) => (
                  <button key={u.id} aria-pressed={u.id === target.id} onClick={() => setChosenTarget(u.id)}>
                    {cardDef(u.id, foe).name} · {pct(attackOdds(game, actor, u, pendingAct as "shoot" | "suppress").chance)}
                  </button>
                ))}
              </span>
            )}
          </>
        );
      } else if (chosenHex !== null && actor) {
        const t = TERRAIN[sc.terrain[chosenHex]!];
        const marks = kindOf(actor.id) === "pathfinder" ? newPaths(game, viewer, actor.hex, chosenHex).length : 0;
        const dread = scoutCost(game, viewer, marks);
        detail = easy ? (
          <span>
            Move {actor.id !== selUnit?.id ? `${cardDef(actor.id, viewer).name} ` : ""}
            {distance(sc, actor.hex, chosenHex)} hex to <b>{t.name}</b> <span className="md-muted">({t.note})</span>
            {marks > 0 && (
              <>
                {" "}
                Marks {marks} new path{marks === 1 ? "" : "s"}:{" "}
                {dread ? `${dread} Dread from your supply goes onto your discard pile.` : "your Dread supply is empty, so it costs nothing."}
              </>
            )}
          </span>
        ) : (
          <>
            {actor.id !== selUnit?.id ? `${cardDef(actor.id, viewer).name} ` : ""}→ <b>{t.name}</b>
            {t.cover > 0 && <span className="md-muted"> · cover +{t.cover}</span>}
            {marks > 0 && (
              <span className="md-dread-cost" title={`${marks} new path${marks === 1 ? "" : "s"}: ${dread} Dread from your supply onto your discard pile`}>
                +{dread} <Glyph type="static" side={viewer} size={14} />
              </span>
            )}
          </>
        );
      }
      body = (
        <div className="md-confirm">
          <p>
            <b className="md-confirm-act">{pending.spec.name}</b> {detail}
          </p>
          <div className="md-row">
            <button className="md-btn" onClick={clearChoice} title="Choose another action">Back</button>
            <button className="md-btn md-primary" disabled={chosenHex === null} onClick={confirmHex} data-tut="confirm" title="Carry out the order">
              Confirm
            </button>
          </div>
        </div>
      );
    } else if (game.phase === "bid") {
      const bid = myTurn ? (
        <button className="md-btn md-primary md-block md-bid-btn" data-tut="bid" title="Give up this card as your bid: the higher initiative goes first" onClick={() => dispatch({ t: "bid", side: viewer, cardId: selCard.id })}>
          {easy ? "Bid this card · initiative" : "Bid"} <span className="md-initbox">{selDef.initiative}</span>
        </button>
      ) : null;
      body = easy ? (
        <>
          {bid}
          <p className="md-explain">
            A bid card is discarded without using its actions. The cards you keep are your orders this round. The higher initiative goes first; on a tie,{" "}
            {game.initiative === viewer ? "you keep" : `the ${SIDES[game.initiative].name} keeps`} the initiative and {game.initiative === viewer ? "go" : "goes"} first.
          </p>
          <CardInfo type={selCard.type} side={viewer} />
        </>
      ) : (
        bid
      );
    } else if (!myTurn) {
      body = easy ? (
        <>
          <p className="md-explain">You can play this card when it is your turn.</p>
          <CardInfo type={selCard.type} side={viewer} />
        </>
      ) : (
        <p className="md-muted">Not your turn yet.</p>
      );
    } else {
      body = (
        <>
          <div className={easy ? "md-opts md-opts-long" : "md-opts"} data-tut="opts">
            {options.map((o) => (
              <button
                key={o.key}
                className={`md-opt${o.act === "hold" || o.act === "fallback" ? " md-opt-hold" : ""}${o.enabled ? "" : " md-opt-off"}`}
                aria-disabled={!o.enabled}
                title={o.enabled ? o.spec.text : `${o.spec.text} ${o.reason ?? ""}`.trim()}
                data-opt={o.enabled ? o.key : undefined}
                data-act={o.enabled ? o.act : undefined}
                onClick={() => pickOption(o)}
              >
                <span className="md-opt-name">
                  {o.spec.name}
                  <ActChip spec={o.spec} />
                </span>
                {easy && <span className="md-opt-text">{o.spec.text}</span>}
                {easy && !o.enabled && o.reason && <em className="md-opt-reason">{o.reason}</em>}
              </button>
            ))}
          </div>
          {why && !easy && <p className="md-why">{why}</p>}
        </>
      );
    }
    panel = (
      <div className={pending ? "md-panel md-panel-slim" : "md-panel"}>
        <header>
          <span className="md-chip md-chip-lg" style={{ background: SIDES[viewer].color }}>
            <Glyph type={selCard.type} side={viewer} size={24} />
          </span>
          <div>
            <b>{selDef.name}</b>
            {easy && <span className="md-muted">initiative</span>}
            <span className="md-initbox" title="Initiative">{selDef.initiative}</span>
            {selUnit && (
              <span className="md-muted md-panel-cards" title="Cards of this unit in your deck">
                {strength(game, viewer, selCard.type)} {easy ? `card${strength(game, viewer, selCard.type) === 1 ? "" : "s"} · armour ${ARMOR[selUnit.id]}` : <CardIcon />}
              </span>
            )}
            {selUnit?.takingCover && <span className="md-pinned">taking cover</span>}
          </div>
          <button className="md-icon md-info-btn" onClick={() => setInfo({ type: selCard.type, side: viewer })} aria-label={`About ${selDef.name}`} title={`About ${selDef.name}: what each of its actions does`}>
            i
          </button>
          <button className="md-icon" onClick={() => { setSel(null); clearChoice(); }} aria-label="Deselect card" title="Put the card back in your hand">✕</button>
        </header>
        {body}
      </div>
    );
  }

  const bidCard = game.phase === "bid" ? game.bids[viewer] : null;

  const holder = shown.initiative;
  /** A warning on the score while a side has no infantry on the board: it loses at the end of the round. */
  const pinnedTag = (side: Side) =>
    shown.phase !== "over" && isPinned(shown, side) ? (
      <button
        className="md-pinned-tag"
        onClick={() => setDialog({ pinned: side })}
        title={`Pinned: no ${lookName("rifles", side)} on the board`}
      >
        Pinned
      </button>
    ) : null;
  const exitReplay = () => setReplay(null);
  /** Step back through earlier positions; online, fetch them first (again only when the battle moved on). */
  const startAnalyse = async () => {
    if (net && (netHistory?.id !== net.entry.id || netHistory.version !== net.view.version)) {
      setAnalyseBusy(true);
      try {
        const h = await api.history(net.entry);
        setNetHistory({ id: net.entry.id, version: h.version, steps: h.steps });
      } catch (e) {
        setNetError(errText(e));
        return;
      } finally {
        setAnalyseBusy(false);
      }
    }
    setReplay(Number.MAX_SAFE_INTEGER);
  };
  const canAnalyse = net ? net.view.version > 0 : session.actions.length > 0;

  /** Tutorial: what the coach points at right now, as a CSS selector (null: nothing). */
  const spot = ((): string | null => {
    if (!tutStep || inReplay || menu || drawer || logOpen || chatOpen || dialog !== null || info || reinforce) return null;
    const ui = (names: string[]) => names.map((x) => `[data-tut="${x}"]`);
    const hexes = (list: number[]) => list.map((h) => `.md-hex[data-hex="${h}"]`);
    let parts: string[];
    if (tutStep.expect) {
      // An order to give: follow it step by step, from the card to its action, its target and Confirm.
      const onCard = !!selCard && (!lockCard || selCard.type === lockCard);
      if (!myTurn || !onCard) parts = lockCard ? [`.md-hand [data-card="${lockCard}"]`] : [];
      else if (game.phase === "bid") parts = ui(["bid"]);
      else if (pending) parts = chosenHex === null ? hexes(pending.targets ?? []) : ui(["confirm"]);
      else if (tutStep.option && options.some((o) => o.key === tutStep.option && o.enabled)) parts = [`[data-opt="${tutStep.option}"]`];
      else parts = tutStep.acts ? tutStep.acts.map((a) => `[data-act="${a}"]`) : ui(["opts"]);
    } else {
      parts = [...ui(tutStep.spot ?? []), ...hexes(tutStep.hexes?.(game) ?? [])];
    }
    return parts.length ? parts.join(", ") : null;
  })();

  return (
    <div className="md-root md-game">
      <header className="md-top">
        <button className="md-icon md-menu-btn" onClick={() => setMenu((m) => !m)} aria-label="Menu" aria-expanded={menu} title="Menu" data-tut="menu">☰</button>
        <div className="md-score" aria-label="Victory points" data-tut="score">
          <b className="md-score-side" style={{ color: SIDES[0].ink }} title={`${SIDES[0].name}: victory points`} data-tut="vp">
            <FactionMark side={0} size={16} />
            <span className="md-score-name">{SIDES[0].name}</span> {shown.players[0].vp}
            {pinnedTag(0)}
          </b>
          <button
            className="md-init-btn"
            data-tut="init"
            style={{ background: SIDES[holder].color }}
            onClick={() => setDialog("init")}
            aria-label={`Initiative: ${SIDES[holder].name}. About initiative`}
            title={`${SIDES[holder].name} holds the initiative`}
          >
            <FactionMark side={holder} size={22} />
          </button>
          <b className="md-score-side" style={{ color: SIDES[1].ink }} title={`${SIDES[1].name}: victory points`} data-tut="vp">
            {pinnedTag(1)}
            {shown.players[1].vp} <span className="md-score-name">{SIDES[1].name}</span>
            <FactionMark side={1} size={16} />
          </b>
        </div>
        <span className="md-round" title={`Round ${shown.round}. Control ${sc.target} of ${totalVp(sc)} victory points to win.`} data-tut="round">
          R{shown.round}
          <small><PennantIcon size={11} /> {sc.target}/{totalVp(sc)}</small>
        </span>
        <button className="md-icon md-top-btn" onClick={() => { setMenu(false); setDialog("rules"); }} aria-label="Rulebook" title="Rulebook" data-tut="rulebook">
          <BookIcon size={20} />
        </button>
        <button className="md-icon md-top-btn" onClick={() => { setMenu(false); setDialog("settings"); }} aria-label="Settings" title="Settings: view, music and sound" data-tut="settings">
          <GearIcon size={20} />
        </button>
        {hasOthers && (
          <button
            className="md-btn md-battles-btn"
            onClick={() => setDialog("battles")}
            aria-label={`Online battles${othersWaiting ? `, ${othersWaiting} waiting for your move` : ""}`}
            title="Your online battles"
          >
            ⚔{othersWaiting > 0 && <span className="md-badge">{othersWaiting}</span>}
          </button>
        )}
        {menu && (
          <div className="md-menu" onClick={() => setMenu(false)}>
            <button onClick={onExit}>← Back to the homepage</button>
            <button onClick={() => setDialog("rules")}>Rulebook</button>
            <button onClick={() => setDialog("settings")}>Settings</button>
            <button onClick={() => setDialog("guide")}>The buttons explained</button>
            <button onClick={() => setDialog("feedback")}>Send feedback</button>
            {hasOthers && <button onClick={() => setDialog("battles")}>Your online battles{othersWaiting ? ` (${othersWaiting} waiting)` : ""}</button>}
            {net ? (
              <>
                <button onClick={leaveOnline}>Back to the menu</button>
                <button onClick={() => setDialog("notify")}>Notifications</button>
                <button onClick={() => setDialog("move")}>{isStandalone() ? "Play on another device" : "Play in the app or on another device"}</button>
                {net.view.status === "playing" && <button onClick={() => setDialog("resign")}>Yield the field (resign)</button>}
              </>
            ) : (
              <button onClick={() => setDialog("new")}>New battle</button>
            )}
          </div>
        )}
      </header>

      <div className={`md-prompt${myTurn && !inReplay ? " md-prompt-me" : ""}`} style={{ "--side": SIDES[viewer].color } as React.CSSProperties} data-tut="prompt">
        <ol className="md-steps" aria-hidden="true">
          {["Bid", "Orders"].map((label, i) => (
            <li key={label} className={i === step ? "md-step-on" : undefined}>{i + 1} {label}</li>
          ))}
        </ol>
        <p aria-live="polite">{prompt}</p>
        {net && net.view.status === "playing" && (
          <div className="md-clock" role="timer">
            {([viewer, foe] as Side[]).map((side) => {
              const d = net.view.deadlines[side];
              if (d === null) return null;
              const short = d - now < (net.view.clock === "realtime" ? 60_000 : 3_600_000);
              return (
                <span key={side} className={short ? "md-clock-run md-clock-short" : "md-clock-run"} title={side === viewer ? "Time left for your move" : "Time left for the enemy's move"}>
                  <b style={{ color: SIDES[side].ink }}>{side === viewer ? "You" : net.view.names?.[side] ?? SIDES[side].name}</b> <ClockIcon /> {timeLeft(d, now)}
                </span>
              );
            })}
            <span className="md-muted">
              {net.view.names?.[foe] ? `vs ${net.view.names[foe]} · ` : ""}
              {CLOCKS[net.view.clock].name} · {link === "live" ? "● live" : link === "connecting" ? "connecting…" : "offline, retrying…"}
            </span>
          </div>
        )}
      </div>

      <main className="md-main">
        <MapView
          state={shown}
          scenario={sc}
          targets={inReplay ? [] : pending?.targets ?? []}
          targetKind={pending && !inReplay ? (isAttack ? "attack" : "move") : null}
          chosenHex={inReplay ? null : chosenHex}
          focusHex={!inReplay && actor && actor.hex >= 0 ? actor.hex : null}
          inspectHex={inspect}
          onHexTap={onHexTap}
        />
        {cues.banner && (
          <div key={cues.banner.n} className="md-round-banner" aria-live="polite">
            <b>Round {cues.banner.round}</b>
            <span>
              {cues.banner.first ? "The battle begins: draw 4 cards" : "Draw 4 new cards"}
              {cues.banner.reshuffled ? " · your discard pile is shuffled into a new deck" : ""}
            </span>
          </div>
        )}
        {rows.length > 0 && (
          <div key={bannerKey} className="md-banner" role="status">
            {rows}
          </div>
        )}
        {inspectBox}
        {net && netError && (
          <div className="md-net-error" role="alert">
            {netError}
            <button className="md-icon" onClick={() => setNetError(null)} aria-label="Dismiss" title="Dismiss">✕</button>
          </div>
        )}
        <div className={`md-tools md-tools-left${easy ? " md-tools-easy" : ""}`}>
          <button onClick={() => setDrawer(true)} aria-label="Forces" title="Forces: every unit's cards, in play, in reserve and lost" data-tut="forces">
            <FactionMark side={viewer} size={20} />
            {easy && <span>Forces</span>}
          </button>
        </div>
        <div className={`md-tools${easy ? " md-tools-easy" : ""}`} data-tut="tools">
          <button
            onClick={() => {
              setSel(null);
              clearChoice();
              setInspect(null);
              setLogOpen(false);
              if (inReplay) exitReplay();
              else void startAnalyse();
            }}
            disabled={!canAnalyse || analyseBusy}
            aria-pressed={inReplay}
            aria-label={inReplay ? "Back to the live game" : "Analyse: step back through earlier positions"}
            title={inReplay ? "Back to the live game" : "Analyse: step back through earlier positions"}
          >
            <AnalyseIcon />
            {easy && <span>{analyseBusy ? "Loading" : "Analyse"}</span>}
          </button>
          <button
            onClick={() => {
              setSel(null);
              clearChoice();
              setChatOpen(false);
              setLogOpen((o) => !o);
            }}
            aria-pressed={logOpen}
            aria-label="Battle log"
            title="Battle log: everything that happened"
          >
            <LogIcon />
            {easy && <span>Log</span>}
          </button>
          {net && (
            <button
              className="md-chat-btn"
              onClick={() => {
                setSel(null);
                clearChoice();
                setLogOpen(false);
                setChatOpen((o) => !o);
              }}
              aria-pressed={chatOpen}
              aria-label={chatUnread ? "Chat: new message" : "Chat"}
              title="Chat with your opponent"
            >
              <ChatIcon />
              {easy && <span>Chat</span>}
              {chatUnread && <i className="md-dot" aria-hidden="true" />}
            </button>
          )}
        </div>

        <Slide show={!!panel && !inReplay && !logOpen && !chatOpen} from="bottom">
          {panel}
        </Slide>
        <Slide show={logOpen} from="bottom" className="md-sheet-tall">
          <div className="md-panel">
            <header>
              <b className="md-sheet-title">Battle log</b>
              <button className="md-icon" onClick={() => setLogOpen(false)} aria-label="Close log" title="Close the log">✕</button>
            </header>
            <LogList game={game} />
          </div>
        </Slide>
        {net && (
          <Slide show={chatOpen} from="bottom" className="md-sheet-tall">
            <ChatPanel
              view={net.view}
              now={now}
              onSend={async (text) => takeView(await api.chat(net.entry, text))}
              onMute={async (muted) => takeView(await api.mute(net.entry, muted))}
              onClose={() => setChatOpen(false)}
            />
          </Slide>
        )}
        {chatToast && !chatOpen && (
          <button
            className="md-chat-toast"
            onClick={() => {
              setLogOpen(false);
              setChatOpen(true);
            }}
            aria-label={`New message from ${chatName(net!.view, chatToast.side)}: ${chatToast.text}. Open the chat`}
          >
            <b style={{ color: SIDES[chatToast.side].ink }}>{chatName(net!.view, chatToast.side)}</b> {chatToast.text}
          </button>
        )}
        <Slide show={inReplay && !logOpen} from="bottom">
          <div className="md-panel md-replay">
            <p>
              <b>{replayIndex + 1}</b>
              <span className="md-muted">/{replaySteps.length}</span> · R{shown.round} ·{" "}
              <b style={{ color: SIDES[0].ink }}>{shown.players[0].vp}</b> : <b style={{ color: SIDES[1].ink }}>{shown.players[1].vp}</b>
            </p>
            <button className="md-icon" onClick={() => setReplay(0)} aria-label="First step" title="The start of the battle">⏮</button>
            <button className="md-icon" onClick={() => setReplay(Math.max(0, replayIndex - 1))} aria-label="Previous step" title="One step back">◀</button>
            <button className="md-icon" onClick={() => setReplay(Math.min(replaySteps.length - 1, replayIndex + 1))} aria-label="Next step" title="One step forward">▶</button>
            <button className="md-icon" onClick={() => setReplay(replaySteps.length - 1)} aria-label="Last step" title="The latest position">⏭</button>
            <button className="md-btn md-primary" onClick={exitReplay} title="Back to the live battle">Live</button>
          </div>
        </Slide>
      </main>

      <footer className="md-bottom">
        {tutStep && (
          <Coach
            step={tutStep}
            index={tutIndex}
            onNext={() => setTutorial(tutIndex + 1)}
            onSkip={() => setTutorial(tutIndex + 1, false)}
            onEnd={() => setTutorial(TUTORIAL.length)}
            onFinish={() => {
              setTutorialDone(true);
              setTutorial(TUTORIAL.length);
            }}
          />
        )}
        <div
          className={`md-hand${inReplay ? " md-hand-off" : ""}${easy ? " md-hand-easy" : ""}`}
          aria-label="Your hand"
          data-tut="hand"
          style={{ "--deal-delay": `${cues.dealDelay}s` } as React.CSSProperties}
        >
          <div className="md-hand-label" style={{ color: SIDES[viewer].ink }}>
            <b>{SIDES[viewer].name}</b>
            <span title="Cards in your deck">deck {me.deck.length}</span>
            <span title="Cards in your discard pile">discard {me.discard.length}</span>
            {easy && <span title="Cards played this round">played {me.played.length}</span>}
          </div>
          {bidCard && <CardFace card={bidCard} side={viewer} dim tag="Your bid" easy={easy} />}
          {hand.map((card) => (
            <CardFace
              key={card.id}
              card={card}
              side={viewer}
              selected={card.id === sel}
              easy={easy}
              deal={cues.dealt.get(card.id)}
              dim={!!lockCard && card.type !== lockCard}
              onClick={() => {
                if (lockCard && card.type !== lockCard) return;
                clearChoice();
                setInspect(null);
                setLogOpen(false);
                setChatOpen(false);
                setSel(card.id === sel ? null : card.id);
              }}
            />
          ))}
          {!hand.length && !bidCard && <p className="md-muted md-hand-empty">No cards in hand.</p>}
        </div>
      </footer>

      <aside className={drawer ? "md-side md-side-open" : "md-side"} aria-hidden={!drawer}>
        <header>
          <h2>Forces</h2>
          <button className="md-icon md-side-close" onClick={() => setDrawer(false)} aria-label="Close" title="Close Forces">✕</button>
        </header>
        <Forces game={game} viewer={viewer} onInfo={(type, side) => setInfo({ type, side })} />
      </aside>
      <div className={drawer ? "md-scrim md-scrim-on" : "md-scrim"} onClick={() => setDrawer(false)} />
      {spot && <Spotlight selector={spot} clear=".md-coach, .md-round-banner" />}

      {reinforce && selCard && (
        <ReinforceDialog
          game={game}
          side={viewer}
          title={reinforce.spec.name}
          max={reinforce.spec.n ?? 1}
          pool={reinforce.pool}
          onClose={() => setReinforce(null)}
          onConfirm={(picks) => dispatch({ t: "play", side: viewer, cardId: selCard.id, act: "reinforce", picks })}
        />
      )}
      {info && (
        <Modal title={`${SIDES[info.side].name} ${cardDef(info.type, info.side).name}`} onClose={() => setInfo(null)}>
          <CardInfo type={info.type} side={info.side} />
        </Modal>
      )}
      {dialog !== null && typeof dialog === "object" && (
        <Modal title="Pinned" onClose={() => setDialog(null)}>
          <p>
            <b style={{ color: SIDES[dialog.pinned].ink }}>{SIDES[dialog.pinned].name}</b> has no {lookName("rifles", dialog.pinned)} on the board.
          </p>
          <ul className="md-bullets">
            <li>At the end of the round a pinned side loses.</li>
            <li>Reinforce brings infantry back at the camp before then.</li>
            <li>Both sides pinned: most victory points win; on a tie, the initiative.</li>
          </ul>
        </Modal>
      )}
      {dialog === "init" && (
        <Modal title="Initiative" onClose={() => setDialog(null)}>
          <p className="md-init-who">
            <span className="md-init-btn md-init-static" style={{ background: SIDES[holder].color }}>
              <FactionMark side={holder} size={22} />
            </span>
            <b style={{ color: SIDES[holder].ink }}>{holder === viewer && mode === "ai" ? "You hold" : `${SIDES[holder].name} holds`} the initiative.</b>
          </p>
          <ul className="md-bullets">
            <li>Each round both sides bid one card: the highest initiative number gives orders first.</li>
            <li>On a tie, the holder goes first.</li>
            <li>A bid card is discarded; its actions are not used.</li>
          </ul>
        </Modal>
      )}
      {dialog === "feedback" && (
        <Modal title="Send feedback" onClose={() => setDialog(null)}>
          <FeedbackForm
            details={{
              Screen: "Battle",
              Mode: net ? `online (${net.view.clock})` : session?.tutorial ? "tutorial" : mode,
              Battlefield: SCENARIOS.find((x) => x.id === game.scenarioId)?.name ?? game.scenarioId,
              Round: game.round,
              Phase: game.phase,
              View: view,
              ...deviceDetails(),
            }}
            onClose={() => setDialog(null)}
          />
        </Modal>
      )}
      {sharedDialogs}
      {dialog === "new" && (
        <Modal title="Start a new battle?" onClose={() => setDialog(null)}>
          <p>The current battle will be lost.</p>
          <div className="md-row">
            <button className="md-btn" onClick={() => setDialog(null)}>Keep playing</button>
            <button className="md-btn md-primary" onClick={() => { setDialog(null); setSaved(null); localStorage.removeItem(STORAGE_KEY); setInSetup(true); }}>
              New battle
            </button>
          </div>
        </Modal>
      )}
      {dialog === "resign" && net && (
        <Modal title="Yield the field?" onClose={() => setDialog(null)}>
          <p>Your opponent wins the battle at once.</p>
          <div className="md-row">
            <button className="md-btn" onClick={() => setDialog(null)}>Fight on</button>
            <button
              className="md-btn md-primary"
              onClick={() => {
                setDialog(null);
                api.resign(net.entry).then(takeView, (e) => setNetError(errText(e)));
              }}
            >
              Resign
            </button>
          </div>
        </Modal>
      )}
      {dialog === "battles" && (
        <Modal title="Your online battles" onClose={() => setDialog(null)}>
          <p className="md-muted">Every invite is a battle of its own: play several at once, with different people. A tap opens one; this battle keeps running.</p>
          <OnlineList
            games={onlineList}
            now={now}
            current={net?.entry.id}
            title="Battles"
            onOpen={switchTo}
            onForget={(entry) => {
              forgetGame(entry.id);
              setOnlineList(sortGames(listGames()));
            }}
          />
          {netError && <p className="md-error">{netError}</p>}
          <div className="md-row">
            <button
              className="md-btn md-primary"
              onClick={() => {
                setDialog(null);
                setStartMode("online");
                leaveOnline();
              }}
            >
              New online battle
            </button>
          </div>
        </Modal>
      )}
      {dialog === "notify" && net && (
        <Modal title="Notifications" onClose={() => setDialog(null)}>
          <p className="md-muted">When the app is closed, a notification tells you that your opponent has moved and when it is your turn.</p>
          <PushSwitch entry={net.entry} view={net.view} onView={takeView} onMove={() => setDialog("move")} />
        </Modal>
      )}
      {dialog === "move" && net && (
        <Modal title={isStandalone() ? "Play on another device" : "Play in the app"} onClose={() => setDialog(null)}>
          <SeatLink entry={net.entry} waiting={net.view.status === "waiting"} />
        </Modal>
      )}
      {needHandover && (
        <div className="md-backdrop md-handover">
          <div className="md-modal">
            <div className="md-modal-body">
              <h2 style={{ color: SIDES[viewer].ink }}>{SIDES[viewer].name}'s turn</h2>
              <p>Pass the device to the player of the {SIDES[viewer].full}. {game.phase === "bid" ? "Time to bid for initiative." : "Time to give orders."}</p>
              <button className="md-btn md-primary md-block" onClick={() => { setHandover(viewer); setSel(null); clearChoice(); }}>
                I lead the {SIDES[viewer].name}: show my hand
              </button>
            </div>
          </div>
        </div>
      )}
      {game.phase === "over" && !overSeen && (
        <Modal title={mode === "ai" || net ? (game.winner === viewer ? "Victory" : "Defeat") : `${SIDES[game.winner!].name} wins`} onClose={() => setOverSeen(true)}>
          <p>
            Final control: <b style={{ color: SIDES[0].ink }}>{SIDES[0].name} {game.players[0].vp}</b> : <b style={{ color: SIDES[1].ink }}>{game.players[1].vp} {SIDES[1].name}</b> after {game.round} rounds.
          </p>
          <p className="md-muted">{game.log[game.log.length - 1]?.text}</p>
          <div className="md-row">
            <button className="md-btn" onClick={onExit}>Homepage</button>
            {net ? (
              <button className="md-btn md-primary" onClick={leaveOnline}>
                To the menu
              </button>
            ) : (
              <button className="md-btn md-primary" onClick={() => { setSaved(null); localStorage.removeItem(STORAGE_KEY); setInSetup(true); }}>
                New battle
              </button>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
}

export default MordauntedGame;
