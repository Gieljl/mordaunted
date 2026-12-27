import * as React from "react";
import { ActStamp } from "./ActIcon";
import { BattlefieldPicker } from "./BattlefieldPicker";
import { ControlRulePicker, storedControl } from "./ControlRulePicker";
import { FeedbackForm, deviceDetails } from "./Feedback";
import { MordauntedLogo } from "./Glyph";
import { InstallHint } from "./InstallHint";
import { Modal } from "./Modal";
import { ArmyPicker, ClockPicker, NameField, OnlineList, WaitingRoom } from "./OnlineScreens";
import { ReinforcementsPicker, storedReinforcements } from "./ReinforcementsPicker";
import { BookIcon, GearIcon } from "./Settings";
import { Sign } from "./Sign";
import { StartBar } from "./StartBar";
import { Level } from "./ai/index";
import { storeCampChoice, storedCampChoice } from "./campChoice";
import { isStandalone } from "./device";
import { CONTROL_RULES, ControlRule, SIDES, Side, getScenario } from "./engine/data";
import { CLOCKS, Clock, OnlineEntry, OpenBattle, badgeCount, badgeGames, onlineAvailable } from "./online";
import { LEVEL_INFO, LEVEL_ORDER, storedArmy, storedLevel } from "./opponent";
import { Mode } from "./saved";
import { sideInk } from "./theme";

