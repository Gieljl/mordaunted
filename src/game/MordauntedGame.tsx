/** @jsxImportSource ./words */
import * as React from "react";
import { sideInk, useThemeChoice } from "./theme";
import "../fonts.css";
import "../style/tokens.css";
import "./mordaunted.css";
import "./buttons.css";
import { DeckPile, DiscardPile, PileBar, PileView, PlayedCards } from "./Piles";
import { usePileStyle } from "./pileStyle";
import {
  CardType,
  coverLabel,
  goalOf,
  Side,
  TERRAIN,
  UnitId,
  distance,
  isGiant,
  kindOf,
  other,
  ControlRule,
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
  attackOdds,
  blastTargets,
  controlRule,
  withControlRule,
  withRules,
  isPinned,
  newGame,
  newPaths,
  routeOf,
  scoutCost,
  strength,
  unitsAt,
  unitOf,
  waypoints,
} from "./engine/engine";
import { aiAction } from "./engine/ai";
import { giantRule, actName, cardDef, lookName, SIDES, getScenario, cardOptions, plain, say, useWorld } from "./world";
import { think } from "./ai/think";
import { playingTime } from "./playTime";
import { Seen, reportBattle, reportDue } from "./battleStats";
import { countPlayer } from "./playerCount";
import { ActChip, CardIcon, DieIcon, FactionMark, GiantMark, } from "./Glyph";
import { ActStamp } from "./ActIcon";
import { DefenceSum } from "./Dice";
import { OrderCard, OrderLine, OrderNote } from "./OrderCard";
import { reduceMotion } from "./AttackFx";
import { ATTACK_END, lateBy } from "./attackAnim";
import { type Beside, MapView } from "./MapView";
import { startsAbove } from "./facing";
import { TUTORIAL, cardTypeOf, furthest, goToStep, stepIn } from "./tutorial";
import { RoundMark, type SideStatus, type Status, StatusBar, type TimeLeft } from "./StatusBar";
import { StepList, TutorialGuide } from "./TutorialGuide";
import { useTutorialLock } from "./useTutorialLock";
import { Spotlight } from "./Spotlight";
import {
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
  syncBadge,
  reusePush,
  saveGame,
  setPlayerName,
  sortGames,
  timeLeft,
  badgeCount,
  badgeGames,
  unreadChat,
  watchGames,
} from "./online";
import { FeedbackForm, deviceDetails } from "./Feedback";
import { DEFAULT_LEVEL } from "./ai/index";
import { FindPlayers, type Found } from "./FindPlayers";
import { storeCampChoice, storedCampChoice } from "./campChoice";
import { drawing } from "./errorReport";
import { ChatPanel, chatName } from "./Chat";
import { BackupLink, BackupScreen, BattleLinks, JoinBox, JoinScreen, Lobby, OnlineSettings, SeatScreen } from "./OnlineScreens";
import { ButtonGuide, SettingsPanel } from "./Settings";
import { Rules } from "./Rulebook";
import { Release, latestReleases, markNewsSeen, newsOnOpening } from "./news";
import { battleLog, retell, stopsOf } from "./logRows";
import { setBackView, useBackView } from "./lookBack";
import { useCardSwipe, useHandGlide } from "./cardMotion";
import { ThrownCards, usePiles } from "./ToPile";
import { DealtCards, Mixes } from "./DealFx";
import { useDeal } from "./deal";
import { FoeCards, foeTable, useFoeTable } from "./FoeCards";
import { useUntilLanded, withLying } from "./untilLanded";
import { OpenCard, RisenCard } from "./RisenCard";
import { Sign } from "./Sign";
import { Story } from "./Story";
import { AddToHome } from "./AddToHome";
import { BattleToasts, ChatToast, DiceLookingBack, NoHistoryToast, RoundToast, toastNotes } from "./Toasts";
import { useFootRoom } from "./footRoom";
import { resumeAt } from "./versionCheck";
import { About } from "./About";
import { useAudioUnlock, useBattleMusic, useBattleSounds, useEndSound, useRoundCues, useStepSounds } from "./battleSound";
import { playSfx } from "./playSfx";
import { storeReinforcements, storedReinforcements } from "./ReinforcementsPicker";
import { ControlRulePicker, storeControl, storedControl } from "./ControlRulePicker";
import { AttackRoll } from "./AttackRoll";
import { BattleEnd } from "./BattleEnd";
import { useBattleKeys } from "./battleKeys";
import { BattleMenu } from "./BattleMenu";
import { CardFace } from "./CardFace";
import { CardInfo } from "./CardInfo";
import { cardName } from "./CardPicture";
import { Forces } from "./ForcesTable";
import { Handover } from "./Handover";
import { HexNote } from "./HexNote";
import { lastMove } from "./lastMove";
import { Crowd } from "./crowd";
import { Modal, useEscape } from "./Modal";
import { NewsDialog } from "./NewsDialog";
import { OPENED_FOR_TUTORIAL, OPENED_ON_TAB, OPENED_TO_CONTINUE, OPENED_TO_FIND, SHARED_NO_LINK, TUTORIAL_DONE_KEY, inTutorial, loadTutorialDone, newTutorialSave, opening } from "./opening";
import { ARMY_KEY, LEVEL_KEY, levelOf } from "./opponent";
import { ReinforceOrder } from "./ReinforceOrder";
import { STORAGE_KEY, Saved, commit, withoutLast } from "./saved";
import { ScoreInfo } from "./ScoreInfo";
import { type CampTab, Setup, type StartChoice } from "./Setup";
import { Sheet } from "./Sheet";
import { Slide } from "./Slide";
import { InitiativeInfo, PinnedInfo } from "./TopBarInfo";
import { UnitState } from "./UnitState";
import { useSettling } from "./useSettling";
import { useScore } from "./bannerAnim";
import { useMapLook } from "./mapLook";
import { EdgeSign, SupplyOnTable, SupplyStacks, stacksOf, supplyCount, useSupplySwipe } from "./Supply";
import { useEdgeLook } from "./edgeLook";

// What other files and the tests use from here.
export { useEscape } from "./Modal";
export type { CampTab } from "./Setup";
export type { Mode, Saved } from "./saved";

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

/** How long the coach waits, once the enemy's turn is over, before it goes on: its last order stays in view that long. */
const TUTORIAL_LINGER = 2500;
/** The pause before each order of the enemy in the tutorial: time to read the one before it. */
const TUTORIAL_PACE = 2800;

/** A chance in whole percent; never 100% (nor 0%): a roll is never certain. */
const pct = (x: number) => `${Math.min(99, Math.max(1, Math.round(x * 100)))}%`;

// ------------------------------------------------------------ main screen

