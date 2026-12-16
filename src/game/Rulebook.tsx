// The rulebook: the rules in brief, then chapter by chapter. Its pictures are
// drawn with the map's own tiles, tokens and dice, so they look like the
// battle: an overview of every card and its actions, how to read a token, how
// an attack is rolled (with the chance to hit), and the terrain. The tutorial
// coach borrows the dice pictures.

import * as React from "react";
import {
  ARMOR_BY_KIND,
  ActionId,
  CARDS,
  CardType,
  DIE,
  FALL_BACK,
  HOLD,
  KIND_NAME,
  RECOVER,
  ROUND_CAP,
  SCENARIOS,
  SIDES,
  SQUADS,
  SQUAD_COLOR_NAMES,
  START_DECK,
  START_RESERVE,
  STATIC_TOTAL,
  Side,
  TERRAIN,
  Terrain,
  actName,
  cardDef,
  getScenario,
  lookName,
  totalVp,
} from "./engine/data";
import { isHit } from "./engine/engine";
import { ActChip, ActIcon, ActIconKind, GlyphShape } from "./Glyph";
import { HexTile, TokenArt } from "./MapView";
import { ButtonGuide } from "./Settings";

/** "4 of the 6 victory points" for a map. */
const goalText = (id: string) => {
  const sc = getScenario(id);
  return `${sc.target} of the ${totalVp(sc)} victory points`;
};

/** A name for both factions at once: "Spearmen | Orc Warband", or one name when they agree. */
const both = (a: string, b: string) => (a === b ? a : `${a} | ${b}`);
/** Both factions' names for one action of a card type. */
const bothAct = (type: CardType, act: ActionId) => both(actName(type, act, 0), actName(type, act, 1));
/** Both factions' names for a unit kind or command card. */
const look = (l: Parameters<typeof lookName>[0]) => both(lookName(l, 0), lookName(l, 1));
/** Cards of a type per side at the start: in the deck plus the reserve. */
const cardsOf = (type: CardType) => (START_DECK[type] ?? 0) + (START_RESERVE[type] ?? 0);

/** The chance that at least one of `dice` d10s hits when `need` is needed (a 0 always hits). */
export function hitChance(need: number, dice: number) {
  let faces = 0;
  for (let r = 0; r < DIE; r++) if (isHit(r, need)) faces++;
  return 1 - Math.pow(1 - faces / DIE, dice);
}
const pct = (chance: number) => `${Math.round(chance * 100)}%`;

// ------------------------------------------------------------ cards and actions

interface CardRow {
  type: CardType;
  title: string;
  names: string;
  meta: string;
}

const UNIT_ROWS: CardRow[] = [
  { type: "riflesA", title: KIND_NAME.rifles, names: look("rifles"), meta: `${cardsOf("riflesA")} cards per company · armour ${ARMOR_BY_KIND.rifles} · moves along your paths` },
  { type: "pathA", title: KIND_NAME.pathfinder, names: look("pathfinder"), meta: `${cardsOf("pathA")} cards per company · armour ${ARMOR_BY_KIND.pathfinder} · goes anywhere` },
  { type: "heavyA", title: KIND_NAME.heavy, names: look("heavy"), meta: `${cardsOf("heavyA")} cards per company · armour ${ARMOR_BY_KIND.heavy} · moves along your paths` },
  { type: "marksman", title: KIND_NAME.marksman, names: look("marksman"), meta: `${cardsOf("marksman")} cards · armour ${ARMOR_BY_KIND.marksman} · goes anywhere, opens no paths` },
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
        <svg key={side} viewBox="0 0 24 24" width="26" height="26" color={SIDES[side].ink} aria-hidden="true">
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
  { act: "bid", name: "Bid", text: "At the start of each round, give up one card face down. The higher initiative gives orders first. A bid card is discarded without its actions." },
  { act: "hold", name: HOLD.name, text: "Play a card without effect, to be rid of it." },
  { act: "fallback", name: FALL_BACK.name, text: `${FALL_BACK.text} Not for Dread.` },
  { act: "recover", name: RECOVER.name, text: "A unit that took cover must spend its next card on this instead of an action. Then it can act again." },
];

/** Every card and its actions, with pictures: the overview at the top of the rules. */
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

/** Armour + cover + distance = the number each die needs, in the shapes of the map. */
function DefenceSum({ armour, cover, dist, terrain = "cover" }: { armour: number; cover: number; dist: number; terrain?: string }) {
  const need = armour + cover + dist;
  return (
    <div className="md-sum" role="img" aria-label={`Armour ${armour} plus cover ${cover} plus distance ${dist}: ${need} needed`}>
      <span className="md-sum-term">
        <span className="md-shieldbox">{armour}</span>
        <small>armour</small>
      </span>
      <span className="md-sum-op">+</span>
      <span className="md-sum-term">
        <span className="md-shieldbox md-coverbox">{cover}</span>
        <small>{terrain}</small>
      </span>
      <span className="md-sum-op">+</span>
      <span className="md-sum-term">
        <span className="md-hexbox">{dist}</span>
        <small>distance</small>
      </span>
      <span className="md-sum-op">=</span>
      <span className="md-sum-term">
        <span className="md-needbox">{need}+</span>
        <small>needed</small>
      </span>
    </div>
  );
}

