/** @jsxImportSource ./words */
// The rulebook: the rules in brief, then chapter by chapter, told in pictures
// and symbols first and as few words as they need; exceptions sit in a "Fine
// print" fold under each chapter. The pictures are drawn with the map's own
// tiles, tokens and dice, so they look like the battle. The tutorial coach
// borrows the dice pictures.

import * as React from "react";
import { sideInk } from "./theme";
import {
  ARMOR_BY_KIND,
  armorOf,
  CONTROL_ORDER,
  CONTROL_RULES,
  ControlRule,
  DEFAULT_CONTROL,
  ActionId,
  CARDS,
  CARD_TYPES,
  CardType,
  DIE,
  FALL_BACK,
  HOLD,
  MOVE_CAMP,
  RECOVER,
  AIM_RANGE,
  KIND_NAME,
  REINFORCEMENTS,
  SQUADS,
  SQUAD_COLOR_NAMES,
  Scenario,
  Side,
  TERRAIN,
  Terrain,
  UnitId,
  isGiant,
  mirrored,
  ownCamps,
  routs,
  totalVp,
  setupOf,
} from "./engine/data";
import { isHit, newGame } from "./engine/engine";
import { SCENARIOS, SIDES, goalsText, actName, cardDef, lookName, startBannersText, inWorld, ownWords, say, theLook, giants } from "./world";
import { DefenceSum, Dice, DieFaces } from "./Dice";
import { ActChip, AimMark, CampMark, CardIcon, DieIcon, FactionMark, FactionShape, GiantMark, GlyphShape, HexIcon, HillIcon, MapMark, NoGiantsMark, PathMark, PennantIcon } from "./Glyph";
import { ActIcon, ActIconKind, ActStamp } from "./ActIcon";
import { LetterBadge, PrintedCard, SmallCard } from "./CardPicture";
import { HexTile, MapView, TokenArt } from "./MapView";
import { InBrief } from "./InBrief";
import { ButtonGuide } from "./Settings";
import { Sign } from "./Sign";

/** Scroll the rulebook to a chapter. */
const go = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
/** "(see Battlefields)": what differs per battlefield is in the appendix at the end. */
const SeeMaps = () => (
  <>
    {" "}(see{" "}
    <a
      href="#rb-maps"
      onClick={(e) => {
        e.preventDefault();
        go("rb-maps");
      }}
    >
      Battlefields
    </a>
    )
  </>
);
/** The exceptions of a chapter, folded away until asked for. */
const Fine = ({ children, title = "Fine print" }: { children: React.ReactNode; title?: string }) => (
  <details className="md-fine">
    <summary>{title}</summary>
    <div>{children}</div>
  </details>
);

// ------------------------------------------------------------ symbols, at the size of the text

const PathIco = ({ side }: { side: Side }) => (
  <MapMark>
    <PathMark x={0} y={0} side={side} title="path" scale={1.7} />
  </MapMark>
);
/** A card type's emblem in a side's colour. */
const Emblem = ({ type, side, size = 26, tag = false }: { type: CardType; side: Side; size?: number; tag?: boolean }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} style={{ color: sideInk(side) }} aria-hidden="true">
    <GlyphShape type={type} side={side} noTag={!tag} />
  </svg>
);
/** The armour of a unit, in its token's shield. */
const Armour = ({ n }: { n: number }) => (
  <span className="md-shieldbox" title={`Armour ${n}`} role="img" aria-label={`Armour ${n}`}>
    {n}
  </span>
);

/** From one tile to the next in a row of the pictures: a hex's width and a little air between the edges. */
const TILE_STEP = Math.sqrt(3) * 40 + 4;

/** What the symbols in this book and on the map mean. */
function SymbolKey() {
  const items: [React.ReactNode, string][] = [
    [<span className="md-initbox">5</span>, "Initiative"],
    [<span className="md-shieldbox">4</span>, "Armour"],
    [<span className="md-shieldbox md-coverbox">1</span>, "Cover"],
    [<GiantMark size={20} />, say("Giant, and what hurts it")],
    [<DieIcon />, "Dice to roll"],
    [<HexIcon />, "Hexes"],
    [<CardIcon />, "Cards"],
    [<HillIcon />, "Hill"],
    [<PennantIcon value={2} size={22} />, "Objective, its points"],
    [<><PathIco side={0} /><PathIco side={1} /></>, "Paths"],
    [<><MapMark><CampMark side={0} /></MapMark><MapMark><CampMark side={1} /></MapMark></>, "Camps"],
    [<><MapMark><AimMark side={0} /></MapMark><MapMark><AimMark side={1} /></MapMark></>, "Target markers"],
    [<><Emblem type="static" side={0} size={20} /><Emblem type="static" side={1} size={20} /></>, "Dread"],
  ];
  return (
    <ul className="md-key" aria-label="Symbols">
      {items.map(([icon, name]) => (
        <li key={name}>
          <span className="md-key-ico md-ico" aria-hidden="true">
            {icon}
          </span>
          {name}
        </li>
      ))}
    </ul>
  );
}

/** A name for both factions at once: "Spearmen | Orc Warband", or one name when they agree. */
const both = (a: string, b: string) => (a === b ? a : `${a} | ${b}`);
/** Both factions' names for one action of a card type. */
const bothAct = (type: CardType, act: ActionId) => both(actName(type, act, 0), actName(type, act, 1));
/** Both factions' names for a unit kind or command card. */
const look = (l: Parameters<typeof lookName>[0]) => both(lookName(l, 0), lookName(l, 1));
/** The same in a sentence: "the King | Dark Lord", but "Civilis | Cerialis". */
const theLooks = (l: Parameters<typeof lookName>[0]) => (([0, 1] as Side[]).every((side) => theLook(l, side) !== lookName(l, side)) ? `the ${look(l)}` : both(theLook(l, 0), theLook(l, 1)));

/** The chance that at least one of `dice` d10s hits when `need` is needed (a 0 always hits). */
export function hitChance(need: number, dice: number) {
  let faces = 0;
  for (let r = 0; r < DIE; r++) if (isHit(r, need)) faces++;
  return 1 - Math.pow(1 - faces / DIE, dice);
}
/** A chance in whole percent; never 100%: a roll is never certain. */
const pct = (chance: number) => `${Math.min(99, Math.max(1, Math.round(chance * 100)))}%`;

// ------------------------------------------------------------ cards and actions

interface CardRow {
  type: CardType;
  title: string;
  names: string;
  /** Only this side's card: the giants differ per side. */
  side?: Side;
}

const unitRows = (): CardRow[] => [
  { type: "riflesA", title: KIND_NAME.rifles, names: look("rifles") },
  { type: "pathA", title: KIND_NAME.pathfinder, names: look("pathfinder") },
  { type: "heavyA", title: KIND_NAME.heavy, names: look("heavy") },
  { type: "marksman", title: KIND_NAME.marksman, names: look("marksman") },
  { type: "mortar", title: KIND_NAME.mortar, names: look("mortar") },
];

const commandRows = (): CardRow[] => [
  { type: "major", title: CARDS.major.name, names: look("major") },
  { type: "captain", title: CARDS.captain.name, names: look("captain") },
  { type: "adjutantA", title: "Lieutenant A, B, C", names: look("adjutant") },
];

/** The cards the Reinforcements add, in a chapter of their own. */
const giantRows = (): CardRow[] => [
  { type: "giantCommander", title: say(CARDS.giantCommander.name), names: look("giantCommander") },
  ...([0, 1] as Side[]).flatMap((side) => [
    { type: "giantLight" as const, title: cardDef("giantLight", side).name, names: say(`Giant of the ${SIDES[side].name}`), side },
    { type: "giantHeavy1" as const, title: `${lookName("giantHeavy", side)} X, Y`, names: say(`Two giants of the ${SIDES[side].name}`), side },
  ]),
];
const GIANT_ACTS = { shoot: "Any enemy unit but a giant.", suppress: "Any enemy unit but a giant: a hit drives it into cover.", fell: "An enemy giant, and nothing else." };

/**
 * What each action does, in the fewest words: its icon, name and chip (dice,
 * hexes, cards) say the rest. The full text is on the card in the game.
 */
const BRIEF: Partial<Record<CardType, Partial<Record<ActionId, string>>>> = {
  riflesA: {
    move: "1 hex, on your paths.",
    shoot: "Any enemy unit.",
    capture: "Take the objective it stands on, if no enemy keeps you off (see Control).",
  },
  pathA: {
    move: "Up to 2 hexes, anywhere. Each new hex becomes your path and costs you 1 Dread.",
    shoot: "Any enemy unit.",
    fix: "1 Dread in your hand leaves the game; draw 1 card.",
    conceal: "1 Dread from the enemy's supply onto its discard pile.",
  },
  heavyA: {
    move: "1 hex, on your paths.",
    shoot: "Any enemy unit.",
    suppress: "A hit takes no card, but drives the unit into cover.",
  },
  marksman: {
    move: "1 hex, anywhere. Makes no path.",
    shoot: "Any enemy unit.",
  },
  mortar: {
    move: "1 hex, on your paths. Your target marker leaves the map.",
    aim: `Put or move your target marker, ${AIM_RANGE} or more hexes away.`,
    blast: "At every unit on the marked hex, yours too. Distance does not count.",
  },
  giantCommander: {
    reinforce: "Giants only, from your reserve to your discard pile.",
    advance: "Any number of your giants on one hex, together, to a hex next to it with a unit of yours. No path needed.",
  },
  giantLight: GIANT_ACTS,
  giantHeavy1: GIANT_ACTS,
  major: {
    reinforce: "From your reserve to your discard pile.",
    rally: "Draw 2 and play them this turn.",
  },
  captain: {
    reinforce: "From your reserve to your discard pile.",
    guide: "Move any unit that is not in cover 1 hex, onto your path or banner. Makes no path.",
  },
  adjutantA: {
    reinforce: "Of its company, from your reserve to your discard pile.",
    push: "Take back 1 card of its company you played this turn.",
  },
};

