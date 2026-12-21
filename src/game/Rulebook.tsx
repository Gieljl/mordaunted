// The rulebook: the rules in brief, then chapter by chapter. Its pictures are
// drawn with the map's own tiles, tokens and dice, so they look like the
// battle: an overview of every card and its actions, how to read a token, how
// an attack is rolled (with the chance to hit), hill cover, the terrain and
// what each battlefield deals at the start. The tutorial coach borrows the
// dice pictures.

import * as React from "react";
import { sideInk } from "./theme";
import {
  ARMOR_BY_KIND,
  CONTROL_ORDER,
  CONTROL_RULES,
  ControlRule,
  DEFAULT_CONTROL,
  ActionId,
  CARDS,
  CARD_TYPES,
  CardCounts,
  CardType,
  DIE,
  FALL_BACK,
  HOLD,
  AIM_RANGE,
  KIND_NAME,
  RECOVER,
  SCENARIOS,
  SIDES,
  goalsText,
  SQUADS,
  SQUAD_COLOR_NAMES,
  START_DECK,
  START_RESERVE,
  STATIC_TOTAL,
  Scenario,
  Side,
  TERRAIN,
  Terrain,
  actName,
  cardDef,
  lookName,
  mirrored,
  ownCamps,
  startBannersText,
  startVp,
  totalVp,
  sameCounts,
  sameForces,
  setupOf,
  pinText,
} from "./engine/data";
import { isHit, newGame } from "./engine/engine";
import { DefenceSum, Dice, DieFaces } from "./Dice";
import { ActChip, AimMark, ActIcon, ActIconKind, CampMark, GlyphShape } from "./Glyph";
import { HexTile, MapView, TokenArt } from "./MapView";
import { ButtonGuide } from "./Settings";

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
/** The cover bonuses in words: "+1 for woods, village, ...; +2 for ruins; +3 for dense forest and hills". */
function coverList(): string {
  const by = new Map<number, string[]>();
  for (const t of Object.values(TERRAIN)) if (t.cover > 0) by.set(t.cover, [...(by.get(t.cover) ?? []), t.name.toLowerCase()]);
  return [...by.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([cover, list]) => `+${cover} for ${list.length > 1 ? `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}` : list[0]}`)
    .join("; ");
}

/** A name for both factions at once: "Spearmen | Orc Warband", or one name when they agree. */
const both = (a: string, b: string) => (a === b ? a : `${a} | ${b}`);
/** Both factions' names for one action of a card type. */
const bothAct = (type: CardType, act: ActionId) => both(actName(type, act, 0), actName(type, act, 1));
/** Both factions' names for a unit kind or command card. */
const look = (l: Parameters<typeof lookName>[0]) => both(lookName(l, 0), lookName(l, 1));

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
  meta: string;
}

// How many cards of each a side has depends on the battlefield: see its starting forces.
const UNIT_ROWS: CardRow[] = [
  { type: "riflesA", title: KIND_NAME.rifles, names: look("rifles"), meta: `armour ${ARMOR_BY_KIND.rifles} · moves along your paths · captures objectives` },
  { type: "pathA", title: KIND_NAME.pathfinder, names: look("pathfinder"), meta: `armour ${ARMOR_BY_KIND.pathfinder} · goes anywhere` },
  { type: "heavyA", title: KIND_NAME.heavy, names: look("heavy"), meta: `armour ${ARMOR_BY_KIND.heavy} · moves along your paths` },
  { type: "marksman", title: KIND_NAME.marksman, names: look("marksman"), meta: `armour ${ARMOR_BY_KIND.marksman} · goes anywhere, opens no paths` },
  { type: "mortar", title: KIND_NAME.mortar, names: look("mortar"), meta: `armour ${ARMOR_BY_KIND.mortar} · moves along your paths · attacks a hex, not a unit` },
];

const COMMAND_ROWS: CardRow[] = [
  { type: "major", title: CARDS.major.name, names: look("major"), meta: "1 card · no token" },
  { type: "captain", title: CARDS.captain.name, names: look("captain"), meta: "1 card · no token" },
  { type: "adjutantA", title: "Lieutenant A, B, C", names: look("adjutant"), meta: "1 card per company · no token" },
];

/** Both factions' emblems for a card type. */
function Emblems({ type }: { type: CardType }) {
  return (
    <span className="md-actcard-glyphs">
      {([0, 1] as Side[]).map((side) => (
        <svg key={side} viewBox="0 0 24 24" width="26" height="26" style={{ color: sideInk(side) }} aria-hidden="true">
          <GlyphShape type={type} side={side} noTag />
        </svg>
      ))}
    </span>
  );
}