/** The ten faces of a d10, the ones that hit in red. */
function DieFaces({ need }: { need: number }) {
  const hits = Array.from({ length: DIE }, (_, r) => r).filter((r) => isHit(r, need));
  return (
    <div className="md-faces" role="img" aria-label={`With ${need} needed, these faces hit: ${hits.join(", ")}`}>
      {Array.from({ length: DIE }, (_, r) => (
        <i key={r} className={isHit(r, need) ? "md-die md-die-hit" : "md-die"}>
          {r}
        </i>
      ))}
    </div>
  );
}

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
  const rolls = [3, 8];
  return (
    <figure className="md-fig md-attack">
      <svg viewBox={`0 0 ${(12 + 3 * hw).toFixed(1)} 108`} className="md-fig-svg" role="img" aria-label={`${attacker} attack ${target}, two hexes away in a forest.`}>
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
        {attacker} attack {target}, two hexes away in a forest.
      </figcaption>
      <ol className="md-attack-steps">
        <li>
          <span className="md-step-no">1</span>
          <div>
            <b className="md-step-title">Defence</b>
            <DefenceSum armour={armour} cover={cover} dist={dist} terrain="forest" />
            <p>
              Armour is the number in the token's shield. Cover is the shield on the tile: +1 for forest and hills, +2 for ruins. Distance counts the hexes up to the target, its own hex included, the attacker's not: next door is +1, the same hex +0.
            </p>
          </div>
        </li>
        <li>
          <span className="md-step-no">2</span>
          <div>
            <b className="md-step-title">Roll</b>
            <DieFaces need={need} />
            <p>
              Roll the action's dice: {lookName("rifles", 0)} roll 2. A die hits when it rolls the defence or higher, here {need} or 9. A 0 always hits, whatever the defence: even far away, every die has a 1 in 10 chance.
            </p>
          </div>
        </li>
        <li>
          <span className="md-step-no">3</span>
          <div>
            <b className="md-step-title">Result</b>
            <div className="md-roll">
              <span className="md-dice">
                {rolls.map((r, i) => (
                  <i key={i} className={isHit(r, need) ? "md-die md-die-hit" : "md-die"}>
                    {r}
                  </i>
                ))}
              </span>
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
  const dice = [1, 2, 3, 4];
  const who: Record<number, string> = {
    1: KIND_NAME.pathfinder.toLowerCase(),
    2: `${KIND_NAME.rifles.toLowerCase()}, ${KIND_NAME.heavy.toLowerCase()}`,
    3: KIND_NAME.marksman.toLowerCase(),
    4: bothAct("heavyA", "suppress"),
  };
  const needs = [5, 6, 7, 8, 9, 10];
  return (
    <div className="md-chance-wrap">
      <table className="md-chance">
        <caption>Chance that at least one die hits. At 10+ only a 0 hits.</caption>
        <thead>
          <tr>
            <th scope="col">Needed</th>
            {dice.map((d) => (
              <th scope="col" key={d}>
                <span>
                  {d} {d === 1 ? "die" : "dice"}
                </span>
                <small>{who[d]}</small>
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
      <DefenceSum armour={ARMOR_BY_KIND.rifles} cover={TERRAIN.woods.cover} dist={2} terrain="forest" />
      <DieFaces need={ARMOR_BY_KIND.rifles + TERRAIN.woods.cover + 2} />
    </div>
  );
}

/** What became of the player's attack, after the number needed. */
const ROLL_OUTCOME: Record<"miss" | "hit" | "eliminated" | "cover", [string, string]> = {
  miss: ["a miss", "Nearer targets are easier to hit."],
  hit: ["a hit", "The target lost one card."],
  eliminated: ["a hit", "The target had no card left and left the map."],
  cover: ["a hit", "The target took cover: its next card must Regroup."],
};

/** The dice of the player's own attack: red ones hit. */
export function RollLesson({ rolls, need, result }: { rolls: number[]; need: number; result: keyof typeof ROLL_OUTCOME }) {
  const [verdict, after] = ROLL_OUTCOME[result];
  return (
    <div className="md-lesson md-roll">
      <span className="md-dice">
        {rolls.map((r, i) => (
          <i key={i} className={isHit(r, need) ? "md-die md-die-hit" : "md-die"}>
            {r}
          </i>
        ))}
      </span>
      <span>
        Needed {need}+ or a 0: <b>{verdict}</b>. {after}
      </span>
    </div>
  );
}

// ------------------------------------------------------------ terrain

/** The kinds of ground, as tiles with their cover. */
function TerrainTiles() {
  const kinds: Terrain[] = ["plains", "woods", "ridge", "ruins"];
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
  ["rb-end", "End of the battle"],
  ["rb-paths", "Paths"],
  ["rb-attacks", "Attacks"],
  ["rb-fallback", "Fall Back"],
  ["rb-camp", "Camp"],
  ["rb-dread", "Cover and Dread"],
  ["rb-terrain", "Terrain"],
  ["rb-buttons", "The buttons"],
];

export function Rules() {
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
      <h3 id="rb-cards">Cards and actions</h3>
      <p>
        Every card is an order: play it for one of its actions. A unit card orders the token of the same name on the map; a command card has no token and acts for your whole host. The dark box is the card's initiative, for the bid. Names are given as {SIDES[0].name} | {SIDES[1].name}.
      </p>
      <ActionOverview />
      <h3 id="rb-host">Your host</h3>
      <p>Your host has three companies, A, B and C, each with {KIND_NAME.rifles.toLowerCase()}, {KIND_NAME.pathfinder.toLowerCase()} and {KIND_NAME.heavy.toLowerCase()}, plus one {KIND_NAME.marksman.toLowerCase()}. Only infantry can capture objectives.</p>
      <p>
        Your starting deck holds the command cards, 1 infantry and 1 scouts card for companies A and B, and {START_DECK.static} Dread. All other unit cards wait in your reserve, ready to be called in. Only the infantry and scouts of companies A and B start on the map, each company together on one hex; company C, the archers and the hero join at your camp (the tent mark) when you reinforce them ({look("adjutant")} C brings in company C).
      </p>
      <TokenGuide />
      <p>
        Tokens are parchment counters with a rim in their side's colour: round for the {SIDES[0].name}, a square with cut corners for the {SIDES[1].name}. The emblem sits on the top half; below it the letter on the coloured disc shows the company and the shield its armour. Companies: {SQUADS.map((q) => `${q} ${SQUAD_COLOR_NAMES[q]}`).join(", ")}.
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
      <p>
        An attack rolls ten-sided dice (d10, numbered 0 to 9): the action says how many, from 1 for scouts to 4 for the archers' {bothAct("heavyA", "suppress")}. Any enemy unit on the map can be attacked: there is no range limit, and other units never block an attack. But every hex of distance makes a hit harder.
      </p>
      <AttackGuide />
      <p>Before you confirm an attack, the action panel shows the dice, the number needed and your chance to hit.</p>
      <h4>Your chance to hit</h4>
      <ChanceTable />
      <h4>What a hit takes</h4>
      <p>
        A hit removes one of the target's cards for good: from its owner's hand if one is there, otherwise from the discard pile, otherwise from the deck. Cards played this round are safe: they only reach the discard pile at the end of the round. If no card can be taken, the unit leaves the board; it returns at its camp when it is reinforced. The dots along the bottom of a token's rim show how many cards it has. {bothAct("heavyA", "suppress")} takes no card: a hit drives the target into cover.
      </p>
      <h3 id="rb-fallback">Fall Back</h3>
      <p>Instead of an action, any card except Dread can <b>Fall Back</b>: return it to your reserve. It leaves your deck until a {bothAct("captain", "reinforce")} action brings it in again, so your deck gets thinner and your other cards come round more often. A unit card that falls back also weakens that unit; if it was the unit's last card, the token leaves the board and returns at your camp when reinforced. Take care with cards that reinforce (the {look("major")}, the {look("captain")} and the {look("adjutant")}s): once they fall back, you may have no card left that can bring them in again.</p>
      <h3 id="rb-camp">Camp</h3>
      <p>Each side has a camp (the tent mark) at its edge of the map. When you reinforce a unit that is off the board, it returns there (as long as no enemy stands on it). You lose when you have no units on the board and none can return.</p>
      <h3 id="rb-dread">Taking cover and Dread</h3>
      <p>A unit hit by {bothAct("heavyA", "suppress")} takes cover: it must spend its next card to regroup. Each side has {STATIC_TOTAL} Dread cards: {START_DECK.static} in the starting deck and {START_RESERVE.static} in the supply. Dread has no unit and no actions: it clogs your deck when your own scouts mark new paths, or when enemy scouts sow it ({bothAct("pathA", "conceal")}). You can only bid it (initiative 1) or discard it, or remove it from your hand with your scouts' {bothAct("pathA", "fix")}: it then leaves the game for good.</p>
      <h3 id="rb-terrain">Terrain</h3>
      <TerrainTiles />
      <p className="md-muted">Streams and their old bridges are decoration only: they can be crossed anywhere and give no cover. Any number of units can share a hex, enemies included. Enemy units never stop a move or block an attack.</p>
      <h3 id="rb-buttons">The buttons</h3>
      <ButtonGuide />
    </div>
  );
}