/** What a unit is, in symbols: its armour, where it may go, and the banner for the one that captures. */
function UnitMarks({ type, side }: { type: CardType; side: Side }) {
  const kind = CARDS[type].kind;
  if (!kind) return null;
  const free = kind === "pathfinder" || kind === "marksman";
  return (
    <span className="md-unit-marks md-ico">
      <Armour n={armorOf(type as UnitId, side)} />
      {isGiant(type) && <GiantMark size={20} />}
      {kind === "rifles" && (
        <span role="img" aria-label="Captures objectives" title="Captures objectives">
          <PennantIcon owner={0} size={19} />
        </span>
      )}
      {free ? (
        <small>anywhere</small>
      ) : (
        <span role="img" aria-label="Only on your paths" title="Only on your paths">
          <PathIco side={side} />
        </span>
      )}
    </span>
  );
}

/** One card type: its names, armour and initiative, then each action with a picture. */
function ActionCard({ row }: { row: CardRow }) {
  const { side } = row;
  const def = cardDef(row.type, side ?? 0);
  return (
    <section className="md-actcard" aria-label={row.title}>
      <header>
        <span className="md-actcard-glyphs">
          {(side === undefined ? ([0, 1] as Side[]) : [side]).map((s) => (
            <SmallCard key={s} type={row.type} side={s} width={side === undefined ? 50 : 58} />
          ))}
        </span>
        <span className="md-actcard-name">
          <b>{row.title}</b>
          {/* Where a side calls it what it is, once is enough. */}
          {!say(row.title).startsWith(row.names) && <span>{row.names}</span>}
          <span>Initiative {def.initiative}</span>
        </span>
        <UnitMarks type={row.type} side={side ?? 0} />
      </header>
      <ul className="md-actlist">
        {def.actions.map((a) => (
          <li key={a.id}>
            <ActStamp act={a.id} side={side} />
            <div>
              <b>{side === undefined ? bothAct(row.type, a.id) : a.name}</b>
              <ActChip spec={a} />{" "}
              <span className="md-act-text">{(side !== undefined && a.id === "move" ? `${a.n === 1 ? "1 hex" : `Up to ${a.n} hexes`}, on your paths.` : say(BRIEF[row.type]?.[a.id] ?? a.text))}</span>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** What any card can do instead of its own actions. */
const ANY_CARD: { act: ActIconKind; name: string; text: string }[] = [
  { act: "hold", name: HOLD.name, text: "No effect: be rid of it." },
  { act: "fallback", name: FALL_BACK.name, text: "Back to your reserve: a thinner deck. Not for Dread." },
  { act: "recover", name: RECOVER.name, text: "All a card of a unit in cover can do, but for Discard and Fall Back. Then it is out of cover." },
];

/** Every card and its actions, with pictures. */
function ActionOverview() {
  return (
    <>
      <h4>Units</h4>
      <div className="md-acts">
        {unitRows().map((row) => (
          <ActionCard key={row.type} row={row} />
        ))}
        <section className="md-actcard" aria-label="Any card">
          <header>
            <span className="md-actcard-name">
              <b>Any card</b>
              <span>instead of its own actions</span>
            </span>
          </header>
          <ul className="md-actlist">
            {ANY_CARD.map((a) => (
              <li key={a.act}>
                <ActStamp act={a.act} />
                <div>
                  <b>{a.name}</b>{" "}
                  <span className="md-act-text">{a.text}</span>
                </div>
              </li>
            ))}
          </ul>
        </section>
      </div>
      <h4>Command cards (no token)</h4>
      <div className="md-acts">
        {commandRows().map((row) => (
          <ActionCard key={row.type} row={row} />
        ))}
        <section className="md-actcard" aria-label="Dread">
          <header>
            <span className="md-actcard-glyphs">
              <SmallCard type="static" side={0} width={50} />
            </span>
            <span className="md-actcard-name">
              <b>Dread</b>
              <span>a useless card</span>
              <span>Initiative {CARDS.static.initiative}</span>
            </span>
          </header>
          <ul className="md-actlist">
            <li>
              <ActStamp act="bid" />
              <div>
                <span className="md-act-text">Only good to bid or discard. It clogs your deck.</span>
              </div>
            </li>
            <li>
              <ActStamp act="fix" />
              <div>
                <b>{bothAct("pathA", "fix")}</b>{" "}
                <span className="md-act-text">Your scouts take it out of the game for good.</span>
              </div>
            </li>
          </ul>
        </section>
      </div>
    </>
  );
}

/** A card in a picture of the round, as in the hand: its initiative in the corner and its emblem; face down without a type. */
const RoundCard = ({ x, y = 4, side, type }: { x: number; y?: number; side: Side; type?: CardType }) => (
  <g transform={`translate(${x} ${y})`}>
    <g transform="translate(13 18) scale(1.08)">
      <PrintedCard type={type} side={side} />
    </g>
  </g>
);

/** A round from first to last: draw, bid, the higher bid's orders, then the other side's, and the cards away. */
function RoundSteps() {
  // The example: the Alliance bids its Ruler, the Shadow its infantry.
  const hands: Record<Side, CardType[]> = { 0: ["major", "riflesA", "pathA", "heavyA"], 1: ["riflesA", "pathA", "marksman", "static"] };
  const row = (side: Side) => hands[side].slice(1).map((t, i) => <RoundCard key={t} x={24 + i * 30} side={side} type={t} />);
  const flag = (side: Side) => (
    <g transform="translate(1 13) scale(0.75)" color={sideInk(side)}>
      <FactionShape side={side} />
    </g>
  );
  const steps: { name: string; text: React.ReactNode; art: React.ReactNode }[] = [
    {
      name: "Draw",
      text: "Both sides draw 4 cards.",
      art: hands[0].map((t, i) => <RoundCard key={t} x={i * 30} side={0} type={t} />),
    },
    {
      name: "Bid",
      text: "Each secretly picks 1 card; both turn over. The higher number goes first.",
      art: (
        <>
          <RoundCard x={14} side={0} type={hands[0][0]} />
          <text x="58" y="29" textAnchor="middle" className="md-round-more">
            &gt;
          </text>
          <RoundCard x={76} side={1} type={hands[1][0]} />
        </>
      ),
    },
    {
      name: "First side's orders",
      text: "It plays its other 3 cards one by one, one action each. Then they go to its discard pile.",
      art: <>{flag(0)}{row(0)}</>,
    },
    {
      name: "Other side's orders",
      text: "Then the other side plays its 3.",
      art: <>{flag(1)}{row(1)}</>,
    },
    {
      name: "Next round",
      text: "Both sides draw 4 cards again.",
      art: (
        <>
          <RoundCard x={3} y={2} side={0} />
          <RoundCard x={0} y={5} side={0} />
          <path d="M36 22H54" className="md-cycle-arrow" />
          <path d="M60 22l-8 -4.5v9z" className="md-cycle-head" />
          {hands[0].map((t, i) => (
            <RoundCard key={t} x={65 + i * 8} side={0} type={t} />
          ))}
        </>
      ),
    },
  ];
  return (
    <ol className="md-round">
      {steps.map((step, i) => (
        <li key={step.name}>
          <span className="md-step-no">{i + 1}</span>
          <svg viewBox="-1 0 118 44" aria-hidden="true">
            {step.art}
          </svg>
          <span>
            <b>{step.name}</b> {step.text}
          </span>
        </li>
      ))}
    </ol>
  );
}

/** The way of a card: deck, hand, discard pile and round again, with the reserve and the Dread supply feeding it. */
function CardCycle() {
  const pile = (x: number, y: number, name: string, dread = false) => (
    <g transform={`translate(${x} ${y})`}>
      <rect x="-12" y="-19" width="26" height="34" rx="3" className="md-pile md-pile-under" />
      <rect x="-14" y="-17" width="26" height="34" rx="3" className="md-pile" />
      {dread && (
        <g transform="translate(-10 -9) scale(0.75)" color={sideInk(1)}>
          <GlyphShape type="static" side={1} noTag />
        </g>
      )}
      <text y="31" textAnchor="middle" className="md-fig-label md-fig-strong">
        {name}
      </text>
    </g>
  );
  const arrow = (d: string) => <path d={d} className="md-cycle-arrow" markerEnd="url(#rb-arrow)" />;
  const label = (x: number, y: number, text: string, anchor: "start" | "middle" | "end" = "middle") => (
    <text x={x} y={y} textAnchor={anchor} className="md-fig-label">
      {text}
    </text>
  );
  return (
    <figure className="md-fig">
      <svg
        viewBox="0 0 340 196"
        className="md-fig-svg"
        role="img"
        aria-label="Draw 4 cards from your deck into your hand. Cards you play or bid go to the discard pile, which is shuffled into a new deck when the deck is empty. Reinforce brings cards from your reserve to the discard pile, Fall Back returns a card from your hand to the reserve, and each new path puts a Dread from the supply on the discard pile."
      >
        <defs>
          <marker id="rb-arrow" viewBox="0 0 8 8" refX="6" refY="4" markerWidth="8" markerHeight="8" markerUnits="userSpaceOnUse" orient="auto">
            <path d="M0 0.5L8 4L0 7.5z" className="md-cycle-head" />
          </marker>
        </defs>
        {pile(42, 56, "Deck")}
        {pile(170, 56, "Hand")}
        {pile(276, 56, "Discard")}
        {pile(106, 158, "Reserve")}
        {pile(276, 158, "Dread supply", true)}
        {arrow("M62 56H148")}
        {label(105, 50, "draw 4")}
        {arrow("M190 56H254")}
        {label(222, 50, "bid, play")}
        {arrow("M276 32C264 8 54 8 42 32")}
        {label(159, 9, "deck empty: shuffle")}
        {arrow("M150 78L118 132")}
        {label(127, 104, "Fall Back", "end")}
        {arrow("M126 156C186 152 214 120 254 74")}
        {label(178, 162, "Reinforce", "start")}
        {arrow("M276 134V94")}
        {label(282, 116, "new path", "start")}
      </svg>
    </figure>
  );
}

// ------------------------------------------------------------ tokens

/** A token in one of its states, with what that means. */
const TokenState = ({ name, children, ...art }: { name: string; children: React.ReactNode } & React.ComponentProps<typeof TokenArt>) => (
  <li>
    <svg viewBox="-20 -20 40 40" aria-hidden="true">
      <TokenArt {...art} />
    </svg>
    <span>
      <b>{name}</b> {children}
    </span>
  </li>
);

/** How to read a token: an Alliance infantry token with its parts named. */
function TokenGuide() {
  // The token at 2.2 times its size on the map, centred at 170, 58; the labels
  // start 56 to the left and right of its centre.
  const at = (x: number, y: number) => [170 + x * 2.2, 58 + y * 2.2] as const;
  const labels: { text: string; x: number; y: number; to: readonly [number, number]; end?: boolean }[] = [
    { text: "Rim: the side's colour", x: 114, y: 24, to: at(-13, -13), end: true },
    { text: "Company", x: 114, y: 78, to: at(-8.5, 7), end: true },
    { text: "Cards: one dot each", x: 114, y: 106, to: at(0, 13.6), end: true },
    { text: `Unit: ${lookName("rifles", 0)}`, x: 226, y: 38, to: at(4, -6) },
    { text: "Armour", x: 226, y: 82, to: at(8.5, 7) },
  ];
  return (
    <figure className="md-fig">
      <svg viewBox="0 0 340 116" className="md-fig-svg md-fig-token" role="img" aria-label="An infantry token: the rim in the side's colour, the unit's emblem, the company letter, the armour in a shield and one dot per card.">
        <g transform="translate(170 58) scale(2.2)">
          <TokenArt side={0} id="riflesA" cards={3} />
        </g>
        {labels.map((l) => (
          <g key={l.text}>
            <path d={`M${l.end ? l.x + 3 : l.x - 3} ${l.y - 4}L${l.to[0]} ${l.to[1]}`} className="md-fig-line" />
            <circle cx={l.to[0]} cy={l.to[1]} r="1.6" className="md-fig-dot" />
            <text x={l.x} y={l.y} textAnchor={l.end ? "end" : "start"} className="md-fig-label">
              {l.text}
            </text>
          </g>
        ))}
      </svg>
    </figure>
  );
}

// ------------------------------------------------------------ companies

/** Whether something goes, in the corner of a picture. */
const Verdict = ({ yes }: { yes: boolean }) => (
  <>
    <circle r="11" className={yes ? "md-verdict-yes" : "md-verdict-no"} />
    <path d={yes ? "M-5 0.5l3.5 3.5L5 -4" : "M-4 -4L4 4M4 -4L-4 4"} className="md-verdict-mark" />
  </>
);

/** What a company is and what its letter is for, in two pictures; and who has no letter. */
function CompanyGuide() {
  const card = (type: CardType, x: number) => (
    <g transform={`translate(${x} 44) scale(2.1)`}>
      <PrintedCard type={type} side={0} />
    </g>
  );
  const token = (id: UnitId, x: number, yes: boolean) => (
    <g transform={`translate(${x} 44)`}>
      <g transform="scale(1.6)">
        <TokenArt side={0} id={id} cards={3} />
      </g>
      <g transform="translate(26 -26)">
        <Verdict yes={yes} />
      </g>
    </g>
  );
  const arrow = (from: number, to: number) => (
    <>
      <path d={`M${from} 44H${to - 8}`} className="md-cycle-arrow" />
      <path d={`M${to} 44l-9 -5.5v11z`} className="md-cycle-head" />
    </>
  );
  const [ownA, ownB, leader] = [cardDef("riflesA", 0).name, cardDef("riflesB", 0).name, cardDef("adjutantA", 0).name];
  return (
    <>
      <p>
        A company is a group of your units with the same letter, on their cards and on their tokens. There are three:{" "}
        {SQUADS.map((q, i) => (
          <React.Fragment key={q}>
            {i > 0 && ", "}
            <LetterBadge of={q} /> {SQUAD_COLOR_NAMES[q]}
          </React.Fragment>
        ))}
        .
      </p>
      <figure className="md-fig">
        <svg viewBox="0 0 340 88" className="md-fig-svg" role="img" aria-label={`${ownA}: the card orders the token with the same letter, not ${ownB}.`}>
          {card("riflesA", 50)}
          {arrow(84, 144)}
          {token("riflesA", 184, true)}
          {token("riflesB", 280, false)}
        </svg>
      </figure>
      <p>
        <b>A card is for one unit: the one with its name and its letter.</b> A card of {ownA} never orders {ownB}, and a hit on {ownA} takes away a card of {ownA}.
      </p>
      <figure className="md-fig">
        <svg viewBox="0 0 340 88" className="md-fig-svg" role="img" aria-label={`${leader} commands company A: ${(["riflesA", "pathA", "heavyA"] as const).map((t) => cardDef(t, 0).name).join(", ")}.`}>
          {card("adjutantA", 50)}
          {arrow(84, 124)}
          {card("riflesA", 158)}
          {card("pathA", 218)}
          {card("heavyA", 278)}
        </svg>
      </figure>
      <p>
        <b>{capital(theLooks("adjutant"))} commands one company.</b> {leader} brings in cards of company A from your reserve, or gives you back one that you played this turn. Companies B and C work the same.
      </p>
      <ul className="md-who">
        <li>
          <span className="md-who-ico">
            <Emblem type="major" side={0} />
            <Emblem type="captain" side={0} />
          </span>
          <span>
            <b>
              {capital(theLooks("major"))}, {theLooks("captain")}
            </b>{" "}
            command every company, and the units without one.
          </span>
        </li>
        <li>
          <span className="md-who-ico">
            <Emblem type="marksman" side={0} />
            <Emblem type="mortar" side={0} />
          </span>
          <span>
            <b>No company:</b> {say("the hero, the siege engine and the giants.")} The <LetterBadge of="X" /> and <LetterBadge of="Y" /> of {look("giantHeavy")} only tell the two apart.
          </span>
        </li>
      </ul>
      <p>For the rest the letter makes no difference: paths, banners and points are for all your units together, and any of them can share a hex. Only a few battlefields give each company a camp of its own.</p>
    </>
  );
}

// ------------------------------------------------------------ attacks

/** The example attack: three hexes in a row, the attacker, the target in a forest, and the dice. */
function AttackGuide() {
  const hw = TILE_STEP;
  const cy = 62;
  const xs = [0, 1, 2].map((i) => 6 + hw / 2 + i * hw);
  const ground: Terrain[] = ["plains", "plains", "woods"];
  const attacker = cardDef("riflesA", 0).name;
  const target = cardDef("riflesB", 1).name;
  const armour = ARMOR_BY_KIND.rifles;
  const cover = TERRAIN.woods.cover;
  const dist = 2;
  const need = armour + cover + dist;
  const rolls = [8];
  return (
    <figure className="md-fig md-attack">
      <svg viewBox={`0 0 ${(12 + 3 * hw).toFixed(1)} 108`} className="md-fig-svg" role="img" aria-label={`${attacker} attack ${target}, two hexes away in the woods.`}>
        {xs.map((x, i) => (
          <HexTile key={i} terrain={ground[i]} x={x} y={cy} />
        ))}
        {/* Distance: the hexes up to and including the target's, the attacker's own not counted. */}
        <path d={`M${xs[1] - 22} 12H${xs[2] + 22}`} className="md-fig-ruler" />
        {[1, 2].map((d) => (
          <g key={d} transform={`translate(${xs[d]} 12)`}>
            <circle r="8" className="md-fig-count" />
            <text y="3.6" textAnchor="middle" className="md-fig-count-n">
              {d}
            </text>
          </g>
        ))}
        <g transform={`translate(${xs[0]} ${cy})`}>
          <TokenArt side={0} id="riflesA" cards={3} />
        </g>
        <g transform={`translate(${xs[2]} ${cy})`}>
          <TokenArt side={1} id="riflesB" cards={2} />
        </g>
        <path d={`M${xs[0] + 23} ${cy}H${xs[2] - 31}`} className="md-fig-arrow" />
        <path d={`M${xs[2] - 23} ${cy}l-9 -5.5v11z`} className="md-fig-arrowhead" />
      </svg>
      <figcaption>
        {attacker} attack {target}, two hexes away in the woods.
      </figcaption>
      <ol className="md-attack-steps">
        <li>
          <span className="md-step-no">1</span>
          <div>
            <b className="md-step-title">Defence</b>
            <DefenceSum armour={armour} cover={cover} dist={dist} terrain="woods" />
            <p>Count the hexes up to the target, its own included: next door is 1, the same hex 0.</p>
          </div>
        </li>
        <li>
          <span className="md-step-no">2</span>
          <div>
            <b className="md-step-title">Roll</b>
            <DieFaces need={need} />
            <p>
              A die hits on {need} or higher. <b>A 0 always hits</b>, at any distance.
            </p>
          </div>
        </li>
        <li>
          <span className="md-step-no">3</span>
          <div>
            <b className="md-step-title">Result</b>
            <div className="md-roll">
              <Dice rolls={rolls} need={need} />
              <span>
                The {rolls.find((r) => isHit(r, need))} hits: {target} loses one card.
              </span>
            </div>
            <p>One hit is enough; more hits do nothing extra.</p>
          </div>
        </li>
      </ol>
    </figure>
  );
}

/** The chance that an attack hits, by the number needed and the dice rolled. */
function ChanceTable() {
  // Who rolls how many dice, read from the cards: an attack under the unit's kind, Suppress under its own name.
  const who: Record<number, string[]> = {};
  // The giants have a chapter of their own.
  const kinds = (Object.keys(KIND_NAME) as (keyof typeof KIND_NAME)[]).filter((k): k is keyof typeof ARMOR_BY_KIND => k in ARMOR_BY_KIND);
  for (const kind of kinds) {
    const card = Object.values(CARDS).find((c) => c.role === "unit" && c.kind === kind);
    for (const spec of card?.actions ?? []) {
      if (!spec.dice) continue;
      const label = spec.id === "suppress" ? bothAct(card!.type, "suppress") : KIND_NAME[kind].toLowerCase();
      if (!(who[spec.dice] ?? []).includes(label)) who[spec.dice] = [...(who[spec.dice] ?? []), label];
    }
  }
  const dice = Object.keys(who).map(Number).sort((a, b) => a - b);
  // From the lowest defence there is (the lowest armour, in the open, in the same hex) up to 10+, where only a 0 hits.
  const needs = Array.from({ length: DIE - Math.min(...kinds.map((k) => ARMOR_BY_KIND[k])) + 1 }, (_, i) => DIE - i).reverse();
  return (
    <div className="md-chance-wrap">
      <table className="md-chance">
        <caption>
          By the number needed and the dice rolled. At {DIE}+ only a 0 hits.
        </caption>
        <thead>
          <tr>
            <th scope="col">Needed</th>
            {dice.map((d) => (
              <th scope="col" key={d}>
                <span>
                  {d} {d === 1 ? "die" : "dice"}
                </span>
                <small>{who[d].join(", ")}</small>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {needs.map((need) => (
            <tr key={need}>
              <th scope="row">{need}+</th>
              {dice.map((d) => {
                const c = hitChance(need, d);
                return (
                  // Darker is likelier; at most a mid red, so the ink stays readable on every cell.
                  <td key={d} style={{ background: `color-mix(in srgb, var(--mark-attack-tint) ${Math.round(c * 55)}%, transparent)` }}>
                    {pct(c)}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ------------------------------------------------------------ for the tutorial coach

/** How a die hits, on the rulebook's example. */
export function DiceLesson() {
  return (
    <div className="md-lesson">
      <DefenceSum armour={ARMOR_BY_KIND.rifles} cover={TERRAIN.woods.cover} dist={2} terrain="woods" />
      <DieFaces need={ARMOR_BY_KIND.rifles + TERRAIN.woods.cover + 2} />
    </div>
  );
}

/** What became of the player's attack, after the number needed. */
const ROLL_OUTCOME: Record<"miss" | "hit" | "eliminated" | "routed" | "cover", [string, string]> = {
  miss: ["a miss", "Nearer targets are easier to hit."],
  hit: ["a hit", "The target lost one card."],
  eliminated: ["a hit", "The target had no card left and left the map."],
  routed: ["a hit", "The target had no card left and is routed: it stays, inactive, until it rallies."],
  cover: ["a hit", "The target took cover: it must Regroup before it can act again."],
};

/** The dice of the player's own attack: red ones hit. */
export function RollLesson({ rolls, need, result }: { rolls: number[]; need: number; result: keyof typeof ROLL_OUTCOME }) {
  const [verdict, after] = ROLL_OUTCOME[result];
  return (
    <div className="md-lesson md-roll">
      <Dice rolls={rolls} need={need} />
      <span>
        Needed {need}+ or a 0: <b>{verdict}</b>. {after}
      </span>
    </div>
  );
}

// ------------------------------------------------------------ hills

/**
 * Hill cover: a target on a hill, attacked from the fields (cover 3) and from
 * the next hill (cover 1). Three tiles in a row: fields, hill, hill.
 */
function HillGuide() {
  const hw = TILE_STEP;
  const cy = 50;
  const xs = [0, 1, 2].map((i) => 6 + hw / 2 + i * hw);
  const ground: Terrain[] = ["plains", "ridge", "ridge"];
  const hills = TERRAIN.ridge;
  const armour = ARMOR_BY_KIND.rifles;
  const target = cardDef("riflesB", 1).name;
  const fromField = cardDef("heavyA", 0).name;
  const fromHill = cardDef("riflesA", 0).name;
  const arrow = (from: number, to: number, y: number) => (
    <>
      <path d={`M${from} ${y}H${to}`} className="md-fig-arrow" />
      <path d={`M${to + (to > from ? 8 : -8)} ${y}l${to > from ? -9 : 9} -5.5v11z`} className="md-fig-arrowhead" />
    </>
  );
  return (
    <figure className="md-fig md-attack">
      <svg viewBox={`0 0 ${(12 + 3 * hw).toFixed(1)} 100`} className="md-fig-svg" role="img" aria-label={`${target} on a hill, attacked by ${fromField} from the fields and by ${fromHill} from the next hill.`}>
        {xs.map((x, i) => (
          <HexTile key={i} terrain={ground[i]} x={x} y={cy} />
        ))}
        <g transform={`translate(${xs[0]} ${cy - 4})`}>
          <TokenArt side={0} id="heavyA" cards={2} />
        </g>
        <g transform={`translate(${xs[1]} ${cy - 4})`}>
          <TokenArt side={1} id="riflesB" cards={2} />
        </g>
        <g transform={`translate(${xs[2]} ${cy - 4})`}>
          <TokenArt side={0} id="riflesA" cards={3} />
        </g>
        {arrow(xs[0] + 23, xs[1] - 31, cy - 4)}
        {arrow(xs[2] - 23, xs[1] + 31, cy - 4)}
      </svg>
      <ul className="md-hill-sums">
        <li>
          <b>From the fields</b>
          <DefenceSum armour={armour} cover={hills.cover} dist={1} terrain="hill" />
        </li>
        <li>
          <b>From the next hill</b>
          <DefenceSum armour={armour} cover={hills.hill!} dist={1} terrain="hill to hill" />
        </li>
      </ul>
    </figure>
  );
}

/** A siege engine's attack: the target marker three hexes away, on an enemy, with the distance counted. */
function SiegeGuide() {
  const hw = TILE_STEP;
  const cy = 62;
  const xs = Array.from({ length: AIM_RANGE + 1 }, (_, i) => 6 + hw / 2 + i * hw);
  const last = xs[AIM_RANGE];
  return (
    <figure className="md-fig md-attack">
      <svg
        viewBox={`0 0 ${(12 + xs.length * hw).toFixed(1)} 108`}
        className="md-fig-svg"
        role="img"
        aria-label={`The ${lookName("mortar", 0)}'s target marker on a hex ${AIM_RANGE} hexes away, with an enemy unit on it.`}
      >
        {xs.map((x, i) => (
          <HexTile key={i} terrain={i === AIM_RANGE ? "village" : "plains"} x={x} y={cy} />
        ))}
        <path d={`M${xs[1] - 22} 12H${last + 22}`} className="md-fig-ruler" />
        {xs.slice(1).map((x, i) => (
          <g key={x} transform={`translate(${x} 12)`}>
            <circle r="8" className="md-fig-count" />
            <text y="3.6" textAnchor="middle" className="md-fig-count-n">
              {i + 1}
            </text>
          </g>
        ))}
        <g transform={`translate(${xs[0]} ${cy})`}>
          <TokenArt side={0} id="mortar" cards={2} />
        </g>
        <path d={`M${xs[0] + 23} ${cy}H${last - 31}`} className="md-fig-arrow" />
        <path d={`M${last - 23} ${cy}l-9 -5.5v11z`} className="md-fig-arrowhead" />
        <g transform={`translate(${last} ${cy})`}>
          <TokenArt side={1} id="riflesA" cards={2} />
          <g transform="translate(16 17)">
            <AimMark side={0} />
          </g>
        </g>
      </svg>
      <ol className="md-attack-steps">
        <li>
          <span className="md-step-no">1</span>
          <div>
            <b className="md-step-title">{bothAct("mortar", "aim")}</b>
            <p>
              Put the marker on a hex {AIM_RANGE} or more away. It stays there after the attack and leaves the map when the engine moves or leaves the board.
            </p>
          </div>
        </li>
        <li>
          <span className="md-step-no">2</span>
          <div>
            <b className="md-step-title">{bothAct("mortar", "blast")}</b>
            <p>One die at every unit on the marked hex: the enemy's first, then your own.</p>
            <DefenceSum armour={ARMOR_BY_KIND.rifles} cover={TERRAIN.village.cover} dist={0} terrain="village" ranged={false} />
          </div>
        </li>
      </ol>
    </figure>
  );
}

/** Where a hit finds its card: hand, then discard pile, then deck; none left, and the unit is gone. */
function HitOrder() {
  const places: [string, string][] = [
    ["1", "Hand"],
    ["2", "Discard pile"],
    ["3", "Deck"],
  ];
  return (
    <ol className="md-flow" aria-label="Where a hit takes a card, in this order">
      {places.map(([n, name]) => (
        <li key={n}>
          <span className="md-flow-card">{n}</span>
          {name}
        </li>
      ))}
      <li>
        <svg viewBox="-20 -20 40 40" width="38" height="38" aria-hidden="true" className="md-flow-gone">
          <TokenArt side={1} id="riflesB" cards={0} />
        </svg>
        None: unit off the map
      </li>
    </ol>
  );
}

// ------------------------------------------------------------ control

/** How much larger than on the map a tile is drawn where a lot stands on it, to keep that clear of its edge. */
const ROOMY = 1.18;

/** An objective's hex: its pennant in the holder's colour, the units on it, and a verdict in the corner. */
function ObjectiveHex({ owner, units = [], verdict }: { owner?: Side; units?: { side: Side; routed?: boolean; gone?: boolean }[]; verdict?: boolean }) {
  const scale = units.length > 1 ? 0.78 : 1;
  return (
    <svg viewBox="-42 -47.5 84 95" className="md-objective" aria-hidden="true">
      <HexTile terrain="plains" x={0} y={0} scale={ROOMY} />
      <g transform="translate(-10.7 -36)">
        <PennantIcon value={2} owner={owner} size={26} />
      </g>
      {units.map((u, i) => (
        <g key={u.side} transform={`translate(${units.length > 1 ? i * 30 - 15 : 0} 12) scale(${scale})`}>
          {u.gone ? <circle r="16" className="md-fig-gone" /> : <TokenArt side={u.side} id="riflesA" cards={u.routed ? 0 : 2} routed={u.routed} />}
        </g>
      ))}
      {verdict !== undefined && (
        <g transform="translate(28 -30)">
          <Verdict yes={verdict} />
        </g>
      )}
    </svg>
  );
}

/** Control from the first banner to losing it, in four pictures. */
function ControlSteps() {
  const steps: { name: string; text: string; owner?: Side; units: { side: Side }[]; score: [number, number] }[] = [
    { name: "Stand on it", text: "Move infantry onto the objective.", units: [{ side: 0 }], score: [0, 0] },
    { name: bothAct("riflesA", "capture"), text: "The banner is yours, and so are its points.", owner: 0, units: [{ side: 0 }], score: [2, 0] },
    { name: ownWords() ? "Move on" : "March on", text: "It stays yours when you leave.", owner: 0, units: [], score: [2, 0] },
    { name: "Lose it", text: "Only enemy infantry that captures it takes it over.", owner: 1, units: [{ side: 1 }], score: [0, 2] },
  ];
  return (
    <ol className="md-control-steps">
      {steps.map((step, i) => (
        <li key={step.name}>
          <span className="md-control-pic">
            <span className="md-step-no">{i + 1}</span>
            <ObjectiveHex owner={step.owner} units={step.units} />
          </span>
          <span className="md-control-score" role="img" aria-label={`${SIDES[0].name} ${step.score[0]}, ${SIDES[1].name} ${step.score[1]} points`}>
            {([0, 1] as Side[]).map((side) => (
              <span key={side} style={{ color: sideInk(side) }}>
                <FactionMark side={side} size={14} /> {step.score[side]}
              </span>
            ))}
          </span>
          <b>{step.name}</b>
          <span>{step.text}</span>
        </li>
      ))}
    </ol>
  );
}

/** The control rules, a row of pictures each: may your infantry capture with an enemy unit on the hex, and what does the last hit do? */
function ControlRules({ control }: { control?: ControlRule }) {
  return (
    <div className="md-control-rules">
      {CONTROL_ORDER.map((r) => {
        const open = r !== "normandy";
        const pictures: { art: React.ReactNode; text: React.ReactNode }[] = [
          {
            art: <ObjectiveHex units={[{ side: 0 }, { side: 1 }]} verdict={open} />,
            text: <><b>Unclaimed,</b> enemy on it: {open ? "you can capture" : "no capture"}</>,
          },
          {
            art: <ObjectiveHex owner={1} units={[{ side: 0 }, { side: 1 }]} verdict={false} />,
            text: <><b>The enemy's,</b> enemy on it: no capture</>,
          },
          {
            art: <ObjectiveHex units={[routs(r) ? { side: 1, routed: true } : { side: 1, gone: true }]} />,
            text: <><b>Hit, no card left:</b> {routs(r) ? "routed, it stays but holds nothing" : "off the map"}</>,
          },
        ];
        return (
          <section key={r} className={control === r ? "md-actcard md-control-on" : "md-actcard"} aria-label={CONTROL_RULES[r].name}>
            <header>
              <span className="md-actcard-name">
                <b>{CONTROL_RULES[r].name}</b>
              </span>
              {(control === r || r === DEFAULT_CONTROL) && <small>{control === r ? "this battle" : "the default"}</small>}
            </header>
            <ul>
              {pictures.map((pic, i) => (
                <li key={i}>
                  {pic.art}
                  <span>{pic.text}</span>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

// ------------------------------------------------------------ paths

/** Scouts open a way of two hexes: a path on each, and a Dread for each. */
function PathGuide() {
  const hw = TILE_STEP * ROOMY;
  const cy = 50;
  const xs = [0, 1, 2].map((i) => 6 + hw / 2 + i * hw);
  return (
    <figure className="md-fig">
      <svg viewBox={`0 0 ${(12 + 3 * hw).toFixed(1)} 100`} className="md-fig-svg" role="img" aria-label="Scouts go two hexes from a hex on your paths: each new hex becomes a path and costs 1 Dread.">
        {xs.map((x, i) => (
          <HexTile key={i} terrain="plains" x={x} y={cy} scale={ROOMY} />
        ))}
        {xs.map((x) => (
          <PathMark key={x} x={x - 14} y={cy + 23} side={0} title="path" scale={1.2} />
        ))}
        <path d={`M${xs[0]} ${cy - 9}H${xs[2] - 31}`} className="md-fig-arrow md-fig-way" />
        <path d={`M${xs[2] - 23} ${cy - 9}l-9 -5.5v11z`} className="md-fig-arrowhead md-fig-way" />
        <g transform={`translate(${xs[2]} ${cy - 9})`}>
          <TokenArt side={0} id="pathA" cards={2} />
        </g>
        {[1, 2].map((i) => (
          <g key={i} transform={`translate(${xs[i] - 3} ${cy + 15.5})`}>
            <rect x="0" y="0" width="26" height="15" rx="7.5" className="md-pile" />
            <text x="4" y="11" className="md-fig-label md-fig-strong">
              +1
            </text>
            <g transform="translate(13.5 2) scale(0.46)" color={SIDES[0].color}>
              <GlyphShape type="static" side={0} noTag />
            </g>
          </g>
        ))}
      </svg>
    </figure>
  );
}

/** Who may go where. */
function WhoGoesWhere() {
  const rows: { who: React.ReactNode; name: string; text: string }[] = [
    {
      who: <><Emblem type="pathA" side={0} /><Emblem type="pathA" side={1} /></>,
      name: KIND_NAME.pathfinder,
      text: "Anywhere. They make the paths.",
    },
    {
      who: <><Emblem type="riflesA" side={0} /><Emblem type="heavyA" side={0} /><Emblem type="mortar" side={0} /></>,
      name: `${KIND_NAME.rifles}, ${KIND_NAME.heavy.toLowerCase()}, ${KIND_NAME.mortar.toLowerCase()}`,
      text: "Only onto your paths.",
    },
    {
      who: <><Emblem type="marksman" side={0} /><Emblem type="marksman" side={1} /></>,
      name: KIND_NAME.marksman,
      text: "Anywhere. Makes no paths.",
    },
    {
      who: <ActStamp act="guide" size={34} />,
      name: `Led by ${theLooks("captain")}`,
      text: "Any unit: onto your paths or your banners. Makes no paths.",
    },
  ];
  return (
    <ul className="md-who">
      {rows.map((r) => (
        <li key={r.name}>
          <span className="md-who-ico">{r.who}</span>
          <span>
            <b>{r.name}</b> {r.text}
          </span>
        </li>
      ))}
    </ul>
  );
}

// ------------------------------------------------------------ battlefields

/** One fact about a battlefield, behind its symbol. */
const Fact = ({ icon, name, children }: { icon: React.ReactNode; name: string; children: React.ReactNode }) => (
  <li>
    <span className="md-fact-ico md-ico" aria-hidden="true">
      {icon}
    </span>
    <span>
      <b>{name}</b> {children}
    </span>
  </li>
);

/** A battlefield's name without what follows the dash: "Amon Sûl". */
const shortName = (sc: Scenario) => sc.name.split(" – ")[0];
const capital = (text: string) => text && text[0].toUpperCase() + text.slice(1);
/** What wins the battlefield, in words. */
const goalOf = (sc: Scenario) => goalsText(sc) ?? `Control ${sc.target} victory points.`;
const bannersOf = (sc: Scenario) => capital(startBannersText(sc)) || "None: every objective starts unclaimed";

/** A side's cards at the start: an emblem per card type, with how many. */
function Forces({ sc, side }: { sc: Scenario; side: Side }) {
  const { deck, reserve } = setupOf(sc, side);
  return (
    <div className="md-muster">
      <b style={{ color: sideInk(side) }}>{SIDES[side].name}</b>
      {([["Deck", deck], ["Reserve", reserve]] as const).map(([name, counts]) => {
        const types = CARD_TYPES.filter((t) => (counts[t] ?? 0) > 0);
        return (
          <div key={name}>
            <small>{name}</small>
            <ul>
              {types.map((t) => (
                <li key={t} title={`${counts[t]} ${cardDef(t, side).name}`} aria-label={`${counts[t]} ${cardDef(t, side).name}`}>
                  <Emblem type={t} side={side} size={24} tag />
                  <span aria-hidden="true">{counts[t]}</span>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </div>
  );
}

/** A battlefield in the appendix: its name and goal; opened, its map at the start and its mission. */
function Battlefield({ sc }: { sc: Scenario }) {
  // The map is drawn only once the battlefield is opened.
  const [open, setOpen] = React.useState(false);
  const own = ownCamps(sc);
  const targets = sc.targets ?? [sc.target, sc.target];
  return (
    <details className="md-battlefield" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>
        <span className="md-battlefield-name">
          {sc.name}
          {sc.status === "beta" && <span className="md-beta">Beta</span>}
        </span>
        <span className="md-battlefield-goal md-ico" aria-hidden="true">
          {sc.targets ? (
            ([0, 1] as Side[]).map((side) =>
              targets[side] !== null ? (
                <PennantIcon key={side} value={targets[side]!} owner={side} size={24} />
              ) : sc.capWinner === side ? (
                <span key={side} style={{ color: sideInk(side) }}>
                  <Sign of="hourglass" />
                </span>
              ) : (
                <span key={side} className="md-pinned">
                  <Emblem type="riflesA" side={side ? 0 : 1} size={24} />
                </span>
              ),
            )
          ) : (
            <PennantIcon value={sc.target} size={24} />
          )}
        </span>
      </summary>
      {open && (
        <div className="md-battlefield-body">
          <BattlefieldMap sc={sc} />
          <ul className="md-facts">
            <Fact icon={<PennantIcon size={20} />} name="Goal.">
              {goalOf(sc)} <span className="md-muted">{totalVp(sc)} on the map.</span>
            </Fact>
            <Fact icon={<PennantIcon owner={0} size={20} />} name="Banners at the start.">
              {bannersOf(sc)}.
            </Fact>
            <Fact icon={<Emblem type="riflesA" side={0} size={22} />} name="Pinning.">
              {sc.pinWins ? "Wins at once." : "Does not win: a pinned side plays on."}
            </Fact>
            <Fact icon={<span className="md-initbox">1</span>} name="Initiative.">
              {sc.initiative !== undefined ? `The ${SIDES[sc.initiative].name}.` : "Chance decides."}
            </Fact>
            {sc.giants && (
              <Fact icon={<Emblem type="giantHeavy1" side={0} size={22} />} name="Reinforcements.">
                Always: {inWorld({ middleEarth: "Ents and trolls", roman: "colossi", ww2: "tanks" })} take part.{sc.noGiants.length > 0 && " They cannot enter the hexes with the red sign."}
              </Fact>
            )}
            {!mirrored(sc) && (
              <Fact icon={<HexIcon />} name="Sides.">
                The {SIDES[0].name} {sc.fronts[0]}, the {SIDES[1].name} {sc.fronts[1]}.
              </Fact>
            )}
            <Fact icon={<MapMark><CampMark side={0} /></MapMark>} name="Camps.">
              {sc.movingCamp ? `One for each side. ${capital(theLooks("major"))} or ${look("captain")} can move it to another objective you control.` : own ? "Units return at camps of their own: see the marks on the map." : "One for each side."}
            </Fact>
            <Fact icon={<PathIco side={0} />} name="Paths at the start.">
              Your start hexes and camp, and {sc.pathsNote ?? "every hex next to them"}.
            </Fact>
          </ul>
          <Forces sc={sc} side={0} />
          <Forces sc={sc} side={1} />
        </div>
      )}
    </details>
  );
}

/** A battlefield as it stands at the start: terrain, objectives, banners, camps, paths and the units on their start hexes. */
function BattlefieldMap({ sc }: { sc: Scenario }) {
  const state = React.useMemo(() => newGame(sc.id, 1), [sc.id]);
  return (
    <div className="md-map-preview md-rules-map" role="img" aria-label={`${sc.name} at the start: the ${SIDES[0].name} ${sc.fronts[0]}, the ${SIDES[1].name} ${sc.fronts[1]}.`}>
      <MapView state={state} scenario={sc} targets={[]} targetKind={null} chosenHex={null} focusHex={null} inspectHex={null} onHexTap={() => undefined} still />
    </div>
  );
}

// ------------------------------------------------------------ the Reinforcements

/** Who can hurt whom with giants about, and how giants advance: four small scenes on two hexes. */
function GiantGuide() {
  const hw = TILE_STEP;
  const xs = [6 + hw / 2, 6 + 1.5 * hw];
  const cy = 46;
  type Token = { side: Side; id: UnitId; immune?: boolean };
  const scenes: { title: string; text: string; left: Token[]; right: Token[]; ok: boolean }[] = [
    { title: say("A unit attacks a giant"), text: "No harm: no attack, no Blast, no cover.", left: [{ side: 0, id: "heavyA" }], right: [{ side: 1, id: "giantHeavy1", immune: true }], ok: false },
    { title: say("A giant fells a giant"), text: `Only ${bothAct("giantHeavy1", "fell")} takes its cards.`, left: [{ side: 0, id: "giantHeavy1" }], right: [{ side: 1, id: "giantHeavy2" }], ok: true },
    { title: say("A giant attacks a unit"), text: "Like any other attack.", left: [{ side: 0, id: "giantLight" }], right: [{ side: 1, id: "riflesA" }], ok: true },
    { title: bothAct("giantCommander", "advance"), text: say("Giants go together to a unit of yours."), left: [{ side: 0, id: "giantHeavy1" }, { side: 0, id: "giantHeavy2" }], right: [{ side: 0, id: "riflesA" }], ok: true },
  ];
  const tokens = (list: Token[], x: number) =>
    list.map((t, i) => (
      <g key={t.id} transform={`translate(${x + (list.length > 1 ? i * 28 - 14 : 0)} ${cy + 3}) scale(${list.length > 1 ? 0.75 : 0.95})`}>
        <TokenArt side={t.side} id={t.id} cards={3} immune={t.immune} />
      </g>
    ));
  return (
    <ul className="md-giant-hits">
      {scenes.map((s) => (
        <li key={s.title}>
          <svg viewBox={`0 0 ${(12 + 2 * hw).toFixed(1)} 92`} aria-hidden="true">
            {xs.map((x) => (
              <HexTile key={x} terrain="plains" x={x} y={cy} />
            ))}
            {tokens(s.left, xs[0])}
            {tokens(s.right, xs[1])}
            <path d={`M${xs[0] + 8} 15H${xs[1] - 16}`} className="md-fig-arrow" />
            <path d={`M${xs[1] - 8} 15l-9 -5.5v11z`} className="md-fig-arrowhead" />
            <g transform={`translate(${(xs[0] + xs[1]) / 2} 15) scale(0.85)`}>
              <circle r="11" className={s.ok ? "md-verdict-yes" : "md-verdict-no"} />
              <path d={s.ok ? "M-5 0.5l3.5 3.5L5 -4" : "M-4 -4L4 4M4 -4L-4 4"} className="md-verdict-mark" />
            </g>
          </svg>
          <b>{s.title}</b>
          <span>{s.text}</span>
        </li>
      ))}
    </ul>
  );
}

/** The chapter on the Reinforcements: what they add, who can hurt a giant, their cards, and the exceptions. */
function GiantChapter() {
  return (
    <>
      <p>
        An option when you start a battle, on any battlefield and online too; {SCENARIOS.filter((sc) => sc.giants).map(shortName).join(" and ")} always have them, some on the map from the start.{" "}
        {inWorld({
          middleEarth: <><b>Ents</b> join the {SIDES[0].name} and <b>trolls</b> the {SIDES[1].name}.</>,
          roman: <>The {SIDES[0].name} gets <b>a ram and two towers</b>, the {SIDES[1].name} <b>an elephant and two towers</b>: together the colossi.</>,
          ww2: <>Each side gets <b>three tanks</b> of its own.</>,
        })}{" "}
        Elsewhere the setup stays as it is, and each side adds these cards to its reserve:
      </p>
      {([0, 1] as Side[]).map((side) => (
        <div key={side} className="md-muster">
          <b style={{ color: sideInk(side) }}>{SIDES[side].name}</b>
          <div>
            <small>Reserve</small>
            <ul>
              {CARD_TYPES.filter((t) => REINFORCEMENTS[t]).map((t) => (
                <li key={t} title={`${REINFORCEMENTS[t]} ${cardDef(t, side).name}`} aria-label={`${REINFORCEMENTS[t]} ${cardDef(t, side).name}`}>
                  <Emblem type={t} side={side} size={24} tag />
                  <span aria-hidden="true">{REINFORCEMENTS[t]}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ))}
      <h4>{say("Only a giant can hurt a giant")}</h4>
      <p>
        {say("Every giant bears this sign:")} <GiantMark size={20} />. So does the one attack that hurts it: {bothAct("giantHeavy1", "fell")}.
      </p>
      <GiantGuide />
      <h4>Two of the same</h4>
      <p>
        Each side has two of its heavy ones: {lookName("giantHeavy", 0)} <LetterBadge of="X" /> and <LetterBadge of="Y" />, {lookName("giantHeavy", 1)} <LetterBadge of="X" /> and <LetterBadge of="Y" />. They are the same but for that letter: a card with an X orders the one with an X.
      </p>
      <h4>Their cards</h4>
      <p>
        {inWorld({
          middleEarth: `The sides' giants differ. The Ents have a quick one; the trolls have the ${cardDef("giantLight", 1).name}, the last to act and the strongest of all.`,
          roman: `The sides' colossi differ. The ${SIDES[0].name} has a quick one, the ${cardDef("giantLight", 0).name}; the ${SIDES[1].name} has the ${cardDef("giantLight", 1).name}, the last to act and the strongest of all.`,
          ww2: `The sides' tanks differ. The ${SIDES[0].name} has a quick one, the ${cardDef("giantLight", 0).name}; the ${SIDES[1].name} has the ${cardDef("giantLight", 1).name}, the last to act and the strongest of all.`,
        })}
      </p>
      <div className="md-acts">
        {giantRows().map((row) => (
          <ActionCard key={row.title} row={row} />
        ))}
      </div>
      <Fine>
        <ul>
          <li>{say("A giant's defence is its armour, the cover of its hex and the distance, as for any unit.")} Its armour counts only against {bothAct("giantHeavy1", "fell")}.</li>
          <li>{say("Giants never take cover, so they never have to Regroup.")}</li>
          <li>{say("Giants cannot capture objectives and do not save their side from being pinned. Like any unit, they do keep enemy infantry from capturing the hex they stand on (see Control).")}</li>
          <li>
            {say("Giants cannot enter a walled town, nor a hex with this sign:")} <MapMark><g transform="scale(1.3)"><NoGiantsMark /></g></MapMark>
          </li>
          <li>{capital(theLooks("captain"))} can lead them like any other unit.</li>
          <li>Unless the battlefield puts them on the map, they start off it and come in at your camp. {say("Where each company has a camp of its own, the giants' camp has their mark:")} <MapMark><CampMark side={0} camp="giants" /></MapMark> <MapMark><CampMark side={1} camp="giants" /></MapMark></li>
          <li>{say(`${capital(theLooks("major"))} and ${theLooks("captain")} can bring in giants and their ${look("giantCommander")}; the ${look("giantCommander")} brings in giants only.`)}</li>
          <li>The choice holds for the whole battle.</li>
        </ul>
      </Fine>
    </>
  );
}

// ------------------------------------------------------------ terrain

/** The kinds of ground, by the cover they give. */
function TerrainTiles() {
  const kinds: Terrain[] = ["plains", "woods", "village", "orchard", "farm", "grain", "hall", "town", "ruins", "hedges", "forest", "ridge", "summit", "fort"];
  const groups = [...new Set(kinds.map((t) => TERRAIN[t].cover))].sort((a, b) => a - b);
  return (
    <div className="md-ground">
      {groups.map((cover) => (
        <section key={cover} aria-label={`Cover ${cover}`}>
          <span className="md-shieldbox md-coverbox">{cover}</span>
          <ul>
            {kinds
              .filter((t) => TERRAIN[t].cover === cover)
              .map((t) => (
                <li key={t}>
                  <svg viewBox="-36 -41 72 82" aria-hidden="true">
                    <HexTile terrain={t} x={0} y={0} />
                  </svg>
                  <span>
                    {TERRAIN[t].hill !== undefined && <HillIcon size={14} />} {TERRAIN[t].name}
                  </span>
                </li>
              ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

// ------------------------------------------------------------ the rulebook

/** The rulebook's chapters, for the contents at the top. */
const CHAPTERS: [string, string, React.ReactNode][] = [
  ["rb-round", "Each round", <ActIcon act="push" size={16} />],
  ["rb-cards", "Cards", <ActIcon act="bid" size={16} />],
  ["rb-tokens", "Units", <ActIcon act="recover" size={16} />],
  ["rb-companies", "Companies", <LetterBadge of="A" />],
  ["rb-paths", "Paths", <ActIcon act="move" size={16} />],
  ["rb-attacks", "Attacks", <ActIcon act="shoot" size={16} />],
  ["rb-hills", "Hills", <HillIcon size={16} />],
  ["rb-siege", "Siege engine", <ActIcon act="aim" size={16} />],
  ["rb-terrain", "Terrain", <HexIcon />],
  ["rb-control", "Control", <ActIcon act="capture" size={16} />],
  ["rb-end", "Winning", <PennantIcon size={14} />],
  ["rb-camp", "Camp", <MapMark size={16}><CampMark side={0} /></MapMark>],
  ["rb-giants", "Reinforcements", <ActIcon act="fell" size={16} />],
  ["rb-buttons", "Buttons", <Sign of="menu" size={16} />],
  ["rb-maps", "Battlefields", <HexIcon />],
];

/** During a battle the rulebook opens with the battlefield on screen: its goal, banners, last round and control rule. */
function ThisBattlefield({ sc, round, control, reinforcements }: { sc: Scenario; round: number; control?: ControlRule; reinforcements?: boolean }) {
  return (
    <section className="md-brief md-this-field" aria-labelledby="rb-this">
      <h3 id="rb-this">This battlefield: {sc.name}</h3>
      <ul className="md-facts">
        <Fact icon={<PennantIcon size={20} />} name="Goal.">
          {goalOf(sc)} <span className="md-muted">{totalVp(sc)} on the map.</span>
        </Fact>
        <Fact icon={<PennantIcon owner={0} size={20} />} name="Banners at the start.">
          {bannersOf(sc)}.
        </Fact>
        <Fact icon={<Sign of="hourglass" />} name={`Round ${round}${sc.roundCap !== undefined ? ` of ${sc.roundCap}` : ""}.`}>
          {sc.roundCap === undefined ? "No last round." : sc.capWinner !== undefined ? `After the last, the ${SIDES[sc.capWinner].name} wins.` : "The battle ends after the last."}
        </Fact>
        {control && (
          <Fact icon={<ActIcon act="capture" size={18} />} name={`Control: ${CONTROL_RULES[control].name}.`}>
            {CONTROL_RULES[control].short}
          </Fact>
        )}
        {reinforcements && (
          <Fact icon={<Emblem type="giantHeavy1" side={0} size={22} />} name="Reinforcements.">
            {giants.all} take part: see their chapter.
          </Fact>
        )}
      </ul>
    </section>
  );
}

/** The rulebook; `control` is the control rule of the battle on screen, marked in the chapter on control. */
/** `chapter`: the id of the heading to open the book at, instead of its start. */
export function Rules({ control, battle, chapter }: { control?: ControlRule; chapter?: string; battle?: { sc: Scenario; round: number; reinforcements?: boolean } } = {}) {
  const pinMaps = SCENARIOS.filter((sc) => sc.pinWins).map(shortName);
  React.useEffect(() => {
    if (chapter) document.getElementById(chapter)?.scrollIntoView({ block: "start" });
  }, [chapter]);
  const holdMaps = SCENARIOS.filter((sc) => sc.capWinner !== undefined).map(shortName);
  return (
    <div className="md-rules">
      {battle && <ThisBattlefield sc={battle.sc} round={battle.round} control={control} reinforcements={battle.reinforcements} />}
      <section className="md-brief" aria-labelledby="rb-brief">
        <h3 id="rb-brief">The rules in brief</h3>
        <InBrief />
      </section>
      <nav className="md-toc" aria-label="Chapters">
        {CHAPTERS.map(([id, name, icon]) => (
          <button key={id} onClick={() => go(id)}>
            {icon}
            {name}
          </button>
        ))}
      </nav>
      <SymbolKey />

      <h3 id="rb-round">Each round</h3>
      <RoundSteps />
      <Fine>
        <ul>
          <li>On an equal bid, the holder of the initiative goes first and keeps it. Otherwise the higher bid takes it.</li>
          <li>The first side plays all its cards, one action each; then the other side does.</li>
          <li>A bid card goes to the discard pile at once, without its actions. Cards you play lie beside your hand until your turn ends, and then go there together.</li>
          <li>The piles of both sides lie at the top of the map, with what the enemy plays this turn. You may look through your own discard pile, not through the enemy's.</li>
          <li>You may take back an order with Undo, as long as it showed you nothing new: no dice rolled and no card was drawn, and your turn is not over.</li>
          <li>A unit that falls back on its last card stays on the map with no cards: it cannot act, and the first hit removes it. Keep a card that reinforces, or nothing brings your reserve in.</li>
        </ul>
      </Fine>

      <h3 id="rb-cards">Cards</h3>
      <p>
        Play a card for <b>one</b> of its actions. {ownWords() ? "Both sides have the same cards and play by the same rules." : `Names read ${SIDES[0].name} | ${SIDES[1].name}; both sides play by the same rules.`}
      </p>
      <ActionOverview />
      <h4>Where your cards go</h4>
      <CardCycle />

      <h3 id="rb-tokens">Units</h3>
      <TokenGuide />
      <ul className="md-states">
        <TokenState name="In cover." side={0} id="riflesA" cards={2} takingCover>
          Hit by {bothAct("heavyA", "suppress")}: it must Regroup before it can act again.
        </TokenState>
        <TokenState name="Routed." side={1} id="riflesA" cards={0} routed>
          Stalingrad rule only: inactive until it rallies.
        </TokenState>
      </ul>
      <Fine>
        <ul>
          <li>
            Units with a card in your starting deck start on the map; the others come to your camp when you first play one of their cards. Each battlefield deals its own cards
            <SeeMaps />.
          </li>
          <li>The dots count all a unit's cards, those you played too.</li>
          <li>Any number of units can share a hex, enemies too. They never block a move or an attack.</li>
        </ul>
      </Fine>

      <h3 id="rb-companies">Companies</h3>
      <CompanyGuide />

      <h3 id="rb-paths">Paths</h3>
      <PathGuide />
      <WhoGoesWhere />
      <Fine>
        <ul>
          <li>Paths stay for good. A hex already on your paths costs no Dread, so choose the way: tap the hex the scouts pass, then the hex they stop on. Both may lie next to where they start.</li>
          <li>The Dread comes from your own supply, onto your discard pile. If the supply runs short, take what is left.</li>
        </ul>
      </Fine>

      <h3 id="rb-attacks">Attacks</h3>
      <p>Attack any enemy unit on the map: nothing blocks it, but distance makes it harder.</p>
      <AttackGuide />
      <h4>Your chance to hit</h4>
      <ChanceTable />
      <h4>A hit takes 1 card for good</h4>
      <HitOrder />
      <Fine>
        <ul>
          <li>Cards you play, for an action or to Discard, are safe until your turn ends. Then they lie on your discard pile, where a hit can take them, as it can the card you bid.</li>
          <li>{bothAct("heavyA", "suppress")} cannot be aimed at a unit that is in cover already.</li>
          <li>A unit off the map comes to its camp when you play one of its cards for an action (not Discard or Fall Back), and acts from there. With no cards left it needs a {bothAct("captain", "reinforce")} first.</li>
          <li>Under the Stalingrad rule a unit with no card to take is routed instead (see Control).</li>
        </ul>
      </Fine>

      <h3 id="rb-hills" className="md-h-ico">
        <HillIcon size={26} /> Hills
      </h3>
      <p>
        A unit on a hill has cover <span className="md-ico"><span className="md-shieldbox md-coverbox">{TERRAIN.ridge.cover}</span></span>, but only{" "}
        <span className="md-ico"><span className="md-shieldbox md-coverbox">{TERRAIN.ridge.hill}</span></span> when its attacker stands on a hill too.
      </p>
      <HillGuide />

      <h3 id="rb-siege">Siege engine</h3>
      <SiegeGuide />

      <h3 id="rb-terrain">Terrain and cover</h3>
      <TerrainTiles />
      <p className="md-muted">
        <HillIcon size={16} /> counts as a hill: cover {TERRAIN.ridge.hill} against an attacker on a hill. Streams, bridges, roads and walls change nothing.
      </p>

      <h3 id="rb-control">Control</h3>
      <ControlSteps />
      <h4>Control rules: with an enemy on the hex</h4>
      <p>
        You choose one when a battle starts. Any enemy unit on the hex counts, except a routed one.
      </p>
      <ControlRules control={control} />
      <Fine title="Fine print and routed units">
        <ul>
          <li>An enemy unit in cover or without cards counts too.</li>
          <li>
            <b>Routed units</b> cannot act or be led, hold no objective and do not save their side from being pinned. The attacker may drive one back 1 hex, onto its own side's path or banner, at every hit that finds no card.
          </li>
          <li>
            <b>Rallying:</b> a {bothAct("captain", "reinforce")} that brings in one of its cards, or playing a card it still has for an action, rallies it where it stands.
          </li>
          <li>Offline you can change the rule during a battle, in Settings; leaving the Stalingrad rule removes routed units. Online the host's rule holds. The tutorial uses the Normandy rule.</li>
          <li>The rules are those of {CONTROL_ORDER.map((r) => CONTROL_RULES[r].games).join("; ")}. 2200: Callisto plays as Stalingrad.</li>
        </ul>
      </Fine>

      <h3 id="rb-end">Winning</h3>
      <ul className="md-wins">
        <li>
          <PennantIcon value={SCENARIOS[0].target} owner={0} size={34} />
          <span>
            <b>Reach the goal.</b> Control the battlefield's victory points and you win at once, even in the middle of a round.
          </span>
        </li>
        <li>
          <span className="md-pinned" aria-hidden="true">
            <Emblem type="riflesA" side={1} size={34} />
          </span>
          <span>
            <b>Pin the enemy.</b> A side with no infantry on the map is pinned. That wins only on {pinMaps.join(", ")}; elsewhere it plays on.
          </span>
        </li>
        {holdMaps.length > 0 && (
          <li>
            <span className="md-hold" aria-hidden="true">
              <ActIcon act="wait" size={34} />
            </span>
            <span>
              <b>Hold out.</b> On {holdMaps.join(", ")} one side wins if the other misses its goal by the last round.
            </span>
          </li>
        )}
      </ul>
      <Fine>
        <ul>
          <li>Where pinning wins, losing your own last infantry in your own turn loses the battle too.</li>
          <li>Both sides pinned: the most victory points win; on a tie, the holder of the initiative.</li>
          <li>
            Some battlefields start with banners raised, have a last round, or give each side its own goal
            <SeeMaps />.
          </li>
          <li>You also lose with no units on the map and none that can return.</li>
        </ul>
      </Fine>

      <h3 id="rb-camp">Camp</h3>
      <ul className="md-who">
        <li>
          <span className="md-who-ico">
            <MapMark size={26}><CampMark side={0} /></MapMark>
            <MapMark size={26}><CampMark side={1} /></MapMark>
          </span>
          <span>Units off the map come in here when you play one of their cards, enemies on it or not. Cards from your reserve go to your discard pile first.</span>
        </li>
        {SCENARIOS.some(ownCamps) && (
          <li>
            <span className="md-who-ico md-who-wrap">
              {(["A", "B", "C", "hero", "siege", "giants"] as const).map((camp) => (
                <MapMark key={camp} size={22}><CampMark side={0} camp={camp} /></MapMark>
              ))}
            </span>
            <span>
              On {SCENARIOS.filter(ownCamps).map(shortName).join(", ")} units return only at their own camp: a company at its letter, {say("hero, siege engine and giants at their own mark.")}
            </span>
          </li>
        )}
        {SCENARIOS.some((sc) => sc.movingCamp) && (
          <li>
            <span className="md-who-ico">
              <ActIcon act="camp" size={26} />
            </span>
            <span>
              On {SCENARIOS.filter((sc) => sc.movingCamp).map(shortName).join(", ")} the camp can move: play {inWorld({ middleEarth: "your ", roman: "", ww2: "your " })}{look("major")} or {look("captain")} for {MOVE_CAMP.name}, instead of an action of its own, and put it on another objective you control.
            </span>
          </li>
        )}
      </ul>

      <h3 id="rb-giants">Reinforcements</h3>
      <GiantChapter />

      <h3 id="rb-buttons">Buttons</h3>
      <Fine title="Every button on the battle screen">
        <ButtonGuide />
      </Fine>

      <h3 id="rb-maps">Battlefields</h3>
      <p className="md-muted">Open one for its map, mission and starting cards. In the corner the goal: points on a pennant, an hourglass to hold out until the last round, a struck-out unit to pin the enemy.</p>
      {SCENARIOS.map((sc) => (
        <Battlefield key={sc.id} sc={sc} />
      ))}
    </div>
  );
}
