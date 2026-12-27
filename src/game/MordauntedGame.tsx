import * as React from "react";
import { sideInk, useThemeChoice } from "./theme";
import "./mordaunted.css";
import "./buttons.css";
import { DeckPile, DiscardPile, PileBar, PileView } from "./Piles";
import { usePileStyle } from "./pileStyle";
import {
  CARDS,
  armorOf,
  giantRule,
  CARD_TYPES,
  actName,
  cardDef,
  lookName,
  CardType,
  coverLabel,
  coverOf,
  isHill,
  missionText,
  goalOf,
  goalsText,
  Scenario,
  AIM_RANGE,
  DIE,
  SCENARIOS,
  MAP_GROUPS,
  SIDES,
  Side,
  TERRAIN,
  UnitId,
  distance,
  getScenario,
  isGiant,
  kindOf,
  other,
  ControlRule,
  RECOVER,
  CONTROL_RULES,
} from "./engine/data";
import {
  Action,
  Card,
  GameEvent,
  GameState,
  Option,
  Unit,
  actingUnit,
  aimOf,
  applyAction,
  canTakeBack,
  attackOdds,
  blastTargets,
  cardOptions,
  controlRule,
  withControlRule,
  isHit,
  isPinned,
  newGame,
  newPaths,
  reinforceable,
  routeOf,
  scoutCost,
  strength,
  takeBack,
  unitsAt,
  unitOf,
  upgradeState,
  waypoints,
} from "./engine/engine";
import { aiAction } from "./engine/ai";
import { think } from "./ai/think";
import { DEFAULT_LEVEL, Level, isLevel } from "./ai/index";
import { playingTime, playingTimeText } from "./playTime";
import { Seen, reportBattle, reportDue } from "./battleStats";
import { CopyRecord, battleRecord } from "./BattleRecord";
import { ActChip, CardIcon, DieIcon, FactionMark, GiantMark, Glyph, MordauntedLogo, PennantIcon, ClockIcon, HourglassIcon, UndoIcon } from "./Glyph";
import { ActIcon, ActStamp } from "./ActIcon";
import { DefenceSum, DieFaces } from "./Dice";
import { reduceMotion } from "./AttackFx";
import { ATTACK_END, DICE_ROLL } from "./attackAnim";
import { MapView } from "./MapView";
import { startsAbove } from "./facing";
import { TUTORIAL, TUTORIAL_VERSION, TutorialProgress, cardTypeOf, furthest, goToStep, newTutorialGame } from "./tutorial";
import { StepList, TutorialGuide } from "./TutorialGuide";
import { useTutorialLock } from "./useTutorialLock";
import { Spotlight } from "./Spotlight";
import {
  CLOCKS,
  Clock,
  ChatMessage,
  LinkCode,
  LinkStatus,
  MatchView,
  OnlineEntry,
  OnlineError,
  OpenBattle,
  api,
  clearUrl,
  connect,
  forgetGame,
  gameFromUrl,
  inviteUrl,
  lastFoeChat,
  linkFromUrl,
  listGames,
  pushSupport,
  setBattleQuiet,
  markChatSeen,
  markSeen,
  noteView,
  onlineAvailable,
  playerName,
  refreshGames,
  registerWorker,
  syncBadge,
  reusePush,
  saveGame,
  setPlayerName,
  sharedToApp,
  sortGames,
  timeLeft,
  unreadChat,
  watchGames,
} from "./online";
import { FeedbackForm } from "./Feedback";
import { ChatPanel, chatName } from "./Chat";
import { ArmyPicker, WaitingRoom, BackupScreen, BattleLinks, JoinBox, JoinScreen, Lobby, OnlineList, OnlineOptions, OnlineSettings, SeatScreen } from "./OnlineScreens";
import { BookIcon, ButtonGuide, GearIcon, SettingsPanel, View } from "./Settings";
import { Rules } from "./Rulebook";
import { NEWS_TAG_NAME, Release, latestReleases, markNewsSeen, newsOnOpening } from "./news";
import { retell } from "./logRows";
import { setBackView, useBackView } from "./lookBack";
import { TimelineSign } from "./logSigns";
import { useCardSwipe, useHandGlide } from "./cardMotion";
import { CardPicture, cardName, SmallCard } from "./CardPicture";
import { OpenCard, RisenCard } from "./RisenCard";
import { Sign } from "./Sign";
import { Story } from "./Story";
import { AddToHome } from "./AddToHome";
import { InstallHint } from "./InstallHint";
import { BattleToasts, ChatToast, NoHistoryToast, NoLink, RoundToast } from "../proef/Toasts";
import { useLook } from "../proef/look";
import { RoundMark, type Status, StatusBar } from "../proef/StatusBar";
import { useStatusLook } from "../proef/statusLook";
import { isStandalone } from "./device";
import { resumeAt } from "./versionCheck";
import { About } from "./About";
import { useAudioUnlock, useBattleMusic, useEndSound, useEventSounds, useRoundCues } from "./battleSound";
import { ReinforcementsPicker, storeReinforcements, storedReinforcements } from "./ReinforcementsPicker";
import { ControlRulePicker, storeControl, storedControl } from "./ControlRulePicker";

export type Mode = "ai" | "hotseat" | "online";

/** What starting a battle asks for; clock and side only matter online, the level only against the computer. */
interface StartChoice {
  scenario: string;
  mode: Mode;
  clock: Clock;
  side: Side | "random";
  level: Level;
  /** Online: any opponent may take the battle, from the waiting room. */
  open?: boolean;
  /** The control rule the battle is played by. */
  control: ControlRule;
  /** Play with the Reinforcements, the giants. */
  reinforcements: boolean;
}

/** A battle on this device, as kept in localStorage (STORAGE_KEY). The next version opens it again: see CLAUDE.md. */
export interface Saved {
  mode: Mode;
  /** Position before the first action; with `actions` it rebuilds any earlier position. */
  start: GameState;
  actions: Action[];
  game: GameState;
  tutorial?: TutorialProgress;
  /** When the battle began and when each action was given (ms): the playing time, kept on this device only. */
  startedAt?: number;
  times?: number[];
  /** The computer opponent that played. */
  ai?: string;
  /** Against the computer: the side the player leads (missing: the Alliance, as in every battle from before there was a choice). */
  me?: Side;
  /** How many of the latest orders can still be taken back (see canTakeBack). */
  undo?: number;
  /** Changes of control rule during the battle: the rule from the action with index `at` on (for analysis). */
  rules?: { at: number; control: ControlRule }[];
}

const commit = (prev: Saved, action: Action): Saved => {
  const game = applyAction(prev.game, action);
  return {
    ...prev,
    game,
    undo: canTakeBack(prev.game, game) ? (prev.undo ?? 0) + 1 : 0,
    actions: [...prev.actions, action],
    // Times are kept only while they match the actions one to one (not for battles saved before they were kept).
    times: prev.times && prev.times.length === prev.actions.length ? [...prev.times, Date.now()] : prev.times,
  };
};

/** The battle without its last order (the same battle when that cannot be). */
function withoutLast(prev: Saved): Saved {
  const game = takeBack(prev.start, prev.actions, prev.game, prev.rules);
  if (!game) return { ...prev, undo: 0 };
  const actions = prev.actions.slice(0, -1);
  return {
    ...prev,
    game,
    actions,
    undo: Math.max(0, (prev.undo ?? 0) - 1),
    times: prev.times?.slice(0, actions.length),
    rules: prev.rules?.map((r) => ({ ...r, at: Math.min(r.at, actions.length) })),
  };
}

/** The side led against the computer the last time, offered again. */
const ARMY_KEY = "mordaunted:army";
const storedArmy = (): Side | "random" => {
  try {
    const raw = localStorage.getItem(ARMY_KEY);
    return raw === "1" ? 1 : raw === "random" ? "random" : 0;
  } catch {
    return 0;
  }
};

/** The levels of the computer opponent, easiest first, as the player picks them. */
const LEVEL_ORDER: Level[] = ["recruit", "veteran", "commander"];
const LEVEL_INFO: Record<Level, { name: string; note: string }> = {
  recruit: { name: "Recruit", note: "It looks only a short way ahead, often picks a lesser order and grows rash as the battle goes on: for your first battles." },
  veteran: { name: "Veteran", note: "A fair fight: it knows the goal and plays well, but not without mistakes." },
  commander: { name: "Commander", note: "Full strength: it plans each turn to the end and always gives the best order it sees." },
};
/** The level a battle against the computer is played at: the one it was started at (older battles: the default). */
const levelOf = (saved: { ai?: string } | null | undefined): Level => (isLevel(saved?.ai) ? saved.ai : DEFAULT_LEVEL);

const LEVEL_KEY = "mordaunted:level";
/** The level last picked on this device, for the next battle. */
function storedLevel(): Level {
  try {
    const level = localStorage.getItem(LEVEL_KEY);
    return isLevel(level) ? level : DEFAULT_LEVEL;
  } catch {
    return DEFAULT_LEVEL;
  }
}

const STORAGE_KEY = "mordaunted:v1";
const VIEW_KEY = "mordaunted:view";

/** True on a screen less than 720 CSS px high (a small phone, or a phone browser with its bars showing). */
const useShortScreen = () => useMedia("(max-height: 720px)");
/** A wide screen (a desktop or a big tablet held sideways): Forces and the log get a column of their own beside the map. */
const WIDE = "(min-width: 1100px) and (min-height: 600px)";

function useMedia(query: string) {
  const [short, setShort] = React.useState(() => typeof window !== "undefined" && !!window.matchMedia?.(query).matches);
  React.useEffect(() => {
    const mq = window.matchMedia?.(query);
    if (!mq) return;
    const update = () => setShort(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, [query]);
  return short;
}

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
    // A tutorial begun under another script: its steps no longer fit the battle, which goes on as a plain one.
    if (saved.tutorial && saved.tutorial.v !== TUTORIAL_VERSION) delete saved.tutorial;
    // A battle begun under an older version: bring it up to this one (units added since, new counts).
    saved.game = upgradeState(saved.game);
    saved.start = upgradeState(saved.start);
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
/** Opened as …/play/?continue, the homepage's "Continue your battle": straight into the battle in progress. */
const OPENED_TO_CONTINUE = typeof location !== "undefined" && new URLSearchParams(location.search).has("continue");
/** Opened as …/play/?tab=skirmish or ?tab=online, the homepage's start cards: the camp on that tab. */
const OPENED_ON_TAB = ((): "skirmish" | "online" | null => {
  const tab = typeof location === "undefined" ? null : new URLSearchParams(location.search).get("tab");
  return tab === "skirmish" || tab === "online" ? tab : null;
})();
/** Text shared to the app (Android's share sheet) that holds no invite: say so on the online tab. */
const SHARED_NO_LINK = typeof location !== "undefined" && onlineAvailable && sharedToApp() && !linkFromUrl();

/** A fresh tutorial battle. */
function newTutorialSave(): Saved {
  const start = newTutorialGame();
  return { mode: "ai", start, actions: [], game: start, tutorial: { step: 0, mark: 0, v: TUTORIAL_VERSION }, startedAt: Date.now(), times: [], ai: "classic" };
}

/** A tutorial with steps still to go. */
/** How long the coach waits, once the enemy's turn is over, before it goes on: its last order stays in view that long. */
const TUTORIAL_LINGER = 2500;
/** The pause before each order of the enemy in the tutorial: time to read the one before it. */
const TUTORIAL_PACE = 2800;
/** How long four cards take to fly into the hand once they start: one after the other, 0.1 s apart, 0.48 s each. */
const DEALT = 0.8;
const inTutorial = (s: Saved | null) => !!s?.tutorial && s.tutorial.step < TUTORIAL.length && s.game.phase !== "over";

/**
 * What the game opens with. From the tutorial link: an unfinished tutorial
 * goes on, a battle in progress is not thrown away without asking, and
 * otherwise a new tutorial starts at once. Without it: the start screen.
 */
function opening(): { saved: Saved | null; inSetup: boolean; askTutorial: boolean } {
  const saved = loadSaved();
  if (OPENED_TO_CONTINUE && saved && saved.game.phase !== "over") return { saved, inSetup: false, askTutorial: false };
  if (!OPENED_FOR_TUTORIAL) return { saved, inSetup: true, askTutorial: false };
  if (inTutorial(saved)) return { saved, inSetup: false, askTutorial: false };
  if (saved && saved.game.phase !== "over") return { saved, inSetup: true, askTutorial: true };
  return { saved: newTutorialSave(), inSetup: false, askTutorial: false };
}

/** A chance in whole percent; never 100% (nor 0%): a roll is never certain. */
const pct = (x: number) => `${Math.min(99, Math.max(1, Math.round(x * 100)))}%`;

// ------------------------------------------------------------ small parts

/**
 * Escape closes what lies on top: the newest dialog first (the menu too), then a panel or a choice on the map.
 * Each layer that Escape can close registers here while it is on screen; the last one registered answers.
 */
const escapeStack: React.MutableRefObject<(() => boolean) | undefined>[] = [];
if (typeof window !== "undefined")
  window.addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || e.defaultPrevented) return;
    for (let i = escapeStack.length - 1; i >= 0; i--) {
      if (escapeStack[i].current?.()) {
        e.preventDefault();
        return;
      }
    }
  });
/** Let Escape call close (which says whether it closed anything) while this component is on screen. */
export function useEscape(close: (() => boolean) | undefined) {
  const ref = React.useRef(close);
  ref.current = close;
  React.useEffect(() => {
    escapeStack.push(ref);
    return () => {
      const i = escapeStack.indexOf(ref);
      if (i >= 0) escapeStack.splice(i, 1);
    };
  }, []);
}

