// The style sheet: every kind of thing the screen is made of, once, under the
// name it has in the style files. The colours, letter sizes and other names
// are read from src/style/tokens.css itself, so a new one shows by itself; a
// new kind of button, message or card gets a place here. See it with
// `yarn trial`, ?at=style, or `yarn shots --at style`.
import * as React from "react";
import { ACT_ICONS, ActStamp } from "../src/game/ActIcon";
import { BattleList, onlineRow } from "../src/game/BattleList";
import { CardFace } from "../src/game/CardFace";
import { CardBack, SmallCard, cardName } from "../src/game/CardPicture";
import { CoachText } from "../src/game/Coach";
import { Die } from "../src/game/Die";
import { MapView } from "../src/game/MapView";
import { FieldTags } from "../src/game/FieldTags";
import { Forces } from "../src/game/ForcesTable";
import { Modal } from "../src/game/Modal";
import { OrderCard, OrderLine, OrderNote } from "../src/game/OrderCard";
import { FoeCards } from "../src/game/FoeCards";
import { DeckPile, DiscardPile, PlayedCards } from "../src/game/Piles";
import { EdgeSign, SupplyOnTable } from "../src/game/Supply";
import { ReinforceOrder } from "../src/game/ReinforceOrder";
import { OpenCard } from "../src/game/RisenCard";
import { OnOff, Setting } from "../src/game/Settings";
import { DiceLesson, RollLesson } from "../src/game/Rulebook";
import { Sheet } from "../src/game/Sheet";
import { Compass, LINES, PARTS, Sign, type SignName, type SignSize } from "../src/game/Sign";
import { StartBar } from "../src/game/StartBar";
import { StatusBar } from "../src/game/StatusBar";
import { BattleToasts, ChatToast, NoHistoryToast, RoundToast } from "../src/game/Toasts";
import { CARD_TYPES, type CardType, type UnitId } from "../src/game/engine/data";
import { newGame, unitsAt } from "../src/game/engine/engine";
import { turned } from "../src/game/d10";
import type { AttackEvent } from "../src/game/attackAnim";
import { cardDef, getScenario } from "../src/game/world";
import type { OnlineEntry } from "../src/game/online";
import { type ThemeChoice, setThemeChoice, useThemeChoice } from "../src/game/theme";
import tokens from "../src/style/tokens.css?raw";
import "./styleSheet.css";

const NAMES = [...new Set([...tokens.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/^\s*(--[\w-]+):/gm)].map((m) => m[1]))];
const named = (start: string) => NAMES.filter((n) => n.startsWith(start));

const SIZES: SignSize[] = [24, 20, 16];

const none = () => {};
/** One card for every emblem: a letter of a company or a giant is only on the card. */
const EMBLEMS = CARD_TYPES.filter((type) => !/[BCY]$/.test(type));
const RESERVE = newGame("walledtown", 1);
const battle = (id: string, more: Partial<OnlineEntry>) => onlineRow({ id, token: "", side: 0, scenarioId: "osgiliath", clock: "async", createdAt: 0, status: "playing", opponent: "Thoran", round: 4, ...more }, 0, none, none);
const BATTLES = [battle("mine", { side: 1, myMove: true, deadline: 21.5 * 3_600_000, foeChat: 1 }), battle("theirs", {}), battle("invite", { status: "waiting" }), battle("over", { status: "over", won: true })];
const card = (type: CardType, id: number) => ({ type, id });
const attack = (more: Partial<AttackEvent>): AttackEvent => ({ n: 1, kind: "attack", side: 0, unit: "riflesB", target: "riflesC", from: 1, to: 2, rolls: [3, 7, 0], need: 6, suppress: false, result: "hit", ...more });
const ATTACK = attack({});
const BLAST = [attack({ n: 2, unit: "mortar", rolls: [2], blast: true, result: "miss" }), attack({ n: 3, unit: "mortar", target: "pathA", rolls: [8], blast: true, result: "eliminated" })];