export function MordauntedGame({ onExit }: { onExit: () => void }) {
  // Light or dark, as chosen in Settings: puts the theme on the page.
  useThemeChoice();
  // The names and the drawings of the world chosen there: everything on screen is made again for another one.
  const world = useWorld();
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
  /** Lead (Drive) or Rouse (Goad) is chosen: first the unit to move, or the giants, then the hex (then `pending` is their option). */
  const [leadOn, setLeadOn] = React.useState(false);
  const [chosenHex, setChosenHex] = React.useState<number | null>(null);
  /** The scouts' Dash of 2: the hex they pass through on the way to the chosen one. */
  const [chosenVia, setChosenVia] = React.useState<number | null>(null);
  const [reinforce, setReinforce] = React.useState<Option | null>(null);
  const [inspect, setInspect] = React.useState<number | null>(null);
  /** For Lead and Rouse: the hex with several units to choose from. */
  const [leadAt, setLeadAt] = React.useState<number | null>(null);
  const [drawer, setDrawer] = React.useState(false);
  const [menu, setMenu] = React.useState(false);
  // What's new since this device last opened the game: shown once, on the start screen.
  const [news, setNews] = React.useState<Release[]>(() => newsOnOpening(OPENED_FOR_TUTORIAL || OPENED_TO_FIND || open.askTutorial));
  const [dialog, setDialog] = React.useState<
    null | "rules" | "giants" | "settings" | "guide" | "tutorial" | "steps" | "leave" | "news" | "about" | "install" | "new" | "init" | "resign" | "links" | "feedback" | "open" | "backup" | "find" | { score: Side }
  >(open.askTutorial ? "tutorial" : OPENED_TO_FIND ? "find" : news.length ? "news" : null);
  const openNews = () => {
    setNews(latestReleases());
    setDialog("news");
  };
  React.useEffect(() => {
    if (dialog === "news") markNewsSeen();
  }, [dialog]);
  // The tutorial or continue link (or shared text without an invite) has done its work: a reload shows the game as it is.
  React.useEffect(() => {
    if (OPENED_FOR_TUTORIAL || OPENED_TO_CONTINUE || OPENED_ON_TAB || OPENED_TO_FIND || SHARED_NO_LINK) clearUrl();
  }, []);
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
  const mainBox = React.useRef<HTMLElement>(null);
  useFootRoom(mainBox);
  useHandGlide(handBox);
  useCardSwipe(handBox);
  const [chatOpen, setChatOpen] = React.useState(false);
  /** The discard pile laid open over the map. */
  const [pileOpen, setPileOpen] = React.useState<"pile" | "played" | "foe" | null>(null);
  /**
   * The reserves of both sides lie on the table beside the board, the player's own right of it and the enemy's left
   * (`supplies` in MapView.tsx): the one the map has been brought to, by the button or a swipe from the edge. The 3D
   * table has no room beside its board: there the button opens them as a sheet.
   */
  const [supplyAt, setSupplyAt] = React.useState<Beside | null>(null);
  const table3d = useMapLook().table;
  /** PROPOSAL: a sign at the edges of the map in place of the button (edgeLook.ts). */
  const edgeLook = useEdgeLook();
  /** The button of the reserve is there: not in History and not once the battle is over. */
  const supplyBtn = React.useRef(false);
  /**
   * The sheet over the map (Sheet.tsx): one at a time, and a card's details over the one they were opened from.
   * On a wide screen Forces, the log and the chat have a column of their own beside the map.
   */
  const sheet = info ? "details" : pileOpen ? pileOpen : wide ? null : chatOpen ? "chat" : drawer ? "forces" : null;
  const closeSheets = () => {
    setInfo(null);
    setPileOpen(null);
    setDrawer(false);
    setSupplyAt(null);
    if (wide) return;
    setLogOpen(false);
    setChatOpen(false);
  };
  /** The button of a sheet opens it, and closes it again. What was chosen for an order stays chosen under it. */
  const toggleSheet = (to: "pile" | "played" | "foe" | "chat" | "forces") => {
    setInspect(null);
    closeSheets();
    if (sheet === to) return;
    if (to === "pile" || to === "played" || to === "foe") setPileOpen(to);
    else if (to === "chat") setChatOpen(true);
    else setDrawer(true);
  };
  /** The map goes to a reserve (the button, a swipe from the edge, a tap on one that lies in sight), or back from it (null). */
  const goSupply = (to: Beside | null) => {
    if (to === supplyAt) return;
    if (to) {
      setInspect(null);
      closeSheets();
    }
    setSupplyAt(to);
  };
  useSupplySwipe(mainBox, true, () => supplyBtn.current && supplyAt !== "mine" && goSupply(supplyAt ? null : "mine"));
  const piles = usePileStyle();
  /** My discard pile as it lay before it was shuffled. */
  const lastPile = React.useRef<Card[]>([]);
  /** The opponent's newest line, shown briefly over the map while the chat is closed. */
  const [chatToast, setChatToast] = React.useState<ChatMessage | null>(null);
  /** Online: every earlier position of the open battle, fetched for analysis. */
  const [netHistory, setNetHistory] = React.useState<{ id: string; version: number; steps: GameState[]; moves?: number } | null>(null);
  const [analyseBusy, setAnalyseBusy] = React.useState(false);
  /** Index into the replay steps, or null when playing live. */
  const [replay, setReplay] = React.useState<number | null>(null);
  /** Counts the taps on Analyse while there is nothing to look back on yet: the note about it shows, 0 when it is away. */
  const [noHistory, setNoHistory] = React.useState(0);
  React.useEffect(() => {
    if (!noHistory) return;
    const t = window.setTimeout(() => setNoHistory(0), 5000);
    return () => window.clearTimeout(t);
  }, [noHistory]);

  // ---- online play: the open battle, its live link and this device's list of battles
  const [net, setNet] = React.useState<{ entry: OnlineEntry; view: MatchView } | null>(null);
  const [link, setLink] = React.useState<LinkStatus>("connecting");
  /** Online: the opponent has this battle on screen (null: not known). */
  const [foeOnline, setFoeOnline] = React.useState<boolean | null>(null);
  /** What the status bar told last, and of which online battle. */
  const lastStatus = React.useRef<{ of: string; status: Status } | null>(null);
  const [onlineList, setOnlineList] = React.useState<OnlineEntry[]>(() => sortGames(listGames()));
  const [name, setNameState] = React.useState(playerName);
  const setName = (n: string) => {
    setNameState(n);
    setPlayerName(n);
  };
  /** The tab the camp opens on next ("New online battle" opens it on Online, Back to camp on Battles). */
  const [startTab, setStartTab] = React.useState<CampTab | null>(SHARED_NO_LINK || OPENED_TO_FIND ? "online" : OPENED_ON_TAB);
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
  /** Back after being away: History opens at the first of the opponent's orders this device has not shown (its step), and plays from there. */
  const [missed, setMissed] = React.useState<number | null>(null);
  const [playing, setPlaying] = React.useState(false);
  const catching = missed !== null;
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
    setNetHistory({ id: entry.id, version: h.version, steps: h.steps, moves: view.moves });
    setReplay(first);
    setMissed(first);
    setPlaying(true);
    return true;
  }, []);

  const openOnline = React.useCallback(
    async (entry: OnlineEntry) => {
      setNetBusy(true);
      setNetError(null);
      try {
        const view = await api.get(entry);
        const behind = await playMissed(entry, view);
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
        if (!behind) {
          setReplay(null);
          setMissed(null);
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
    setMissed(null);
    setNetError(null);
    setInSetup(true);
    setOnlineList(sortGames(listGames()));
  };

  /** The one way out of a battle: back to the camp, on the tab given (the battles in progress unless said otherwise). */
  const backToCamp = (tab: CampTab = "battles") => {
    setStartTab(tab);
    setMenu(false);
    closeSheets();
    if (net) leaveOnline();
    else setInSetup(true);
  };

  // The badge on the app icon starts from the battles as stored (each refresh of them updates it).
  React.useEffect(() => {
    if (onlineAvailable) void syncBadge();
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
        const behind = !looking.current && (await playMissed(entry, view));
        if (live && !behind && view.moves !== undefined) markSeen(entry.id, view.moves);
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

  /** Makes an online battle and goes to it. False when that did not work: netError says why. */
  const createOnline = async (choice: StartChoice): Promise<boolean> => {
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
      return true;
    } catch (e) {
      setNetError(errText(e));
      return false;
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

  /** A battle from the waiting room: first what it is, as with an invite. */
  const takeOpen = (g: OpenBattle) => {
    setStartTab("online");
    setInvitePreview(null);
    setInvite({ id: g.id, invite: g.invite, board: true });
  };

  /** Find players: to whoever waits, or a battle of my own on the board, as the last one was picked in the camp. */
  const found = async (f: Found) => {
    setStartTab("online");
    if ("post" in f) {
      const last = storedCampChoice();
      storeCampChoice({ ...last, clock: f.post, open: true });
      if (!(await createOnline({ scenario: last.scenario, mode: "online", clock: f.post, side: last.side, level: DEFAULT_LEVEL, control: storedControl(), reinforcements: storedReinforcements(), open: true }))) return;
    } else if ("take" in f) takeOpen(f.take);
    else void openOnline(f.mine);
    setDialog(null);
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
    setMissed(null);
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

  /** A link pasted under Open a link: leave the battle on screen for it. */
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
    setLeadAt(null);
    setChosenHex(null);
    setChosenVia(null);
    setChosenTarget(null);
    setReinforce(null);
    setWhy(null);
  };
  // An order that waits for Confirm keeps the names of the world it was chosen in: choose it again.
  React.useEffect(clearChoice, [world]);
  /** Begin a battle on this device. */
  const begin = (battle: Pick<Saved, "mode" | "start" | "ai" | "me">) => {
    setSaved({ ...battle, actions: [], game: battle.start, startedAt: Date.now(), times: [] });
    setReplay(null);
    setHandover(0);
    setOverSeen(false);
    setSel(null);
    setInspect(null);
    closeSheets();
    clearChoice();
    setInSetup(false);
  };
  /** The battle that has just ended, from the start: the same battlefield, rules, opponent and army, with new cards and dice. */
  const playAgain = ({ mode, start, game, ai, me }: Saved) =>
    begin({
      mode,
      start: newGame(start.scenarioId, (Math.random() * 2 ** 31) | 0, { control: controlRule(game), reinforcements: !!start.reinforcements }),
      ...(ai !== undefined ? { ai } : {}),
      ...(me !== undefined ? { me } : {}),
    });
  useBattleKeys();
  // Escape, once no dialog (the menu is one too) is open: a panel, the log or chat, the choice on the map, then the chosen card.
  useEscape(() => {
    if (sheet === "details") setInfo(null);
    else if (sheet) closeSheets();
    else if (supplyAt) setSupplyAt(null);
    else if (logOpen) setLogOpen(false);
    else if (chatOpen) setChatOpen(false);
    else if (inspect !== null) setInspect(null);
    else if (pending || leadOn || reinforce) clearChoice();
    else if (sel !== null) setSel(null);
    else if (replay !== null) exitReplay();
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
    // The order is given: a stamp, before what comes of it is heard.
    playSfx("confirm");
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
  drawing(inSetup && !net ? null : game, session?.tutorial ? "tutorial" : mode);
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
      else {
        // The last attack plays out first: all its dice, and time to read what came of it.
        const attacks = game.events.flatMap((e) => (e.kind === "attack" ? [e] : []));
        const wait = attacks.length ? (ATTACK_END + lateBy(attacks)) * 1000 : 1500;
        timer = window.setTimeout(play, Math.max(0, wait - (Date.now() - asked)));
      }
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
      // A change of the rules during the battle applies from the action it came before.
      for (const r of rules) if (r.at === i) s = withRules(s, r);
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
  const story = React.useMemo(() => (session && analysing ? retell(replaySteps, session.game, net ? null : session.start) : []), [session, analysing, replaySteps, net]);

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

  // The bar of what just happened (by the events it shows) that made way, for the tutorial coach or for History: it does not come back.
  const bannerGone = React.useRef<GameState["events"] | null>(null);
  /** Out of History, to the battle as it is now. What was missed then counts as seen. */
  const exitReplay = () => {
    // The last of the missed orders was just on the map: its message does not come up again over the live battle.
    if (missed !== null) bannerGone.current = game?.events ?? null;
    setMissed(null);
    setReplay(null);
  };

  // Coming back to an online battle: the missed orders follow each other by themselves, and after the last one it is
  // the battle again. A player who takes over (Pause, an arrow) goes there in their own time.
  const stops = React.useMemo(() => (catching ? stopsOf(battleLog(story), replaySteps.length) : []), [catching, story, replaySteps]);
  const nextStop = catching && replay !== null ? stops.find((s) => s > replay) : undefined;
  // As it is when the clock below runs out: an order that came in meanwhile is on its way then, and goes first.
  const caughtUp = React.useRef(() => {});
  caughtUp.current = () => {
    if ((net?.view.moves ?? 0) <= (netHistory?.moves ?? 0)) exitReplay();
  };
  React.useEffect(() => {
    if (!catching || !playing || replay === null || !replaySteps.length) return;
    const attacks = replaySteps[Math.min(replay, replaySteps.length - 1)].events.flatMap((e) => (e.kind === "attack" ? [e] : []));
    const wait = attacks.length ? (ATTACK_END + lateBy(attacks)) * 1000 + 900 : 2200;
    const t = window.setTimeout(() => (nextStop === undefined ? caughtUp.current() : setReplay(nextStop)), wait);
    return () => window.clearTimeout(t);
  }, [catching, playing, replay, replaySteps, nextStop]);
  // What the opponent does meanwhile follows on it.
  React.useEffect(() => {
    if (!catching || !net || netHistory?.id !== net.entry.id || (net.view.moves ?? 0) <= (netHistory.moves ?? 0)) return;
    let live = true;
    const { entry, view } = net;
    api.history(entry).then(
      (h) => {
        if (!live || !h.at) return;
        setNetHistory({ id: entry.id, version: h.version, steps: h.steps, moves: view.moves });
        if (nextStop === undefined) setPlaying(true);
      },
      () => undefined,
    );
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [catching, net?.entry.id, net?.view.moves]);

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
  // The homepage tells how many played this week: this device is one of them (playerCount.ts).
  React.useEffect(() => {
    if (battleOn && game.phase !== "over") countPlayer();
  }, [battleOn, game]);
  const viewer: Side = !game
    ? 0
    : net
      ? net.view.side
      : mode === "ai" ? mine : game.phase === "bid" ? (game.bidReady[0] ? 1 : 0) : game.phase === "play" ? game.active : handover;
  const liveCues = battleOn && !replaying;
  // The score on screen: with a banner that is raised it counts along.
  const step = replaying ? Math.min(replay, replaySteps.length - 1) : 0;
  const { points, counts } = useScore(replaying ? replaySteps[step] : battleOn ? game : null, useMapLook().attacks && !reduceMotion(), replaying ? (replaySteps[step - 1] ?? null) : undefined);
  // The music grows fiercer while the enemy gives orders, and a little with every round.
  const intensity = !game
    ? 0.5
    : Math.min(1, (game.phase === "play" ? (game.active === viewer ? 0.55 : 0.85) : 0.4) + Math.min(0.15, game.round * 0.02));
  useBattleMusic(battleOn && game?.phase !== "over", intensity);
  /** One battle from another, whoever looks at it. */
  const battleKey = !session ? "none" : net ? `net:${net.entry.id}` : `local:${startId(session.start)}`;
  // Two players at one device each see the move come to them on the screen that hands the device over: there it is not said.
  useBattleSounds(game, liveCues, battleKey, mode === "hotseat" ? null : viewer);
  // In History every order is heard as it plays out again on screen, by itself ("While you were away") or by hand.
  useStepSounds(replaying ? replaySteps[step] : null, replaying ? (replaySteps[step - 1] ?? null) : null, step, replaying);
  const cueKey = `${battleKey}:${viewer}`;
  // Another battle, another player at this device or the tutorial's next step: the discard pile closes.
  React.useEffect(() => setPileOpen(null), [cueKey, battleOn, handover, saved?.tutorial?.step]);
  // The map goes back from a reserve it was brought to when History opens, or the device goes to the other player.
  React.useEffect(() => setSupplyAt(null), [replaying, battleOn, handover]);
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
  /** My piles and played cards as they lie on the table; on a phone what comes up over the foot of the map lies over them. */
  const onTable = usePiles(battleOn ? game : null, viewer, cueKey, { live: liveCues, covered: !!sheet || (!wide && (sel !== null || logOpen)), roundEnds: !!cues.ending });
  /** The enemy's cards on the table. */
  const foeOnTable = useFoeTable(battleOn ? game : null, other(viewer), cueKey, { live: liveCues, online: !!net, roundEnds: !!cues.ending });
  /** The new cards of both sides, on their way out of the draw piles. */
  const deal = useDeal(battleOn ? game : null, viewer, cueKey, cues.cards, liveCues);
  /** While an attack has not landed, the cards it takes still lie where they lay: the piles and the hand do not give the throw away. */
  const notLanded = useUntilLanded(battleOn ? game : null, viewer, cueKey, liveCues, handBox);
  // The attack or the banner that ends a battle plays out before the outcome covers the map.
  const settling = useSettling(game);
  useEndSound(game?.phase === "over" && !settling, !game || game.winner === null ? null : mode === "hotseat" ? true : game.winner === viewer, liveCues);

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
      const timer = window.setTimeout(next, Math.max(TUTORIAL_LINGER, cues.dealtBy * 1000));
      return () => window.clearTimeout(timer);
    }
  }, [saved, inSetup, net, cues.dealtBy]);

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
    <ControlRulePicker
      value={liveRule}
      set={ruleFixed ? undefined : changeRule}
      note={
        net
          ? "Chosen for the whole battle, for both players."
          : tutorialBattle
            ? "The tutorial is played by the Normandy rule."
            : game?.phase === "over"
              ? "The battle is over."
              : "A change holds from the next order on, for both sides."
      }
    />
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
            rules={rulesSetting || undefined}
            onGuide={() => setDialog("guide")}
            online={onlineAvailable ? <OnlineSettings name={name} setName={setName} /> : undefined}
          />
        </Modal>
      )}
      {dialog === "open" && (
        <Modal title="Open a link" onClose={() => setDialog(null)}>
          <p className="md-muted">An invite, your seat from another device, a link your opponent made to let you back in, or a backup of your battles.</p>
          <JoinBox onLink={openLinkHere} />
          <p className="md-muted md-note">
            If you lost a battle, your opponent can send you a link back to it: <i>Links for this battle</i> in the menu.
          </p>
        </Modal>
      )}
      {dialog === "find" && (
        <Modal title="Find players" onClose={() => setDialog(null)}>
          <FindPlayers own={onlineList} busy={netBusy} error={netError} name={name} setName={setName} onFound={(f) => void found(f)} />
        </Modal>
      )}
      {dialog === "backup" && (
        <Modal title="Back up your battles" onClose={() => setDialog(null)}>
          <BackupLink />
        </Modal>
      )}
      {dialog === "guide" && (
        <Modal title="The buttons" onClose={() => setDialog(null)} wide>
          <ButtonGuide />
        </Modal>
      )}
      {dialog === "news" && <NewsDialog news={news} onRules={() => setDialog("rules")} onClose={() => setDialog(null)} />}
      {dialog === "about" && (
        <Modal title="About Mordaunted" onClose={() => setDialog(null)}>
          <About />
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
          onTake={takeOpen}
          onFind={() => {
            setNetError(null);
            setDialog("find");
          }}
          onForgetOnline={(entry) => {
            // A battle in the waiting room leaves it too: nobody should join a battle its host has dropped.
            if (entry.status === "waiting" && entry.open) return void withdraw(entry);
            forgetGame(entry.id);
            setOnlineList(sortGames(listGames()));
          }}
          onOpenLink={() => setDialog("open")}
          onBackup={() => setDialog("backup")}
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
            begin({ mode: m, start, ...(m === "ai" ? { ai: level, me: side === "random" ? (Math.random() < 0.5 ? 0 : 1) : side } : {}) });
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
  /** The last round still plays out: the bars above the map go on to the next one with its cards. */
  const roundEnds = !inReplay && !!cues.ending;
  /** The cards on the table: those of the battle now, or in Analyse those of the position on screen. */
  const table = inReplay ? replaySteps[replayIndex] : game;
  const tableWhen = inReplay ? `As it was at step ${replayIndex + 1} of ${replaySteps.length}, round ${shown.round}` : undefined;
  const myTable = table.players[viewer];
  const sc = getScenario(game.scenarioId);
  /** Other online battles with something for me (my move, or a chat line I have not read), counted as on the app's icon. */
  const othersWaiting = badgeCount(badgeGames(onlineList.filter((e) => e.id !== net?.entry.id)));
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
  const over = game.phase === "over";
  /** The end screen is there, in the place of the hand, once the last attack has played out; it makes way for History, and on a phone for a sheet. */
  const ended = over && !overSeen && !settling && !catching && !inReplay && (wide || !sheet);
  /** The opponent: their name online, else their army. */
  const foeName = net?.view.names?.[foe] ?? SIDES[foe].name;
  const hand = me.hand;
  const togglePile = () => toggleSheet("pile");
  /** What the piles show, and what lies beside the hand: in Analyse those of that position. */
  /** What an attack that has not landed takes from me, and from the enemy. */
  const [myLoss, foeLoss] = [inReplay ? undefined : notLanded?.losses?.[viewer], inReplay ? undefined : notLanded?.losses?.[foe]];
  /** The cards of both sides as they lie until then: Forces and the hand show these. */
  const cardsNow = !inReplay && notLanded ? notLanded.table : table;
  const pilesHeld = inReplay
    ? { deck: myTable.deck.length, cards: myTable.discard, table: myTable.played.map((card) => ({ card, there: true })) }
    : myLoss ? { ...onTable, deck: onTable.deck + myLoss.deck.length, cards: withLying(onTable.cards, myLoss.discard) } : onTable;
  /** New cards on their way out of the draw piles; until the last round has played out those are still the piles of its end. */
  const [myDeal, foeDeal] = inReplay || cues.ending ? [null, null] : [deal.mine, deal.foe];
  const unmixed = myDeal?.discard(pilesHeld.deck) ?? null;
  const pilesNow = myDeal ? { ...pilesHeld, deck: myDeal.deck(pilesHeld.deck), cards: unmixed === null ? pilesHeld.cards : lastPile.current.slice(0, unmixed) } : pilesHeld;
  if (!myDeal && !inReplay) lastPile.current = pilesNow.cards;
  /** The same of the enemy. */
  const foePiles = { ...((!inReplay && foeOnTable) || foeTable(table, foe, false)) };
  if (foeDeal) {
    const { deck } = foeTable(game, foe, !!net);
    foePiles.deck = foeDeal.deck(deck);
    foePiles.discard = foeDeal.discard(deck) ?? foePiles.discard;
  } else if (foeLoss) {
    foePiles.deck += foeLoss.deck.length;
    foePiles.discard += foeLoss.discard.length;
  }
  const deckPile = <DeckPile count={pilesNow.deck} side={viewer} whole={piles === "map"} />;
  const discardPile = <DiscardPile cards={pilesNow.cards} side={viewer} open={pileOpen === "pile"} whole={piles === "map"} onOpen={togglePile} />;
  const selCard = hand.find((c) => c.id === sel) ?? null;
  const selDef = selCard ? cardDef(selCard.type, viewer) : null;
  const selUnit = selCard && selDef!.role === "unit" ? unitOf(game, viewer, selCard.type as UnitId) : null;
  // Tutorial: the step may ask for one card and certain actions only.
  const tutIndex = session.tutorial?.step ?? TUTORIAL.length;
  const tutStep = !inReplay && game.phase !== "over" ? stepIn(game, tutIndex) : undefined;
  /** On the 3D table the reserves are a sheet; on the flat map the map has glided on to one, and what lies over its foot waits. */
  const supplySheet = !!supplyAt && table3d && !tutStep;
  const supplyView = !!supplyAt && !supplySheet;
  supplyBtn.current = !inReplay && !over;
  /**
   * PROPOSAL: the signs at the edges of the flat map, each of what lies past its edge: a reserve, or the board once the
   * map has gone to the other reserve. The 3D table has no room beside its board, and keeps the button.
   */
  const onTable3d = table3d && !tutStep;
  const edgeSigns = edgeLook !== "button" && supplyBtn.current && !onTable3d ? edgeLook : null;
  const edges = edgeSigns && {
    left: supplyAt !== "foe" && <EdgeSign look={edgeSigns} where="left" to={supplyAt ? "board" : "foe"} side={foe} count={supplyCount(cardsNow, foe)} onGo={() => goSupply(supplyAt ? null : "foe")} />,
    right: supplyAt !== "mine" && <EdgeSign look={edgeSigns} where="right" to={supplyAt ? "board" : "mine"} side={viewer} count={supplyCount(cardsNow, viewer)} onGo={() => goSupply(supplyAt ? null : "mine")} />,
  };
  /** Both reserves as they lie on the table beside the board: in History as they lay then. */
  const supplies = {
    edges,
    key: `${[viewer, foe].map((side) => stacksOf(cardsNow, side).map((s) => `${s.type}${s.n}`).join()).join("|")}|${supplyAt}|${edgeSigns}`,
    mine: <SupplyOnTable game={cardsNow} side={viewer} mine reach={supplyView && supplyAt === "mine"} onInfo={(type) => setInfo({ type, side: viewer })} />,
    foe: <SupplyOnTable game={cardsNow} side={foe} mine={false} reach={supplyView && supplyAt === "foe"} onInfo={(type) => setInfo({ type, side: foe })} />,
    stacks: Math.max(stacksOf(cardsNow, viewer).length, stacksOf(cardsNow, foe).length),
    at: supplyView ? supplyAt : null,
    go: goSupply,
  };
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

  // ---- Lead (Drive) and Rouse (Goad): one order for all units, instead of a button for each of them.
  // Lead moves one unit, Rouse any number of the giants on one hex together: an option for each such group.
  const leadOptions = options.filter((o) => (o.act === "guide" || o.act === "advance") && o.mover);
  const leadable = leadOptions.filter((o) => o.enabled);
  const leadSpec = selDef?.actions.find((a) => a.id === "guide" || a.id === "advance");
  const together = leadSpec?.id === "advance";
  const leading = leadOn && !!leadSpec && myTurn;
  const leadHex = (o: Option) => unitOf(game, viewer, o.mover!)!.hex;
  /** On the map: the hexes of the units that can go, but for the one chosen. */
  const leadPicks = leading ? [...new Set(leadable.map(leadHex))].filter((h) => !pending || h !== leadHex(pending)) : [];
  /** The largest group that can go from this hex: all giants there, unless one of them cannot follow. */
  const allFrom = (hex: number) => leadable.filter((o) => leadHex(o) === hex).reduce<Option | null>((a, b) => (a && a.movers!.length >= b.movers!.length ? a : b), null);
  const startLead = () => {
    if (!leadable.length) return setWhy(noLead);
    setWhy(null);
    setInspect(null);
    setLeadOn(true);
    if (together && leadPlaces === 1) pickLead(allFrom(leadHex(leadable[0])));
    else if (leadable.length === 1) pickOption(leadable[0]);
  };
  const pickLead = (o: Option | null) => {
    setWhy(o && !o.enabled ? `${(o.movers ?? [o.mover!]).map((id) => cardDef(id, viewer).name).join(" and ")}: ${o.reason}` : null);
    if (o && !o.enabled) return;
    setLeadAt(null);
    setPending(o);
    setChosenHex(null);
  };
  /** How many hexes there are to choose units on. */
  const leadPlaces = new Set(leadable.map(leadHex)).size;
  const noLead = together ? say("None of your giants is next to a hex with a unit of yours.") : say("None of your units has a hex to go to.");
  /** On the large hex of the giants: this one goes along, or stays. */
  const joins = (id: UnitId) => {
    const now = pending?.movers ?? [];
    const next = now.includes(id) ? now.filter((m) => m !== id) : [...now, id];
    const group = leadOptions.find((o) => o.movers!.length === next.length && next.every((m) => o.movers!.includes(m)));
    setWhy(group && !group.enabled ? (group.reason ?? null) : null);
    if (group && !group.enabled) return;
    setPending(group ?? null);
    if (chosenHex !== null && !group?.targets?.includes(chosenHex)) setChosenHex(null);
  };
  /** The buttons of the card: the units to lead share one. */
  const cardButtons = options.flatMap((o): Option[] => {
    if (!leadOptions.includes(o)) return [o];
    if (o !== leadOptions[0]) return [];
    return [{ key: "lead", act: o.act, spec: leadSpec!, enabled: leadable.length > 0, needs: "hex", reason: leadOptions.length > 1 ? noLead : o.reason }];
  });
  /** Back: from the hex to the unit, from the unit to the card's actions. The large hex of the giants only closes. */
  const backLead = () => {
    if (together && leadAt !== null && pending) setLeadAt(null);
    else if (leadAt !== null || (pending && (together ? leadPlaces : leadable.length) > 1)) pickLead(null);
    else clearChoice();
  };

  const targetsAt = (hex: number) =>
    pending?.units ? unitsAt(game, hex).filter((u) => u.side === foe && pending.units!.includes(u.id)) : [];

  const onHexTap = (hex: number | null) => {
    closeSheets();
    if (hex === null) return;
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
      setLeadAt(null);
      setChosenHex(hex);
      setChosenTarget(targetsAt(hex)[0]?.id ?? null);
      return;
    }
    if (leading) {
      const here = leadOptions.filter((o) => leadHex(o) === hex);
      if (together && here.length > 1) {
        // All giants of the hex go; tapped again it comes out large, to leave some behind.
        if (pending && leadHex(pending) === hex) setLeadAt(hex === leadAt ? null : hex);
        else pickLead(allFrom(hex) ?? here[here.length - 1]);
        return;
      }
      if (here.filter((o) => o.enabled).length > 1) {
        pickLead(null);
        setLeadAt(hex === leadAt ? null : hex);
        return;
      }
      // The chosen unit tapped again: no unit chosen.
      if (here.some((o) => o.key === pending?.key)) pickLead(null);
      else if (here.length) pickLead(here.find((o) => o.enabled) ?? here[0]);
      return;
    }
    if (pending) return;
    setInspect(hex === inspect ? null : hex);
  };

  /** The units of one hex, large on the map: those of a hex you look at, the targets of an attack, or the units to lead. */
  const crowd = ((): Crowd | null => {
    if (leading && leadAt !== null) {
      const here = leadable.filter((o) => leadHex(o) === leadAt && (!together || o.movers!.length === 1));
      const name = (o: Option) => cardDef(o.mover!, viewer).name;
      if (together)
        return {
          // Nobody chosen: all of them again.
          onClose: () => (pending ? setLeadAt(null) : pickLead(allFrom(leadAt))),
          hex: leadAt,
          kind: "group",
          chosen: pending?.movers ?? [],
          units: here.map((o) => ({ side: viewer, id: o.mover!, name: name(o), note: cardName(name(o)) })),
          onPick: (_, id) => joins(id),
        };
      return { onClose: () => setLeadAt(null), hex: leadAt, kind: "lead", chosen: [], units: here.map((o) => ({ side: viewer, id: o.mover!, name: name(o), note: cardName(name(o)) })), onPick: (_, id) => pickLead(here.find((o) => o.mover === id)!) };
    }
    if (isAttack && actor && chosenHex !== null) {
      const choices = targetsAt(chosenHex);
      if (choices.length < 2) return null;
      return {
        onClose: () => (setChosenHex(null), setChosenTarget(null)),
        hex: chosenHex,
        kind: "attack",
        chosen: [chosenTarget ?? choices[0].id],
        units: choices.map((u) => ({ side: foe, id: u.id, name: cardDef(u.id, foe).name, note: pct(attackOdds(game, actor, u, pendingAct as "shoot" | "suppress" | "fell").chance) })),
        onPick: (_, id) => setChosenTarget(id),
      };
    }
    if (inspect === null) return null;
    const here = unitsAt(shown, inspect);
    if (!here.length) return null;
    return {
      onClose: () => (closeSheets(), setInspect(null)),
      hex: inspect,
      kind: "look",
      chosen: [],
      units: here.map((u) => ({ side: u.side, id: u.id, name: cardDef(u.id, u.side).name, note: cardName(cardDef(u.id, u.side).name) })),
      onPick: (side, id) => setInfo({ type: id, side }),
    };
  })();

  /**
   * A tap on the map. One beside the large hex puts that back; on a hex that can be chosen it chooses that one too, and
   * from a hex you look at, one on another hex with units goes on to that hex.
   */
  const onMapTap = (hex: number | null) => {
    // The map has glided on to a reserve: a tap on the board brings it back, once the details of a card are put away.
    if (supplyView) return info ? setInfo(null) : closeSheets();
    if (crowd) {
      const other = hex !== null && hex !== crowd.hex;
      const choice = other && (driving ? retreat!.hexes : [...pendingTargets, ...leadPicks]).includes(hex);
      const next = other && crowd.kind === "look" && unitsAt(shown, hex).length > 0;
      if (!choice || crowd.kind === "look") crowd.onClose();
      if (!choice && !next) return closeSheets();
    }
    onHexTap(hex);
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

  // ---- the status bar: what each side is doing now, one clear instruction per moment
  const running = net?.view.status === "playing" ? net.view : null;
  const lost = !!running && (link === "offline" || link === "taken");
  /** Online: the time a side has left for its move. */
  const timeOf = (side: Side): TimeLeft | null => {
    const deadline = running && !lost ? running.deadlines[side] : null;
    return deadline === null ? null : { text: timeLeft(deadline, now), short: deadline - now < (running!.clock === "realtime" ? 60_000 : 3_600_000) };
  };
  const statusNow = ((): Status => {
    if (lost) return { kind: "whole", icon: "lost", side: null, title: "No connection", detail: link === "taken" ? "Open on another device" : "Trying again", time: null };
    if (over && !settling) return { kind: "whole", icon: "capture", side: game.winner!, title: `${SIDES[game.winner!].name} wins`, detail: `After round ${game.round}`, time: null };
    const bids = game.phase === "bid";
    const yours = bids ? !game.bidReady[viewer] : game.active === viewer;
    /** What the player on this screen has to do. */
    const mine = (): Pick<SideStatus, "icon" | "text"> => {
      if (bids) return { icon: "bid", text: selCard ? "Bid this card?" : "Bid a card" };
      if (driving) return { icon: "fallback", text: chosenHex === null ? "Drive back?" : "Confirm" };
      if (leading && (!pending || leadAt !== null)) return { icon: leadSpec!.id, text: together ? "Who goes?" : "Tap a unit" };
      if (reinforce && selCard) return { icon: "reinforce", text: (reinforce.spec.n ?? 1) > 1 ? "Pick cards" : "Pick a card" };
      if (!pending) return { icon: "orders", text: selCard ? "Pick an action" : hand.length > 1 ? "Play a card" : "Your last card" };
      if (chosenHex === null) return { icon: pending.act, text: dash ? say("Tap a first hex") : isAttack || isAim || isBlast ? "Tap a target" : say("Tap a hex") };
      return { icon: pending.act, text: !canConfirm ? say("Tap a next hex") : dashGoesOn ? "Confirm or go on" : "Confirm" };
    };
    const theirs = (): Pick<SideStatus, "icon" | "text"> => {
      const left = (notLanded?.table ?? game).players[foe].hand.length;
      return bids ? { icon: "bid", text: "Choosing a bid" } : retreat ? { icon: "fallback", text: "Drives you back" } : { icon: "orders", text: `${left} card${left === 1 ? "" : "s"} to go` };
    };
    const half = (side: Side): SideStatus => {
      const active = over || roundEnds ? false : bids ? !game.bidReady[side] : game.active === side;
      const idle: Pick<SideStatus, "icon" | "text"> = roundEnds ? { icon: "done", text: "Done" } : bids ? { icon: "done", text: "Bid is in" } : (notLanded?.table ?? game).players[side].hand.length && !over ? { icon: "wait", text: "Up next" } : { icon: "done", text: "Done" };
      return {
        name: side === viewer ? "You" : foeName,
        online: side === foe && net ? foeOnline : null,
        active,
        ...(!active ? idle : side === viewer ? mine() : theirs()),
        // Theirs only while you wait for it.
        time: active && (side === viewer || !yours) ? timeOf(side) : null,
      };
    };
    return { kind: "sides", sides: [half(0), half(1)], viewer };
  })();
  // An order on its way to the server is there in a moment: until then the bar stays as it was.
  const battleId = net?.entry.id ?? "";
  const status = net && netBusy && !lost && lastStatus.current?.of === battleId ? lastStatus.current.status : statusNow;
  lastStatus.current = { of: battleId, status };

  // ---- the messages: what just happened
  const notes = toastNotes(shown.events, { sc, viewer, again: inReplay, you: mode === "ai" && !inReplay });
  const bannerKey = `${inReplay ? "analyse" : "live"}-${shown.events[0]?.n ?? 0}`;

  // ---- the chosen card with its actions, and the order that waits for Confirm
  /** The order to drive a unit back: there is no card for it. */
  let panel: React.ReactNode = null;
  /** The chosen card, risen out of the hand: with its actions, or with the one chosen. */
  let openCard: React.ReactNode = null;
  /** "To Village with cover +1.": where a unit goes, with what stands before it. */
  const toHex = (hex: number, to: React.ReactNode = "To") => {
    const t = TERRAIN[sc.terrain[hex]!];
    return (
      <>
        {to} <b>{t.name}</b>
        {t.cover > 0 && ` with cover ${coverLabel(t)}`}.
      </>
    );
  };
  if (driving && routedUnit) {
    // The Stalingrad rule: the routed unit first, before any other card.
    const name = cardDef(routedUnit.id, routedUnit.side).name;
    panel = (
      <OrderCard
        act="fallback"
        side={viewer}
        name="Drive Back"
        who={retreat!.side === viewer ? `Your own ${name}` : name}
        back={{ label: "Leave them", title: "Leave the routed unit where it stands", onClick: () => drive() }}
        confirm={{ title: "Drive the routed unit back to the chosen hex", disabled: chosenHex === null, onClick: () => chosenHex !== null && drive(chosenHex) }}
      >
        <OrderLine>{chosenHex !== null ? toHex(chosenHex, "Back to") : "Tap a hex for the routed unit, or leave them."}</OrderLine>
      </OrderCard>
    );
  } else if (selCard && selDef && reinforce) {
    openCard = (
      <ReinforceOrder
        key={selCard.id}
        game={game}
        side={viewer}
        role={selDef.role}
        name={reinforce.spec.name}
        who={selDef.name}
        max={reinforce.spec.n ?? 1}
        pool={reinforce.pool}
        preset={tutAsks && tutStep!.picks && (!tutStep!.card || selCard.type === tutStep!.card) ? tutStep!.picks : undefined}
        onBack={() => setReinforce(null)}
        onConfirm={(picks) => dispatch({ t: "play", side: viewer, cardId: selCard.id, act: "reinforce", picks })}
      />
    );
  } else if (selCard && selDef && (leading || pending)) {
    /** The units that go when it is not the card's own: a unit that is led, or giants together. */
    const others = pending && actor && actor.id !== selUnit?.id ? new Intl.ListFormat("en-GB").format((pending.movers ?? [actor.id]).map((id) => cardDef(id, viewer).name)) : null;
    let words: React.ReactNode;
    /** Giants that stand together: some of them can stay behind. */
    const mayStay = together && !!pending && leadable.filter((o) => leadHex(o) === leadHex(pending)).length > 1;
    if (together && leadAt !== null) words = <OrderLine>{others ? <><b>{others}</b> {pending!.movers!.length > 1 ? "go" : "goes"}.</> : "Tap who goes."}</OrderLine>;
    else if (!pending) words = <OrderLine>{leadAt !== null ? "Tap the unit to lead." : together ? "Tap a hex with a brown ring." : "Tap a unit with a brown ring."}</OrderLine>;
    else if (chosenHex === null || !actor)
      words = (
        <OrderLine>
          {dash ? "Tap a hex, then a second." : isAim ? "Tap a hex to aim at." : pendingAct === "camp" ? "Tap an objective for your camp." : others ? <>Tap a hex for <b>{others}</b>.</> : "Tap a highlighted hex."}
        </OrderLine>
      );
    else if (isAim) {
      const there = unitsAt(game, chosenHex);
      words = (
        <>
          <OrderLine>
            At <b>{TERRAIN[sc.terrain[chosenHex]!].name}</b>, {distance(sc, actor.hex, chosenHex)} hexes away
            {there.map((u, i) => (
              <React.Fragment key={u.side + u.id}>
                {i === 0 ? ", with " : i === there.length - 1 ? " and " : ", "}
                {u.side === viewer && "your own "}
                <b style={{ color: sideInk(u.side) }}>{cardDef(u.id, u.side).name}</b>
              </React.Fragment>
            ))}
            .
          </OrderLine>
          <OrderNote>A later {actName("mortar", "blast", viewer)} attacks every unit there, yours too.</OrderNote>
        </>
      );
    } else if (pendingAct === "camp")
      words = (
        <OrderLine>
          At <b>{TERRAIN[sc.terrain[chosenHex]!].name}</b>
          {unitsAt(game, chosenHex).some((u) => u.side === foe) && ", where an enemy stands"}.
        </OrderLine>
      );
    else if (isBlast) {
      // Every unit on the hex, in the order the engine attacks them: the enemy's first, then your own.
      const targets = blastTargets(game, viewer);
      const ground = (u: Unit) => TERRAIN[sc.terrain[u.hex]!].name.toLowerCase();
      words = (
        <>
          <OrderLine>
            {targets.length} attack{targets.length === 1 ? "" : "s"}, without distance.
          </OrderLine>
          <span className="md-blast-list">
            {targets.map((u, i) => {
              const o = attackOdds(game, actor, u, "blast");
              return (
                <span key={u.side + u.id} className={u.side === viewer ? "md-blast-row md-blast-own" : "md-blast-row"}>
                  <span className="md-blast-n">{i + 1}</span>
                  <span className="md-blast-who">
                    <b style={{ color: sideInk(u.side) }}>{cardDef(u.id, u.side).name}</b>
                    {u.side === viewer && <span className="md-own-hit">yours</span>}
                  </span>
                  <DefenceSum mini ranged={false} armour={o.armor} cover={o.cover} dist={0} terrain={o.hillToHill ? "hill to hill" : ground(u)} />
                  <b>{pct(o.chance)}</b>
                </span>
              );
            })}
          </span>
        </>
      );
    } else if (isAttack) {
      const choices = targetsAt(chosenHex);
      const target = choices.find((u) => u.id === chosenTarget) ?? choices[0];
      const o = attackOdds(game, actor, target, pendingAct as "shoot" | "suppress" | "fell");
      const ground = o.hillToHill ? "hill to hill" : TERRAIN[sc.terrain[target.hex]!].name.toLowerCase();
      const aim = pendingAct === "suppress" ? "drive it into cover" : "hit";
      words = (
        <>
          <OrderLine>
            At <b style={{ color: sideInk(foe) }}>{cardDef(target.id, foe).name}</b>.
          </OrderLine>
          {/* The defence as the rulebook draws it: armour + cover + distance = the number each die needs. */}
          <span className="md-odds">
            <DefenceSum armour={o.armor} cover={o.cover} dist={o.dist} terrain={ground} mini />
            <span className="md-odds-roll" title={`${o.dice} d10: ${pct(o.chance)} to ${aim}`}>
              {o.dice} <DieIcon /> · <b>{pct(o.chance)}</b>
            </span>
          </span>
        </>
      );
    } else {
      // Only the scouts' own Dash marks paths: a guided unit marks none.
      const marks = dash ? newPaths(game, actor, chosenHex, via).length : 0;
      const dread = scoutCost(game, viewer, marks);
      // Both hexes lie next to the scouts: they could also go straight to the second one.
      const detour = via !== undefined && distance(sc, actor.hex, chosenHex) === 1;
      const goOn = detour ? "Tap again to go straight." : dashGoesOn && "Or tap a second hex.";
      words = (
        <>
          <OrderLine>{toHex(chosenHex, others ? <><b>{others}</b> to</> : via !== undefined ? "Two hexes, to" : "To")}</OrderLine>
          {(marks > 0 || goOn) && (
            <OrderNote>
              {marks > 0 && (dread ? `${marks === 1 ? "A new path puts" : "New paths put"} ${dread} Dread on your discard pile. ` : "No Dread is left: new paths cost nothing. ")}
              {goOn}
            </OrderNote>
          )}
        </>
      );
    }
    if (mayStay && chosenHex === null)
      words = (
        <>
          {words}
          <OrderNote>{leadAt !== null ? "Tap who stays behind." : "Tap their own hex to leave one behind."}</OrderNote>
        </>
      );
    const spec = leading ? leadSpec! : (selDef.actions.find((a) => a.id === pending!.act) ?? pending!.spec);
    openCard = (
      <OrderCard
        act={leading ? leadSpec!.id : pending!.act}
        side={viewer}
        role={selDef.role}
        name={spec.name}
        who={selDef.name}
        back={{ label: "Back", title: "Choose another action", onClick: leading ? backLead : clearChoice }}
        confirm={
          together && leadAt !== null
            ? { label: "Done", title: "These go: now choose their hex", disabled: !pending, onClick: () => setLeadAt(null) }
            : { title: "Carry out the order", disabled: !canConfirm, onClick: confirmHex }
        }
      >
        {words}
        {leading && why && <OrderNote>{why}</OrderNote>}
        {spared.length > 0 && (
          <OrderNote>
            <GiantMark /> {[...new Set(spared.map((u) => u.side))].map(giantRule).join(" ")}
          </OrderNote>
        )}
        {selUnit && <UnitState unit={selUnit} ownCard />}
      </OrderCard>
    );
  } else if (selCard && selDef) {
    let body: React.ReactNode;
    if (game.phase === "bid") {
      body = myTurn ? (
        <div className="md-opts">
          <button className="md-opt" data-tut="bid" title="Give up this card as your bid: the higher initiative goes first" onClick={() => tutAllows(selCard) && dispatch({ t: "bid", side: viewer, cardId: selCard.id })}>
            <span className="md-opt-name">
              <ActStamp act="bid" side={viewer} />
              <span>Bid</span>
            </span>
          </button>
        </div>
      ) : null;
    } else if (!myTurn) {
      body = <p className="md-muted">Not your turn yet.</p>;
    } else {
      body = (
        <>
          <div className="md-opts" data-tut="opts">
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
              </button>
            ))}
          </div>
          {why && <p className="md-why">{why}</p>}
        </>
      );
    }
    const left = strength(game, viewer, selCard.type);
    openCard = (
      <OpenCard
        type={selCard.type}
        side={viewer}
        stats={
          selUnit && (
            <span className="md-muted md-panel-cards" title="Cards of this unit in your deck">
              {left} <CardIcon />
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

  /** The hand on the desk: of the position in History, but what was missed plays out above the hand as it is now. */
  const desk = catching ? game : cardsNow;
  const deskHand = desk.players[viewer].hand;
  const bidCard = desk.phase === "bid" ? desk.bids[viewer] : null;
  const holder = shown.initiative;
  /** A side without infantry on the board: its score says so, and explains it. */
  const pinned = (side: Side) => shown.phase !== "over" && isPinned(shown, side);
  /** Rounds a side still has to hold out, this one included, on a battlefield with a last round. */
  const roundsLeft = sc.roundCap !== undefined ? Math.max(0, sc.roundCap - shown.round + 1) : null;
  /** A side's score with its goal beside it: "6 /10", or the rounds left to hold out for a side without a goal in points. */
  const scoreBtn = (side: Side) => {
    const goal = goalOf(sc, side);
    const vp = points[side];
    const label =
      `${SIDES[side].name}: ${vp} victory point${vp === 1 ? "" : "s"}` +
      (goal !== null ? ` of ${goal}` : roundsLeft !== null ? `, holds out ${roundsLeft} more round${roundsLeft === 1 ? "" : "s"}` : "") +
      (pinned(side) ? `. Pinned: no ${lookName("rifles", side)} on the board` : "") +
      ". About victory points";
    // The holder of the initiative has its seal here, with the same mark.
    const mark = holder === side ? null : <FactionMark side={side} size={16} />;
    const name = <span className="md-score-name">{SIDES[side].name}</span>;
    const count = (
      <span className="md-score-count">
        {/* Over the score, as "Round" is over its number. A tap on the score explains it. */}
        {pinned(side) && <small className="md-pinned-tag">Pinned</small>}
        {/* It counts on with the banner: a new number each time. */}
        <span key={vp} className={counts[side] ? "md-score-n md-score-counts" : "md-score-n"}>
          {vp}
        </span>
        {goal !== null ? (
          <small className="md-goal">/{goal}</small>
        ) : roundsLeft !== null ? (
          <small className="md-goal">
            <Sign of="hourglass" size={16} />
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
  /** The seal of the initiative, beside the score of the side that holds it. */
  const seal = (
    <button className="md-init-btn" data-tut="init" style={{ background: SIDES[holder].color }} onClick={() => setDialog("init")} aria-label={`Initiative: ${SIDES[holder].name}. About initiative`} title={`${SIDES[holder].name} holds the initiative`}>
      <FactionMark side={holder} size={18} />
    </button>
  );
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
        setPlaying(false);
        if (step === null) exitReplay();
        else setReplay(step);
      }}
      missed={missed}
      dice={(n) => {
        const ev = shown.events.filter((e) => e.kind === "attack")[n];
        return ev && ev.kind === "attack" ? <AttackRoll key={ev.n} ev={ev} sc={sc} again /> : null;
      }}
    />
  );
  const lookingBack = inReplay;
  /** Which of the missed orders is on the map, of how many. */
  const missedStops = stops.filter((s) => s >= missed!);
  const missedAt = missedStops.filter((s) => s <= replayIndex).length;

  /** Tutorial: what the coach points at right now, as a CSS selector (null: nothing). */
  const spot = ((): string | null => {
    if (!tutStep || inReplay || menu || sheet || logOpen || chatOpen || dialog !== null || reinforce) return null;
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
  // So does it while you pick a hex on the map: it lies over the top rows of hexes. (Not on a computer: it is clear of the map.)
  const picking = !inReplay && (!!pending || leading || driving);
  const inTheWay = !wide && (!!spot?.includes(".md-hex") || picking);
  if (notes.length > 0 && inTheWay) bannerGone.current = shown.events;
  const barAway = inTheWay || bannerGone.current === shown.events;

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

  /** On a phone History has no log beside the map: the dice of the attack on it roll over the battlefield, as in the battle. */
  const diceBack = lookingBack && !wide ? notes.flatMap((n) => (n.roll ? [n.roll] : [])) : [];

  /** What comes and goes: what just happened, a line of the chat, no connection. */
  const messages = (
    <>
      {notes.length > 0 && !barAway && !lookingBack && !(over && !settling) && <BattleToasts key={bannerKey} notes={notes} viewer={viewer} foot={!wide} />}
      {net && netError && (
        <div className="md-net-error" role="alert">
          <ActStamp act="nolink" />
          <span>{netError}</span>
          <button className="md-icon" onClick={() => setNetError(null)} aria-label="Dismiss" title="Dismiss"><Sign of="close" /></button>
        </div>
      )}
      {noHistory > 0 && !chatToast && <NoHistoryToast key={noHistory} />}
      {chatToast && !chatOpen && (
        <ChatToast
          side={chatToast.side}
          name={chatName(net!.view, chatToast.side)}
          text={chatToast.text}
          onOpen={() => {
            closeSheets();
            setLogOpen(false);
            setChatOpen(true);
          }}
        />
      )}
    </>
  );

  return (
    <div className={`md-root md-game${lookingBack ? " st-history" : ""}${lookingBack && !wide && back.log ? " st-half" : ""}${wide ? " md-game-wide" : ""}${ended ? " md-ended" : ""}${tutStep ? ` md-guided${tutStep.spot?.includes("tools") ? "" : " md-guided-still"}${nudge ? " md-nudge" : ""}` : ""}`}>
      <header className="md-top">
        <button
          className="md-icon md-menu-btn"
          onClick={() => setMenu((m) => !m)}
          aria-label={othersWaiting ? `Menu, ${othersWaiting} other battle${othersWaiting === 1 ? "" : "s"} waiting for you` : "Menu"}
          aria-expanded={menu}
          title="Menu"
          data-tut="menu"
        >
          <Sign of="menu" />
          {othersWaiting > 0 && <span className="md-badge">{othersWaiting}</span>}
        </button>
        <div className="md-score" aria-label="Victory points" data-tut="score">
          <span className="md-score-side">
            {holder === 0 && seal}
            {scoreBtn(0)}
          </span>
          <RoundMark round={roundEnds ? shown.round - 1 : shown.round} cap={sc.roundCap} over={shown.phase === "over"} />
          <span className="md-score-side">
            {scoreBtn(1)}
            {holder === 1 && seal}
          </span>
        </div>
        <button className="md-icon md-top-btn" onClick={() => { setMenu(false); setDialog("rules"); }} aria-label="Rulebook" title="Rulebook" data-tut="rulebook">
          <Sign of="book" size={24} />
        </button>
      </header>

      {lookingBack ? (
        <div className="md-prompt st-looking" data-tut="prompt">
          <p aria-live="polite">
            <Sign of="history" />{" "}
            {missedAt ? (
              <>
                While you were away <span>{missedAt} of {missedStops.length}</span>
              </>
            ) : (
              <>
                History <span>round {shown.round} of {game.round}</span>
              </>
            )}
          </p>
          {timeOf(viewer)?.short && (
            <span className="sb-short" role="timer" aria-live="off" aria-label={`${timeOf(viewer)!.text} left`} title={`${timeOf(viewer)!.text} left`}>
              {timeOf(viewer)!.text}
            </span>
          )}
          {catching ? (
            <button className="md-prompt-btn st-to-battle" onClick={exitReplay} title="To the battle as it is now">To battle</button>
          ) : (
            <button className="md-prompt-btn st-leave" onClick={exitReplay} aria-label="Back to battle" title="Back to the live battle">
              <Sign of="close" />
            </button>
          )}
        </div>
      ) : (
        <StatusBar status={status} onOpen={over && overSeen ? () => (closeSheets(), setOverSeen(false)) : undefined}>
          {canUndo && (
            <button className="md-prompt-btn md-undo-btn" onClick={undoLast} aria-label="Undo" title="Take back your last order">
              <Sign of="undo" /> <span>Undo</span>
            </button>
          )}
          {canRematch && overSeen && (
            <button className="md-prompt-btn" disabled={netBusy} onClick={() => void rematch()}>
              {rematchText}
            </button>
          )}
        </StatusBar>
      )}

      {/* A computer has room for them in the middle of the bar, clear of the map; elsewhere they lie over the map. */}
      {wide && <div className="md-messages">{messages}</div>}

      <main className="md-main" ref={mainBox}>
        <MapView
          state={shown}
          scenario={sc}
          picks={inReplay ? undefined : leadPicks}
          targets={inReplay ? [] : driving ? retreat!.hexes : pendingTargets}
          targetKind={driving ? "move" : pending && !inReplay ? (isAttack || isAim || isBlast ? "attack" : "move") : null}
          immune={inReplay ? undefined : immune}
          chosenHex={inReplay ? null : chosenHex}
          route={!inReplay && !driving && route ? [actor!.hex, ...route] : undefined}
          focusHex={over && !inReplay ? lastMove(game).hex : driving ? routedUnit!.hex : !inReplay && actor && actor.hex >= 0 ? actor.hex : null}
          // In the tutorial the coach's spotlight shows the way: the map holds still under it.
          followFocus={myTurn && !tutStep}
          inspectHex={inspect}
          onHexTap={onMapTap}
          crowd={crowd}
          // Each step of the tutorial begins with the whole map, however the player left it, and so does the end of the battle.
          wholeAt={tutStep ? tutIndex : ended ? -1 : undefined}
          lineStays={over}
          // The tutorial's spotlight points at places on the flat map.
          table={!tutStep}
          settles={wide}
          turned={mapTurned}
          onTurn={!tutStep ? turnMap : undefined}
          previous={inReplay ? (replaySteps[replayIndex - 1] ?? null) : undefined}
          viewer={inReplay ? undefined : viewer}
          supplies={supplies}
        />
        {cues.banner && <RoundToast key={cues.banner.n} {...cues.banner} />}
        {/* On a phone they come at the foot of the map, in the middle, beside the buttons. */}
        {!wide && (
          <div className="md-at-foot">
            {messages}
            {diceBack.length > 0 && <DiceLookingBack key={bannerKey} attacks={diceBack} viewer={viewer} />}
          </div>
        )}
        {inspect !== null && <HexNote hex={inspect} sc={sc} state={shown} onInfo={(type, side) => setInfo({ type, side })} onClose={() => setInspect(null)} />}
        <div className="md-tools" data-tut={wide ? undefined : "tools"}>
          {!lookingBack && !over && !edgeSigns && (
            <button className="md-supply-btn" onClick={() => goSupply(supplyAt === "mine" ? null : "mine")} aria-pressed={supplyAt === "mine"} aria-label="Reserve" title="Your reserve: the cards you can still take, beside the board" data-tut="supply">
              <Sign of="reserve" />
            </button>
          )}
          {!wide && <button className="md-forces-btn" onClick={() => toggleSheet("forces")} aria-pressed={sheet === "forces"} aria-label="Forces" title="Forces: every unit's cards, in play, in reserve and lost" data-tut="forces">
            <Sign of="helm" />
          </button>}
          {lookingBack && !wide && (
            <>
              <button aria-pressed={back.time} onClick={() => setBackView({ time: !back.time })} aria-label="Timeline" title="Timeline">
                <Sign of="timeline" />
              </button>
              <button aria-pressed={back.log} onClick={() => setBackView({ log: !back.log })} aria-label="Log" title="Log">
                <Sign of="log" />
              </button>
            </>
          )}
          {catching && (
            <button
              onClick={() => {
                // From the last one it begins again at the first.
                if (!playing && nextStop === undefined) setReplay(missed);
                setPlaying(!playing);
              }}
              aria-label={playing ? "Pause" : "Play"}
              title={playing ? "Stop at this order" : "Play what happened while you were away"}
            >
              <Sign of={playing ? "pause" : "play"} />
            </button>
          )}
          {!lookingBack && (
            <button
              onClick={() => {
                setSel(null);
                clearChoice();
                setInspect(null);
                closeSheets();
                void startAnalyse();
              }}
              className="md-log-btn"
              disabled={analyseBusy}
              // Still takes a tap: it then says why there is nothing to see.
              aria-disabled={nothingYet || undefined}
              aria-label="History"
              title="History: look back at every order"
            >
              <Sign of="history" />
            </button>
          )}
          {net && (
            <button
              className="md-chat-btn"
              onClick={() => toggleSheet("chat")}
              aria-pressed={sheet === "chat"}
              aria-label={chatUnread ? "Chat: new message" : "Chat"}
              title="Chat with your opponent"
            >
              <Sign of="chat" />
              {chatUnread && <i className="md-dot" aria-hidden="true" />}
            </button>
          )}
        </div>

        <Slide show={!!panel && !inReplay && !sheet && !supplyAt && (wide || !logOpen)} from="bottom">
          {panel}
        </Slide>
        <Slide show={sheet === "pile" && !needHandover} from="bottom">
          <PileView cards={myTable.discard} side={viewer} onInfo={(type) => setInfo({ type, side: viewer })} onClose={() => setPileOpen(null)} />
        </Slide>
        <Slide show={sheet === "played" && !needHandover} from="bottom">
          <PileView cards={myTable.played} until={game.turnDiscard ? "turn" : "round"} side={viewer} onInfo={(type) => setInfo({ type, side: viewer })} onClose={() => setPileOpen(null)} />
        </Slide>
        <Slide show={sheet === "foe" && !needHandover} from="bottom">
          <PileView cards={table.players[foe].played} until={game.turnDiscard ? "turn" : "round"} side={foe} whose={foeName} onInfo={(type) => setInfo({ type, side: foe })} onClose={() => setPileOpen(null)} />
        </Slide>
        <FoeCards
          deal={foeDeal}
          table={foePiles}
          side={foe}
          away={!!tutStep?.hexes}
          open={sheet === "foe"}
          onOpen={() => toggleSheet("foe")}
        />
        {piles === "map" && (
          <div className={`md-map-piles${tutStep?.hexes ? " md-map-piles-away" : ""}`} data-side={viewer}>
            {deckPile}
            {discardPile}
            {myDeal?.mixes && <Mixes side={viewer} top={lastPile.current.at(-1)?.type} />}
          </div>
        )}
        {net && (
          <Slide show={sheet === "chat"} from="bottom" className="md-chat-sheet">
            {chatPanel}
          </Slide>
        )}
        {!wide && (
          <Slide show={sheet === "forces"} from="bottom" className="md-forces-sheet">
            <Sheet title="Forces" onClose={closeSheets}>
              <Forces game={cardsNow} viewer={viewer} deck={pilesNow.deck} discard={pilesNow.cards.length} when={tableWhen} onInfo={(type, side) => setInfo({ type, side })} />
            </Sheet>
          </Slide>
        )}
        <Slide show={supplySheet && !sheet} from="bottom">
          <Sheet className="md-supply" title="Reserve" onClose={closeSheets}>
            {([viewer, foe] as const).map((side) => (
              <section key={side}>
                <p className="md-supply-whose">
                  {side === viewer ? "Your reserve" : "Enemy reserve"} <small>{supplyCount(cardsNow, side)}</small>
                </p>
                <SupplyStacks game={cardsNow} side={side} mine={side === viewer} onInfo={(type) => setInfo({ type, side })} />
              </section>
            ))}
          </Sheet>
        </Slide>
        <Slide show={sheet === "details"} from="bottom">
          {info && (
            <Sheet title={`${SIDES[info.side].name} ${cardDef(info.type, info.side).name}`} onClose={() => setInfo(null)}>
              <CardInfo type={info.type} side={info.side} />
            </Sheet>
          )}
        </Slide>
        {lookingBack && !sheet && (wide ? !logOpen && <div className="st-over">{storyPanel(true)}</div> : storyPanel(true))}
      </main>

      <footer className="md-bottom">
        <div className={`md-hand-area md-piles-${piles}${inReplay && !catching ? " md-hand-off" : ""}`}>
          {piles === "bar" && <PileBar deck={pilesNow.deck} cards={pilesNow.cards} side={viewer} open={pileOpen === "pile"} onOpen={togglePile} />}
          <div
            className="md-hand"
            ref={handBox}
            aria-label="Your hand"
            data-tut="hand"
          >
            {piles === "hand" && <div className="md-piles-col">{deckPile}{discardPile}</div>}
            {bidCard && <CardFace card={bidCard} side={viewer} dim tag="Your bid" />}
            {deskHand.map((card) => (
              <CardFace
                key={card.id}
                card={card}
                side={viewer}
                // Under a sheet it waits in the hand, and a tap brings it back.
                selected={card.id === sel && !sheet}
                away={deal.mine?.away.has(card.id)}
                dim={!tutAllows(card)}
                onClick={() => {
                  if (inReplay) {
                    // The hand is the way back to the battle: with this card open, if it can still be played.
                    exitReplay();
                    if (saved?.tutorial || over || game.retreat?.length || !hand.some((c) => c.id === card.id)) return;
                  } else if (!tutAllows(card) || driving || ended || !hand.some((c) => c.id === card.id)) return;
                  clearChoice();
                  setInspect(null);
                  setLogOpen(false);
                  setChatOpen(false);
                  closeSheets();
                  const open = card.id === sel && !sheet && !supplyAt && !inReplay ? null : card.id;
                  if (open !== null) playSfx("pick");
                  setSel(open);
                }}
              />
            ))}
            {!deskHand.length && !bidCard && <p className="md-muted md-hand-empty">No cards in hand.</p>}
          </div>
          <PlayedCards cards={pilesNow.table} side={viewer} open={pileOpen === "played"} onOpen={() => toggleSheet("played")} />
        </div>
        <ThrownCards flying={onTable.flying} side={viewer} onLand={onTable.land} />
        {deal.mine && <DealtCards deal={deal.mine} side={viewer} />}
        <RisenCard show={!!openCard && !inReplay && !sheet && !supplyAt && (wide || !logOpen)} id={sel} fate={(id) => {
          // What was played first: the last card of a round may be shuffled and drawn again already.
          if ([...onTable.cards, ...onTable.table.map((t) => t.card)].some((c) => c.id === id)) return "pile";
          return game.bids[viewer]?.id === id || me.hand.some((c) => c.id === id) ? "hand" : "reserve";
        }}>
          {openCard}
        </RisenCard>
      </footer>

      {wide && (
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
            {chatOpen && chatPanel ? chatPanel : logOpen ? storyPanel(false) : <Forces game={cardsNow} viewer={viewer} deck={pilesNow.deck} discard={pilesNow.cards.length} when={tableWhen} onInfo={(type, side) => setInfo({ type, side })} />}
          </div>
        </aside>
      )}
      {spot && <Spotlight selector={spot} />}
      {guide}

      {menu && (
        <BattleMenu
          net={net?.view ?? null}
          tutorial={!!saved?.tutorial}
          hasOthers={hasOthers}
          othersWaiting={othersWaiting}
          onDialog={setDialog}
          onNews={openNews}
          onCamp={() => backToCamp()}
          onClose={() => setMenu(false)}
        />
      )}
      {dialog !== null && typeof dialog === "object" && "score" in dialog && (
        <Modal title={pinned(dialog.score) ? "Pinned" : "Victory points"} onClose={() => setDialog(null)}>
          {pinned(dialog.score) && (
            <>
              <PinnedInfo sc={sc} side={dialog.score} />
              <h3 className="md-pinned-points">Victory points</h3>
            </>
          )}
          <ScoreInfo sc={sc} state={shown} side={dialog.score} viewer={mode === "ai" || net ? viewer : null} />
        </Modal>
      )}
      {dialog === "init" && <InitiativeInfo sc={sc} holder={holder} you={holder === viewer && mode === "ai"} onClose={() => setDialog(null)} />}
      {dialog === "feedback" && (
        <Modal title="Send feedback" onClose={() => setDialog(null)}>
          <FeedbackForm
            details={{
              Screen: "Battle",
              Mode: net ? `online (${net.view.clock})` : session?.tutorial ? "tutorial" : mode,
              Battlefield: plain.getScenario(game.scenarioId).name,
              Round: game.round,
              Phase: game.phase,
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
        <Modal title="Resign this battle?" onClose={() => setDialog(null)}>
          <p>Your opponent wins the battle at once.</p>
          <div className="md-row">
            <button className="md-btn" onClick={() => setDialog(null)}>Keep playing</button>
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
      {needHandover && <Handover game={game} side={viewer} onReady={() => { setHandover(viewer); setSel(null); clearChoice(); }} />}
      {ended && (
        <BattleEnd
          game={game}
          mode={mode}
          viewer={viewer}
          online={!!net}
          saved={saved}
          playMs={playMs}
          hasOthers={hasOthers}
          foeName={foeName}
          rematch={canRematch ? { asked: rematchAsked, text: rematchText, busy: netBusy, onRematch: () => void rematch() } : null}
          covered={!!sheet || inspect !== null}
          onCamp={backToCamp}
          onNew={() => { setSaved(null); localStorage.removeItem(STORAGE_KEY); backToCamp("skirmish"); }}
          onPlayAgain={playAgain}
          onHistory={() => void startAnalyse()}
          onClose={() => setOverSeen(true)}
        />
      )}
    </div>
  );
}

export default MordauntedGame;