/** One card type: its names, initiative and numbers, then each action with a picture. */
function ActionCard({ row }: { row: CardRow }) {
  const def = CARDS[row.type];
  // The lieutenants differ only in their company: "2 company A cards" reads
  // "2 cards of its company", for all three.
  const text = (s: string) => (row.type.startsWith("adjutant") ? s.replace(/(\d+) company A (cards?)/g, "$1 $2 of its company") : s);
  return (
    <section className="md-actcard" aria-label={row.title}>
      <header>
        <Emblems type={row.type} />
        <span className="md-actcard-name">
          <b>{row.title}</b>
          <span>{row.names}</span>
        </span>
        <span className="md-initbox" title="Initiative, for the bid" aria-label={`Initiative ${def.initiative}`}>
          {def.initiative}
        </span>
      </header>
      <p className="md-actcard-meta">{row.meta}</p>
      <ul className="md-actlist">
        {def.actions.map((a) => (
          <li key={a.id}>
            <ActIcon act={a.id} />
            <div>
              <b>{bothAct(row.type, a.id)}</b>
              <ActChip spec={a} />
              <span className="md-act-text">{text(a.text)}</span>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** What any card can do instead of its own actions. */
const ANY_CARD: { act: ActIconKind; name: string; text: string }[] = [
  { act: "bid", name: "Bid", text: "At the start of each round, give up one card face down. The higher initiative gives orders first. A bid card goes straight to your discard pile without its actions: a hit that round can take it." },
  { act: "hold", name: HOLD.name, text: "Play a card without effect, to be rid of it." },
  { act: "fallback", name: FALL_BACK.name, text: `${FALL_BACK.text} Not for Dread.` },
  { act: "recover", name: RECOVER.name, text: "A unit that took cover must spend its next card on this instead of an action. Then it can act again." },
];

/** Every card and its actions, with pictures: the overview at the top of the rules. */
/** The siege engine: it aims at a hex first, then its Blast attacks every unit there. */
function SiegeRules() {
  return (
    <>
      <h4 id="rb-siege">The siege engine</h4>
      <p>
        The {look("mortar")} does not attack a unit but a hex, in two orders. {bothAct("mortar", "aim")}: put your target marker (
        <svg viewBox="-10 -10 20 20" width="18" height="18" aria-hidden="true" style={{ verticalAlign: "-4px" }}>
          <AimMark side={0} />
        </svg>
        <svg viewBox="-10 -10 20 20" width="18" height="18" aria-hidden="true" style={{ verticalAlign: "-4px" }}>
          <AimMark side={1} />
        </svg>
        ) on a hex {AIM_RANGE} or more hexes away from it, its own hex not counted. If the marker is on the map already, move it to another hex. {bothAct("mortar", "blast")}: attack every unit on the hex with your target marker, your own units included, each with an attack of its own: the enemy's first, then yours, one die at each. Without your target marker on the map it cannot hurl at all.
      </p>
      <p>
        This attack has range: distance adds nothing to the defence, only armour and cover count. The marker stays where it is after the attack, so the next one falls on the same hex, on whoever stands there then. It leaves the map when the {look("mortar")} moves (its own move, or led by the {look("captain")}) or leaves the board. Units may walk onto and off a marked hex as they like: it only matters when the Blast comes. Before you confirm, the action panel lists every unit it will attack, in that order, with its chance to be hit; afterwards the banner over the map shows each roll with the unit it was for, your own marked in red.
      </p>
    </>
  );
}

function ActionOverview() {
  const fix = bothAct("pathA", "fix");
  return (
    <>
      <h4>Units</h4>
      <div className="md-acts">
        {UNIT_ROWS.map((row) => (
          <ActionCard key={row.type} row={row} />
        ))}
      </div>
      <h4>Command cards</h4>
      <div className="md-acts">
        {COMMAND_ROWS.map((row) => (
          <ActionCard key={row.type} row={row} />
        ))}
      </div>
      <h4>Every card</h4>
      <div className="md-acts">
        <section className="md-actcard" aria-label="Any card">
          <ul className="md-actlist md-actlist-plain">
            {ANY_CARD.map((a) => (
              <li key={a.act}>
                <ActIcon act={a.act} />
                <div>
                  <b>{a.name}</b>
                  <span className="md-act-text">{a.text}</span>
                </div>
              </li>
            ))}
          </ul>
        </section>
        <section className="md-actcard" aria-label="Dread">
          <header>
            <Emblems type="static" />
            <span className="md-actcard-name">
              <b>Dread</b>
              <span>a useless card</span>
            </span>
            <span className="md-initbox" title="Initiative, for the bid" aria-label={`Initiative ${CARDS.static.initiative}`}>
              {CARDS.static.initiative}
            </span>
          </header>
          <p className="md-actcard-meta">
            {STATIC_TOTAL} cards: {START_DECK.static} in the starting deck, {START_RESERVE.static} in the supply
          </p>
          <p className="md-act-text">
            No actions: bid it or discard it. It comes into your deck when your scouts open new paths, or when enemy scouts sow it. Your scouts' {fix} takes it out of the game.
          </p>
        </section>
      </div>
    </>
  );
}

// ------------------------------------------------------------ tokens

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

// ------------------------------------------------------------ attacks

/** The example attack: three hexes in a row, the attacker, the target in a forest, and the dice. */
function AttackGuide() {
  const hw = Math.sqrt(3) * 40;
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
            <p>
              Armour is the number in the token's shield. Cover is the shield on the tile: {coverList()}. A hill gives only +1 against an attacker on a hill (its white shield: see Hill cover bonus). Distance counts the hexes up to the target, its own hex included, the attacker's not: next door is +1, the same hex +0.
            </p>
          </div>
        </li>
        <li>
          <span className="md-step-no">2</span>
          <div>
            <b className="md-step-title">Roll</b>
            <DieFaces need={need} />
            <p>
              Roll the action's dice: {lookName("rifles", 0)} roll 1. A die hits when it rolls the defence or higher, here {need} or 9. A 0 always hits, whatever the defence: even far away, every die has a 1 in 10 chance.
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
            <p>One hit is enough, and an attack never hits more than once: more dice only make a hit more likely.</p>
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
  for (const kind of Object.keys(KIND_NAME) as (keyof typeof KIND_NAME)[]) {
    const card = Object.values(CARDS).find((c) => c.role === "unit" && c.kind === kind);
    for (const spec of card?.actions ?? []) {
      if (!spec.dice) continue;
      const label = spec.id === "suppress" ? bothAct(card!.type, "suppress") : KIND_NAME[kind].toLowerCase();
      if (!(who[spec.dice] ?? []).includes(label)) who[spec.dice] = [...(who[spec.dice] ?? []), label];
    }
  }
  const dice = Object.keys(who).map(Number).sort((a, b) => a - b);
  // From the lowest defence there is (the lowest armour, in the open, in the same hex) up to 10+, where only a 0 hits.
  const needs = Array.from({ length: DIE - Math.min(...Object.values(ARMOR_BY_KIND)) + 1 }, (_, i) => DIE - i).reverse();
  // Armour by unit kind, lowest first: "archers 3, infantry 4, scouts and hero 6".
  const byArmour = new Map<number, string[]>();
  for (const kind of Object.keys(ARMOR_BY_KIND) as (keyof typeof ARMOR_BY_KIND)[]) {
    byArmour.set(ARMOR_BY_KIND[kind], [...(byArmour.get(ARMOR_BY_KIND[kind]) ?? []), KIND_NAME[kind].toLowerCase()]);
  }
  const armours = [...byArmour.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([armour, kinds]) => `${kinds.join(" and ")} ${armour}`)
    .join(", ");
  return (
    <div className="md-chance-wrap">
      <table className="md-chance">
        <caption>
          Chance that at least one die hits. The number needed is the target's defence: its armour ({armours}), plus cover, plus distance. At {DIE}+ only a 0 hits.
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
                  <td key={d} style={{ background: `rgba(150, 43, 31, ${(c * 0.58).toFixed(2)})` }}>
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
  cover: ["a hit", "The target took cover: its next card must Regroup."],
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
  const hw = Math.sqrt(3) * 40;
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
      <figcaption>
        {target} hold a hill. {fromField} attack from the fields, {fromHill} from the next hill.
      </figcaption>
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

// ------------------------------------------------------------ battlefields

/** Battlefields grouped by the forces they deal: maps with the same deck and reserve share a column. Where the two sides get different cards, each side has a column of its own. */
function forceGroups() {
  const groups: { maps: Scenario[]; names: string[]; deck: CardCounts; reserve: CardCounts }[] = [];
  for (const sc of SCENARIOS) {
    for (const side of sameForces(sc) ? [null] : ([0, 1] as Side[])) {
      const { deck, reserve } = setupOf(sc, side ?? 0);
      const name = side === null ? sc.name : `${sc.name}: the ${SIDES[side].name}`;
      const g = groups.find((x) => sameCounts(x.deck, deck) && sameCounts(x.reserve, reserve));
      if (g) {
        if (!g.maps.includes(sc)) g.maps.push(sc);
        g.names.push(name);
      } else groups.push({ maps: [sc], names: [name], deck, reserve });
    }
  }
  return groups;
}

/** Each side's cards at the start, per battlefield: in the starting deck and in the reserve. */
function StartingForces() {
  const groups = forceGroups();
  const types = CARD_TYPES.filter((t) => groups.some((g) => (g.deck[t] ?? 0) + (g.reserve[t] ?? 0) > 0));
  const sum = (c: CardCounts) => CARD_TYPES.reduce((n, t) => n + (c[t] ?? 0), 0);
  const cell = (n: number) => <td className={n ? undefined : "md-zero"}>{n}</td>;
  return (
    <div className="md-chance-wrap">
      <table className="md-chance md-forces-start">
        <caption>Each side's cards at the start. Both sides get the same, unless a column names a side. For Dread the reserve is the supply.</caption>
        <thead>
          <tr>
            <th scope="col" rowSpan={2}>
              Card
            </th>
            {groups.map((g) => (
              <th key={g.maps[0].id} scope="colgroup" colSpan={2}>
                {g.names.length === SCENARIOS.length ? "Every battlefield" : g.names.join(", ")}
              </th>
            ))}
          </tr>
          <tr>
            {groups.map((g) => (
              <React.Fragment key={g.maps[0].id}>
                <th scope="col">Deck</th>
                <th scope="col">Reserve</th>
              </React.Fragment>
            ))}
          </tr>
        </thead>
        <tbody>
          {types.map((t) => (
            <tr key={t}>
              <th scope="row">
                {CARDS[t].name}
                <small>{both(cardDef(t, 0).name, cardDef(t, 1).name)}</small>
              </th>
              {groups.map((g) => (
                <React.Fragment key={g.maps[0].id}>
                  {cell(g.deck[t] ?? 0)}
                  {cell(g.reserve[t] ?? 0)}
                </React.Fragment>
              ))}
            </tr>
          ))}
          <tr className="md-total">
            <th scope="row">In all</th>
            {groups.map((g) => (
              <React.Fragment key={g.maps[0].id}>
                <td>{sum(g.deck)}</td>
                <td>{sum(g.reserve)}</td>
              </React.Fragment>
            ))}
          </tr>
        </tbody>
      </table>
    </div>
  );
}

/** A list of cards in words: "1 Ruler, 1 Lieutenant A, 2 Dread". */
const countsText = (c: CardCounts) =>
  CARD_TYPES.filter((t) => (c[t] ?? 0) > 0)
    .map((t) => `${c[t]} ${CARDS[t].name}`)
    .join(", ");

/**
 * Camps of their own: on some battlefields each company has a tent with its
 * letter and the hero a mark of its own, and every unit returns at its own.
 */
function CompanyCamps() {
  const names = SCENARIOS.filter(ownCamps).map((sc) => sc.name);
  const mark = (side: Side, camp: "A" | "B" | "C" | "hero" | "siege") => (
    <svg viewBox="-11 -11 22 22" width="22" height="22" aria-hidden="true" className="md-camp-ico">
      <CampMark side={side} camp={camp} />
    </svg>
  );
  return (
    <>
      <p>
        On some battlefields each company has a camp of its own<SeeMaps />: a tent with the company's letter in its colour ({mark(0, "A")}
        {mark(0, "B")}
        {mark(0, "C")}), and the {look("marksman")} and the {look("mortar")}, which belong to no company, each have a mark of their own ({mark(0, "hero")}
        {mark(1, "hero")}, {mark(0, "siege")}
        {mark(1, "siege")}). There a unit returns only at its own camp: infantry, scouts and archers at the tent of their company, the {look("marksman")} and the {look("mortar")} at their marks. Everything else about the camp stays the same.
      </p>
      <p className="md-muted">Battlefields with a camp per company: {names.join(", ")}.</p>
    </>
  );
}

/**
 * The appendix: one card per battlefield, with the map as it stands at the
 * start (units, banners, camps and paths) and its mission: the goal, the
 * starting banners, the initiative, where the units stand, the starting
 * paths and the forces.
 */
function Battlefields() {
  const standard = (sc: Scenario) => sameCounts(sc.deck, START_DECK) && sameCounts(sc.reserve, START_RESERVE);
  return (
    <div className="md-acts md-maps">
      {SCENARIOS.map((sc) => {
        const start = startVp(sc);
        const banners = sc.held.length;
        const onMap = Object.values(sc.starts).filter((h) => h >= 0);
        const together = new Set(onMap).size === 1;
        const own = ownCamps(sc);
        return (
          <section key={sc.id} className="md-actcard" aria-label={sc.name}>
            <header>
              <span className="md-actcard-name">
                <b>
                  {sc.name}
                  {sc.status === "beta" && <span className="md-beta">Beta</span>}
                </b>
                <span>{sc.blurb}</span>
              </span>
            </header>
            <BattlefieldMap sc={sc} />
            <ul className="md-field-facts">
              <li>
                <b>Goal:</b> {goalsText(sc) ?? `control ${sc.target} victory points.`} <span className="md-muted">{totalVp(sc)} victory points on the map.</span>
              </li>
              <li>
                <b>Starting banners:</b>{" "}
                {!mirrored(sc)
                  ? startBannersText(sc)
                    ? `${startBannersText(sc)[0].toUpperCase()}${startBannersText(sc).slice(1)}.`
                    : "none. Every objective starts unclaimed."
                  : start
                    ? `${banners} on each side's own edge, worth ${start} victory points: each side starts with ${start}.`
                    : "none. Every objective starts unclaimed."}
              </li>
              {!mirrored(sc) && (
                <li>
                  <b>Sides:</b> the {SIDES[0].name} {sc.fronts[0]}, the {SIDES[1].name} {sc.fronts[1]}, each with a setup of its own.
                </li>
              )}
              <li>
                <b>Pinning:</b> {pinText(sc)}
              </li>
              <li>
                <b>Initiative at the start:</b> {sc.initiative !== undefined ? `the ${SIDES[sc.initiative].name}.` : "chance decides."}
              </li>
              <li>
                <b>Units on the map:</b> those with a card in the starting deck, {together ? "all together on one hex" : "each company on a hex of its own"}.{" "}
                {own
                  ? `The others join at their own camp when they are reinforced: each company has a tent with its letter, the ${look("marksman")} and the ${look("mortar")} each a mark of their own.`
                  : "The others join at the camp (the tent mark) when they are reinforced."}
              </li>
              <li>
                <b>Starting paths:</b> your start {together ? "hex" : "hexes"} and {own ? "camps" : "camp"}, and {sc.pathsNote ?? "every hex next to them"}.
              </li>
              <li>
                <b>Starting forces:</b>{" "}
                {!sameForces(sc) ? (
                  ([0, 1] as Side[]).map((side) => (
                    <React.Fragment key={side}>
                      {side ? " " : ""}the {SIDES[side].name}: deck {countsText(setupOf(sc, side).deck)}; reserve {countsText(setupOf(sc, side).reserve)}.
                    </React.Fragment>
                  ))
                ) : standard(sc) ? (
                  "the standard deck and reserve (see the table below)."
                ) : (
                  <>
                    deck {countsText(sc.deck)}; reserve {countsText(sc.reserve)}.
                  </>
                )}
              </li>
            </ul>
          </section>
        );
      })}
    </div>
  );
}

/** A battlefield as it stands at the start: terrain, objectives, banners, camps, paths and the units on their start hexes. */
function BattlefieldMap({ sc }: { sc: Scenario }) {
  const state = React.useMemo(() => newGame(sc.id, 1), [sc.id]);
  return (
    <div className="md-map-preview md-rules-map" role="img" aria-label={`${sc.name} at the start: the ${SIDES[0].name} ${sc.fronts[0]}, the ${SIDES[1].name} ${sc.fronts[1]}.`}>
      <MapView state={state} scenario={sc} targets={[]} targetKind={null} chosenHex={null} focusHex={null} inspectHex={null} onHexTap={() => undefined} />
    </div>
  );
}

// ------------------------------------------------------------ terrain

/** The kinds of ground, as tiles with their cover. */
function TerrainTiles() {
  const kinds: Terrain[] = ["plains", "woods", "ruins", "forest", "ridge", "summit", "fort", "village", "orchard", "farm", "grain", "hedges", "town"];
  return (
    <ul className="md-terrain">
      {kinds.map((t) => (
        <li key={t}>
          <svg viewBox="-36 -41 72 82" aria-hidden="true">
            <HexTile terrain={t} x={0} y={0} />
          </svg>
          <span>
            <b>{TERRAIN[t].name}</b>
            <span>{TERRAIN[t].note}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

// ------------------------------------------------------------ the rulebook

/** The rulebook's chapters, for the contents at the top. */
const CHAPTERS: [string, string][] = [
  ["rb-round", "Each round"],
  ["rb-cards", "Cards and actions"],
  ["rb-host", "Your host"],
  ["rb-control", "Control"],
  ["rb-routed", "Routed units"],
  ["rb-end", "End of the battle"],
  ["rb-paths", "Paths"],
  ["rb-attacks", "Attacks"],
  ["rb-hills", "Hill cover bonus"],
  ["rb-fallback", "Fall Back"],
  ["rb-camp", "Camp"],
  ["rb-dread", "Cover and Dread"],
  ["rb-terrain", "Terrain"],
  ["rb-buttons", "The buttons"],
  ["rb-maps", "Appendix: Battlefields"],
];

/** During a battle the rulebook opens with the battlefield on screen: its goal, banners, last round and control rule. */
function ThisBattlefield({ sc, round, control }: { sc: Scenario; round: number; control?: ControlRule }) {
  const banners = startBannersText(sc);
  return (
    <section className="md-brief md-this-field" aria-labelledby="rb-this">
      <h3 id="rb-this">This battlefield: {sc.name}</h3>
      <ul className="md-field-facts">
        <li>
          <b>Goal:</b> {goalsText(sc) ?? `control ${sc.target} victory points and you win at once.`} <span className="md-muted">{totalVp(sc)} victory points on the map.</span>
        </li>
        <li>
          <b>Starting banners:</b> {banners ? `${banners[0].toUpperCase()}${banners.slice(1)}.` : "none. Every objective started unclaimed."}
        </li>
        <li>
          <b>Rounds:</b>{" "}
          {sc.roundCap !== undefined
            ? `round ${round} of ${sc.roundCap}. The battle ends after round ${sc.roundCap}${sc.capWinner !== undefined ? `: then the ${SIDES[sc.capWinner].name} wins` : ""}.`
            : `round ${round}. No last round: the battle goes on until a side wins.`}
        </li>
        {control && (
          <li>
            <b>Control rule:</b> {CONTROL_RULES[control].name}. {CONTROL_RULES[control].short}
          </li>
        )}
      </ul>
    </section>
  );
}

/** The rulebook; `control` is the control rule of the battle on screen, marked in the chapter on control. */
export function Rules({ control, battle }: { control?: ControlRule; battle?: { sc: Scenario; round: number } } = {}) {
  return (
    <div className="md-rules">
      {battle && <ThisBattlefield sc={battle.sc} round={battle.round} control={control} />}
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
            <b>Win.</b> Capture objectives with your infantry, the enemy's banners too, where no enemy unit keeps you off them. Control the battlefield's goal in victory points and you win at once. When neither side has infantry left on the board, the most victory points win; on some battlefields an enemy with no infantry left is pinned and loses at once.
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
        <li><b>Bid.</b> Both players draw 4 cards and secretly bid one. The higher initiative number goes first and takes the initiative (the button in the middle of the top bar, in the holder's colour). On a tie, the holder keeps it and goes first. Bid cards go straight to the discard pile: unlike cards played for an action they are not safe, so a hit that round can take a bid card. Who holds the token at the start depends on the battlefield: it names a side, or chance decides<SeeMaps />.</li>
        <li><b>Orders.</b> The leader plays all remaining cards one at a time, choosing one action per card (or discarding it, or letting it fall back). Then the other player does the same.</li>
      </ol>
      <h3 id="rb-cards">Cards and actions</h3>
      <p>
        Every card is an order: play it for one of its actions. A unit card orders the token of the same name on the map; a command card has no token and acts for your whole host. The dark box is the card's initiative, for the bid. Names are given as {SIDES[0].name} | {SIDES[1].name}.
      </p>
      <ActionOverview />
      <h3 id="rb-host">Your host</h3>
      <p>Your host has three companies, A, B and C, each with {KIND_NAME.rifles.toLowerCase()}, {KIND_NAME.pathfinder.toLowerCase()} and {KIND_NAME.heavy.toLowerCase()}, plus one {KIND_NAME.marksman.toLowerCase()} and one {KIND_NAME.mortar.toLowerCase()} ({look("mortar")}). Only infantry can capture objectives.</p>
      <p>
        Each battlefield deals your starting forces: which cards start in your deck, which wait in your reserve to be called in, and where your units stand<SeeMaps />. The standard starting deck holds the {look("major")}, the {look("adjutant")}s A and B, 1 infantry and 1 scouts card for companies A and B, and {START_DECK.static} Dread. Units with a card in your starting deck start on the map; company C, the archers, the hero and the siege engine join at your camp (the tent mark) when you reinforce them ({look("adjutant")} C brings in company C).
      </p>
      <p>
        The {look("captain")} and {look("adjutant")} C wait in your reserve. The {look("major")} calls them in like any other card, and so does the {look("captain")} once it is in your deck; a {look("adjutant")} only brings in units of its own company.
      </p>
      <TokenGuide />
      <p>
        Tokens are parchment counters with a rim in their side's colour: round for the {SIDES[0].name}, a square with cut corners for the {SIDES[1].name}. The emblem sits on the top half; below it the letter on the coloured disc shows the company and the shield its armour. Companies: {SQUADS.map((q) => `${q} ${SQUAD_COLOR_NAMES[q]}`).join(", ")}.
      </p>
      <h3 id="rb-control">Control</h3>
      <p>Capturing an objective raises your banner on it: its pennant takes your colour, you control it and its value counts as your victory points. It stays yours when your units leave. The enemy takes control by capturing the hex with its own infantry: the pennant changes colour and you lose those points. Units may move onto and through hexes with enemy units, but enemy units can keep your infantry from capturing. When, depends on the control rule, chosen when a battle starts:</p>
      <ul>
        {CONTROL_ORDER.map((r) => (
          <li key={r}>
            <b>
              {CONTROL_RULES[r].name}
              {r === DEFAULT_CONTROL ? " (the default)" : ""}.
            </b>{" "}
            {CONTROL_RULES[r].text} As in {CONTROL_RULES[r].games}.{control === r ? <i> This battle is played by this rule.</i> : null}
          </li>
        ))}
      </ul>
      <p>
        Any unit counts, with or without cards left, and a unit taking cover too: only a routed unit does not. Against the computer and in pass and play you can change the rule during a battle, in Settings: it holds from the next order on and shows in the log. Routed units leave the map when the battle leaves the Stalingrad rule. An online battle keeps the rule its host chose; the invite shows it. The tutorial is played by the Normandy rule.
      </p>
      <p className="md-muted">2200: Callisto decides control as Stalingrad does.</p>
      <h4 id="rb-routed">Routed units (the Stalingrad rule)</h4>
      <figure className="md-fig">
        <svg viewBox="0 0 340 116" className="md-fig-svg md-fig-token" role="img" aria-label="A routed token: grey, with no dots and a dark band across it that reads ROUTED.">
          <g transform="translate(170 60) scale(2.2)">
            <TokenArt side={1} id="riflesA" cards={0} routed />
          </g>
        </svg>
        <figcaption>A routed unit: grey, with a band across it, inactive until it rallies.</figcaption>
      </figure>
      <ul>
        <li>
          <b>Routed.</b> Under the Stalingrad rule a unit hit with no card left to lose does not leave the map: it is routed. Its token turns grey, a band across it reads ROUTED, and it stays where it stands.
        </li>
        <li>
          <b>Inactive.</b> A routed unit does not keep the enemy off an objective, even one its side controls, and routed infantry does not save its side from being pinned. It cannot be guided.
        </li>
        <li>
          <b>Driven back.</b> Its attacker may move it 1 hex at once, to a hex next to it that its own side controls or has a path on, or leave it where it stands. A routed unit can still be attacked: a hit that finds no card to take lets the attacker drive it back again.
        </li>
        <li>
          <b>Rallying.</b> A {bothAct("captain", "reinforce")} that brings in one of its cards rallies it at once, where it stands. So does playing a card it still has (one played this round, back in your hand later) for one of its actions: it rallies and acts from where it stands.
        </li>
      </ul>
      <h4>Starting banners</h4>
      <p>
        On some battlefields each side starts with its banners already raised on the objectives at its own edge, or only the side that defends does<SeeMaps />. They count as your victory points from the first round, and they are held like any other: the enemy takes them by capturing them with its infantry, and the points go with them.
      </p>
      <p>
        How many victory points you must control depends on the battlefield<SeeMaps />.
      </p>
      <h3 id="rb-end">End of the battle</h3>
      <p>The battle ends in one of two ways, at once, in the middle of a round if need be:</p>
      <ul>
        <li><b>The goal.</b> Your victory points are the values of the objectives you control right now (the numbers on their pennants), the banners you started with included. As soon as you control the goal or more, you win at once, without completing the round.</li>
        <li><b>Pinning the enemy.</b> If your opponent has no infantry ({look("rifles")}) on the board (routed infantry does not count), you have pinned the enemy. As in Undaunted, that wins only where the battlefield names pinning as a goal ({SCENARIOS.filter((sc) => sc.pinWins).map((sc) => sc.name).join(", ")}): there you win at once, whoever's turn it is, and losing your own last infantry in your own turn ends the battle too. Everywhere else a pinned side plays on and can bring infantry back with Reinforce. If both sides are pinned at once but neither has won, the battle ends: the side with the most victory points wins; on a tie, the holder of the initiative.</li>
      </ul>
      <p>The battle goes on until one of the two happens, unless the battlefield sets a last round (see below).</p>
      {SCENARIOS.some((sc) => sc.targets) && (
        <p>
          Some battlefields give the two sides different goals<SeeMaps />. On some one side has a goal in victory points and a number of rounds to reach it; if it has not by the end of the last round, the other side holds out and wins. On others the side with no goal in victory points can only win by pinning the enemy. On these battlefields pinning wins for either side.
        </p>
      )}
      <h3 id="rb-paths">Paths</h3>
      <p>Scouts ({look("pathfinder")}) move freely. Infantry and archers may only enter hexes on your paths, marked in your colour with boot prints for the {SIDES[0].name} and a jagged spearhead for the {SIDES[1].name}. The hero ({look("marksman")}) does not need a path either, but does not make one. You start with paths on your start hexes and your camp, and on the hexes the battlefield gives you: on most, every hex next to them<SeeMaps />. Every hex your scouts enter joins them for good. For each new path marker your scouts place, take 1 Dread from your own supply and put it on your discard pile; if the supply runs short, take as many as are left.</p>
      <p>Scouts going 2 hexes ({bothAct("pathA", "move")}) take the way you choose: tap the hex they pass through, then the hex they stop on. Only those two hexes become paths, not the hexes beside the way. A hex already on your paths gets no second marker and costs no Dread: where two hexes lead to the same place, going through your own path costs a Dread less, through a new hex opens more ground for your other units. The action panel shows the way and what it costs before you confirm.</p>
      <p>A unit moved by the {look("captain")}'s {bothAct("captain", "guide")} follows other rules: whatever its kind, scouts and the hero included, it may only move onto a hex on your paths or one under your banner, and a scout moved this way marks no new paths and draws no Dread.</p>
      <h3 id="rb-attacks">Attacks</h3>
      <p>
        An attack rolls ten-sided dice (d10, numbered 0 to 9): the action says how many, from 1 for scouts to 4 for the archers' {bothAct("heavyA", "suppress")}. Any enemy unit on the map can be attacked: there is no range limit, and other units never block an attack. But every hex of distance makes a hit harder.
      </p>
      <AttackGuide />
      <p>Before you confirm an attack, the action panel shows the dice, the number needed and your chance to hit.</p>
      <h4>Your chance to hit</h4>
      <ChanceTable />
      <h4>What a hit takes</h4>
      <p>
        A hit removes one of the target's cards for good: from its owner's hand if one is there, otherwise from the discard pile, otherwise from the deck. Cards played this round for an action are safe: they only reach the discard pile at the end of the round. Bid cards are not: they go to the discard pile at once, so a hit can take the card you just bid. If no card can be taken, the unit leaves the board, but the cards it still has stay yours: once one of them is back in your hand, play it for one of its actions: the unit comes back at its camp and carries out that action from there (Discard and Fall Back do not bring it back). Only when all its cards are lost must a {bothAct("captain", "reinforce")} action bring one in from the reserve first. The dots along the bottom of a token's rim show how many cards it has, cards played this round included: a unit whose only card is already on the table shows a dot, yet leaves the board when hit. {bothAct("heavyA", "suppress")} takes no card: a hit drives the target into cover. Under the Stalingrad rule a unit with no card to take is routed instead of leaving the board (see Routed units).
      </p>
      <SiegeRules />
      <h3 id="rb-hills">Hill cover bonus</h3>
      <p>
        Hill tiles print two shields: the usual shield with {TERRAIN.ridge.cover}, and tucked behind it a white one with {TERRAIN.ridge.hill}. A unit on a hill has a cover bonus of +{TERRAIN.ridge.cover}. But when the attacker stands on a hill too, the same hill or another one, the cover bonus is only +{TERRAIN.ridge.hill}. All other ground gives the same cover whoever attacks.
      </p>
      <HillGuide />
      <p>The action panel adds this up for you: before you confirm an attack between two hills it shows the cover as "hill to hill".</p>
      <h3 id="rb-fallback">Fall Back</h3>
      <p>Instead of an action, any card except Dread can <b>Fall Back</b>: return it to your reserve. It leaves your deck until a {bothAct("captain", "reinforce")} action brings it in again, so your deck gets thinner and your other cards come round more often. A unit card that falls back also weakens that unit; if it was the unit's last card, the token stays on the board with no cards. It can no longer act, and the first hit on it takes it off the board. Take care with cards that reinforce (the {look("major")}, the {look("captain")} and the {look("adjutant")}s): once they fall back, you may have no card left that can bring them in again.</p>
      <h3 id="rb-camp">Camp</h3>
      <p>Each side has a camp (the tent mark) at its edge of the map. A unit that is off the board returns there when you play one of its cards for an action, or reinforce it, even when enemy units stand on the camp. You lose when you have no units on the board and none can return.</p>
      {SCENARIOS.some(ownCamps) && <CompanyCamps />}
      <h3 id="rb-dread">Taking cover and Dread</h3>
      <figure className="md-fig">
        <svg viewBox="0 0 340 116" className="md-fig-svg md-fig-token" role="img" aria-label="A token taking cover: greyed out, rim and card dots too.">
          <g transform="translate(170 60) scale(2.2)">
            <TokenArt side={0} id="riflesA" cards={2} takingCover />
          </g>
        </svg>
        <figcaption>A unit taking cover: greyed out until it regroups.</figcaption>
      </figure>
      <p>A unit hit by {bothAct("heavyA", "suppress")} takes cover: its token is greyed out, and it must spend its next card to regroup. Tap its hex to read what a greyed-out unit may do. With the standard forces each side has {STATIC_TOTAL} Dread cards: {START_DECK.static} in the starting deck and {START_RESERVE.static} in the supply. Dread has no unit and no actions: it clogs your deck when your own scouts mark new paths, or when enemy scouts sow it ({bothAct("pathA", "conceal")}). You can only bid it (initiative 1) or discard it, or remove it from your hand with your scouts' {bothAct("pathA", "fix")}: it then leaves the game for good.</p>
      <h3 id="rb-terrain">Terrain</h3>
      <TerrainTiles />
      <p className="md-muted">Streams and their old bridges, and roads, are decoration only: streams can be crossed anywhere and give no cover. The walls along a hill fort are part of its tile and give no cover of their own; units pass them anywhere, not only at the gates. A walled town can span several hexes; each is a hex of its own. Any number of units can share a hex, enemies included. Enemy units never stop a move or block an attack.</p>
      <h3 id="rb-buttons">The buttons</h3>
      <ButtonGuide />
      <h3 id="rb-maps">Appendix: Battlefields</h3>
      <p>Every battlefield sets its own mission: the goal in victory points, the banners each side starts with, who holds the initiative at the start, where the units stand and the forces each side starts with. On most battlefields both sides get the same ground and forces, mirrored, the {SIDES[0].name} at the bottom and the {SIDES[1].name} at the top; on some their goals differ, and on some one side attacks from its own edge while the other defends, each with a setup of its own. Each map shows the battlefield at the start: the pennants with their victory points (in a side's colour where its banner flies), the camps and the paths.</p>
      <Battlefields />
      <h4>Starting forces</h4>
      <StartingForces />
    </div>
  );
}