const Part = ({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) => (
  <section>
    <h2>{title}</h2>
    {note && <p className="md-muted">{note}</p>}
    {children}
  </section>
);
/** One thing, with its name under it. */
const One = ({ name, children }: { name: string; children: React.ReactNode }) => (
  <figure>
    {children}
    <figcaption>{name}</figcaption>
  </figure>
);
/** A piece of the screen: what lies over the page (a popup, a sheet, a message) lies over this box here. */
const Frame = ({ name, height, table, children }: { name: string; height: number; table?: boolean; children: React.ReactNode }) => (
  <figure className="trial-wide">
    <div className={table ? "trial-frame trial-table" : "trial-frame"} style={{ height }}>
      {children}
    </div>
    <figcaption>{name}</figcaption>
  </figure>
);

/** The names of tokens.css that are a colour in the theme of the page, each with what it looks like. */
function Colours() {
  const theme = useThemeChoice();
  const [colours, setColours] = React.useState<string[]>([]);
  React.useEffect(() => {
    const style = getComputedStyle(document.documentElement);
    setColours(NAMES.filter((n) => CSS.supports("color", style.getPropertyValue(n).trim())));
  }, [theme]);
  return (
    <div className="trial-colours">
      {colours.map((n) => (
        <One key={n} name={n.slice(2)}>
          <i style={{ background: `var(${n})` }} />
        </One>
      ))}
    </div>
  );
}

/** The hex of a battlefield with the most units on it, tapped: to look at, to choose the target of an attack, or to choose who goes. */
function LargeHex({ kind }: { kind: "look" | "attack" | "group" }) {
  const game = React.useMemo(() => {
    const start = newGame("entwash", 7);
    // One of them takes cover: grey.
    return { ...start, units: start.units.map((u) => (u.side === 0 && u.id === "pathA" ? { ...u, takingCover: true } : u)) };
  }, []);
  const [chosen, setChosen] = React.useState<UnitId[]>(kind === "look" ? [] : ["riflesA"]);
  const pick = (id: UnitId) => setChosen((now) => (kind === "look" ? [] : kind === "attack" ? [id] : now.includes(id) ? now.filter((c) => c !== id) : [...now, id]));
  const crowded = (hex: number) => unitsAt(game, hex).length;
  const hex = game.units.flatMap((u) => (u.hex >= 0 ? [u.hex] : [])).reduce((a, b) => (crowded(b) > crowded(a) ? b : a));
  const units = unitsAt(game, hex).map(({ side, id }) => ({ side, id, name: cardDef(id, side).name, note: kind === "attack" ? "30%" : cardName(cardDef(id, side).name) }));
  return (
    <MapView state={game} scenario={getScenario("entwash")} targets={[]} targetKind={null} chosenHex={null} focusHex={null} inspectHex={hex} onHexTap={none} still crowd={{ hex, units, kind, chosen, onPick: (_, id) => pick(id), onClose: none }} />
  );
}

function Choices() {
  const theme = useThemeChoice();
  const [tab, setTab] = React.useState(0);
  const [on, setOn] = React.useState(true);
  return (
    <>
      <div className="md-seg" role="group" aria-label="Appearance">
        {(["light", "dark"] as ThemeChoice[]).map((t) => (
          <button key={t} aria-pressed={theme === t} className={theme === t ? "md-seg-on" : undefined} onClick={() => setThemeChoice(t)}>
            {t === "light" ? "Light" : "Dark"}
          </button>
        ))}
        <button disabled>Not now</button>
      </div>
      <div className="md-tabs md-camp-tabs" role="tablist">
        {["Battles", "Skirmish", "Online"].map((name, i) => (
          <button key={name} role="tab" aria-selected={tab === i} className={tab === i ? "md-tab md-tab-on" : "md-tab"} onClick={() => setTab(i)}>
            <b>
              {name}
              {i === 0 && <span className="md-badge">2</span>}
            </b>
          </button>
        ))}
      </div>
      <ul className="md-online-list">
        <li>
          <button className="md-choice">
            <b>A row</b>
            <span>With a line of its own under its name</span>
          </button>
        </li>
        <li>
          <button className="md-choice">
            <b>Another row</b>
            <span>The same</span>
          </button>
        </li>
      </ul>
      <BattleList rows={BATTLES} />
      <Setting name="A setting" note="What it does, in one sentence, where its name does not say enough.">
        <OnOff label="A setting" on={on} set={setOn} />
      </Setting>
    </>
  );
}

export function StyleSheet() {
  return (
    <div className="md-root trial-sheet">
      <h1>Style sheet</h1>

      <Part title="Choices">
        <Choices />
      </Part>

      <Part title="Buttons">
        <div className="trial-row">
          <One name="main button"><button className="md-btn md-primary">Confirm</button></One>
          <One name="main, cannot be undone"><button className="md-btn md-primary md-danger">Resign</button></One>
          <One name="not now"><button className="md-btn md-primary" disabled>Confirm</button></One>
          <One name="button"><button className="md-btn">Back</button></One>
          <One name="cannot be undone"><button className="md-btn md-danger">Remove</button></One>
          <One name="not now"><button className="md-btn" disabled>Back</button></One>
          <One name="small button"><button className="md-link-btn">Copy the link</button></One>
          <One name="icon button"><button className="md-icon" aria-label="Close"><Sign of="close" /></button></One>
        </div>
        <Frame name="on the map: one column of icon buttons, one of them on, one not now" height={288} table>
          <div className="md-tools trial-tools">
            <button aria-label="Forces"><Sign of="helm" /></button>
            <button aria-label="History" aria-pressed="true"><Sign of="history" /></button>
            <button aria-label="Chat"><Sign of="chat" /></button>
          </div>
          <div className="md-zoom">
            <button aria-label="Zoom in"><Sign of="plus" /></button>
            <button aria-label="Show whole map" disabled><Sign of="whole" /></button>
          </div>
        </Frame>
        <div className="trial-row">
          <One name="a button of the map in the words of the tutorial"><p><CoachText text="{sign:helm} is Forces, and {sign:history} is History." /></p></One>
        </div>
      </Part>

      <Part title="A hex, tapped">
        <Frame name="lifted out of the map: each unit is a button" height={330} table>
          <LargeHex kind="look" />
        </Frame>
        <Frame name="the target of an attack: the chance to hit it on a tab, a light edge round the chosen one" height={330} table>
          <LargeHex kind="attack" />
        </Frame>
        <Frame name="who goes along: any number of them, each with the light edge" height={330} table>
          <LargeHex kind="group" />
        </Frame>
      </Part>

      <Part title="Labels" note="What kind of battlefield it is: new, after a scenario of the board game, or one where giants always take part.">
        <div className="trial-row">
          <FieldTags sc={getScenario("crossroads")} />
          <FieldTags sc={getScenario("wold")} />
        </div>
      </Part>

      <Part title="Rows">
        <div className="md-menu">
          <button>Goes there</button>
          <button className="md-menu-danger">Cannot be undone</button>
        </div>
        <details className="md-more">
          <summary>
            <span>Folds open</span>
            <span className="md-muted">what is chosen</span>
          </summary>
          <p className="md-muted">What was folded away.</p>
        </details>
        <details className="md-fine">
          <summary>Fine print</summary>
          <div>The exceptions, folded away until asked for.</div>
        </details>
      </Part>

      <Part title="Bars, sheets and popups">
        <StatusBar
          status={{
            kind: "sides",
            viewer: 0,
            sides: [
              { name: "You", online: null, active: true, icon: "orders", text: "Play a card", time: { text: "21 h", short: false } },
              { name: "Thoran", online: true, active: false, icon: "wait", text: "Up next", time: null },
            ],
          }}
        >
          <button className="md-prompt-btn md-undo-btn"><Sign of="undo" /> <span>Undo</span></button>
        </StatusBar>
        <Frame name="the camp: a print where there is nothing yet, and the start of a battle under the page" height={320}>
          <div className="md-setup md-camp">
            <div className="md-camp-page">
              <div className="md-camp-empty">
                <ActStamp act="tent" size={96} />
                <p>One sentence on what will be here.</p>
              </div>
            </div>
            <StartBar scenario="amonsul" army={0} rest="Veteran" note="What starting it does besides." main onStart={none}>
              Start skirmish
            </StartBar>
          </div>
        </Frame>
        <Frame name="popup" height={300} table>
          <Modal title="Popup" onClose={none}>
            <p>An explanation is a plain sentence on a line of its own.</p>
            <label className="md-name">
              <span>A field</span>
              <input placeholder="What to fill in" />
            </label>
            <div className="md-row">
              <button className="md-btn">Back</button>
              <button className="md-btn md-primary">Confirm</button>
            </div>
          </Modal>
        </Frame>
        <Frame name="sheet, over the map" height={300} table>
          <div className="md-slide md-slide-bottom md-slide-open">
            <Sheet title="Sheet" onClose={none} tools={<button className="md-link-btn">Mute</button>}>
              <p>What slides up from the bottom of the map.</p>
              <h4>A heading in it</h4>
              <p className="md-muted">Less important.</p>
            </Sheet>
          </div>
        </Frame>
      </Part>

      <Part title="Messages">
        <Frame name="what just happened: at the foot of the map, beside the buttons" height={250} table>
          <div className="md-at-foot">
            <BattleToasts
              notes={[
                { key: 1, weight: 1, side: 0, icon: "move", line: <>Rangers to the woods</> },
                { key: 2, weight: 2, side: 1, icon: "rally", head: "+2 cards", line: <>Orc Warband draws</>, cards: [{ type: "riflesA", side: 1 }] },
                { key: 4, weight: 2, side: 0, icon: "reinforce", head: "+3 cards", line: <>back on the board</>, cards: [{ type: "riflesB", side: 0, n: 2 }, { type: "pathA", side: 0 }] },
                { key: 3, weight: 3, side: 0, icon: "capture", head: "Banner raised", line: <>Spearmen, worth 2 VP</> },
              ]}
            />
          </div>
        </Frame>
        <Frame name="an attack: its dice are thrown over the battlefield, and lie above the message" height={190} table>
          <div className="md-at-foot">
            <BattleToasts viewer={0} foot notes={[{ key: 1, weight: 2, side: 0, icon: "shoot", head: "Hit: card lost", line: <>Spearmen B at Orc Warband C</>, roll: ATTACK }]} />
          </div>
        </Frame>
        <Frame name="a Blast: a die for each unit" height={140} table>
          <div className="md-at-foot">
            <BattleToasts
              viewer={0}
              notes={[
                { key: 1, weight: 2, dull: true, side: 0, icon: "blast", head: "Miss", line: <>Trebuchet at Orc Warband C</>, roll: BLAST[0] },
                { key: 2, weight: 3, side: 0, icon: "gone", head: "Off the board", line: <>Trebuchet at Warg Riders A</>, roll: BLAST[1] },
              ]}
            />
          </div>
        </Frame>
        <Frame name="a new round" height={230} table>
          <RoundToast round={4} first={false} reshuffled={false} />
        </Frame>
        <Frame name="a chat message" height={76} table>
          <div className="md-at-foot">
            <ChatToast side={1} name="Thoran" text="Well played" onOpen={none} />
          </div>
        </Frame>
        <Frame name="a remark of the game" height={76} table>
          <div className="md-at-foot">
            <NoHistoryToast />
          </div>
        </Frame>
      </Part>

      <Part title="Dice">
        <div className="trial-row">
          <One name="it rolls"><Die value={4} turn={turned([1, 0.4, 0.2], 1)} state="rolls" /></One>
          <One name="it hits"><Die value={7} state="hit" /></One>
          <One name="it misses"><Die value={3} /></One>
          <One name="in the words of the tutorial"><p><CoachText text="Any other die, such as {die:4}. A {hit:0} always hits." /></p></One>
        </div>
        <DiceLesson />
        <RollLesson rolls={[3, 7, 0]} need={6} result="hit" />
      </Part>

      <Part title="Cards">
        <div className="md-hand trial-hand">
          <CardFace card={card("riflesA", 1)} side={0} />
          <CardFace card={card("adjutantA", 2)} side={0} />
          <CardFace card={card("riflesB", 3)} side={1} />
          <CardFace card={card("static", 4)} side={0} />
          <CardFace card={card("pathA", 5)} side={0} dim />
        </div>
        <div className="trial-row">
          <One name="small card"><SmallCard type="riflesA" side={0} width={56} /></One>
          <One name="small card, in a message"><SmallCard type="riflesA" side={1} width={36} /></One>
          <One name="the back"><span className="trial-back"><CardBack side={0} /></span></One>
          <One name="draw pile"><DeckPile count={7} side={0} whole /></One>
          <One name="discard pile"><DiscardPile cards={[card("riflesA", 1), card("pathA", 2), card("static", 3)]} side={0} open={false} whole onOpen={none} /></One>
          <One name="played cards, beside the hand">
            <div className="md-hand-area" style={{ width: 122, height: 100 }}>
              <PlayedCards cards={[card("pathA", 1), card("riflesA", 2), card("adjutantA", 3)].map((c) => ({ card: c, there: true }))} side={0} open={false} onOpen={none} />
            </div>
          </One>
        </div>
        <Frame name="the piles of both sides at the head of the map, with what the enemy plays" height={150} table>
          <div className="md-map-piles" data-side="0">
            <DeckPile count={7} side={0} whole />
            <DiscardPile cards={[card("riflesA", 1), card("pathA", 2), card("static", 3)]} side={0} open={false} whole onOpen={none} />
          </div>
          <FoeCards table={{ deck: 5, discard: 4, played: [card("riflesA", 1), card("pathA", 2)], falls: [], leaves: false }} side={1} open={false} onOpen={none} />
        </Frame>
        <Frame name="the reserves on the table beside the board: a stack for each card, with how many are left of it" height={480} table>
          <div className="trial-besides">
            {([0, 1] as const).map((side) => (
              <div key={side} className="md-beside trial-beside" style={{ width: 236, "--stack": "50px", "--cols": 4 } as React.CSSProperties}>
                <SupplyOnTable game={RESERVE} side={side} mine={side === 0} reach onInfo={none} />
              </div>
            ))}
          </div>
        </Frame>
        <Frame name="the cards of a reserve, which stick out at its edge of the map, and the way back to the board" height={84} table>
          <div className="md-edges" style={{ "--edge-y-left": "42px", "--edge-y-right": "42px", "--edge-left": "0px", "--edge-right": "0px" } as React.CSSProperties}>
            <EdgeSign where="left" to="mine" side={0} onGo={none} />
            <EdgeSign where="right" to="board" side={1} onGo={none} />
          </div>
        </Frame>
        <Frame name="the chosen card, with its actions" height={200} table>
          <div className="md-risen md-risen-up">
            <OpenCard type="adjutantA" side={0} onAbout={none} onClose={none}>
              <div className="md-opts">
                {(["move", "shoot", "capture", "hold"] as const).map((act, i) => (
                  <button key={act} className={`md-opt${act === "hold" ? " md-opt-hold" : ""}${i === 2 ? " md-opt-off" : ""}`}>
                    <span className="md-opt-name">
                      <ActStamp act={act} side={0} />
                      <span>{["March", "Attack", "Not now", "Discard"][i]}</span>
                    </span>
                  </button>
                ))}
              </div>
            </OpenCard>
          </div>
        </Frame>
        <Frame name="an order that waits for Confirm: the open card, with the order in the place of its picture" height={170} table>
          <div className="md-risen md-risen-up">
            <OrderCard act="move" side={1} name="Prowl" who="Warg Riders A" back={{ label: "Back", title: "", onClick: none }} confirm={{ title: "", disabled: false, onClick: none }}>
              <OrderLine>Two hexes, to <b>Village</b> with cover +1.</OrderLine>
              <OrderNote>New paths put 2 Dread on your discard pile.</OrderNote>
            </OrderCard>
          </div>
        </Frame>
        <Frame name="an order for cards from the reserve: a tap picks one" height={430} table>
          <div className="md-risen md-risen-up">
            <ReinforceOrder game={RESERVE} side={0} role="command" name="Summon" who="King" max={3} onConfirm={none} onBack={none} />
          </div>
        </Frame>
        <Frame name="the cards of both armies" height={430}>
          <div className="md-sheet-body"><Forces game={RESERVE} viewer={0} deck={RESERVE.players[0].deck.length} discard={RESERVE.players[0].discard.length} onInfo={none} /></div>
        </Frame>
      </Part>

      <Part title="Emblems" note="Every card of both armies, in the world chosen in Settings.">
        {([0, 1] as const).map((side) => (
          <div key={side} className="trial-row trial-emblems">
            {EMBLEMS.map((type) => <SmallCard key={type} type={type} side={side} width={84} />)}
          </div>
        ))}
      </Part>

      <Part title="Stamps" note="An action in the colour of its side, brown for both, grey for what any card can do.">
        <div className="trial-row trial-signs">
          {ACT_ICONS.map((act, i) => (
            <One key={act} name={act}><ActStamp act={act} side={i % 3 === 2 ? undefined : ((i % 3) as 0 | 1)} size={36} /></One>
          ))}
        </div>
      </Part>

      <Part title="Signs" note="A part of the game is a woodcut; what works the screen is a line, always as thick. Each in three sizes.">
        <div className="trial-row trial-signs">
          {([...Object.keys(PARTS), ...Object.keys(LINES)] as SignName[]).map((of) => (
            <One key={of} name={of}><span>{SIZES.map((size) => <Sign key={size} of={of} size={size} />)}</span></One>
          ))}
          <One name="compass"><span>{SIZES.map((size) => <Compass key={size} size={size} />)}</span></One>
        </div>
      </Part>

      <Part title="Letters">
        {named("--text-").map((n) => (
          <p key={n} className="trial-text" style={{ fontSize: `var(${n})` }}>
            <b>Almendra</b> <span>Brygada</span> <small>{n.slice(2)}</small>
          </p>
        ))}
      </Part>

      <Part title="Distances, corners, shadows">
        <div className="trial-row">
          {named("--space-").map((n) => (
            <One key={n} name={n.slice(2)}><i className="trial-space" style={{ width: `var(${n})` }} /></One>
          ))}
        </div>
        <div className="trial-row">
          {named("--corner-").map((n) => (
            <One key={n} name={n.slice(2)}><i className="trial-plate" style={{ borderRadius: `var(${n})` }} /></One>
          ))}
          {["--lies", "--lifted"].map((n) => (
            <One key={n} name={n.slice(2)}><i className="trial-plate" style={{ boxShadow: `var(${n})` }} /></One>
          ))}
        </div>
      </Part>

      <Part title="Colours">
        <Colours />
      </Part>
    </div>
  );
}