/** What starting a battle asks for; clock and side only matter online, the level only against the computer. */
export interface StartChoice {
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

/** What the "in progress" card says about the battle saved on this device. */
export interface SavedSummary {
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
export function Setup({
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
  onBackup,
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
  /** One link with every online battle on this device. */
  onBackup: () => void;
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
  const [last] = React.useState(storedCampChoice);
  const [scenario, setScenario] = React.useState(last.scenario);
  const [opponent, setOpponent] = React.useState(last.opponent);
  const [level, setLevel] = React.useState<Level>(storedLevel);
  const [army, setArmy] = React.useState<Side | "random">(storedArmy);
  /** Online: a friend gets a link, or anyone takes the battle from the waiting room. */
  const [open, setOpen] = React.useState(last.open);
  const [clock, setClock] = React.useState(last.clock);
  const [side, setSide] = React.useState(last.side);
  const [control, setControl] = React.useState<ControlRule>(storedControl);
  const [reinforcements, setReinforcements] = React.useState(storedReinforcements);
  const [feedback, setFeedback] = React.useState(false);
  const [menu, setMenu] = React.useState(false);
  const waiting = badgeCount(badgeGames(online));
  // An unfinished tutorial has its own place at the top; the list holds the other battles.
  const tutorialOn = !!current?.tutorial;
  const skirmish = current && !current.tutorial ? current : null;
  const inProgress = !!skirmish || online.length > 0;
  const currentSc = skirmish ? getScenario(skirmish.scenarioId) : null;
  const [tab, setTab] = React.useState<CampTab>(() => {
    const t = initialTab ?? "battles";
    // Nothing to go on with (the battle just played is over): straight to the next one.
    return (t === "battles" && !inProgress) || (t === "online" && !onlineAvailable) ? "skirmish" : t;
  });
  // Another tab starts at its top.
  const page = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    if (page.current) page.current.scrollTop = 0;
  }, [tab]);
  const tabs: { id: CampTab; name: string; disabled?: boolean }[] = [
    { id: "battles", name: "Battles" },
    { id: "skirmish", name: "Skirmish" },
    { id: "online", name: "Online", disabled: !onlineAvailable },
  ];
  /** The tutorial stands at the top: then that is the main button, not the start of a battle. */
  const tutorialCard = tutorialOn || (!tutorialDone && !inProgress);
  const start = (mode: Mode) => {
    storeCampChoice({ scenario, opponent, clock, side, open });
    onStart({ scenario, mode, clock, side: mode === "online" ? side : army, level, control, reinforcements, open });
  };
  // Both forms ask the same things in the same order; only the opponent differs.
  const lastOptions = (
    <>
      <ReinforcementsPicker value={reinforcements} set={setReinforcements} always={!!getScenario(scenario).giants} onRules={onGiantRules} />
      <ControlOption control={control}>
        <h3>Control rule</h3>
        <ControlRulePicker value={control} set={setControl} />
      </ControlOption>
    </>
  );
  return (
    <div className="md-setup md-camp">
      <div className="md-camp-page" ref={page}>
        <div className="md-setup-card">
          <div className="md-camp-top">
            <h1>
              <MordauntedLogo size={44} /> Camp
            </h1>
            <div className="md-setup-tools">
              <button className="md-icon md-top-btn" onClick={onRules} aria-label="Rulebook" title="Rulebook">
                <BookIcon size={20} />
              </button>
              <button className="md-icon md-top-btn" onClick={onSettings} aria-label="Settings" title="Settings: look, sound and online">
                <GearIcon size={20} />
              </button>
              <button className="md-icon md-top-btn" onClick={() => setMenu((m) => !m)} aria-label="Menu" aria-expanded={menu} title="Menu">
                <Sign of="menu" size={20} />
              </button>
            </div>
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
                      <span className="md-badge" aria-label={`${waiting} waiting for you`}>
                        {waiting}
                      </span>
                    )}
                  </b>
                </button>
              ))}
            </div>
          </div>

          {tutorialCard && (
            <section className="md-tut-card" aria-labelledby="md-tut">
              <TutorialIcon />
              <div>
                <h2 id="md-tut">{tutorialOn ? "Your tutorial" : "New to Mordaunted?"}</h2>
                <p>
                  {tutorialOn
                    ? "Pick up the guided battle where you left it, or start it again."
                    : "Learn the game in a short battle against the computer, with a coach who explains each step."}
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
                {inProgress ? (
                  onlineAvailable && (
                    <div className="md-camp-acts">
                      <button className="md-btn" onClick={() => setTab("online")}>
                        New online battle
                      </button>
                      <button className="md-btn" onClick={onOpenLink}>
                        Open a link
                      </button>
                      {online.some((e) => !e.gone) && (
                        <button className="md-btn" onClick={onBackup}>
                          Back up your battles
                        </button>
                      )}
                    </div>
                  )
                ) : (
                  <div className="md-camp-empty">
                    <ActStamp act="tent" size={96} />
                    <p>{tutorialOn ? "No battles in progress besides your tutorial." : "No battles in progress."}</p>
                    <button className={tutorialCard ? "md-btn" : "md-btn md-primary"} onClick={() => setTab("skirmish")}>
                      New skirmish
                    </button>
                    {onlineAvailable && (
                      <button className="md-btn" onClick={onOpenLink}>
                        Open a link
                      </button>
                    )}
                  </div>
                )}
              </>
            )}
            {tab === "skirmish" && (
              <div className="md-camp-opts">
                <BattlefieldPicker scenario={scenario} setScenario={setScenario} />
                <h3>Your army</h3>
                {opponent === "ai" ? <ArmyPicker side={army} setSide={setArmy} /> : <p className="md-muted md-camp-both">You each lead an army, and pass the device to each other.</p>}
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
                {lastOptions}
              </div>
            )}
            {tab === "online" && (
              <>
                <WaitingRoom own={online} busy={busy} onTake={onTake} onOpenLink={onOpenLink} />
                <div className="md-camp-opts">
                  <BattlefieldPicker scenario={scenario} setScenario={setScenario} />
                  <h3>Your army</h3>
                  <ArmyPicker side={side} setSide={setSide} />
                  <h3>Opponent</h3>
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
                      ? "Your battle stands in the waiting room until someone takes it."
                      : "You get a link to send to your opponent."}
                  </p>
                  <NameField name={name} setName={setName} />
                  <h3>Time per turn</h3>
                  <ClockPicker clock={clock} setClock={setClock} />
                  {lastOptions}
                </div>
              </>
            )}
          </div>
        </div>
      </div>
      {tab === "skirmish" && (
        <StartBar
          scenario={scenario}
          // Pass and play: nobody leads one side only.
          army={opponent === "ai" ? army : null}
          rest={opponent === "ai" ? LEVEL_INFO[level].name : "Pass and play"}
          note={current && `This replaces your ${current.tutorial ? "tutorial" : "skirmish"} in progress.`}
          error={error}
          main={!tutorialCard}
          onStart={() => start(opponent)}
        >
          Start skirmish
        </StartBar>
      )}
      {tab === "online" && (
        <StartBar scenario={scenario} army={side} rest={CLOCKS[clock].name} error={error} main={!tutorialCard} disabled={busy} onStart={() => start("online")}>
          {busy ? "Creating…" : open ? "To the waiting room" : "Create invite"}
        </StartBar>
      )}
      {menu && (
        <Modal title="Menu" onClose={() => setMenu(false)}>
          <div className="md-menu" onClick={() => setMenu(false)}>
            {!tutorialOn && (tutorialDone || inProgress) && <button onClick={onTutorial}>{tutorialDone ? "Play the tutorial again" : "Play the tutorial"}</button>}
            <button onClick={() => setFeedback(true)}>Send feedback</button>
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