function Modal({ title, onClose, children, wide }: { title: string; onClose?: () => void; children: React.ReactNode; wide?: boolean }) {
  useEscape(onClose && (() => (onClose(), true)));
  return (
    <div className="md-backdrop" onClick={onClose}>
      <div className={wide ? "md-modal md-modal-wide" : "md-modal"} role="dialog" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <header>
          <h2>{title}</h2>
          {onClose && (
            <button className="md-icon" onClick={onClose} aria-label="Close" title="Close">
              <Sign of="close" />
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

function CardFace({ card, side, selected, tag, dim, deal, onClick }: { card: Card; side: Side; selected?: boolean; tag?: string; dim?: boolean; deal?: number; onClick?: () => void }) {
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
      data-id={card.id}
    >
      <span className="md-card-top">
        <CardPicture type={card.type} side={side} />
        <span className="md-init">{def.initiative}</span>
      </span>
      <span className="md-card-name">{cardName(def.name)}</span>
      {tag && <span className="md-card-tag">{tag}</span>}
    </button>
  );
}

function CardInfo({ type, side }: { type: CardType; side: Side }) {
  const def = cardDef(type, side);
  return (
    <div className="md-info">
      <div className="md-info-card">
        <SmallCard type={type} side={side} width={92} />
        <div>
          <p className="md-info-stats">
            <span>
              <i className="md-initbox">{def.initiative}</i> initiative
            </span>
            {def.role === "unit" && (
              <span>
                <i className="md-shieldbox">{armorOf(type as UnitId, side)}</i> armour
              </span>
            )}
          </p>
          <p className="md-muted">{def.blurb}</p>
        </div>
      </div>
      {isGiant(type) && (
        <p className="md-giant-rule">
          <GiantMark size={20} /> {giantRule(side)}
        </p>
      )}
      <dl className="md-info-acts">
        {def.actions.map((a) => (
          <React.Fragment key={a.id}>
            <dt>
              <ActStamp act={a.id} side={side} size={34} />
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

/** What a side's score means: the banners it holds, its goal and how it wins. */
function ScoreInfo({ sc, state, side, viewer }: { sc: Scenario; state: GameState; side: Side; viewer: Side | null }) {
  const vp = state.players[side].vp;
  const goal = goalOf(sc, side);
  const banners = Object.entries(state.flags)
    .filter(([, owner]) => owner === side)
    .map(([hex]) => sc.objectives[Number(hex)] ?? 0)
    .sort((a, b) => b - a);
  const who = side === viewer ? "You" : `The ${SIDES[side].name}`;
  const left = sc.roundCap !== undefined ? Math.max(0, sc.roundCap - state.round + 1) : null;
  return (
    <div>
      <p className="md-init-who">
        <FactionMark side={side} size={22} />
        <b style={{ color: sideInk(side) }}>
          {who} {side === viewer ? "control" : "controls"} {vp} victory point{vp === 1 ? "" : "s"}
          {goal !== null ? ` of ${goal}` : ""}.
        </b>
      </p>
      {banners.length > 0 && (
        <p className="md-score-banners" aria-label={`Banners held: ${banners.join(", ")}`}>
          {banners.map((v, i) => (
            <PennantIcon key={i} value={v} owner={side} size={22} />
          ))}
        </p>
      )}
      <ul className="md-bullets">
        <li>Victory points are the objectives a side holds now: each banner counts its number. A banner stays with a side until the enemy's infantry takes it.</li>
        {goal !== null ? (
          <li>
            Reach {goal} and {side === viewer ? "you win" : "it wins"} at once, even in the middle of a round.{" "}
            {vp < goal ? `${goal - vp} more to go.` : ""}
          </li>
        ) : left !== null ? (
          <li>
            {side === viewer ? "You have" : "It has"} no goal in points: {side === viewer ? "you win" : "it wins"} by holding out to the end of round {sc.roundCap}
            {state.phase !== "over" ? ` (${left} round${left === 1 ? "" : "s"} to go, this one included)` : ""}, or by pinning the enemy.
          </li>
        ) : (
          <li>{side === viewer ? "You have" : "It has"} no goal in points: {side === viewer ? "you win" : "it wins"} only by pinning the enemy.</li>
        )}
        {sc.targets && <li>On {sc.name}: {goalsText(sc)}</li>}
        {sc.roundCap !== undefined && goal !== null && (
          <li>
            The battle ends after round {sc.roundCap}
            {sc.capWinner !== undefined ? `: then the ${SIDES[sc.capWinner].name} wins` : ""}.
          </li>
        )}
      </ul>
    </div>
  );
}

/** Every unit's cards. Drawn again only when the battle moves on, not on every tap. */
const Forces = React.memo(
  ForcesTable,
  (a, b) => a.game === b.game && a.viewer === b.viewer && a.when === b.when,
);

/** `when`: in Analyse, the moment these forces are from. */
function ForcesTable({ game, viewer, when, onInfo }: { game: GameState; viewer: Side; when?: string; onInfo: (t: CardType, side: Side) => void }) {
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
              Controls {p.vp} VP · {goalOf(sc, side) !== null ? `goal ${goalOf(sc, side)}` : sc.roundCap !== undefined ? `holds out for ${sc.roundCap} rounds` : "wins by pinning"}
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
                        {cardDef(type, side).name}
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

/** Attacks whose dice have tumbled already: shown again, they show how they fell at once. */
const ROLLED = new WeakSet<object>();

/**
 * One attack, drawn as in the rulebook: the defence (armour + cover + distance =
 * the number each die needs), then the d10s tumble for a moment and show which hit.
 */
/**
 * In words, why a unit is greyed out and what brings it back: under a tapped hex, and (`ownCard`) under the selected
 * card of that unit. A unit taking cover may still discard its card or fall back: it just cannot act.
 */
function UnitState({ unit, ownCard }: { unit: Unit; ownCard?: boolean }) {
  if (unit.routed)
    return (
      <span className="md-unit-state">
        <b>Routed</b>:{" "}
        {ownCard
          ? "inactive. Playing this card for an action rallies it where it stands."
          : "inactive until it rallies. It keeps no enemy off an objective and cannot be guided. Playing one of its cards for an action, or reinforcing it, rallies it where it stands."}
      </span>
    );
  if (unit.takingCover)
    return (
      <span className="md-unit-state">
        <b>Taking cover</b>: it cannot act until one of its cards is spent to {RECOVER.name}.
      </span>
    );
  return null;
}

/** Whether an attack that came on screen just now still plays out on the map. */
function useSettling(game: GameState | null): boolean {
  const attack = game?.events.find((e) => e.kind === "attack")?.n ?? 0;
  const seen = React.useRef({ game, attack });
  const [settled, setSettled] = React.useState(attack);
  if (seen.current.attack !== attack) {
    // Not in a battle that was only just opened: its last attack is not played out.
    const fresh = !!game && seen.current.game?.scenarioId === game.scenarioId && game.events[0]?.n === seen.current.game.eventCount + 1 && !reduceMotion();
    seen.current = { game, attack: fresh ? attack : settled };
  }
  seen.current.game = game;
  const waits = seen.current.attack;
  React.useEffect(() => {
    if (waits === settled) return;
    const t = window.setTimeout(() => setSettled(waits), ATTACK_END * 1000);
    return () => window.clearTimeout(t);
  }, [waits, settled]);
  return waits !== settled;
}

/** One attack with its dice. They roll once, but `again` every time it comes on screen (in Analyse, along with the map). */
function AttackRow({ ev, sc, again, bare }: { ev: Extract<GameEvent, { kind: "attack" }>; sc: Scenario; again?: boolean; bare?: boolean }) {
  const reduce = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const [rolling, setRolling] = React.useState(!reduce && (again || !ROLLED.has(ev)));
  const [faces, setFaces] = React.useState(() => ev.rolls.map(() => Math.floor(Math.random() * DIE)));
  React.useEffect(() => {
    if (!rolling) return;
    ROLLED.add(ev);
    const spin = window.setInterval(() => setFaces(ev.rolls.map(() => Math.floor(Math.random() * DIE))), 80);
    const stop = window.setTimeout(() => setRolling(false), DICE_ROLL * 1000);
    return () => {
      window.clearInterval(spin);
      window.clearTimeout(stop);
    };
  }, [rolling, ev.rolls]);
  const label = { miss: "Miss", hit: "Hit: card removed", eliminated: "Hit: unit off the board", routed: "Hit: unit routed", cover: "Hit: takes cover" }[ev.result];
  const ground = sc.terrain[ev.to];
  // Whose unit the roll is for: a Blast hits everything on its hex, the attacker's own units too.
  const targetSide = ev.targetSide ?? other(ev.side);
  const armour = armorOf(ev.target, targetSide);
  const cover = ground ? coverOf(sc, ev.to, ev.from) : 0;
  const hillToHill = isHill(ground) && isHill(sc.terrain[ev.from]);
  // A Blast: no distance in the defence.
  const dist = ev.blast ? 0 : distance(sc, ev.from, ev.to);
  // The parts as the engine added them up; should a battle from an older version differ, only the total is shown.
  const parts = !!ground && armour + cover + dist === ev.need;
  const act = ev.blast ? "blast" : ev.suppress ? "suppress" : isGiant(ev.target) ? "fell" : "shoot";
  const own = targetSide === ev.side;
  return (
    <>
      {!bare && <span className="md-banner-act">
        <ActIcon act={act} size={17} />
        <span>
          <b style={{ color: sideInk(ev.side) }}>{SIDES[ev.side].name} {cardDef(ev.unit, ev.side).name}</b>: {actName(ev.unit, act, ev.side)} at{" "}
          {own && <b className="md-own-hit">its own </b>}
          <b style={{ color: sideInk(targetSide) }}>
            {ev.blast ? `${SIDES[targetSide].name} ` : ""}
            {cardDef(ev.target, targetSide).name}
          </b>
        </span>
      </span>}
      <span className="md-banner-roll">
        {parts ? (
          <DefenceSum mini ranged={!ev.blast} armour={armour} cover={cover} dist={dist} terrain={hillToHill ? "hill to hill" : TERRAIN[ground!].name.toLowerCase()} />
        ) : (
          <span className="md-needbox" title={`${ev.need} or more needed, or a 0`}>
            {ev.need}+
          </span>
        )}
        <span className="md-dice" aria-label={rolling ? "Rolling" : `Rolled ${ev.rolls.join(", ")}`}>
          {(rolling ? faces : ev.rolls).map((r, i) => (
            <i key={i} className={rolling ? "md-die md-die-rolling" : isHit(r, ev.need) ? "md-die md-die-hit" : "md-die"}>{r}</i>
          ))}
        </span>
      </span>
      <b className={rolling ? "md-muted" : ev.result === "miss" ? "md-miss" : "md-hit"}>{rolling ? "Rolling…" : label}</b>
    </>
  );
}

export function oldToasts(events: GameState["events"], { sc, viewer, easy, inReplay, ai }: { sc: Scenario; viewer: Side; easy: boolean; inReplay: boolean; ai: boolean }) {
  return events
    .map((ev) => {
      let row: React.ReactNode = null;
      if (ev.kind === "attack") {
        row = <AttackRow ev={ev} sc={sc} again={inReplay} />;
      } else if (ev.kind === "bid") {
        const you = ev.winner === viewer && !inReplay && ai;
        row = (
          <>
            <span className="md-banner-bid">
              <FactionMark side={0} size={15} />
              <b style={{ color: sideInk(0) }}>{ev.types[0] ? cardDef(ev.types[0]!, 0).initiative : 0}</b>
              :
              <b style={{ color: sideInk(1) }}>{ev.types[1] ? cardDef(ev.types[1]!, 1).initiative : 0}</b>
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
            <b style={{ color: sideInk(0) }}>{easy ? `${SIDES[0].name} ` : ""}{ev.held[0]}</b> : <b style={{ color: sideInk(1) }}>{ev.held[1]}{easy ? ` ${SIDES[1].name}` : ""}</b> VP
          </>
        );
      } else if (ev.kind === "move") {
        if (ev.by !== undefined) row = `${SIDES[ev.by].name} drives the routed ${SIDES[ev.side].name} ${cardDef(ev.unit, ev.side).name} back.`;
        else if (ev.side !== viewer || inReplay) row = `${SIDES[ev.side].name} ${cardDef(ev.unit, ev.side).name} moves.`;
      } else if (ev.kind === "capture") {
        row = `${SIDES[ev.side].name} ${cardDef(ev.unit, ev.side).name} raises the banner on an objective worth ${sc.objectives[ev.to]} VP.`;
      } else {
        row = ev.text;
      }
      return row ? <div key={ev.n}>{row}</div> : null;
    })
    .filter(Boolean);
}

function ReinforceDialog({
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
    <Modal title={`${title}: pick up to ${max}`} onClose={onClose} wide>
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
          Add {picks.length} card{picks.length === 1 ? "" : "s"}
        </button>
      </div>
    </Modal>
  );
}

/** What the "in progress" card says about the battle saved on this device. */
interface SavedSummary {
  mode: Mode;
  /** Against the computer: its level. */
  level: Level;
  /** The side the player leads (null: both, pass and play). */
  me: Side | null;
  tutorial: boolean;
  scenarioId: string;
  round: number;
  vp: [number, number];
}

/** A small map of a battlefield as it looks at the start, for its tile in the picker. */
const FieldTile = React.memo(function FieldTile({ id, on, onPick }: { id: string; on: boolean; onPick: (id: string) => void }) {
  const sc = getScenario(id);
  const preview = React.useMemo(() => newGame(id, 1), [id]);
  return (
    <button role="radio" aria-checked={on} className={on ? "md-field-tile md-field-tile-on" : "md-field-tile"} onClick={() => onPick(id)}>
      <span className="md-field-map" aria-hidden="true">
        <MapView state={preview} scenario={sc} targets={[]} targetKind={null} chosenHex={null} focusHex={null} inspectHex={null} onHexTap={() => undefined} still />
      </span>
      <b>{sc.name}</b>
      {sc.status === "beta" && <span className="md-beta">Beta</span>}
    </button>
  );
});

/** All battlefields in a row of small maps, the tested ones first; on a wide screen the chosen one large beside the form. */
const FIELD_ORDER = MAP_GROUPS.flatMap((g) => SCENARIOS.filter((s) => s.status === g.status).map((s) => s.id));

/** A battlefield picker: a row of small maps, the goal of the chosen one, and on a wide screen its map large. */
function BattlefieldPicker({ scenario, setScenario }: { scenario: string; setScenario: (id: string) => void }) {
  const sc = getScenario(scenario);
  const preview = React.useMemo(() => newGame(scenario, 1), [scenario]);
  const id = React.useId();
  const row = React.useRef<HTMLDivElement>(null);
  // The chosen battlefield stays in view in the row (also when the camp opens on one further along).
  React.useEffect(() => {
    const tile = row.current?.querySelector<HTMLElement>(".md-field-tile-on");
    if (tile && row.current) row.current.scrollLeft = tile.offsetLeft - row.current.offsetLeft - 8;
  }, []);
  return (
    <div className="md-field">
      <h3 id={id}>Battlefield</h3>
      <div className="md-fields" role="radiogroup" aria-labelledby={id} ref={row}>
        {FIELD_ORDER.map((f) => (
          <FieldTile key={f} id={f} on={f === scenario} onPick={setScenario} />
        ))}
      </div>
      <div className="md-field-big">
        <div className="md-map-preview" aria-hidden="true">
          <MapView state={preview} scenario={sc} targets={[]} targetKind={null} chosenHex={null} focusHex={null} inspectHex={null} onHexTap={() => undefined} still />
        </div>
        <p className="md-field-note">
          <b>{sc.name}.</b> {sc.blurb}
        </p>
      </div>
      <p className="md-field-note md-field-goal">
        {sc.status === "beta" && (
          <>
            <span className="md-beta">Beta</span> {MAP_GROUPS.find((g) => g.status === "beta")!.note}{" "}
          </>
        )}
        <span className="md-muted">{missionText(sc)}</span>
      </p>
    </div>
  );
}

/** The control rule, folded away: the default suits most battles. */
function ControlOption({ control, children }: { control: ControlRule; children: React.ReactNode }) {
  return (
    <details className="md-more">
      <summary>
        <span>Control rule</span>
        <span className="md-muted">{CONTROL_RULES[control].name}</span>
      </summary>
      {children}
    </details>
  );
}

/** The three tabs of the camp. */
export type CampTab = "battles" | "skirmish" | "online";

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

/**
 * The camp: where every battle starts and every battle leads back to. Three tabs: the battles in progress
 * (offline and online), a new skirmish, and online play. The homepage is only the introduction.
 */
function Setup({
  onStart,
  onTutorial,
  tutorialDone,
  onRules,
  onGiantRules,
  onSettings,
  onInstall,
  onNews,
  onAbout,
  onExit,
  current,
  onResume,
  online,
  onOpenOnline,
  onForgetOnline,
  onOpenLink,
  onTake,
  busy,
  error,
  name,
  setName,
  now,
  initialTab,
}: {
  onStart: (choice: StartChoice) => void;
  /** Start the tutorial from the first step. */
  onTutorial: () => void;
  /** The player went through the whole tutorial on this device. */
  tutorialDone: boolean;
  onRules: () => void;
  /** The rulebook, opened at its chapter on the giants. */
  onGiantRules: () => void;
  onSettings: () => void;
  /** How to put the game on the Home Screen. */
  onInstall: () => void;
  /** The latest releases, to read again. */
  onNews: () => void;
  /** Where the game comes from, and whose it is not. */
  onAbout: () => void;
  /** To the homepage. */
  onExit: () => void;
  /** The unfinished skirmish (or tutorial) saved on this device, if any. */
  current: SavedSummary | null;
  onResume: () => void;
  online: OnlineEntry[];
  onOpenOnline: (e: OnlineEntry) => void;
  onForgetOnline: (e: OnlineEntry) => void;
  /** Paste an invite, seat or backup link. */
  onOpenLink: () => void;
  /** Take a battle from the waiting room. */
  onTake: (g: OpenBattle) => void;
  busy: boolean;
  error: string | null;
  name: string;
  setName: (n: string) => void;
  now: number;
  /** The tab the camp opens on; by default the battles in progress if there are any, else a new skirmish. */
  initialTab: CampTab | null;
}) {
  const [scenario, setScenario] = React.useState(() => (SCENARIOS.find((s) => s.status === "tested") ?? SCENARIOS[0]).id);
  const [opponent, setOpponent] = React.useState<"ai" | "hotseat">("ai");
  const [level, setLevel] = React.useState<Level>(storedLevel);
  const [army, setArmy] = React.useState<Side | "random">(storedArmy);
  /** Online: a friend gets a link, or anyone takes the battle from the waiting room. */
  const [open, setOpen] = React.useState(false);
  const [clock, setClock] = React.useState<Clock>("realtime");
  const [side, setSide] = React.useState<Side | "random">("random");
  const [control, setControl] = React.useState<ControlRule>(storedControl);
  const [reinforcements, setReinforcements] = React.useState(storedReinforcements);
  const [feedback, setFeedback] = React.useState(false);
  const [menu, setMenu] = React.useState(false);
  const waiting = online.filter((g) => g.myMove && !g.gone).length;
  // An unfinished tutorial has its own place at the top; the list holds the other battles.
  const tutorialOn = !!current?.tutorial;
  const skirmish = current && !current.tutorial ? current : null;
  const inProgress = !!skirmish || online.length > 0;
  const currentSc = skirmish ? getScenario(skirmish.scenarioId) : null;
  const [tab, setTab] = React.useState<CampTab>(() => {
    const t = initialTab ?? (inProgress ? "battles" : "skirmish");
    return t === "online" && !onlineAvailable ? "skirmish" : t;
  });
  const tabs: { id: CampTab; name: string; disabled?: boolean }[] = [
    { id: "battles", name: "Battles" },
    { id: "skirmish", name: "Skirmish" },
    { id: "online", name: "Online", disabled: !onlineAvailable },
  ];
  return (
    <div className="md-setup md-camp">
      <div className="md-setup-card">
        <div className="md-setup-tools">
          <button className="md-icon md-top-btn" onClick={onRules} aria-label="Rulebook" title="Rulebook">
            <BookIcon size={20} />
          </button>
          <button className="md-icon md-top-btn" onClick={onSettings} aria-label="Settings" title="Settings: view, music and sound">
            <GearIcon size={20} />
          </button>
          <button className="md-icon md-top-btn" onClick={() => setMenu((m) => !m)} aria-label="Menu" aria-expanded={menu} title="Menu">
            <Sign of="menu" size={20} />
          </button>
        </div>
        <h1>
          <MordauntedLogo size={44} /> Camp
        </h1>

        {(tutorialOn || (!tutorialDone && !inProgress)) && (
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

        {!tutorialOn && (tutorialDone || inProgress) && <InstallHint onShow={onInstall} />}
        <div className="md-tabs md-camp-tabs" role="tablist" aria-label="Camp">
          {tabs.map((t) => (
            <button
              key={t.id}
              role="tab"
              id={`md-camp-${t.id}`}
              aria-selected={tab === t.id}
              aria-controls="md-camp-panel"
              className={tab === t.id ? "md-tab md-tab-on" : "md-tab"}
              onClick={() => setTab(t.id)}
              disabled={t.disabled}
              title={t.disabled ? "Online play needs the Mordaunted server, which is not set up for this site." : undefined}
            >
              <b>
                {t.name}
                {t.id === "battles" && waiting > 0 && (
                  <span className="md-badge" aria-label={`${waiting} waiting for your move`}>
                    {waiting}
                  </span>
                )}
              </b>
            </button>
          ))}
        </div>

        <div className="md-tab-panel" role="tabpanel" id="md-camp-panel" aria-labelledby={`md-camp-${tab}`}>
          {tab === "battles" && (
            <>
              {skirmish && currentSc && (
                <ul className="md-online-list">
                  <li>
                    <button className="md-choice md-choice-on" onClick={onResume}>
                      <b>{skirmish.mode === "hotseat" ? "Skirmish · pass and play" : `Skirmish vs computer · ${LEVEL_INFO[skirmish.level].name}`}</b>
                      <span>
                        {currentSc.name} · {skirmish.me !== null && `you lead the ${SIDES[skirmish.me].name} · `}round {skirmish.round} ·{" "}
                        <span className="md-vp" style={{ color: sideInk(0) }}>{SIDES[0].name} {skirmish.vp[0]}</span> : <span className="md-vp" style={{ color: sideInk(1) }}>{skirmish.vp[1]} {SIDES[1].name}</span>
                      </span>
                      <span className="md-list-move">Continue</span>
                    </button>
                  </li>
                </ul>
              )}
              <OnlineList games={online} now={now} title="" onOpen={onOpenOnline} onForget={onForgetOnline} />
              {!inProgress && <p className="md-muted md-camp-empty">No battles in progress. Start one under Skirmish or Online.</p>}
              <div className="md-camp-acts">
                {!inProgress && (
                  <button className="md-btn md-primary" onClick={() => setTab("skirmish")}>
                    New skirmish
                  </button>
                )}
                {onlineAvailable && (
                  <>
                    <button className="md-btn" onClick={() => setTab("online")}>
                      New online battle
                    </button>
                    <button className="md-btn" onClick={onOpenLink}>
                      Open a link
                    </button>
                  </>
                )}
              </div>
            </>
          )}
          {tab === "skirmish" && (
            <div className="md-camp-form">
              <div className="md-camp-opts">
                <h3>Opponent</h3>
                <div className="md-seg" role="group" aria-label="Opponent">
                  <button aria-pressed={opponent === "ai"} className={opponent === "ai" ? "md-seg-on" : undefined} onClick={() => setOpponent("ai")}>
                    Computer
                  </button>
                  <button aria-pressed={opponent === "hotseat"} className={opponent === "hotseat" ? "md-seg-on" : undefined} onClick={() => setOpponent("hotseat")}>
                    Pass and play
                  </button>
                </div>
                {opponent === "ai" && (
                  <>
                    <h3>Your army</h3>
                    <ArmyPicker side={army} setSide={setArmy} />
                    <h3>Difficulty</h3>
                    <div className="md-seg" role="group" aria-label="Difficulty">
                      {LEVEL_ORDER.map((l) => (
                        <button key={l} aria-pressed={level === l} className={level === l ? "md-seg-on" : undefined} onClick={() => setLevel(l)}>
                          {LEVEL_INFO[l].name}
                        </button>
                      ))}
                    </div>
                    <p className="md-muted md-note">{LEVEL_INFO[level].note}</p>
                  </>
                )}
                <BattlefieldPicker scenario={scenario} setScenario={setScenario} />
                <ReinforcementsPicker value={reinforcements} set={setReinforcements} always={!!getScenario(scenario).giants} onRules={onGiantRules} />
                <ControlOption control={control}>
                  <h3>Control rule</h3>
                  <ControlRulePicker value={control} set={setControl} note="You can change it during the battle, in Settings." />
                </ControlOption>
                <button className="md-btn md-primary md-block" onClick={() => onStart({ scenario, mode: opponent, clock, side: army, level, control, reinforcements })}>
                  Start skirmish
                </button>
                {current && <p className="md-muted md-note">This replaces your {current.tutorial ? "tutorial" : "skirmish"} in progress.</p>}
                {error && <p className="md-error">{error}</p>}
              </div>
            </div>
          )}
          {tab === "online" && (
            <div className="md-camp-form">
              <div className="md-camp-opts">
                <WaitingRoom own={online} busy={busy} onTake={onTake} />
                <button className="md-btn md-block" onClick={onOpenLink}>
                  Have a link? Open it
                </button>
                <h3>New online battle</h3>
                <div className="md-seg" role="group" aria-label="Your opponent">
                  <button aria-pressed={!open} className={open ? undefined : "md-seg-on"} onClick={() => setOpen(false)}>
                    A friend
                  </button>
                  <button aria-pressed={open} className={open ? "md-seg-on" : undefined} onClick={() => setOpen(true)}>
                    Anyone
                  </button>
                </div>
                <p className="md-muted md-note">
                  {open
                    ? "Your battle goes on the board of the waiting room, with your name. The first player to take it is your opponent."
                    : "You get a link to send to your opponent. Only whoever has the link can join."}
                </p>
                <OnlineOptions clock={clock} setClock={setClock} side={side} setSide={setSide} name={name} setName={setName} />
                <BattlefieldPicker scenario={scenario} setScenario={setScenario} />
                <ReinforcementsPicker value={reinforcements} set={setReinforcements} always={!!getScenario(scenario).giants} onRules={onGiantRules} />
                <ControlOption control={control}>
                  <h3>Control rule</h3>
                  <ControlRulePicker value={control} set={setControl} note="It holds for the whole battle: your opponent sees it before joining." />
                </ControlOption>
                {error && <p className="md-error">{error}</p>}
                <button className="md-btn md-primary md-block" disabled={busy} onClick={() => onStart({ scenario, mode: "online", clock, side, level, control, reinforcements, open })}>
                  {busy ? "Creating…" : open ? "To the waiting room" : "Create invite"}
                </button>
              </div>
            </div>
          )}
        </div>

      </div>
      {menu && (
        <Modal title="Menu" onClose={() => setMenu(false)}>
          <div className="md-menu" onClick={() => setMenu(false)}>
            {!tutorialOn && (tutorialDone || inProgress) && <button onClick={onTutorial}>{tutorialDone ? "Play the tutorial again" : "Play the tutorial"}</button>}
            <button onClick={() => setFeedback(true)}>Feedback or a bug</button>
            {!isStandalone() && <button onClick={onInstall}>Add to Home Screen</button>}
            <button onClick={onNews}>What's new</button>
            <button onClick={onAbout}>About Mordaunted</button>
            <button onClick={onExit}>Homepage</button>
          </div>
        </Modal>
      )}
      {feedback && (
        <Modal title="Send feedback" onClose={() => setFeedback(false)}>
          <FeedbackForm details={{ Screen: "Camp", ...deviceDetails() }} onClose={() => setFeedback(false)} />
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
  // Light or dark, as chosen in Settings: puts the theme on the page.
  useThemeChoice();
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
  /** Lead (Drive) is chosen: first the unit to move, then its hex (then `pending` is that unit's option). */
  const [leadOn, setLeadOn] = React.useState(false);
  const [chosenHex, setChosenHex] = React.useState<number | null>(null);
  /** The scouts' Dash of 2: the hex they pass through on the way to the chosen one. */
  const [chosenVia, setChosenVia] = React.useState<number | null>(null);
  const [reinforce, setReinforce] = React.useState<Option | null>(null);
  const [inspect, setInspect] = React.useState<number | null>(null);
  const [drawer, setDrawer] = React.useState(false);
  const [menu, setMenu] = React.useState(false);
  // What's new since this device last opened the game: shown once, on the start screen.
  const [news, setNews] = React.useState<Release[]>(() => newsOnOpening(OPENED_FOR_TUTORIAL || open.askTutorial));
  const [dialog, setDialog] = React.useState<
    null | "rules" | "giants" | "settings" | "guide" | "tutorial" | "steps" | "leave" | "news" | "about" | "install" | "new" | "init" | "resign" | "links" | "feedback" | "open" | { pinned: Side } | { score: Side }
  >(open.askTutorial ? "tutorial" : news.length ? "news" : null);
  const openNews = () => {
    setNews(latestReleases());
    setDialog("news");
  };
  React.useEffect(() => {
    if (dialog === "news") markNewsSeen();
  }, [dialog]);
  // The tutorial or continue link (or shared text without an invite) has done its work: a reload shows the game as it is.
  React.useEffect(() => {
    if (OPENED_FOR_TUTORIAL || OPENED_TO_CONTINUE || OPENED_ON_TAB || SHARED_NO_LINK) clearUrl();
  }, []);
  const [view, setView] = React.useState<View>(loadView);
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
  /** On a wide screen: which tab the column beside the map shows. */
  const wide = useMedia(WIDE);
  const handBox = React.useRef<HTMLDivElement>(null);
  useHandGlide(handBox);
  useCardSwipe(handBox);
  const [chatOpen, setChatOpen] = React.useState(false);
  /** The discard pile laid open over the map. */
  const [pileOpen, setPileOpen] = React.useState(false);
  const piles = usePileStyle();
  /** The opponent's newest line, shown briefly over the map while the chat is closed. */
  const [chatToast, setChatToast] = React.useState<ChatMessage | null>(null);
  /** Online: every earlier position of the open battle, fetched for analysis. */
  const [netHistory, setNetHistory] = React.useState<{ id: string; version: number; steps: GameState[]; moves?: number } | null>(null);
  const [analyseBusy, setAnalyseBusy] = React.useState(false);
  /** Index into the replay steps, or null when playing live. */
  const [replay, setReplay] = React.useState<number | null>(null);
  /** Counts the taps on Analyse while there is nothing to look back on yet: the note about it shows, 0 when it is away. */
  const [noHistory, setNoHistory] = React.useState(0);
  const look = useLook();
  const barLook = useStatusLook();
  const lastStatus = React.useRef<Status | null>(null);
  React.useEffect(() => {
    if (!noHistory) return;
    const t = window.setTimeout(() => setNoHistory(0), 5000);
    return () => window.clearTimeout(t);
  }, [noHistory]);

  // ---- online play: the open battle, its live link and this device's list of battles
  const [net, setNet] = React.useState<{ entry: OnlineEntry; view: MatchView } | null>(null);
  // On a short screen the tutorial's coach leaves little room for the map and the panels: the tutorial then runs in
  // the advanced view, with less text, whatever the setting (which comes back when the tutorial ends).
  const short = useShortScreen();
  const viewHeld = view === "beginner" && short && !net && !!saved?.tutorial;
  const easy = view === "beginner" && !viewHeld;
  const [link, setLink] = React.useState<LinkStatus>("connecting");
  /** Online: the opponent has this battle on screen (null: not known). */
  const [foeOnline, setFoeOnline] = React.useState<boolean | null>(null);
  const [onlineList, setOnlineList] = React.useState<OnlineEntry[]>(() => sortGames(listGames()));
  const [name, setNameState] = React.useState(playerName);
  const setName = (n: string) => {
    setNameState(n);
    setPlayerName(n);
  };
  /** The tab the camp opens on next ("New online battle" opens it on Online, Back to camp on Battles). */
  const [startTab, setStartTab] = React.useState<CampTab | null>(SHARED_NO_LINK ? "online" : OPENED_ON_TAB);
  const [netBusy, setNetBusy] = React.useState(false);
  const [netError, setNetError] = React.useState<string | null>(SHARED_NO_LINK ? "What you shared holds no Mordaunted invite link. Copy the link from the message and paste it under Open a link." : null);
  // The link the page was opened with: an invite, or this player's own seat from another device.
  const [openedLink] = React.useState(linkFromUrl);
  const [invite, setInvite] = React.useState(() => (openedLink?.kind === "join" ? { id: openedLink.id, invite: openedLink.invite } : null) as { id: string; invite: string; /** Taken from the waiting room. */ board?: boolean } | null);
  const [invitePreview, setInvitePreview] = React.useState<Awaited<ReturnType<typeof api.preview>> | null>(null);
  const [seat, setSeat] = React.useState(() => (openedLink?.kind === "seat" ? openedLink : null));
  const [seatView, setSeatView] = React.useState<MatchView | null>(null);
  // A backup link: every battle of another device (or of this one before a reinstall).
  const [backup, setBackup] = React.useState(() => (openedLink?.kind === "backup" ? openedLink.seats : null));
  const [now, setNow] = React.useState(Date.now);
  /** What the opponent did while this player was away is played, step by step, up to where the battle is now. */
  const [catching, setCatching] = React.useState(false);
  /** The battle was off the screen: what came in meanwhile does not count as seen yet. */
  const away = React.useRef(false);
  const errText = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong.");

  /** Take a newer view of the open battle (views can arrive by request and by WebSocket). */
  const takeView = React.useCallback((view: MatchView) => {
    setNet((prev) => (prev && prev.entry.id === view.id && view.version >= prev.view.version ? { ...prev, view } : prev));
    noteView(view);
    setOnlineList(sortGames(listGames()));
  }, []);

  /**
   * The opponent's orders this device has not shown yet: fetch them and play them, from the first one on. False
   * when there is nothing to show (or the server cannot tell): the battle then opens as it is now.
   */
  const playMissed = React.useCallback(async (entry: OnlineEntry, view: MatchView): Promise<boolean> => {
    const seen = listGames().find((e) => e.id === entry.id)?.seen;
    if (seen === undefined || view.moves === undefined || view.moves <= seen) return false;
    const h = await api.history(entry).catch(() => null);
    if (!h?.at || !h.by) return false;
    const first = h.steps.findIndex((_, i) => h.at![i] > seen && h.by![i] !== view.side);
    if (first < 0) return false;
    setNetHistory({ id: entry.id, version: h.version, steps: h.steps, moves: h.at.at(-1)! });
    setReplay(first);
    setCatching(true);
    return true;
  }, []);

  const openOnline = React.useCallback(
    async (entry: OnlineEntry) => {
      setNetBusy(true);
      setNetError(null);
      try {
        const view = await api.get(entry);
        const missed = await playMissed(entry, view);
        noteView(view);
        setOnlineList(sortGames(listGames()));
        setNet({ entry, view });
        setOverSeen(false);
        setSel(null);
        setPending(null);
        setLeadOn(false);
        setChosenHex(null);
        setChosenVia(null);
        setChosenTarget(null);
        setReinforce(null);
        if (!missed) {
          setReplay(null);
          setCatching(false);
        }
        setInSetup(false);
      } catch (e) {
        setNetError(errText(e));
      } finally {
        setNetBusy(false);
      }
    },
    [playMissed],
  );

  const leaveOnline = () => {
    setNet(null);
    setReplay(null);
    setCatching(false);
    setNetError(null);
    setInSetup(true);
    setOnlineList(sortGames(listGames()));
  };

  /** The one way out of a battle: back to the camp, on the tab given (the battles in progress unless said otherwise). */
  const backToCamp = (tab: CampTab = "battles") => {
    setStartTab(tab);
    setMenu(false);
    setDrawer(false);
    if (net) leaveOnline();
    else setInSetup(true);
  };

  // The service worker shows notifications; register it early so a tap on one can find the app.
  // The badge on the app icon starts from the battles as stored (each refresh of them updates it).
  React.useEffect(() => {
    if (!onlineAvailable) return;
    registerWorker()?.catch(() => undefined);
    void syncBadge();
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
        return;
      }
      // Another seat in a battle this device knows: the same side under a newer token, or the opponent's.
      api.get(seat).then(
        (view) => {
          if (view.side !== known.side) return setNetError("You already lead the other side of this battle on this device.");
          const entry = { ...known, token: seat.token, gone: false };
          saveGame(entry);
          clearUrl();
          setSeat(null);
          void openOnline(entry);
        },
        (e) => setNetError(errText(e)),
      );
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
    return connect(net.entry, takeView, setLink, setFoeOnline);
    // Reconnect only when another battle is opened.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [netKey, takeView]);

  // What is on screen counts as seen. Back on screen after a while: first what the opponent did meanwhile.
  const moves = net?.view.moves;
  React.useEffect(() => {
    if (net && moves !== undefined && !catching && !away.current && document.visibilityState === "visible") markSeen(net.entry.id, moves);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [netKey, moves, catching]);
  const looking = React.useRef(false);
  looking.current = replay !== null;
  React.useEffect(() => {
    if (!net) return;
    const entry = net.entry;
    let live = true;
    away.current = document.visibilityState !== "visible";
    const on = async () => {
      if (document.visibilityState !== "visible") {
        away.current = true;
        return;
      }
      try {
        const view = await api.get(entry);
        if (!live) return;
        takeView(view);
        // Not while the player looks back in Analyse.
        const missed = !looking.current && (await playMissed(entry, view));
        if (live && !missed && view.moves !== undefined) markSeen(entry.id, view.moves);
      } catch {
        /* no connection yet: the live link brings the battle up to date */
      } finally {
        if (live) away.current = false;
      }
    };
    document.addEventListener("visibilitychange", on);
    return () => {
      live = false;
      document.removeEventListener("visibilitychange", on);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [netKey, takeView, playMissed]);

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
      const res = await api.create(choice.scenario, choice.clock, choice.side, name, choice.control, choice.reinforcements, choice.open);
      storeControl(choice.control);
      storeReinforcements(choice.reinforcements);
      const entry: OnlineEntry = { id: res.id, token: res.token, side: res.side, scenarioId: choice.scenario, clock: choice.clock, invite: res.invite, createdAt: Date.now(), status: "waiting", ...(choice.open ? { open: true } : {}) };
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

  /** Into a battle just made or joined. */
  const enter = async (entry: OnlineEntry, view: MatchView) => {
    saveGame(entry);
    noteView(view);
    setOnlineList(sortGames(listGames()));
    // Notifications already on for other battles on this device cover this one too.
    const withPush = await reusePush(entry).catch(() => null);
    setNet({ entry: listGames().find((e) => e.id === entry.id) ?? entry, view: withPush ?? view });
    setOverSeen(false);
    setSel(null);
    clearChoice();
    setReplay(null);
    setCatching(false);
    setInSetup(false);
  };

  /** Another battle against the same opponent with the sides swapped: ask for it, or accept when they asked first. */
  const rematch = async () => {
    if (!net) return;
    const { entry, view } = net;
    // Asked before, and the opponent has not answered: back to that battle.
    const asked = view.rematch?.mine && listGames().find((e) => e.rematchOf === entry.id && e.status === "waiting" && !e.gone);
    if (asked) return void openOnline(asked);
    setNetBusy(true);
    setNetError(null);
    try {
      const res = await api.rematch(entry);
      const base = { scenarioId: view.scenarioId, clock: view.clock, createdAt: Date.now(), opponent: view.names[other(view.side)] };
      if (res.join) {
        const joined = await api.join(res.join.id, res.join.invite, name);
        await enter({ ...base, id: res.join.id, token: joined.token, side: joined.side, status: "playing" }, joined.view);
      } else {
        await enter({ ...base, id: res.id, token: res.token, side: res.side, invite: res.invite, status: "waiting", rematchOf: entry.id }, res.view);
      }
    } catch (e) {
      setNetError(errText(e));
      setOverSeen(true);
    } finally {
      setNetBusy(false);
    }
  };

  /** Call off a battle nobody has joined: it leaves the waiting room (or its link stops working) and this list. */
  const withdraw = async (entry: OnlineEntry) => {
    setNetBusy(true);
    setNetError(null);
    try {
      await api.withdraw(entry);
      forgetGame(entry.id);
      if (net) leaveOnline();
      else setOnlineList(sortGames(listGames()));
    } catch (e) {
      if (e instanceof OnlineError && e.status === 404) {
        forgetGame(entry.id);
        setOnlineList(sortGames(listGames()));
      }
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

  /** A link pasted in Settings or under Open a link: leave the battle on screen for it. */
  const openLinkHere = (code: LinkCode) => {
    setDialog(null);
    setMenu(false);
    if (net) leaveOnline();
    openLink(code);
  };

  /** A link pasted on the online tab: an invite to look up, a seat to carry over, or a backup. */
  const openLink = (code: LinkCode) => {
    setNetError(null);
    if (code.kind === "join") {
      setInvitePreview(null);
      setInvite({ id: code.id, invite: code.invite });
    } else if (code.kind === "backup") {
      setBackup(code.seats);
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

  // Statistics (battleStats.ts): an offline battle is reported when it begins, and when it ends while on screen.
  const reported = React.useRef<Seen>(null);
  React.useEffect(() => {
    if (!saved) return;
    const { due, seen } = reportDue(reported.current, saved);
    reported.current = seen;
    if (due) reportBattle(saved);
  }, [saved]);

  const clearChoice = () => {
    setPending(null);
    setLeadOn(false);
    setChosenHex(null);
    setChosenVia(null);
    setChosenTarget(null);
    setReinforce(null);
    setWhy(null);
  };
  // Keys on a keyboard: 1 to 9 pick a card of the hand, Enter carries out the order (or the bid), F Forces,
  // L History (on a wide screen the log beside the map), U takes back the last order, ? the rulebook. They go through the same buttons as a tap, so they follow the same rules.
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t?.closest?.("input, textarea, select, [contenteditable]")) return;
      if (document.querySelector(".md-backdrop")) return;
      const click = (selector: string) => {
        const el = document.querySelector<HTMLButtonElement>(selector);
        if (!el || el.disabled) return false;
        el.click();
        return true;
      };
      let done = false;
      if (/^[1-9]$/.test(e.key)) {
        const cards = [...document.querySelectorAll<HTMLButtonElement>(".md-game .md-hand .md-card[aria-pressed]")];
        const card = cards[Number(e.key) - 1];
        if (card) (card.click(), (done = true));
      } else if (e.key === "Enter") {
        // A focused button answers Enter itself.
        if (t?.closest?.("button")) return;
        done = click('.md-game [data-tut="confirm"]') || click('.md-game [data-tut="bid"]');
      } else if (e.key === "f" || e.key === "F") {
        done = click('.md-game .md-forces-btn') || click('.md-game .md-dock-tabs [role="tab"]:first-child');
      } else if (e.key === "l" || e.key === "L") {
        done = click('.md-game .md-dock-tabs [role="tab"]:nth-child(2)') || click('.md-game .md-log-btn');
      } else if (e.key === "?") {
        done = click('.md-game [data-tut="rulebook"]');
      } else if (e.key === "u" || e.key === "U") {
        done = click(".md-game .md-undo-btn");
      }
      if (done) e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  // Escape, once no dialog (the menu is one too) is open: a panel, the log or chat, the choice on the map, then the chosen card.
  useEscape(() => {
    if (drawer) setDrawer(false);
    else if (pileOpen) setPileOpen(false);
    else if (logOpen) setLogOpen(false);
    else if (chatOpen) setChatOpen(false);
    else if (inspect !== null) setInspect(null);
    else if (pending || leadOn) clearChoice();
    else if (sel !== null) setSel(null);
    else return false;
    return true;
  });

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

  /** Take back the last order. */
  const undoLast = () => {
    setSel(null);
    clearChoice();
    setInspect(null);
    if (!net) return setSaved((prev) => prev && withoutLast(prev));
    const entry = net.entry;
    setNetBusy(true);
    setNetError(null);
    api
      .undo(entry)
      .then(takeView, (e) => {
        setNetError(errText(e));
        api.get(entry).then(takeView, () => undefined);
      })
      .finally(() => setNetBusy(false));
  };

  // An open online battle is shown like a saved one, without its history.
  const session: Saved | null = net ? { mode: "online", start: net.view.game, actions: [], game: net.view.game } : saved;
  const game = session?.game ?? null;
  const mode = session?.mode ?? "ai";
  // How long a finished battle was played on this device (none online, nor for battles saved before times were kept).
  const playMs = !net && saved && game?.phase === "over" ? playingTime(saved) : null;

  // Tutorial: the guide and the outline flash after a tap on something else.
  const [nudge, setNudge] = React.useState(0);
  React.useEffect(() => {
    if (!nudge) return;
    const timer = window.setTimeout(() => setNudge(0), 700);
    return () => window.clearTimeout(timer);
  }, [nudge]);
  const tutorialOnScreen = !!saved && !net && !inSetup && replay === null && inTutorial(saved);
  const tutorialOpen = React.useRef<string | null>(null);
  const tutorialGo = React.useRef<(step: number) => void>(() => {});
  useTutorialLock(tutorialOnScreen, tutorialOpen, () => setNudge((n) => n + 1));

  // The bar of what just happened (by the events it shows) that made way for the tutorial coach: it does not come back.
  const bannerGone = React.useRef<GameState["events"] | null>(null);

  // The player's latest attack: the tutorial goes over its dice once the banner has faded.
  const [myAttack, setMyAttack] = React.useState<Extract<GameEvent, { kind: "attack" }> | null>(null);
  const events = game?.events;
  React.useEffect(() => {
    const ev = events?.find((e) => e.kind === "attack" && e.side === 0);
    if (ev?.kind === "attack") setMyAttack(ev);
  }, [events]);

  // Computer opponent: bids at once (hidden), then plays one order at a time
  // with a pause so the player can follow what happens. The tutorial keeps the
  // opponent its script was written for; any other battle gets the computer
  // that knows the goal, thinking in a worker during the pause and seeing only
  // its own side's view.
  const tutorialBattle = !!saved?.tutorial;
  const aiLevel = levelOf(saved);
  /** Against the computer: the player's side, and the computer's. */
  const mine: Side = saved?.me ?? 0;
  const theirs = other(mine);
  React.useEffect(() => {
    if (!game || mode !== "ai" || inSetup || replay !== null || game.phase === "over") return;
    const bid = game.phase === "bid" && !game.bidReady[theirs];
    if (!bid && !(game.phase === "play" && game.active === theirs)) return;
    if (tutorialBattle) {
      const step = () =>
        setSaved((prev) => {
          if (!prev) return prev;
          const action = aiAction(prev.game, 1);
          return action ? commit(prev, action) : prev;
        });
      if (bid) {
        step();
        return;
      }
      const timer = window.setTimeout(step, TUTORIAL_PACE);
      return () => window.clearTimeout(timer);
    }
    let live = true;
    let timer = 0;
    const asked = Date.now();
    void think(game, theirs, aiLevel).then((action) => {
      if (!live || !action) return;
      const play = () => setSaved((prev) => (prev && prev.game === game ? commit(prev, action) : prev));
      if (bid) play();
      else timer = window.setTimeout(play, Math.max(0, 1500 - (Date.now() - asked)));
    });
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
  }, [game, mode, inSetup, replay, tutorialBattle, aiLevel, theirs]);

  // Analysis: the engine is deterministic, so every earlier position can be
  // rebuilt from the start state and the list of actions. Online the server
  // does that and sends each position as this player saw it.
  const back = useBackView();
  const analysing = replay !== null || (logOpen && wide);
  const replaySteps = React.useMemo(() => {
    if (!analysing || !session) return [];
    if (net) return netHistory?.id === net.entry.id ? netHistory.steps : [];
    const steps: GameState[] = [];
    let s = session.start;
    const rules = !net && Array.isArray(saved?.rules) ? saved.rules : [];
    for (const [i, action] of session.actions.entries()) {
      // A change of control rule during the battle applies from the action it came before.
      for (const r of rules) if (r.at === i) s = withControlRule(s, r.control);
      try {
        s = applyAction(s, action);
      } catch {
        // A battle begun under older rules (other armour or cover) can part ways with them: show what still fits.
        break;
      }
      if (s.events.length) steps.push(s);
    }
    return steps;
  }, [analysing, session, net, netHistory]);
  /** The log in the order it happened, each line with the position it led to. */
  const story = React.useMemo(() => (session && analysing ? retell(replaySteps, session.game, !!net) : []), [session, analysing, replaySteps, net]);

  /** Online the server has the earlier positions: fetch them, again only when the battle has moved on. */
  const loadHistory = async () => {
    if (!net || (netHistory?.id === net.entry.id && netHistory.version === net.view.version)) return true;
    setAnalyseBusy(true);
    try {
      const h = await api.history(net.entry);
      setNetHistory({ id: net.entry.id, version: h.version, steps: h.steps });
      return true;
    } catch (e) {
      setNetError(errText(e));
      return false;
    } finally {
      setAnalyseBusy(false);
    }
  };
  // On a wide screen the log stands open beside the battle, and each line opens its position.
  const logLive = wide && logOpen && !catching && !!net && !(net.view.game.phase === "bid" && net.view.game.round === 1);
  React.useEffect(() => {
    if (logLive) void loadHistory();
  }, [logLive, net?.entry.id, net?.view.version]);

  // Coming back to an online battle: the missed orders follow each other by themselves.
  const stepsLeft = catching && replay !== null ? replaySteps.length - 1 - replay : 0;
  const caughtUp = React.useCallback(() => {
    setReplay(null);
    setCatching(false);
    // The last of them just played: its bar does not come up again over the live battle.
    if (net) bannerGone.current = net.view.game.events;
    // What came in while they played is played too.
    if (!net || netHistory?.id !== net.entry.id || netHistory.moves === undefined) return;
    markSeen(net.entry.id, netHistory.moves);
    if ((net.view.moves ?? 0) > netHistory.moves) void playMissed(net.entry, net.view);
  }, [net, netHistory, playMissed]);
  React.useEffect(() => {
    if (!catching || replay === null || !replaySteps.length) return;
    const attacks = replaySteps[Math.min(replay, replaySteps.length - 1)].events.filter((e) => e.kind === "attack").length;
    const wait = attacks ? ATTACK_END * 1000 + 600 : 1700;
    const t = window.setTimeout(() => (stepsLeft > 0 ? setReplay(replay + 1) : caughtUp()), wait);
    return () => window.clearTimeout(t);
  }, [catching, replay, replaySteps, stepsLeft, caughtUp]);

  // ---- sound and round cues (hooks: before any early return)
  useAudioUnlock();
  const replaying = replay !== null && replaySteps.length > 0;
  const battleOn = !!game && !inSetup && !(invite && !net) && !(net && net.view.status === "waiting");
  // A restart into a new version (NewVersion.tsx) comes back to the battle on screen.
  const onScreen = net?.entry.id;
  React.useEffect(() => {
    resumeAt(onScreen ? { key: "game", value: onScreen } : battleOn ? { key: "continue", value: "1" } : null);
    return () => resumeAt(null);
  }, [onScreen, battleOn]);
  const viewer: Side = !game
    ? 0
    : net
      ? net.view.side
      : mode === "ai" ? mine : game.phase === "bid" ? (game.bidReady[0] ? 1 : 0) : game.phase === "play" ? game.active : handover;
  const liveCues = battleOn && !replaying;
  // The music grows fiercer while the enemy gives orders, and a little with every round.
  const intensity = !game
    ? 0.5
    : Math.min(1, (game.phase === "play" ? (game.active === viewer ? 0.55 : 0.85) : 0.4) + Math.min(0.15, game.round * 0.02));
  useBattleMusic(battleOn && game?.phase !== "over", intensity);
  useEventSounds(game?.events ?? NO_EVENTS, liveCues);
  const cueKey = !session ? "none" : net ? `net:${net.entry.id}:${viewer}` : `local:${startId(session.start)}:${viewer}`;
  // Another battle, another player at this device or the tutorial's next step: the discard pile closes.
  React.useEffect(() => setPileOpen(false), [cueKey, battleOn, handover, saved?.tutorial?.step]);
  // Until the first bids are revealed nothing has happened that Analyse could show.
  const nothingYet = !!game && game.phase === "bid" && game.round === 1;
  React.useEffect(() => setNoHistory(0), [cueKey, battleOn, nothingYet]);
  const justStarted = net ? net.view.version === 0 : !!session && session.actions.length === 0;
  // The way up of the map: the viewer's own side at the bottom, unless they turned it round in this battle.
  const [turnedIn, setTurnedIn] = React.useState<string | null>(null);
  const turnKey = React.useRef(cueKey);
  turnKey.current = cueKey;
  const turnMap = React.useCallback(() => setTurnedIn((key) => (key === turnKey.current ? null : turnKey.current)), []);
  const cues = useRoundCues(battleOn ? game : null, viewer, cueKey, justStarted, liveCues);
  useEndSound(game?.phase === "over", !game || game.winner === null ? null : mode === "hotseat" ? true : game.winner === viewer, liveCues);

  // Tutorial: move on once the player did what the step asks, or the game got there.
  React.useEffect(() => {
    const tut = saved?.tutorial;
    if (!saved || !tut || inSetup || net) return;
    const step = TUTORIAL[tut.step];
    if (!step || !(step.expect || step.when)) return;
    const fresh = saved.actions.slice(tut.mark);
    const did = !!step.expect && fresh.some((a) => a.t !== "drive" && step.expect!(a, cardTypeOf(saved.game, a.side, a.cardId)));
    const next = () => setSaved((prev) => (prev?.tutorial ? { ...prev, tutorial: { ...prev.tutorial, step: prev.tutorial.step + 1, mark: prev.actions.length } } : prev));
    if (did) next();
    else if (step.when?.(saved.game)) {
      // The enemy is done: a moment to see its last order (the dice of an attack) before the coach goes on;
      // at a new round, until the round has played out and the new cards are in the hand.
      const timer = window.setTimeout(next, Math.max(TUTORIAL_LINGER, (cues.dealDelay + DEALT) * 1000));
      return () => window.clearTimeout(timer);
    }
  }, [saved, inSetup, net, cues.dealDelay]);

  // The attack that ends a battle plays out before the outcome covers the map.
  const settling = useSettling(game);

  // The control rule of the battle on screen. Offline it can change at any time; online the host chose it for the
  // whole battle, and the tutorial follows the Normandy rule it was written for.
  const liveRule = game && !inSetup ? controlRule(game) : null;
  const ruleFixed = !!net || tutorialBattle || game?.phase === "over";
  const changeRule = (rule: ControlRule) =>
    setSaved((prev) =>
      prev && !prev.tutorial && prev.game.phase !== "over" && controlRule(prev.game) !== rule
        ? { ...prev, game: withControlRule(prev.game, rule), rules: [...(prev.rules ?? []), { at: prev.actions.length, control: rule }] }
        : prev,
    );
  const rulesSetting = liveRule && (
    <section>
      <h3>Control rule</h3>
      <ControlRulePicker
        value={liveRule}
        set={ruleFixed ? undefined : changeRule}
        note={
          net
            ? "Chosen when the battle was created: it holds for both players to the end."
            : tutorialBattle
              ? "The tutorial is played by the Normandy rule."
              : game?.phase === "over"
                ? "The battle is over."
                : "A change holds from the next order on, for both sides, and shows in the log."
        }
      />
    </section>
  );

  /** The rulebook and the settings, on the start screen as in a battle. */
  const sharedDialogs = (
    <>
      {(dialog === "rules" || dialog === "giants") && (
        <Modal title="Rulebook" onClose={() => setDialog(null)} wide>
          <Rules chapter={dialog === "giants" ? "rb-giants" : undefined} control={liveRule ?? undefined} battle={game && !inSetup ? { sc: getScenario(game.scenarioId), round: game.round, reinforcements: !!game.reinforcements } : undefined} />
        </Modal>
      )}
      {dialog === "settings" && (
        <Modal title="Settings" onClose={() => setDialog(null)}>
          <SettingsPanel
            view={view}
            setView={setView}
            held={viewHeld}
            rules={rulesSetting || undefined}
            onGuide={() => setDialog("guide")}
            onInstall={() => setDialog("install")}
            online={onlineAvailable ? <OnlineSettings name={name} setName={setName} onLink={openLinkHere} /> : undefined}
          />
        </Modal>
      )}
      {dialog === "open" && (
        <Modal title="Open a link" onClose={() => setDialog(null)}>
          <p className="md-muted">An invite, your seat from another device, a link your opponent made to let you back in, or a backup of your battles.</p>
          <JoinBox title={null} onLink={openLinkHere} />
          <p className="md-muted md-note">
            Lost a battle and its link? Ask your opponent to open <i>Menu, Links for this battle</i> and send you the link to your seat. Without a link a battle cannot be found: there are no accounts.
          </p>
        </Modal>
      )}
      {dialog === "guide" && (
        <Modal title="The buttons" onClose={() => setDialog(null)} wide>
          <ButtonGuide />
        </Modal>
      )}
      {dialog === "news" && (
        <Modal title="What's new" onClose={() => setDialog(null)}>
          {news.map((r) => (
            <section key={r.id} className="md-news">
              <h3>
                {r.title} <small>{r.date}</small>
              </h3>
              <ul>
                {r.items.map((item, i) => (
                  <li key={i}>
                    <span className={`md-news-tag md-news-${item.tag}`}>{NEWS_TAG_NAME[item.tag]}</span>
                    <span>{item.text}</span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
          <div className="md-row">
            <button className="md-btn" onClick={() => setDialog("rules")}>
              Open the rulebook
            </button>
            <button className="md-btn md-primary" onClick={() => setDialog(null)}>
              Got it
            </button>
          </div>
        </Modal>
      )}
      {dialog === "about" && (
        <Modal title="About Mordaunted" onClose={() => setDialog(null)}>
          <About />
          <div className="md-row">
            <button className="md-btn md-primary" onClick={() => setDialog(null)}>
              Close
            </button>
          </div>
        </Modal>
      )}
      {dialog === "install" && (
        <Modal title="Add to Home Screen" onClose={() => setDialog(null)} wide>
          <AddToHome />
        </Modal>
      )}
      {dialog === "steps" && saved?.tutorial && (
        <Modal title="Go to a step" onClose={() => setDialog(null)}>
          <p className="md-muted">The battle goes back to how it stood then. You can always return to where you were.</p>
          <StepList index={saved.tutorial.step} far={furthest(saved.tutorial, saved.actions)} onGo={(i) => tutorialGo.current(i)} />
        </Modal>
      )}
      {dialog === "leave" && (
        <Modal title="Leave the tutorial?" onClose={() => setDialog(null)}>
          <p>Take a break and your place is kept. Or play this battle on by yourself, without the guide.</p>
          <div className="md-row md-tutor-leave">
            <button className="md-btn" onClick={() => (setDialog(null), backToCamp())}>
              Break: back to camp
            </button>
            <button
              className="md-btn"
              onClick={() => {
                setDialog(null);
                setSaved((prev) => (prev?.tutorial ? { ...prev, tutorial: { ...prev.tutorial, step: TUTORIAL.length } } : prev));
              }}
            >
              Play on without it
            </button>
            <button className="md-btn md-primary" onClick={() => setDialog(null)}>
              Go on
            </button>
          </div>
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

  if (backup && !net) {
    return (
      <div className="md-root">
        <BackupScreen
          seats={backup}
          onDone={() => {
            clearUrl();
            setBackup(null);
            setOnlineList(sortGames(listGames()));
            setStartTab("online");
            setInSetup(true);
          }}
          onCancel={() => {
            clearUrl();
            setBackup(null);
          }}
        />
      </div>
    );
  }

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
          link={invite.board ? null : inviteUrl(invite.id, invite.invite)}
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
        <Lobby entry={net.entry} view={net.view} onView={takeView} onLeave={leaveOnline} onWithdraw={() => void withdraw(net.entry)} busy={netBusy} error={netError} />
      </div>
    );
  }

  if (!game || !session || inSetup) {
    return (
      <div className="md-root">
        <Setup
          online={onlineList}
          onOpenOnline={(entry) => void openOnline(entry)}
          onTake={(g) => {
            setStartTab("online");
            setInvitePreview(null);
            setInvite({ id: g.id, invite: g.invite, board: true });
          }}
          onForgetOnline={(entry) => {
            // A battle in the waiting room leaves it too: nobody should join a battle its host has dropped.
            if (entry.status === "waiting" && entry.open) return void withdraw(entry);
            forgetGame(entry.id);
            setOnlineList(sortGames(listGames()));
          }}
          onOpenLink={() => setDialog("open")}
          busy={netBusy}
          error={netError}
          name={name}
          setName={setName}
          now={now}
          initialTab={startTab}
          current={
            saved && saved.game.phase !== "over"
              ? {
                  mode: saved.mode,
                  level: levelOf(saved),
                  me: saved.mode === "ai" ? (saved.me ?? 0) : null,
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
          onGiantRules={() => setDialog("giants")}
          onSettings={() => setDialog("settings")}
          onInstall={() => setDialog("install")}
          onNews={openNews}
          onAbout={() => setDialog("about")}
          tutorialDone={tutorialDone}
          onTutorial={offerTutorial}
          onStart={({ scenario, mode: m, clock, side, level, control, reinforcements, open }) => {
            if (m === "online") {
              void createOnline({ scenario, mode: m, clock, side, level, control, reinforcements, open });
              return;
            }
            setNet(null);
            storeControl(control);
            storeReinforcements(reinforcements);
            const start = newGame(scenario, (Math.random() * 2 ** 31) | 0, { control, reinforcements });
            if (m === "ai") {
              try {
                localStorage.setItem(LEVEL_KEY, level);
                localStorage.setItem(ARMY_KEY, String(side));
              } catch {
                /* not remembered: the next battle offers the default again */
              }
            }
            setSaved({ mode: m, start, actions: [], game: start, startedAt: Date.now(), times: [], ...(m === "ai" ? { ai: level, me: side === "random" ? (Math.random() < 0.5 ? 0 : 1) : side } : {}) });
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
  // While a new round waits for the last one to play out, what ended it stays on screen.
  const held = !inReplay && cues.ending && !live.events.length ? cues.ending : null;
  const shown = inReplay ? replaySteps[replayIndex] : held ? { ...live, events: held } : live;
  /** The cards on the table: those of the battle now, or in Analyse those of the position on screen. */
  const table = inReplay ? replaySteps[replayIndex] : game;
  const tableWhen = inReplay ? `As it was at step ${replayIndex + 1} of ${replaySteps.length}, round ${shown.round}` : undefined;
  const myTable = table.players[viewer];
  const sc = getScenario(game.scenarioId);
  /** Other online battles waiting for my move. */
  const othersWaiting = onlineList.filter((e) => e.myMove && !e.gone && e.id !== net?.entry.id).length;
  /** Other online battles to switch to (the one on screen does not count). */
  const hasOthers = onlineList.some((e) => e.id !== net?.entry.id);
  const netStored = net ? onlineList.find((e) => e.id === net.entry.id) : undefined;
  const chatUnread = !!net && !chatOpen && !!netStored && unreadChat(netStored);
  const mapTurned = startsAbove(getScenario(game.scenarioId), viewer) !== (turnedIn === cueKey);
  const needHandover = mode === "hotseat" && game.phase !== "over" && handover !== viewer;
  const me = game.players[viewer];
  const foe = other(viewer);
  const myTurn = (game.phase === "bid" ? !game.bidReady[viewer] : game.phase === "play" && game.active === viewer) && !(net && netBusy);
  /** The last order can be taken back: it showed nothing new, and the turn is still this player's. */
  const canUndo = !inReplay && myTurn && !needHandover && game.phase === "play" && (net ? !!net.view.undo : !saved?.tutorial && (saved?.undo ?? 0) > 0);
  /** Online, after the battle: a rematch can be asked for, or accepted. */
  const canRematch = !!net && !inReplay && net.view.status === "over" && net.view.rematch !== undefined && !net.view.rematch?.taken;
  const rematchAsked = canRematch && !!net!.view.rematch && !net!.view.rematch.mine;
  const rematchText = rematchAsked ? "Accept the rematch" : canRematch && net!.view.rematch ? "To the rematch" : "Rematch";
  /** The bid on screen: both sides choose a card at the same time. */
  const bidding = game.phase === "bid" && !inReplay;
  /** The opponent: their name online, else their army. */
  const foeName = net?.view.names?.[foe] ?? SIDES[foe].name;
  const foeCall = net?.view.names?.[foe] ?? `the ${SIDES[foe].name}`;
  const hand = me.hand;
  const togglePile = () => {
    setSel(null);
    clearChoice();
    setInspect(null);
    setLogOpen(false);
    setChatOpen(false);
    setPileOpen((o) => !o);
  };
  const deckPile = <DeckPile count={myTable.deck.length} side={viewer} whole={piles === "map"} />;
  const discardPile = <DiscardPile cards={myTable.discard} side={viewer} open={pileOpen} whole={piles === "map"} onOpen={togglePile} />;
  const selCard = hand.find((c) => c.id === sel) ?? null;
  const selDef = selCard ? cardDef(selCard.type, viewer) : null;
  const selUnit = selCard && selDef!.role === "unit" ? unitOf(game, viewer, selCard.type as UnitId) : null;
  // Tutorial: the step may ask for one card and certain actions only.
  const tutIndex = session.tutorial?.step ?? TUTORIAL.length;
  const tutStep = !inReplay && game.phase !== "over" ? TUTORIAL[tutIndex] : undefined;
  // While a step explains (Next), the cards wait; while it asks for an order, only that order can be given.
  const tutAsks = !!tutStep?.expect;
  const tutWaits = !!tutStep && !tutStep.expect && !tutStep.when;
  /** The step's task can be done with this card: in the bid any card bids, in orders it needs an allowed action. */
  const tutCan = (c: Card) =>
    game.phase === "bid" || cardOptions(game, viewer, c).some((o) => o.enabled && (!tutStep?.acts || tutStep.acts.includes(o.act)));
  const lockCard = tutAsks && tutStep!.card && hand.some((c) => c.type === tutStep!.card && tutCan(c)) ? tutStep!.card : null;
  /** The cards the player may pick now. */
  const tutAllows = (c: Card) => !tutStep || (tutWaits ? false : !tutAsks ? true : lockCard ? c.type === lockCard : tutCan(c));
  /** The step asks for an order that cannot be given (the game went another way): the coach lets the player go on. */
  const tutStuck = tutAsks && myTurn && !hand.some(tutAllows);
  /** The furthest step the player can go to: further on than this one after going back. */
  const tutFar = saved?.tutorial ? furthest(saved.tutorial, saved.actions) : 0;
  /** Tutorial: to an earlier step, or on again to one reached before. */
  const goTo = (step: number) => {
    setDialog(null);
    setSel(null);
    clearChoice();
    setInspect(null);
    setReinforce(null);
    setSaved((prev) => {
      if (!prev?.tutorial) return prev;
      const next = goToStep(prev.start, prev.actions, prev.tutorial, step);
      // The times keep pace with the actions: an order taken up again counts for no time.
      const times = prev.times && next.actions.map((_, i) => prev.times![i] ?? prev.times!.at(-1) ?? Date.now());
      return { ...prev, ...next, times };
    });
  };
  tutorialGo.current = goTo;
  const setTutorial = (step: number, keepMark = true) =>
    setSaved((prev) => (prev?.tutorial ? { ...prev, tutorial: { ...prev.tutorial, step, mark: keepMark ? prev.tutorial.mark : prev.actions.length } } : prev));
  const rawOptions = selCard ? cardOptions(game, viewer, selCard) : [];
  // Where the step names one option (one of several for the same action), only that one.
  const namedOption = tutAsks && tutStep!.option ? rawOptions.find((x) => x.key === tutStep!.option && x.enabled) : undefined;
  const options = rawOptions.map((o) => {
    if (!tutStep || !o.enabled) return o;
    const wrong =
      !tutAllows(selCard!) ||
      (tutAsks && !!tutStep.acts && !tutStep.acts.includes(o.act)) ||
      (!!namedOption && o.act === namedOption.act && o.key !== namedOption.key);
    return wrong ? { ...o, enabled: false, reason: "Tutorial: follow the coach's order first." } : o;
  });
  const pendingAct = pending ? pending.act : null;
  const isAttack = pendingAct === "shoot" || pendingAct === "suppress" || pendingAct === "fell";
  /** A siege engine's orders: aim at a hex, or Blast every unit on the hex it aimed at. */
  const isAim = pendingAct === "aim";
  const isBlast = pendingAct === "blast";
  /** The giants this attack leaves unharmed: only Fell hurts them. A Blast passes by the giants of both sides. */
  const immune = pendingAct === "shoot" || pendingAct === "suppress" ? foe : isBlast ? "both" : undefined;
  const spared = immune === undefined ? [] : game.units.filter((u) => isGiant(u.id) && u.hex >= 0 && (isBlast ? u.hex === aimOf(game, viewer) : u.side === foe));
  /** The unit the pending action moves or fires with (a guided unit or the card's own unit). */
  const actor = selCard && pending ? actingUnit(game, viewer, selCard, pending) : selUnit;
  /** The scouts' Dash: up to 2 hexes, and the player taps each hex they enter, the one on the way first. */
  const dash = pendingAct === "move" && !!actor && actor.hex >= 0 && kindOf(actor.id) === "pathfinder";
  /** The hexes the chosen move enters, in order: the chosen hex, or for a Dash of 2 the hex on the way and the chosen one. */
  const route = dash && chosenHex !== null ? routeOf(game, actor!, chosenHex, chosenVia ?? undefined) : null;
  const via = route && route.length > 1 ? route[0] : undefined;
  /** The hexes the pending order may go to: only those the coach names, while the order can reach one of them. */
  const tutTo = tutAsks && tutStep!.to ? tutStep!.to(game) : null;
  /** A Dash the coach leads hex by hex: the hex to tap first, on the way. */
  const tutVia = tutAsks && dash && tutStep!.via ? tutStep!.via(game) : null;
  const allTargets = pending?.targets ?? [];
  const firstDone = !tutVia || (!!route && tutVia.includes(route[0]));
  const coachHexes = tutVia && !firstDone ? tutVia : tutTo;
  const pendingTargets = coachHexes && allTargets.some((h) => coachHexes.includes(h)) ? allTargets.filter((h) => coachHexes.includes(h)) : allTargets;
  /** The order can be given as chosen: a hex is chosen that it may go to (in the tutorial: where the coach leads it). */
  const canConfirm = chosenHex !== null && pendingTargets.includes(chosenHex);
  /** The Stalingrad rule: a routed unit waiting for its attacker to drive it back 1 hex, or leave it. */
  const retreat = !inReplay && game.phase === "play" ? (game.retreat?.[0] ?? null) : null;
  /** It is the player who drives it back. */
  const driving = !!retreat && myTurn;
  const routedUnit = retreat ? unitOf(game, retreat.side, retreat.unit) : null;
  const drive = (hex?: number) => {
    if (!driving) return;
    dispatch(hex === undefined ? { t: "drive", side: viewer } : { t: "drive", side: viewer, hex });
  };

  const pickOption = (o: Option) => {
    if (!selCard) return;
    if (!o.enabled) {
      setWhy(o.reason ?? null);
      return;
    }
    if (o.needs === "hex") {
      setPending(o);
      // A Blast has one hex: the one with the target marker. It only waits for Confirm.
      setChosenHex(o.act === "blast" ? o.targets![0] : null);
      setChosenVia(null);
      setInspect(null);
    } else if (o.needs === "picks") setReinforce(o);
    else dispatch({ t: "play", side: viewer, cardId: selCard.id, act: o.act, back: o.back, mover: o.mover, movers: o.movers });
  };

  // ---- Lead (Drive): one order for all units, instead of a button for each of them
  const leadOptions = options.filter((o) => o.act === "guide" && o.mover);
  const leadable = leadOptions.filter((o) => o.enabled);
  const leadSpec = selDef?.actions.find((a) => a.id === "guide");
  const leading = leadOn && !!leadSpec && myTurn;
  const leadHex = (o: Option) => unitOf(game, viewer, o.mover!)!.hex;
  /** On the map: the hexes of the units that can be led, but for the one chosen. */
  const leadPicks = leading ? [...new Set(leadable.map(leadHex))].filter((h) => !pending || h !== leadHex(pending)) : [];
  /** The units on the hex of the chosen one: the map alone cannot tell them apart. */
  const leadStack = pending && leading ? leadable.filter((o) => leadHex(o) === leadHex(pending)) : [];
  const startLead = () => {
    if (!leadable.length) return setWhy("None of your units has a hex to go to.");
    setWhy(null);
    setInspect(null);
    setLeadOn(true);
    if (leadable.length === 1) pickOption(leadable[0]);
  };
  const pickLead = (o: Option | null) => {
    setWhy(o && !o.enabled ? `${cardDef(o.mover!, viewer).name}: ${o.reason}` : null);
    if (o && !o.enabled) return;
    setPending(o);
    setChosenHex(null);
  };
  /** The buttons of the card: the units to lead share one. */
  const cardButtons = options.flatMap((o): Option[] => {
    if (o.act !== "guide" || !o.mover) return [o];
    if (o !== leadOptions[0]) return [];
    return [{ key: "lead", act: "guide", spec: leadSpec!, enabled: leadable.length > 0, needs: "hex", reason: leadOptions.length > 1 ? "None of your units has a hex to go to." : o.reason }];
  });
  /** Back: from the hex to the unit, from the unit to the card's actions. */
  const backLead = () => (pending && leadable.length > 1 ? pickLead(null) : clearChoice());

  const targetsAt = (hex: number) =>
    pending?.units ? unitsAt(game, hex).filter((u) => u.side === foe && pending.units!.includes(u.id)) : [];

  const onHexTap = (hex: number) => {
    setPileOpen(false);
    if (inReplay) {
      setInspect(hex === inspect ? null : hex);
      return;
    }
    if (driving) {
      if (retreat!.hexes.includes(hex)) setChosenHex(hex);
      else setInspect(hex === inspect ? null : hex);
      return;
    }
    if (pending && pendingTargets.includes(hex)) {
      if (dash) {
        const ways = waypoints(game, actor!, hex);
        if (distance(sc, actor!.hex, hex) === 1) {
          // Next to the scouts: the second hex of a Dash that has only its first, else (tapped again too) straight there.
          setChosenVia(chosenHex !== null && via === undefined && ways.includes(chosenHex) ? chosenHex : null);
        } else {
          // A Dash of 2 goes on from the hex tapped first (or keeps the way it had), else the way that opens the fewest new paths.
          const first = chosenHex !== null && ways.includes(chosenHex) ? chosenHex : via;
          setChosenVia(first !== undefined && ways.includes(first) ? first : routeOf(game, actor!, hex)[0]);
        }
      }
      setChosenHex(hex);
      setChosenTarget(targetsAt(hex)[0]?.id ?? null);
      return;
    }
    if (leading) {
      const here = leadOptions.filter((o) => leadHex(o) === hex);
      // The chosen unit tapped again: no unit chosen.
      if (here.some((o) => o.key === pending?.key)) pickLead(null);
      else if (here.length) pickLead(here.find((o) => o.enabled) ?? here[0]);
      return;
    }
    if (pending) return;
    setInspect(hex === inspect ? null : hex);
  };

  const confirmHex = () => {
    if (!selCard || !pending || chosenHex === null || !canConfirm) return;
    const base = { t: "play" as const, side: viewer, cardId: selCard.id, act: pending.act, mover: pending.mover, movers: pending.movers };
    if (pending.units) {
      if (chosenTarget) dispatch({ ...base, target: chosenTarget });
    } else {
      dispatch({ ...base, hex: chosenHex, ...(via === undefined ? {} : { via }) });
    }
  };
  /** A Dash stopped after its first hex can still go one hex further. */
  const dashGoesOn = dash && chosenHex !== null && via === undefined && pendingTargets.some((h) => waypoints(game, actor!, h).includes(chosenHex));

  // ---- prompt: one clear instruction per moment
  let prompt: string;
  if (catching && inReplay) prompt = "While you were away…";
  else if (inReplay) prompt = "Looking back";
  else if (game.phase === "over") prompt = easy ? `${SIDES[game.winner!].name} wins the battle.` : `${SIDES[game.winner!].name} wins`;
  else if (net && netBusy) prompt = easy ? "Sending your orders…" : "Sending…";
  else if (game.phase === "bid")
    prompt = myTurn
      ? easy ? "Both armies bid at once: pick a card for initiative" : "Bid a card · both bid at once"
      : easy ? `Your bid is in. Waiting for ${foeCall}'s bid` : `Waiting for ${foeCall}'s bid`;
  else if (retreat && !myTurn)
    prompt = easy ? `${SIDES[game.active].name} decides where the routed ${cardDef(retreat.unit, retreat.side).name} goes…` : `${SIDES[game.active].name} drives back…`;
  else if (!myTurn) prompt = easy ? `${SIDES[game.active].name} is giving orders…` : `${SIDES[game.active].name} gives orders…`;
  else if (driving && chosenHex === null)
    prompt = easy ? `Routed: drive the ${cardDef(retreat!.unit, retreat!.side).name} back 1 hex, or leave them` : "Drive back or leave";
  else if (driving) prompt = easy ? "Drive back: confirm or pick another hex" : "Drive back: confirm";
  else if (leading && !pending) prompt = easy ? `${leadSpec!.name}: choose the unit to move` : `${leadSpec!.name}: choose a unit`;
  else if (pending && chosenHex === null)
    prompt = dash
      ? easy ? `${pending.spec.name}: tap the first hex, then the second` : `${pending.spec.name}: tap a hex`
      : // The panel below says which hex to tap: here only the order, not the same instruction twice.
        pending.spec.name;
  else if (pending && !canConfirm) prompt = easy ? `${pending.spec.name}: now tap the second hex` : `${pending.spec.name}: second hex`;
  else if (pending && dashGoesOn) prompt = easy ? `${pending.spec.name}: tap a second hex, or confirm` : `${pending.spec.name}: second hex or confirm`;
  else if (pending) prompt = easy && !isBlast ? `${pending.spec.name}: confirm or pick another hex` : `${pending.spec.name}: confirm`;
  else if (selCard) prompt = easy ? `Choose an action for ${selDef!.name}` : "Choose an action";
  else prompt = easy ? `Your orders: play a card (${hand.length} left)` : `Play a card · ${hand.length} left`;
  const step = game.phase === "bid" ? 0 : game.phase === "play" ? 1 : 2;

  // ---- event banner: one row per thing that just happened
  const rows = oldToasts(shown.events, { sc, viewer, easy, inReplay, ai: mode === "ai" });
  const bannerKey = `${inReplay ? "analyse" : "live"}-${shown.events[0]?.n ?? 0}`;

  // ---- inspect box
  let inspectBox: React.ReactNode = null;
  if (inspect !== null) {
    const terrain = TERRAIN[sc.terrain[inspect]!];
    const here = unitsAt(shown, inspect);
    const value = sc.objectives[inspect];
    const owner = shown.flags[inspect];
    // Said here where the ground itself does not say it already.
    const closed = sc.noGiants.includes(inspect);
    inspectBox = (
      <div className="md-inspect">
        <button className="md-icon" onClick={() => setInspect(null)} aria-label="Close" title="Close"><Sign of="close" /></button>
        <b>{terrain.name}</b>
        {easy ? <span className="md-muted"> {terrain.note}{closed ? " No giants." : ""}</span> : terrain.cover > 0 && <span className="md-muted"> · cover {coverLabel(terrain)}</span>}
        {!easy && closed && <span className="md-muted"> · no giants</span>}
        {value !== undefined &&
          (easy ? (
            <div>
              <PennantIcon value={value} owner={owner} size={16} /> Objective worth {value} VP ·{" "}
              {owner === undefined ? "unclaimed" : <>
                controlled by the <b style={{ color: sideInk(owner) }}>{SIDES[owner].name}</b>
              </>}
            </div>
          ) : (
            <div><PennantIcon value={value} owner={owner} size={16} /> {value} VP · {owner === undefined ? <span className="md-muted">unclaimed</span> : <b style={{ color: sideInk(owner) }}>{SIDES[owner].name}</b>}</div>
          ))}
        {([0, 1] as Side[])
          .filter((side) => aimOf(shown, side) === inspect)
          .map((side) => (
            <div key={`aim-${side}`}>
              <ActIcon act="aim" size={15} /> <b style={{ color: sideInk(side) }}>{SIDES[side].name}</b> target marker
              {easy && <span className="md-muted">: the {cardDef("mortar", side).name}'s {actName("mortar", "blast", side)} attacks every unit here.</span>}
            </div>
          ))}
        {here.map((unit) => (
          <button key={unit.side + unit.id} className="md-inspect-unit" onClick={() => setInfo({ type: unit.id, side: unit.side })}>
            <span className="md-chip" style={{ background: SIDES[unit.side].color }}>
              <Glyph type={unit.id} side={unit.side} size={18} />
            </span>
            <b style={{ color: sideInk(unit.side) }}>{cardDef(unit.id, unit.side).name}</b>
            <span className="md-muted">
              {" "}
              {easy ? `armour ${armorOf(unit.id, unit.side)} · ${strength(shown, unit.side, unit.id)} card(s) left` : <>{strength(shown, unit.side, unit.id)} <CardIcon /></>}
            </span>
            {easy && <span className="md-inspect-acts">{cardDef(unit.id, unit.side).actions.map((a) => a.name).join(" · ")}</span>}
            <UnitState unit={unit} />
            {isGiant(unit.id) && (
              <span className="md-giant-rule md-inspect-rule">
                <GiantMark /> {giantRule(unit.side)}
              </span>
            )}
          </button>
        ))}
      </div>
    );
  }

  // ---- action panel for the selected card: name, actions as buttons, details on demand (ⓘ)
  let panel: React.ReactNode = null;
  /** The chosen card with its actions, risen out of the hand. */
  let openCard: React.ReactNode = null;
  if (driving && routedUnit) {
    // The Stalingrad rule: the routed unit first, before any other card.
    const name = `${retreat!.side === viewer ? "your own " : ""}${cardDef(routedUnit.id, routedUnit.side).name}`;
    panel = (
      <div className="md-panel md-panel-slim">
        <div className="md-confirm">
          <p>
            <b className="md-confirm-act">Drive back</b> the routed <b style={{ color: sideInk(routedUnit.side) }}>{name}</b>
            {chosenHex !== null ? (
              <>
                {" "}→ <b>{TERRAIN[sc.terrain[chosenHex]!].name}</b>
              </>
            ) : (
              <span className="md-muted">
                {easy
                  ? `: tap a highlighted hex next to them, one the ${SIDES[routedUnit.side].name} control${routedUnit.side === viewer ? "" : "s"} or ${routedUnit.side === viewer ? "have" : "has"} a path on, or leave them where they stand.`
                  : ": tap a hex, or leave them."}
              </span>
            )}
          </p>
          <div className="md-row">
            <button className="md-btn" onClick={() => drive()} title="Leave the routed unit where it stands">
              Leave them
            </button>
            <button className="md-btn md-primary" disabled={chosenHex === null} onClick={() => chosenHex !== null && drive(chosenHex)} title="Drive the routed unit back to the chosen hex">
              Confirm
            </button>
          </div>
        </div>
      </div>
    );
  } else if (selCard && selDef) {
    let body: React.ReactNode;
    if (leading && !pending) {
      body = (
        <div className="md-confirm">
          <p>
            <b className="md-confirm-act">
              <ActIcon act="guide" size={20} />
              {leadSpec!.name}
            </b>{" "}
            <span className="md-muted">
              {easy ? "Tap the unit you want to move: the units with a brown ring can go somewhere." : "Tap a unit with a brown ring."}
            </span>
          </p>
          {why && <p className="md-why">{why}</p>}
          <div className="md-row">
            <button className="md-btn" onClick={backLead} title="Choose another action">Back</button>
            <button className="md-btn md-primary" disabled>Confirm</button>
          </div>
        </div>
      );
    } else if (pending) {
      let detail: React.ReactNode = (
        <span className="md-muted">
          {dash
            ? easy
              ? "Tap each hex they enter: one next to them, then, to go 2 hexes, one next to that. Only the hexes they enter become paths."
              : "Tap a hex, then a second."
            : isAim
              ? easy
                ? `Tap a highlighted hex, ${AIM_RANGE} or more hexes away, to put your target marker there.`
                : "Tap a hex to aim at."
              : pendingAct === "camp"
                ? easy
                  ? "Tap a highlighted objective: your camp goes there, and units off the map return to it."
                  : "Tap an objective for your camp."
              : easy ? (isAttack ? `Tap a highlighted hex with an enemy ${pendingAct === "fell" ? "giant" : "unit"}.` : "Tap a highlighted hex on the map.") : "Tap a highlighted hex."}
        </span>
      );
      if (chosenHex !== null && isAim && actor) {
        const t = TERRAIN[sc.terrain[chosenHex]!];
        const there = unitsAt(game, chosenHex);
        const moves = aimOf(game, viewer) >= 0;
        detail = (
          <span>
            {easy ? (moves ? "Move your target marker to " : "Put your target marker on ") : "→ "}
            <b>{t.name}</b>, {distance(sc, actor.hex, chosenHex)} hexes away
            {there.length > 0 && (
              <>
                {" "}· {easy ? "there now: " : ""}
                {there.map((u, i) => (
                  <React.Fragment key={u.side + u.id}>
                    {i > 0 && ", "}
                    <b style={{ color: sideInk(u.side) }}>{cardDef(u.id, u.side).name}</b>
                    {u.side === viewer && <span className="md-own-hit"> (yours)</span>}
                  </React.Fragment>
                ))}
              </>
            )}
            {easy && <span className="md-muted">. A {actName("mortar", "blast", viewer)} later attacks every unit on it, yours too. The marker stays until your {cardDef("mortar", viewer).name} moves.</span>}
          </span>
        );
      } else if (chosenHex !== null && pendingAct === "camp") {
        const foes = unitsAt(game, chosenHex).filter((u) => u.side === foe).length;
        detail = (
          <span>
            {easy ? "Your camp goes to " : "→ "}
            <b>{TERRAIN[sc.terrain[chosenHex]!].name}</b>
            {foes > 0 && <span className="md-muted"> · enemy there</span>}
            {easy && <span className="md-muted">. Units you reinforce, or whose card you play while they are off the map, come in there.</span>}
          </span>
        );
      } else if (chosenHex !== null && isBlast && actor) {
        // Every unit on the hex, in the order the engine attacks them: the enemy's first, then your own.
        const targets = blastTargets(game, viewer);
        const ground = (u: Unit) => TERRAIN[sc.terrain[u.hex]!].name.toLowerCase();
        detail = (
          <>
            <span>
              {easy
                ? `An attack at each unit on the hex with your target marker, the enemy's first, then your own: 1 die each, no distance in the defence.`
                : `${targets.length} attack${targets.length === 1 ? "" : "s"}, no distance:`}
            </span>
            <span className="md-blast-list">
              {targets.map((u, i) => {
                const o = attackOdds(game, actor, u, "blast");
                return (
                  <span key={u.side + u.id} className={u.side === viewer ? "md-blast-row md-blast-own" : "md-blast-row"}>
                    <span className="md-blast-n">{i + 1}</span>
                    <b style={{ color: sideInk(u.side) }}>{cardDef(u.id, u.side).name}</b>
                    {u.side === viewer && <span className="md-own-hit">yours</span>}
                    <DefenceSum mini ranged={false} armour={o.armor} cover={o.cover} dist={0} terrain={o.hillToHill ? "hill to hill" : ground(u)} />
                    <b>{pct(o.chance)}</b>
                  </span>
                );
              })}
            </span>
          </>
        );
      } else if (chosenHex !== null && isAttack && actor) {
        const choices = targetsAt(chosenHex);
        const target = choices.find((u) => u.id === chosenTarget) ?? choices[0];
        const o = attackOdds(game, actor, target, pendingAct as "shoot" | "suppress" | "fell");
        const ground = o.hillToHill ? "hill to hill" : TERRAIN[sc.terrain[target.hex]!].name.toLowerCase();
        const aim = pendingAct === "suppress" ? "drive it into cover" : "hit";
        detail = (
          <>
            <span>
              at <b>{cardDef(target.id, foe).name}</b>
            </span>
            {/* The defence as the rulebook draws it: armour + cover + distance = the number each die needs. */}
            <span className={easy ? "md-odds md-odds-long" : "md-odds"}>
              <DefenceSum armour={o.armor} cover={o.cover} dist={o.dist} terrain={ground} mini={!easy} />
              {easy ? (
                <span className="md-odds-roll">
                  <DieFaces need={o.need} />
                  <span>
                    {o.dice} {o.dice === 1 ? "die" : "dice"}, each hits on a red face · <b>{pct(o.chance)}</b> to {aim}
                  </span>
                </span>
              ) : (
                <span className="md-odds-roll" title={`${o.dice} d10: ${pct(o.chance)} to ${aim}`}>
                  {o.dice} <DieIcon /> · <b>{pct(o.chance)}</b>
                </span>
              )}
            </span>
            {choices.length > 1 && (
              <span className="md-unit-pick">
                {choices.map((u) => (
                  <button key={u.id} aria-pressed={u.id === target.id} onClick={() => setChosenTarget(u.id)}>
                    {cardDef(u.id, foe).name} · {pct(attackOdds(game, actor, u, pendingAct as "shoot" | "suppress" | "fell").chance)}
                  </button>
                ))}
              </span>
            )}
          </>
        );
      } else if (chosenHex !== null && actor) {
        const t = TERRAIN[sc.terrain[chosenHex]!];
        // Only the scouts' own Dash marks paths: a guided unit marks none.
        const marks = dash ? newPaths(game, actor, chosenHex, via).length : 0;
        const dread = scoutCost(game, viewer, marks);
        const viaName = via !== undefined ? TERRAIN[sc.terrain[via]!].name : null;
        const steps = route ? route.length : distance(sc, actor.hex, chosenHex);
        // Both hexes lie next to the scouts: they could also go straight to the second one.
        const detour = via !== undefined && distance(sc, actor.hex, chosenHex) === 1;
        const goOn = detour ? (
          <span className="md-muted"> {easy ? `Tap ${t.name} again to go straight there.` : "Tap again to go straight."}</span>
        ) : dashGoesOn && <span className="md-muted"> {easy ? "Tap a lit hex next to it to go one hex further." : "Or tap a second hex."}</span>;
        // An Advance can move several giants at once: name them all. (Lead has its unit in its title.)
        const moved = actor.id !== selUnit?.id && !leading ? `${(pending.movers ?? [actor.id]).map((id) => cardDef(id, viewer).name).join(", ")} ` : "";
        detail = easy ? (
          <span>
            Move {moved}
            {steps === 1 ? "1 hex" : `${steps} hexes`} to <b>{t.name}</b> <span className="md-muted">({t.note})</span>
            {viaName && <> by way of <b>{viaName}</b>.</>}
            {marks > 0 && (
              <>
                {" "}
                Marks {marks} new path{marks === 1 ? "" : "s"}:{" "}
                {dread ? `${dread} Dread from your supply goes onto your discard pile.` : "your Dread supply is empty, so it costs nothing."}
              </>
            )}
            {goOn}
          </span>
        ) : (
          <>
            {moved}
            {viaName && <span className="md-muted">→ {viaName} </span>}→ <b>{t.name}</b>
            {t.cover > 0 && <span className="md-muted"> · cover {coverLabel(t)}</span>}
            {marks > 0 && (
              <span className="md-dread-cost" title={`${marks} new path${marks === 1 ? "" : "s"}: ${dread} Dread from your supply onto your discard pile`}>
                +{dread} <Glyph type="static" side={viewer} size={14} />
              </span>
            )}
            {goOn}
          </>
        );
      }
      body = (
        <div className="md-confirm">
          <p>
            <b className="md-confirm-act">
              <ActIcon act={pending.act} size={20} />
              {pending.spec.name}
            </b>{" "}
            {detail}
          </p>
          {leadStack.length > 1 && (
            <span className="md-unit-pick">
              {leadStack.map((o) => (
                <button key={o.key} aria-pressed={o.key === pending.key} onClick={() => pickLead(o)}>
                  {cardDef(o.mover!, viewer).name}
                </button>
              ))}
            </span>
          )}
          {leading && why && <p className="md-why">{why}</p>}
          {spared.length > 0 && (
            <p className="md-giant-rule">
              <GiantMark /> {[...new Set(spared.map((u) => u.side))].map(giantRule).join(" ")}
            </p>
          )}
          <div className="md-row">
            <button className="md-btn" onClick={leading ? backLead : clearChoice} title="Choose another action">Back</button>
            <button className="md-btn md-primary" disabled={!canConfirm} onClick={confirmHex} data-tut="confirm" title="Carry out the order">
              Confirm
            </button>
          </div>
        </div>
      );
    } else if (game.phase === "bid") {
      const bid = myTurn ? (
        <button className="md-btn md-primary md-block md-bid-btn" data-tut="bid" title="Give up this card as your bid: the higher initiative goes first" onClick={() => tutAllows(selCard) && dispatch({ t: "bid", side: viewer, cardId: selCard.id })}>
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
            {cardButtons.map((o) => (
              <button
                key={o.key}
                className={`md-opt${o.act === "hold" || o.act === "fallback" ? " md-opt-hold" : ""}${o.enabled ? "" : " md-opt-off"}`}
                aria-disabled={!o.enabled}
                title={o.enabled ? o.spec.text : `${o.spec.text} ${o.reason ?? ""}`.trim()}
                data-opt={o.enabled ? o.key : undefined}
                data-act={o.enabled ? o.act : undefined}
                onClick={() => (o.key === "lead" ? startLead() : pickOption(o))}
              >
                <span className="md-opt-name">
                  <ActStamp act={o.act} side={viewer} />
                  <span>{o.spec.name}</span>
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
    const left = strength(game, viewer, selCard.type);
    openCard = (
      <OpenCard
        type={selCard.type}
        side={viewer}
        slim={!!pending || leading}
        stats={
          selUnit && (
            <span className="md-muted md-panel-cards" title="Cards of this unit in your deck">
              {left} {easy ? `card${left === 1 ? "" : "s"} · armour ${armorOf(selUnit.id, selUnit.side)}` : <CardIcon />}
            </span>
          )
        }
        onAbout={() => setInfo({ type: selCard.type, side: viewer })}
        onClose={() => {
          setSel(null);
          clearChoice();
        }}
      >
        {selUnit && <UnitState unit={selUnit} ownCard />}
        {body}
      </OpenCard>
    );
  }

  /**
   * Online: the dot before a player's name on their clock, filled while they are connected. Yours is your own link
   * to the server, the opponent's whether they have this battle on screen.
   */
  const onlineDot = (side: Side) => {
    if (!net) return null;
    const mine = side === viewer;
    const on = mine ? link === "live" : foeOnline;
    if (on === null) return null;
    const text = mine
      ? on
        ? `You are connected: moves arrive at once. ${CLOCKS[net.view.clock].name} clock`
        : "You are not connected"
      : on
        ? `${foeName} is online: they have this battle open`
        : `${foeName} is offline: they do not have this battle open`;
    return <span className={on ? "md-link-dot md-link-dot-on" : "md-link-dot"} role="img" aria-label={text} title={text} />;
  };
  /** Your link to the server in words, while it is not live. */
  const linkText = link === "connecting" ? "connecting…" : link === "taken" ? "your seat is now on another device" : link === "offline" ? "offline, retrying…" : null;

  const bidCard = table.phase === "bid" ? table.bids[viewer] : null;
  /** In the bid: whether a side is still choosing or has bid, with its clock online while it chooses. */
  const bidChip = (side: Side, deadline: number | null = null, short = false) => {
    const done = game.bidReady[side];
    const who = side === viewer ? "You" : foeName;
    return (
      <span
        key={side}
        className={`md-clock-run${done ? " md-bidder-in" : ""}${short && !done ? " md-clock-short" : ""}`}
        title={`${side === viewer ? (done ? "Your bid is in" : "You are choosing your bid") : done ? `${foeName} has bid` : `${foeName} is choosing a bid`}. Both bids are revealed together.`}
      >
        {onlineDot(side)}
        <b style={{ color: sideInk(side) }}>{who}</b>{" "}
        {net && side === viewer && linkText && <span className="md-muted">{linkText} </span>}
        {done ? (
          <><Sign of="check" /> bid in</>
        ) : (
          <>
            {deadline !== null && (
              <>
                <ClockIcon /> {timeLeft(deadline, now)}{" "}
              </>
            )}
            choosing…
          </>
        )}
      </span>
    );
  };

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
  /** Rounds a side still has to hold out, this one included, on a battlefield with a last round. */
  const roundsLeft = sc.roundCap !== undefined ? Math.max(0, sc.roundCap - shown.round + 1) : null;
  /** A side's score with its goal beside it: "6 /10", or the rounds left to hold out for a side without a goal in points. */
  const scoreBtn = (side: Side) => {
    const goal = goalOf(sc, side);
    const vp = shown.players[side].vp;
    const label =
      `${SIDES[side].name}: ${vp} victory point${vp === 1 ? "" : "s"}` +
      (goal !== null ? ` of ${goal}` : roundsLeft !== null ? `, holds out ${roundsLeft} more round${roundsLeft === 1 ? "" : "s"}` : "") +
      ". About victory points";
    // Voorstel: het zegel van het initiatief ligt bij wie het heeft, en het bolletje van de tegenstander bij zijn teken.
    const seal = barLook === "scorebord" && holder === side;
    const dotted = (barLook === "spoor" || barLook === "hand") && net && side === foe && foeOnline !== null;
    const mark = seal ? null : dotted ? <span className="sb-marked"><FactionMark side={side} size={16} /><i className={foeOnline ? "sb-dot sb-on" : "sb-dot"} role="img" aria-label={`${foeName} is ${foeOnline ? "online" : "offline"}`} /></span> : <FactionMark side={side} size={16} />;
    const name = <span className="md-score-name">{SIDES[side].name}</span>;
    const count = (
      <span className="md-score-count">
        {vp}
        {goal !== null ? (
          <small className="md-goal">/{goal}</small>
        ) : roundsLeft !== null ? (
          <small className="md-goal">
            <HourglassIcon size={13} />
            {roundsLeft}
          </small>
        ) : null}
      </span>
    );
    return (
      <button className="md-score-btn" style={{ color: sideInk(side) }} onClick={() => setDialog({ score: side })} aria-label={label} title={label} data-tut="vp">
        {side === 0 ? (
          <>
            {mark}
            {name} {count}
          </>
        ) : (
          <>
            {count} {name}
            {mark}
          </>
        )}
      </button>
    );
  };
  const firstMark = (side: Side) =>
    barLook === "scorebord" && holder === side ? (
      <button className="md-init-btn sb-seal" data-tut="init" style={{ background: SIDES[side].color }} onClick={() => setDialog("init")} aria-label={`Initiative: ${SIDES[side].name}. About initiative`} title={`${SIDES[side].name} holds the initiative`}>
        <FactionMark side={side} size={17} />
      </button>
    ) : null;
  const chatPanel = net ? (
    <ChatPanel
                view={net.view}
                now={now}
                onSend={async (text) => takeView(await api.chat(net.entry, text))}
                onMute={async (muted) => takeView(await api.mute(net.entry, muted))}
                notify={
                  pushSupport() === "ok" && Notification.permission === "granted"
                    ? {
                        on: !netStored?.quiet,
                        set: async (on) => {
                          const view = await setBattleQuiet(net.entry, !on);
                          setOnlineList(sortGames(listGames()));
                          if (view) takeView(view);
                        },
                      }
                    : undefined
                }
                onClose={() => setChatOpen(false)}
              />
  ) : null;
  /** Voorstel: alles wat de statusbalk vertelt, op een plek. */
  const statusNow = ((): Status => {
    const foeCap = net?.view.names?.[foe] ?? `The ${SIDES[foe].name}`;
    const n = hand.length;
    const foeLeft = game.players[foe].hand.length;
    const cards = (k: number) => `${k} card${k === 1 ? "" : "s"} to go`;
    const bidIds = new Set(game.bidIds);
    const say = (icon: Status["icon"], title: string, detail: string, brief = title): Pick<Status, "icon" | "title" | "detail" | "brief"> => ({ icon, title, detail, brief });
    const mineNow = game.phase === "bid" ? !game.bidReady[viewer] : game.phase === "play" && game.active === viewer;
    const lost = net && link !== "live" && link !== "connecting" ? (link === "taken" ? "Open on another device" : "Trying again") : null;
    const words =
      lost && net!.view.status === "playing" ? say("wait", "No connection", lost)
      : catching && inReplay ? say("wait", "While you were away", "What the enemy did")
      : game.phase === "over" ? say("capture", `${SIDES[game.winner!].name} wins`, `After round ${game.round}`)
      : game.phase === "bid"
        ? mineNow
          ? say("bid", "Your bid", easy ? "Pick a card for initiative" : game.bidReady[foe] ? `${foeCap} has bid` : "Pick a card", "Pick a card to bid")
          : say("wait", `${foeCap}'s bid`, "Your bid is in")
      : !mineNow ? say("wait", retreat ? `${foeCap} drives you back` : `${foeCap}'s orders`, cards(foeLeft))
      : driving ? say("fallback", "Drive back", chosenHex === null ? "Tap a hex, or leave them" : "Confirm")
      : leading && !pending ? say("guide", leadSpec!.name, "Tap a unit", `${leadSpec!.name}: tap a unit`)
      : pending
        ? (() => {
            const what = chosenHex === null ? (isAttack || isAim || isBlast ? "Tap a target" : dash ? "Tap the first hex" : "Tap a hex") : !canConfirm ? "Tap the second hex" : dashGoesOn ? "Second hex, or confirm" : "Confirm";
            return say(pending.act, pending.spec.name, what, what);
          })()
      : selCard ? say("orders", "Your orders", "Choose an action", "Choose an action")
      : say("orders", "Your orders", n > 1 ? "Play a card" : "Play your last card", n > 1 ? "Play a card" : "Play your last card");
    const turn: Side | null = game.phase === "over" ? null : mineNow ? viewer : foe;
    const d = net && !lost && net.view.status === "playing" && turn !== null ? net.view.deadlines[turn] : null;
    return {
      viewer, turn, over: game.phase === "over", ...words,
      round: shown.round, cap: sc.roundCap ?? null, phase: game.phase, bidIn: game.bidReady,
      played: [0, 1].map((side) => game.players[side].played.filter((c) => !bidIds.has(c.id)).length) as [number, number],
      left: [game.players[0].hand.length, game.players[1].hand.length],
      first: game.phase === "play" ? game.initiative : null,
      initiative: game.phase === "over" ? game.winner! : shown.initiative,
      foeName, foeOnline: net ? foeOnline : null,
      time: d !== null ? { text: timeLeft(d, now), short: d - now < (net!.view.clock === "realtime" ? 60_000 : 3_600_000) } : null,
      link: lost,
      buttons: null,
    };
  })();
  // Terwijl een zet onderweg is naar de server blijft staan wat er stond: geen flits "Sending".
  const status: Status = net && netBusy && lastStatus.current ? lastStatus.current : statusNow;
  lastStatus.current = status;
  const exitReplay = () => (catching ? caughtUp() : setReplay(null));
  /** Step back through earlier positions. */
  const startAnalyse = async () => {
    if (nothingYet) setNoHistory((n) => n + 1);
    else if (await loadHistory()) setReplay(Number.MAX_SAFE_INTEGER);
  };

  /** The log and the look back in one: every order in turn, and a tap shows it on the map. */
  const storyPanel = (bar: boolean) => (
    <Story
      lines={story}
      steps={replaySteps.length}
      at={inReplay ? replayIndex : null}
      bar={bar}
      docked={wide}
      onGo={(step) => {
        setInspect(null);
        setReplay(step);
      }}
      dice={(n) => {
        const ev = shown.events.filter((e) => e.kind === "attack")[n];
        return ev && ev.kind === "attack" ? <AttackRow key={ev.n} ev={ev} sc={sc} again bare /> : null;
      }}
    />
  );
  const lookingBack = inReplay && !catching;

  /** Tutorial: what the coach points at right now, as a CSS selector (null: nothing). */
  const spot = ((): string | null => {
    if (!tutStep || inReplay || menu || drawer || logOpen || chatOpen || pileOpen || dialog !== null || info || reinforce) return null;
    const ui = (names: string[]) => names.map((x) => `[data-tut="${x}"]`);
    const hexes = (list: number[]) => list.map((h) => `.md-hex[data-hex="${h}"]`);
    let parts: string[];
    if (tutStep.expect) {
      // An order to give: follow it step by step, from the card to its action, its target and Confirm.
      const onCard = !!selCard && (!lockCard || selCard.type === lockCard);
      // No card named: every card that can do it.
      const able = lockCard ? [lockCard] : [...new Set(hand.filter(tutAllows).map((c) => c.type))];
      if (!myTurn || !onCard) parts = able.map((type) => `.md-hand [data-card="${type}"]`);
      else if (game.phase === "bid") parts = ui(["bid"]);
      else if (pending) parts = canConfirm ? ui(["confirm"]) : hexes(pendingTargets);
      else if (tutStep.option && options.some((o) => o.key === tutStep.option && o.enabled)) parts = [`[data-opt="${tutStep.option}"]`];
      else parts = tutStep.acts ? tutStep.acts.map((a) => `[data-act="${a}"]`) : ui(["opts"]);
    } else {
      parts = [...ui(tutStep.spot ?? []), ...hexes(tutStep.hexes?.(game) ?? [])];
    }
    return parts.length ? parts.join(", ") : null;
  })();
  tutorialOpen.current = tutStep?.expect ? spot : null;
  // While the coach points at hexes, the bar of what just happened makes way: it could cover them. Nor does it
  // come back after: shown again later, it would look as if it happened then.
  // So does it while you pick a hex on the map: it lies over the top rows of hexes.
  const picking = !inReplay && (!!pending || leading || driving);
  if (rows.length > 0 && (spot?.includes(".md-hex") || picking)) bannerGone.current = shown.events;
  const barAway = !!spot?.includes(".md-hex") || picking || bannerGone.current === shown.events;

  const guide = tutStep && (
    <TutorialGuide
      step={tutStep}
      index={tutIndex}
      far={tutFar}
      game={game}
      attack={myAttack}
      stuck={tutStuck}
      target={spot}
      onGo={goTo}
      onNext={() => {
        if (tutIndex === TUTORIAL.length - 1) {
          setTutorialDone(true);
          setTutorial(TUTORIAL.length);
        } else if (tutFar > tutIndex) goTo(tutIndex + 1);
        else setTutorial(tutIndex + 1, !tutStuck);
      }}
      onLeave={() => setDialog("leave")}
      onList={() => setDialog("steps")}
    />
  );

  return (
    <div className={`md-root md-game${lookingBack ? " st-history" : ""}${lookingBack && !wide && back.log ? " st-half" : ""}${wide ? " md-game-wide" : ""}${tutStep ? ` md-guided${tutStep.spot?.includes("tools") ? "" : " md-guided-still"}${nudge ? " md-nudge" : ""}` : ""}`}>
      <header className="md-top">
        <button className="md-icon md-menu-btn" onClick={() => setMenu((m) => !m)} aria-label="Menu" aria-expanded={menu} title="Menu" data-tut="menu"><Sign of="menu" size={20} /></button>
        <div className={`md-score${barLook === "scorebord" ? " sb-scores" : ""}`} aria-label="Victory points" data-tut="score">
          <span className="md-score-side">
            {firstMark(0)}
            {scoreBtn(0)}
            {pinnedTag(0)}
          </span>
          {barLook === "scorebord" ? <RoundMark s={status} look={barLook} /> : <button
            className="md-init-btn"
            data-tut="init"
            style={{ background: SIDES[holder].color }}
            onClick={() => setDialog("init")}
            aria-label={`Initiative: ${SIDES[holder].name}. About initiative`}
            title={`${SIDES[holder].name} holds the initiative`}
          >
            <FactionMark side={holder} size={22} />
          </button>}
          <span className="md-score-side">
            {pinnedTag(1)}
            {scoreBtn(1)}
            {firstMark(1)}
          </span>
        </div>
        {!lookingBack && barLook === "hand" && <RoundMark s={status} look={barLook} />}
        <button className="md-icon md-top-btn" onClick={() => { setMenu(false); setDialog("rules"); }} aria-label="Rulebook" title="Rulebook" data-tut="rulebook">
          <BookIcon size={20} />
        </button>
        {hasOthers && (
          <button
            className="md-icon md-top-btn md-battles-btn"
            onClick={() => backToCamp()}
            aria-label={`Back to camp: your battles${othersWaiting ? `, ${othersWaiting} waiting for your move` : ""}`}
            title="Back to camp: your battles"
          >
            <Sign of="camp" size={22} />{othersWaiting > 0 && <span className="md-badge">{othersWaiting}</span>}
          </button>
        )}
      </header>

      {!lookingBack && barLook !== "nu" && (
        <StatusBar
          look={barLook}
          s={{
            ...status,
            buttons: (
              <>
                {canUndo && (
                  <button className="md-prompt-btn md-undo-btn" onClick={undoLast} aria-label="Undo" title="Take back your last order">
                    <UndoIcon /> <span>Undo</span>
                  </button>
                )}
                {canRematch && overSeen && <button className="md-prompt-btn" disabled={netBusy} onClick={() => void rematch()}>{rematchText}</button>}
              </>
            ),
          }}
        />
      )}
      {(lookingBack || barLook === "nu") && <div className={`md-prompt${lookingBack ? " st-looking" : ""}${myTurn && !inReplay ? " md-prompt-me" : ""}`} style={{ "--side": SIDES[viewer].color } as React.CSSProperties} data-tut="prompt">
        <ol className="md-steps">
          <li
            className={`md-step-round${roundsLeft !== null && roundsLeft <= 3 && shown.phase !== "over" ? " md-step-late" : ""}`}
            data-tut="round"
            title={sc.roundCap !== undefined ? `Round ${shown.round} of ${sc.roundCap}: the battle ends after round ${sc.roundCap}` : `Round ${shown.round}`}
          >
            <span className="md-round-long">Round {shown.round}{sc.roundCap !== undefined ? ` of ${sc.roundCap}` : ""}</span>
            <span className="md-round-short" aria-hidden="true">R{shown.round}{sc.roundCap !== undefined ? `/${sc.roundCap}` : ""}</span>
          </li>
          {["Bid", "Orders"].map((label, i) => (
            <li key={label} className={i === step ? "md-step-on" : undefined} aria-hidden="true">{i + 1} {label}</li>
          ))}
        </ol>
        {lookingBack ? (
          <p aria-live="polite">
            <Sign of="history" size={22} /> History <span>round {shown.round} of {game.round}</span>
          </p>
        ) : (
          <p aria-live="polite">{prompt}</p>
        )}
        {lookingBack && (
          <button className="md-prompt-btn st-leave" onClick={exitReplay} aria-label="Back to battle" title="Back to the live battle">
            <Sign of="close" size={20} />
          </button>
        )}
        {canUndo && (
          <button className="md-prompt-btn md-undo-btn" onClick={undoLast} aria-label="Undo" title="Take back your last order">
            <UndoIcon /> <span>Undo</span>
          </button>
        )}
        {canRematch && overSeen && (
          <button className="md-prompt-btn" disabled={netBusy} onClick={() => void rematch()}>
            {rematchText}
          </button>
        )}
        {bidding && !net && !needHandover && (
          <div className="md-clock" role="status">
            {([viewer, foe] as Side[]).map((side) => bidChip(side))}
          </div>
        )}
        {net && net.view.status === "playing" && (
          <div className="md-clock" role="timer">
            {([viewer, foe] as Side[]).map((side) => {
              const d = net.view.deadlines[side];
              const short = d !== null && d - now < (net.view.clock === "realtime" ? 60_000 : 3_600_000);
              // In the bid both sides choose at once: each keeps its place, with a check once its bid is in.
              if (bidding) return bidChip(side, d, short);
              const mine = side === viewer;
              return (
                <span key={side} className={short ? "md-clock-run md-clock-short" : "md-clock-run"} title={d === null ? undefined : mine ? "Time left for your move" : "Time left for the enemy's move"}>
                  {onlineDot(side)}
                  <b style={{ color: sideInk(side) }}>{mine ? "You" : foeName}</b>
                  {mine && linkText && <span className="md-muted"> {linkText}</span>}
                  {d !== null ? (
                    <>
                      {" "}
                      <ClockIcon /> {timeLeft(d, now)}
                    </>
                  ) : (
                    !mine && foeOnline !== null && <span className="md-muted"> {foeOnline ? "online" : "offline"}</span>
                  )}
                </span>
              );
            })}
          </div>
        )}
      </div>}

      <main className="md-main">
        <MapView
          state={shown}
          scenario={sc}
          picks={inReplay ? undefined : leadPicks}
          targets={inReplay ? [] : driving ? retreat!.hexes : pendingTargets}
          targetKind={driving ? "move" : pending && !inReplay ? (isAttack || isAim || isBlast ? "attack" : "move") : null}
          immune={inReplay ? undefined : immune}
          chosenHex={inReplay ? null : chosenHex}
          route={!inReplay && !driving && route ? [actor!.hex, ...route] : undefined}
          focusHex={driving ? routedUnit!.hex : !inReplay && actor && actor.hex >= 0 ? actor.hex : null}
          // In the tutorial the coach's spotlight shows the way: the map holds still under it.
          followFocus={myTurn && !tutStep}
          inspectHex={inspect}
          onHexTap={onHexTap}
          // Each step of the tutorial begins with the whole map, however the player left it.
          wholeAt={tutStep ? tutIndex : undefined}
          // The tutorial's spotlight points at places on the flat map.
          table={!tutStep}
          turned={mapTurned}
          onTurn={!tutStep ? turnMap : undefined}
          previous={inReplay ? (replaySteps[replayIndex - 1] ?? null) : undefined}
        />
        {cues.banner && (
          <div key={cues.banner.n} className="md-round-banner" aria-live="polite">
            {look !== "nu" ? <RoundToast {...cues.banner} side={viewer} /> : <>
            <b>Round {cues.banner.round}</b>
            <span>
              {cues.banner.first ? "The battle begins: draw 4 cards" : "Draw 4 new cards"}
              {cues.banner.reshuffled ? " · your discard pile is shuffled into a new deck" : ""}
            </span>
            </>}
          </div>
        )}
        {look !== "nu" && !barAway && !lookingBack && (
          <BattleToasts look={look} events={shown.events} id={bannerKey} ctx={{ sc, viewer, again: inReplay, you: mode === "ai" && !inReplay, state: shown }} />
        )}
        {look === "nu" && rows.length > 0 && !barAway && !lookingBack && (
          <div key={bannerKey} className="md-banner" role="status">
            {rows}
          </div>
        )}
        {inspectBox}
        {net && netError && (
          <div className={`md-net-error${look !== "nu" ? " tt-net" : ""}`} role="alert">
            {look !== "nu" && <NoLink />}
            <span>{netError}</span>
            <button className="md-icon" onClick={() => setNetError(null)} aria-label="Dismiss" title="Dismiss"><Sign of="close" /></button>
          </div>
        )}
        <div className={`md-tools${easy || (lookingBack) ? " md-tools-easy" : ""}`} data-tut={wide ? undefined : "tools"}>
          {!wide && <button className="md-forces-btn" onClick={() => setDrawer(true)} aria-label="Forces" title="Forces: every unit's cards, in play, in reserve and lost" data-tut="forces">
            <Sign of="helm" size={24} />
            <span>Forces</span>
          </button>}
          {lookingBack && !wide && (
            <>
              <button aria-pressed={back.time} onClick={() => setBackView({ time: !back.time })} aria-label="Timeline" title="Timeline">
                <TimelineSign />
                <span>Timeline</span>
              </button>
              <button aria-pressed={back.log} onClick={() => setBackView({ log: !back.log })} aria-label="Log" title="Log">
                <Sign of="log" size={24} />
                <span>Log</span>
              </button>
            </>
          )}
          {!lookingBack && (
            <button
              onClick={() => {
                setSel(null);
                clearChoice();
                setInspect(null);
                setPileOpen(false);
                setLogOpen(false);
                setChatOpen(false);
                void startAnalyse();
              }}
              className="md-log-btn"
              disabled={analyseBusy}
              // Still takes a tap: it then says why there is nothing to see.
              aria-disabled={nothingYet || undefined}
              aria-label="History"
              title="History: look back at every order"
            >
              <Sign of="history" size={24} />
              <span>{analyseBusy ? "Loading" : "History"}</span>
            </button>
          )}
          {net && (
            <button
              className="md-chat-btn"
              onClick={() => {
                setSel(null);
                clearChoice();
                setLogOpen(false);
                setPileOpen(false);
                setChatOpen((o) => !o);
              }}
              aria-pressed={chatOpen}
              aria-label={chatUnread ? "Chat: new message" : "Chat"}
              title="Chat with your opponent"
            >
              <Sign of="chat" size={24} />
              <span>Chat</span>
              {chatUnread && <i className="md-dot" aria-hidden="true" />}
            </button>
          )}
        </div>

        <Slide show={!!panel && !inReplay && !pileOpen && (wide || (!logOpen && !chatOpen))} from="bottom">
          {panel}
        </Slide>
        <Slide show={pileOpen && !needHandover} from="bottom" className="md-sheet-tall md-cardpile-sheet">
          <PileView discard={myTable.discard} played={myTable.played} deck={myTable.deck.length} side={viewer} easy={easy} onInfo={(type) => setInfo({ type, side: viewer })} onClose={() => setPileOpen(false)} />
        </Slide>
        {piles === "map" && (
          <div className={`md-map-piles${inReplay ? " md-map-piles-replay" : ""}${easy ? " md-piles-easy" : ""}`}>
            {deckPile}
            {discardPile}
          </div>
        )}
        {net && (
          <Slide show={chatOpen && !wide} from="bottom" className="md-sheet-tall md-chat-sheet">
            {chatPanel}
          </Slide>
        )}
        {noHistory > 0 && !chatToast && (
          <div key={noHistory} className={`md-chat-toast md-no-history${look !== "nu" ? " tt-flat" : ""}`} role="status">
            {look !== "nu" ? <NoHistoryToast /> : <><b>No history yet.</b> You can look back at the battle once the first bids are revealed.</>}
          </div>
        )}
        {chatToast && !chatOpen && (
          <button
            className={`md-chat-toast${look !== "nu" ? " tt-flat" : ""}`}
            onClick={() => {
              setLogOpen(false);
              setChatOpen(true);
            }}
            aria-label={`New message from ${chatName(net!.view, chatToast.side)}: ${chatToast.text}. Open the chat`}
          >
            {look !== "nu" ? <ChatToast side={chatToast.side} name={chatName(net!.view, chatToast.side)} text={chatToast.text} /> : <><b style={{ color: sideInk(chatToast.side) }}>{chatName(net!.view, chatToast.side)}</b> {chatToast.text}</>}
          </button>
        )}
        {lookingBack && !pileOpen && !chatOpen && (wide ? !logOpen && <div className="st-over">{storyPanel(true)}</div> : storyPanel(true))}
        <Slide show={catching && inReplay && !pileOpen} from="bottom">
          <div className="md-panel md-replay md-missed">
            <p>
              <b>While you were away</b> <span className="md-muted">· round {shown.round} · {stepsLeft ? `${stepsLeft} more` : "the last one"}</span>
            </p>
            <button className="md-btn md-primary" onClick={caughtUp} title="To the battle as it is now">Skip</button>
          </div>
        </Slide>
      </main>

      <footer className="md-bottom">
        <div className={`md-hand-area md-piles-${piles}${inReplay ? " md-hand-off" : ""}${easy ? " md-piles-easy" : ""}`}>
          {piles === "bar" && <PileBar deck={myTable.deck.length} cards={myTable.discard} side={viewer} open={pileOpen} onOpen={togglePile} />}
          <div
            className="md-hand"
            ref={handBox}
            aria-label="Your hand"
            data-tut="hand"
            style={{ "--deal-delay": `${cues.dealDelay}s` } as React.CSSProperties}
          >
            {piles === "hand" && <div className="md-piles-col">{deckPile}{discardPile}</div>}
            {bidCard && <CardFace card={bidCard} side={viewer} dim tag="Your bid" />}
            {myTable.hand.map((card) => (
              <CardFace
                key={card.id}
                card={card}
                side={viewer}
                selected={card.id === sel}
                deal={inReplay ? undefined : cues.dealt.get(card.id)}
                dim={!tutAllows(card)}
                onClick={() => {
                  if (inReplay || !tutAllows(card) || driving) return;
                  clearChoice();
                  setInspect(null);
                  setLogOpen(false);
                  setChatOpen(false);
                  setPileOpen(false);
                  setSel(card.id === sel ? null : card.id);
                }}
              />
            ))}
            {!myTable.hand.length && !bidCard && <p className="md-muted md-hand-empty">No cards in hand.</p>}
          </div>
        </div>
        <RisenCard show={!!openCard && !inReplay && !pileOpen && (wide || (!logOpen && !chatOpen))} id={sel} fate={(id) => {
          const me = game.players[viewer];
          if (game.bids[viewer]?.id === id || me.hand.some((c) => c.id === id)) return "hand";
          return [...me.played, ...me.discard].some((c) => c.id === id) ? "pile" : "reserve";
        }}>
          {openCard}
        </RisenCard>
      </footer>

      {wide ? (
        // A wide screen: a column of its own beside the map, with Forces, the log and (online) the chat as tabs.
        <aside className="md-dock" aria-label="Forces, log and chat">
          <div className="md-dock-tabs" role="tablist" data-tut="tools">
            <button role="tab" aria-selected={!logOpen && !chatOpen} onClick={() => (setLogOpen(false), setChatOpen(false))}>
              Forces
            </button>
            <button role="tab" aria-selected={logOpen} onClick={() => (setChatOpen(false), setLogOpen(true))}>
              Log
            </button>
            {net && (
              <button role="tab" aria-selected={chatOpen} onClick={() => (setLogOpen(false), setChatOpen(true))}>
                Chat{chatUnread && <i className="md-dot" aria-hidden="true" />}
              </button>
            )}
          </div>
          <div className="md-dock-body">
            {chatOpen && chatPanel ? chatPanel : logOpen ? storyPanel(false) : <Forces game={table} viewer={viewer} when={tableWhen} onInfo={(type, side) => setInfo({ type, side })} />}
          </div>
        </aside>
      ) : (
        <>
          <aside className={drawer ? "md-side md-side-open" : "md-side"} aria-hidden={!drawer}>
            <header>
              <h2>Forces</h2>
              <button className="md-icon md-side-close" onClick={() => setDrawer(false)} aria-label="Close" title="Close Forces"><Sign of="close" /></button>
            </header>
            <Forces game={table} viewer={viewer} when={tableWhen} onInfo={(type, side) => setInfo({ type, side })} />
          </aside>
          <div className={drawer ? "md-scrim md-scrim-on" : "md-scrim"} onClick={() => setDrawer(false)} />
        </>
      )}
      {spot && <Spotlight selector={spot} />}
      {guide}

      {reinforce && selCard && (
        <ReinforceDialog
          game={game}
          side={viewer}
          title={reinforce.spec.name}
          max={reinforce.spec.n ?? 1}
          pool={reinforce.pool}
          preset={tutAsks && tutStep!.picks && (!tutStep!.card || selCard.type === tutStep!.card) ? tutStep!.picks : undefined}
          onClose={() => setReinforce(null)}
          onConfirm={(picks) => dispatch({ t: "play", side: viewer, cardId: selCard.id, act: "reinforce", picks })}
        />
      )}
      {menu && (
        <Modal title="Menu" onClose={() => setMenu(false)}>
          <div className="md-menu" onClick={() => setMenu(false)}>
            <button onClick={() => setDialog("rules")}>Rulebook</button>
            {net && <button onClick={() => setDialog("links")}>Links for this battle</button>}
            <button onClick={() => setDialog("settings")}>Settings</button>
            <button onClick={() => setDialog("feedback")}>Send feedback</button>
            {!isStandalone() && <button onClick={() => setDialog("install")}>Add to Home Screen</button>}
            <button onClick={openNews}>What's new</button>
            <button onClick={() => setDialog("about")}>About Mordaunted</button>
            {net ? (
              net.view.status === "playing" && <button className="md-menu-danger" onClick={() => setDialog("resign")}>Yield the field (resign)</button>
            ) : (
              <button className="md-menu-danger" onClick={() => setDialog("new")}>{saved?.tutorial ? "End the tutorial battle" : "End this battle"}</button>
            )}
            <button onClick={() => backToCamp()}><Sign of="back" /> Back to camp{othersWaiting ? ` (${othersWaiting} waiting)` : ""}</button>
          </div>
        </Modal>
      )}
      {info && (
        <Modal title={`${SIDES[info.side].name} ${cardDef(info.type, info.side).name}`} onClose={() => setInfo(null)}>
          <CardInfo type={info.type} side={info.side} />
        </Modal>
      )}
      {dialog !== null && typeof dialog === "object" && "score" in dialog && (
        <Modal title="Victory points" onClose={() => setDialog(null)}>
          <ScoreInfo sc={sc} state={shown} side={dialog.score} viewer={mode === "ai" || net ? viewer : null} />
        </Modal>
      )}
      {dialog !== null && typeof dialog === "object" && "pinned" in dialog && (
        <Modal title="Pinned" onClose={() => setDialog(null)}>
          <p>
            <b style={{ color: sideInk(dialog.pinned) }}>{SIDES[dialog.pinned].name}</b> has no {lookName("rifles", dialog.pinned)} on the board.
          </p>
          <ul className="md-bullets">
            {sc.pinWins ? (
              <li>On this battlefield a pinned side loses at once.</li>
            ) : (
              <li>A pinned side plays on: it loses nothing yet.</li>
            )}
            <li>Reinforce brings infantry back at the camp.</li>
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
            <b style={{ color: sideInk(holder) }}>{holder === viewer && mode === "ai" ? "You hold" : `${SIDES[holder].name} holds`} the initiative.</b>
          </p>
          <ul className="md-bullets">
            <li>Each round both sides bid one card: the highest initiative number gives orders first.</li>
            <li>On a tie, the holder goes first.</li>
            <li>A bid card is discarded; its actions are not used.</li>
            <li>
              On {sc.name}{" "}
              {sc.initiative !== undefined ? (
                <>
                  the <b style={{ color: sideInk(sc.initiative) }}>{SIDES[sc.initiative].name}</b> holds it at the start of the battle.
                </>
              ) : (
                <>chance decides who holds it at the start of the battle.</>
              )}
            </li>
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
        <Modal title={saved?.tutorial ? "End the tutorial battle?" : "End this battle?"} onClose={() => setDialog(null)}>
          <p>The battle stops here and is not kept. You go back to camp, where you can begin a new battle or the tutorial.</p>
          <div className="md-row">
            <button className="md-btn" onClick={() => setDialog(null)}>Keep playing</button>
            <button className="md-btn md-primary md-danger" onClick={() => { setDialog(null); setSaved(null); localStorage.removeItem(STORAGE_KEY); backToCamp("skirmish"); }}>
              End battle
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
              className="md-btn md-primary md-danger"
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
      {dialog === "links" && net && (
        <Modal title="Links for this battle" onClose={() => setDialog(null)}>
          <BattleLinks entry={net.entry} view={net.view} />
        </Modal>
      )}
      {needHandover && (
        <div className="md-backdrop md-handover">
          <div className="md-modal">
            <div className="md-modal-body">
              <h2 style={{ color: sideInk(viewer) }}>{SIDES[viewer].name}'s turn</h2>
              <p>Pass the device to the player of the {SIDES[viewer].full}. {game.phase === "bid" ? "Time to bid for initiative." : "Time to give orders."}</p>
              <button className="md-btn md-primary md-block" onClick={() => { setHandover(viewer); setSel(null); clearChoice(); }}>
                I lead the {SIDES[viewer].name}: show my hand
              </button>
            </div>
          </div>
        </div>
      )}
      {game.phase === "over" && !overSeen && !settling && !catching && (
        <Modal title={mode === "ai" || net ? (game.winner === viewer ? "Victory" : "Defeat") : `${SIDES[game.winner!].name} wins`} onClose={() => setOverSeen(true)}>
          <p>
            Final control: <b style={{ color: sideInk(0) }}>{SIDES[0].name} {game.players[0].vp}</b> : <b style={{ color: sideInk(1) }}>{game.players[1].vp} {SIDES[1].name}</b> after {game.round} rounds
            {playMs !== null ? ` and ${playingTimeText(playMs)}` : ""}.
          </p>
          <p className="md-muted">{game.log[game.log.length - 1]?.text}</p>
          <div className="md-row">
            {net ? (
              <>
                <button className={canRematch ? "md-btn" : "md-btn md-primary"} onClick={() => backToCamp()}>
                  Back to camp
                </button>
                {canRematch && (
                  <button className="md-btn md-primary" disabled={netBusy} onClick={() => void rematch()}>
                    {rematchText}
                  </button>
                )}
              </>
            ) : (
              <>
                <button className="md-btn" onClick={() => backToCamp()}>
                  Back to camp
                </button>
                <button className="md-btn md-primary" onClick={() => { setSaved(null); localStorage.removeItem(STORAGE_KEY); backToCamp("skirmish"); }}>
                  New battle
                </button>
              </>
            )}
          </div>
          {canRematch && (
            <p className="md-muted md-note">
              {rematchAsked ? `${foeName} wants a rematch. ` : ""}In a rematch you swap sides: you lead the {SIDES[foe].name}.
            </p>
          )}
          {!net && saved && !saved.tutorial && <CopyRecord record={() => battleRecord(saved)} />}
        </Modal>
      )}
    </div>
  );
}

export default MordauntedGame;
