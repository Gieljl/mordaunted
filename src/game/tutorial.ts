// Mordaunted tutorial: a scripted battle for Bree against the computer, four
// rounds that go through the rules the way the rulebook tells them: the goal
// and the banners, the troops and their cards, the bid for the initiative,
// paths and scouts, control (by the Normandy rule), attacks, hills, the camp, Dread and falling
// back. A coach box takes the player through it one step at a time, and a
// spotlight points at the part of the screen the step is about (a button, a
// card, or hexes of the map, outlined as hexes). Where the thing itself is too
// small to point at (a token's armour, a pennant, a path mark), the step
// points at its tile and the coach shows a picture of it.
//
// A step either waits for "Next", for an order of the player, or for the game
// to reach a certain point (the enemy finishing its turn). The decks are
// stacked and the seed is fixed, and the coach leads every order to the same
// card, action and hex, so the battle plays out as written: tutorial.test.ts
// plays it through against the computer.
//
// Step texts may hold icons, written {name} or {name:value}: see COACH_ICONS
// in Coach.tsx, e.g. {vp:10} a pennant with 10, {armour:4} a token's shield,
// {dice:2} two dice, {act:move} an action's icon.

import { armorOf, ActionId, CardType, FALL_BACK, RECOVER, SIDES, Side, TERRAIN, UnitId, actName, cardDef, getScenario, lookName, mirrorHex } from "./engine/data";
import { Action, Card, GameState, applyAction, newGame, spawnHex } from "./engine/engine";

/** Buttons and panels the coach can point at: the `data-tut` names in the battle screen. */
export type TutorialSpot =
  | "menu"
  | "vp"
  | "init"
  | "round"
  | "rulebook"
  | "settings"
  | "prompt"
  | "hand"
  | "forces"
  | "tools"
  | "zoom";

/**
 * Pictures in the coach box, for what is too small to point at on the map:
 * the two sides' tokens, the pennants, a token and its parts, path marks, the
 * camp, a hill tile and its two shields, how an attack adds up, and the dice
 * of the player's own attack, and what hits do to a unit.
 */
export type CoachFigure = "sides" | "banners" | "token" | "path" | "camp" | "hill" | "attack" | "roll" | "casualty";

export interface TutorialStep {
  title: string;
  /** The coach's words, with icons in braces (see COACH_ICONS). */
  text: string;
  /** The same in a line or two, for the guides that keep the rest behind "More". */
  brief: string;
  /** Buttons and panels to point at. */
  spot?: TutorialSpot[];
  /** Hexes to point at. */
  hexes?: (game: GameState) => number[];
  /** Only this card may be picked from the hand (when it is there). The spotlight follows the card, its action and its target. */
  card?: CardType;
  /** Only these actions are enabled on the card. */
  acts?: ActionId[];
  /** The one option to point at, by its key, when the card has several for the same action. */
  option?: string;
  /** The hexes the order goes to: only these can be tapped, while the order can reach one of them. */
  to?: (game: GameState) => number[];
  /** A Dash of 2 hexes, tapped hex by hex: the hex to go through, tapped first (then a hex of `to`). */
  via?: (game: GameState) => number[];
  /** Reinforce: the cards the coach picks; the dialog offers just these. */
  picks?: CardType[];
  /** The step is done once the player makes a matching action. */
  expect?: (action: Action, type: CardType | null) => boolean;
  /** The step is done once the game reaches this point. */
  when?: (game: GameState) => boolean;
  /** A picture under the text. */
  figure?: CoachFigure;
  /** The attack the "attack" picture adds up: the player's attacking unit and the hex of its target. */
  aim?: { unit: UnitId; at: (game: GameState) => number };
}

export const TUTORIAL_SCENARIO = "walledtown";
/** Raised whenever the script changes: a tutorial saved under another script goes on as a plain battle. */
export const TUTORIAL_VERSION = 4;
const bree = getScenario(TUTORIAL_SCENARIO);
const cell = (col: number, row: number) => row * bree.cols + col;
/** The town hex the Rangers ride into, and the village on the way there. */
const TOWN = cell(1, 2);
const LANE = cell(0, 3);
/** Bree's other town hex, where no enemy stands in round 3: there the banner can go up under the Normandy rule. */
const EAST = cell(2, 2);
const hill = TERRAIN.ridge;

/** The tutorial battle: a fixed seed, stacked decks, so that the lesson plays out as written. */
export const newTutorialGame = (): GameState =>
  newGame(TUTORIAL_SCENARIO, 60143274, {
    stacks: [
      // You. Round 1: a Dread to bid, then scouts, infantry and their herald. Round 2: a herald to bid, the king, infantry, scouts.
      ["static", "pathA", "riflesA", "adjutantA", "adjutantB", "major", "riflesB", "pathB"],
      // The computer. Round 1: a Dread to bid (a tie: the Shadow keeps the initiative) and orders that bring up its troops.
      ["major", "adjutantA", "adjutantB", "static", "riflesA", "pathA", "pathB", "static"],
    ],
    // You, when your discard pile is first shuffled into a new deck (round 3): scouts to open the way into
    // Bree's other town hex, the infantry to follow them and raise the banner; then two Dread and scouts for round 4.
    restacks: [["pathA", "riflesA", "riflesA", "static", "static", "pathB"], []],
    // The tutorial teaches the default rule, whatever the player picked for their own battles.
    control: "normandy",
  });

/** The type of a card the player owns, wherever it is now. */
export function cardTypeOf(game: GameState, side: Side, id: number): CardType | null {
  const p = game.players[side];
  const all: Card[] = [...p.hand, ...p.played, ...p.discard, ...p.deck];
  return all.find((c) => c.id === id)?.type ?? null;
}

// The player leads side 0: names below are that faction's names.
const n = (type: CardType) => cardDef(type, 0).name;
const foe = (type: CardType) => cardDef(type, 1).name;
const act = (type: CardType, id: ActionId) => actName(type, id, 0);
const kind = (look: Parameters<typeof lookName>[0]) => lookName(look, 0);

const played = (acts: ActionId | ActionId[], card?: CardType) => (a: Action, type: CardType | null) =>
  a.t === "play" && a.side === 0 && (Array.isArray(acts) ? acts : [acts]).includes(a.act) && (!card || type === card);
const bid = (a: Action) => a.t === "bid" && a.side === 0;
/** The enemy's turn is over: the next round has begun (or the battle ended). */
const round = (r: number) => (g: GameState) => g.round >= r || g.phase === "over";

/** Where the player's units stand. */
const myUnits = (g: GameState) => [...new Set(g.units.filter((u) => u.side === 0 && u.hex >= 0).map((u) => u.hex))];
/** Each side's banners at the start. */
const banners = () => [...bree.held, ...bree.held.map((hex) => mirrorHex(bree, hex))];
/** The objectives nobody holds at the start: the town and its fields. */
const unclaimed = () => Object.keys(bree.objectives).map(Number).filter((hex) => !banners().includes(hex));
/** Where the enemy went: its units away from its starting forest. */
const enemyMoved = (g: GameState) => {
  const home = mirrorHex(bree, bree.starts.riflesA);
  return [...new Set(g.units.filter((u) => u.side === 1 && u.hex >= 0 && u.hex !== home).map((u) => u.hex))];
};
/** The enemy's attack in its last order: where it came from and where it went, the ends of the red dotted line. */
const theirAttack = (g: GameState) => g.events.flatMap((e) => (e.kind === "attack" && e.side === 1 ? [e.from, e.to] : []));
const hills = () => bree.terrain.flatMap((t, hex) => (t === "ridge" ? [hex] : []));
const camp = (g: GameState) => [spawnHex(g, 0)];
const town = () => [TOWN];
const east = () => [EAST];

export const TUTORIAL: TutorialStep[] = [
  {
    title: "Welcome to Mordaunted",
    brief: `Win the battle for Bree and learn the game on the way. You are the ${SIDES[0].name}: the round tokens.`,
    figure: "sides",
    text: `A short battle for Bree that teaches you the game as you play. You lead the ${SIDES[0].full}: the round tokens at the bottom. The ${SIDES[1].full} have the square ones at the top.`,
  },
  {
    title: "The goal",
    brief: `Reach {vp:${bree.target}} and you win at once. You both start with {vp:6}.`,
    spot: ["vp"],
    hexes: banners,
    figure: "banners",
    text: `Control {vp:${bree.target}} and you win at once. Both sides start with three banners {ours:2} on their own edge: {vp:6} each. The top bar shows each side's score and the goal beside it.`,
  },
  {
    title: "Bree",
    brief: `These four are still nobody's. Only ${kind("rifles")} {unit:riflesA} can raise a banner on them.`,
    hexes: unclaimed,
    text: `Between the hosts lie Bree and its fields, still unclaimed: {vp:1} {vp:2} {vp:1} {vp:1}. Only ${kind("rifles")} {unit:riflesA} capture objectives. A banner stays yours until the enemy takes it, ${SIDES[1].name} banners {theirs:2} too.`,
  },
  {
    title: "Your host",
    brief: `Your troops. A dot on a token is a card it can still lose.`,
    hexes: myUnits,
    figure: "token",
    text: `Companies A and B wait in the forest: ${kind("rifles")} {unit:riflesA} and ${kind("pathfinder")} {unit:pathA}. A token shows its company, its armour {armour:${armorOf("riflesA", 0)}} (the higher, the harder to hit) and a dot for each of its cards. More troops wait in your reserve.`,
  },
  {
    title: "Your hand",
    brief: `Four cards a round. Each card is one order for its own unit.`,
    spot: ["hand"],
    text: `Each round both sides draw 4 cards. Every card is an order: play it for one action. The number in its corner is its initiative {init:7}. A unit card orders its own token; the ${kind("major")} and the ${kind("adjutant")}s command your whole host.`,
  },
  {
    title: "Bid for the initiative",
    brief: `Who goes first? Bid a card: the highest wins. Tap the Dread {dread}, the card you miss least, and press Bid.`,
    card: "static",
    text: `Each round starts with a secret bid: both sides give up a card, and the higher initiative gives orders first. Here the ${SIDES[1].name} holds the initiative {lead:1}, and on a tie the holder goes first. Tap the Dread {dread} and press Bid: it has no actions, so it costs you nothing.`,
    expect: bid,
  },
  {
    title: `The ${SIDES[1].name} goes first`,
    brief: `Both bid {init:1}: a tie, so the ${SIDES[1].name} goes first. Watch its orders.`,
    spot: ["prompt", "init"],
    text: `Both sides bid a Dread {init:1}: a tie, so the ${SIDES[1].name} keeps the initiative {lead:1} and gives its orders first. The bar above the map tells you what it does.`,
    when: (g) => (g.phase === "play" && g.active === 0) || g.round > 1 || g.phase === "over",
  },
  {
    title: "They came on",
    brief: `They rode into Bree. Now it is your turn.`,
    hexes: (g) => [...new Set([...enemyMoved(g), ...theirAttack(g)])],
    text: `Their ${foe("pathA")} rode into Bree and ${lookName("heavy", 1)} joined them at their camp. Last, their ${foe("riflesA")} {act:move} advanced. Attacks come in round 2. Now it is your turn: play your cards one at a time, one action each.`,
  },
  {
    title: "Paths",
    brief: `Boot prints {path} are your paths. ${kind("rifles")} can only walk on paths; ${kind("pathfinder")} make them.`,
    hexes: (g) => g.paths[0],
    figure: "path",
    text: `Boot prints {path} mark your paths. ${kind("rifles")} and archers only move along them; ${kind("pathfinder")} go anywhere, and open a path wherever they pass.`,
  },
  {
    title: act("pathA", "move"),
    brief: `Send your ${kind("pathfinder")} ahead: tap the card, {act:move}, the village, then Bree. Each new path costs a Dread {dread}.`,
    card: "pathA",
    acts: ["move"],
    to: town,
    via: () => [LANE],
    text: `Tap ${n("pathA")} and choose {act:move} ${act("pathA", "move")} {hexes:2}. You pick each hex they enter: tap the village next to them, then Bree beyond it, and press Confirm. Only those hexes become paths; where two hexes lead on, the one you tap first is the way they go. Each new path costs a Dread {dread} on your discard pile: it clogs your hand later. A hex that is already your path costs nothing.`,
    expect: (a, type) => played("move", "pathA")(a, type) && a.t === "play" && a.via === LANE,
  },
  {
    title: act("riflesA", "move"),
    brief: `Your ${kind("rifles")} follow, one hex along the new path.`,
    card: "riflesA",
    acts: ["move"],
    to: () => [LANE],
    text: `Now ${n("riflesA")}: {act:move} ${act("riflesA", "move")} one hex along your new path, towards the town.`,
    expect: played("move", "riflesA"),
  },
  {
    title: act("adjutantA", "push"),
    brief: `A ${kind("adjutant")} gives back a card you just played. Take back ${n("riflesA")}.`,
    card: "adjutantA",
    acts: ["push"],
    option: "push-riflesA",
    text: `A ${kind("adjutant")} takes back a card of its company that you played this round, to play it again. ${n("adjutantA")}: {act:push} ${act("adjutantA", "push")} ${n("riflesA")}.`,
    expect: played("push", "adjutantA"),
  },
  {
    title: "Into Bree",
    brief: `Play ${n("riflesA")} again: into Bree, behind its palisade {cover:1}.`,
    card: "riflesA",
    acts: ["move"],
    to: town,
    text: `${act("riflesA", "move")} again, into Bree: its palisade gives cover {cover:1}. Units can share a hex, with enemies too.`,
    expect: played("move", "riflesA"),
  },
  {
    title: "Round 2",
    brief: `New round, new cards. Now bid high to go first: ${n("adjutantB")} {init:7}.`,
    card: "adjutantB",
    text: `Both sides drew 4 new cards. This time bid to win: tap ${n("adjutantB")} {init:7} and press Bid.`,
    expect: bid,
  },
  {
    title: act("major", "reinforce"),
    brief: `You go first. Your ${n("major")} calls {cards:3} from the reserve.`,
    card: "major",
    acts: ["reinforce"],
    picks: ["riflesA", "riflesA", "heavyA"],
    text: `Your {init:7} beat their {init:1}: the initiative {lead:0} is yours and you go first. Your ${n("major")}: {act:reinforce} ${act("major", "reinforce")} brings {cards:3} from your reserve. Add ${n("riflesA")} twice and ${n("heavyA")}.`,
    expect: played("reinforce", "major"),
  },
  {
    title: "Your camp",
    brief: `New cards go to your discard pile and come round later. New units join at your camp {camp}.`,
    hexes: camp,
    figure: "camp",
    text: `New cards go onto your discard pile, to be drawn later: more cards, more orders and more hits a unit can take. A unit off the map joins at your camp {camp}: your ${kind("heavy")} stand there now.`,
  },
  {
    title: "Hill cover bonus",
    brief: `A hill protects: cover {cover:${hill.cover}}, or only {white:${hill.hill}} against an attacker on a hill.`,
    hexes: hills,
    figure: "hill",
    text: `At Bree both camps stand on a hill. A unit on a hill has cover {cover:${hill.cover}}, but only {white:${hill.hill}} when its attacker stands on a hill too.`,
  },
  {
    title: "How an attack works",
    brief: `Armour + cover + distance is what a die has to reach. A {hit:0} always hits.`,
    hexes: town,
    figure: "attack",
    aim: { unit: "riflesB", at: () => TOWN },
    text: `An attack rolls ten-sided dice, 0 to 9. A die hits when it reaches the target's armour + cover + distance in hexes, or rolls a {hit:0}. Your ${n("riflesB")} against the ${foe("pathA")} in Bree:`,
  },
  {
    title: act("riflesB", "shoot"),
    brief: `Attack the ${foe("pathA")} in Bree with ${n("riflesB")}.`,
    card: "riflesB",
    acts: ["shoot"],
    to: town,
    text: `${n("riflesB")}: {act:shoot} ${act("riflesB", "shoot")} {dice:1} at the ${foe("pathA")} in Bree. The panel shows your chance before you confirm.`,
    expect: played("shoot", "riflesB"),
  },
  {
    title: "Your dice",
    brief: `Red dice hit. One hit is enough: the target loses one card.`,
    figure: "roll",
    text: `Red dice hit. One is enough: however many dice hit, the target loses one card.`,
  },
  {
    title: "Casualties",
    brief: `Each hit takes a card for good. No card left to lose? Then the unit leaves the map.`,
    hexes: town,
    figure: "casualty",
    text: `A unit's cards are its strength: a dot on its token for each. A hit takes one for good: from the hand if there is one, else the discard pile, else the deck. Cards played this round for an action are safe, but a bid card goes straight to the discard pile. A unit hit with no card to lose leaves the map; if it still has a safe card, playing that card later for an action brings it back at its camp {camp}, and it acts from there. The ${foe("pathA")} {foe:pathA} in Bree have no dots left: they can only come back through Reinforce.`,
  },
  {
    title: act("pathB", "conceal"),
    brief: `Slip a Dread {dread} into the enemy's cards with ${n("pathB")}.`,
    card: "pathB",
    acts: ["conceal"],
    text: `${n("pathB")}: {act:conceal} ${act("pathB", "conceal")} puts a Dread {dread} from the enemy's supply on their discard pile.`,
    expect: played("conceal", "pathB"),
  },
  {
    title: `The ${SIDES[1].name} answers`,
    brief: `Your hand is empty. Watch the ${SIDES[1].name} give its orders.`,
    spot: ["prompt"],
    text: `Your hand is empty: the ${SIDES[1].name} gives its orders now. Watch the bar above the map.`,
    when: round(3),
  },
  {
    title: "Round 3",
    brief: `Bid a Dread {dread} again: you hold the initiative {lead:0}, so you win a tie.`,
    card: "static",
    text: `Bid a Dread {dread} again. On a tie the holder of the initiative goes first, and that is you now {lead:0}.`,
    expect: bid,
  },
  {
    title: "Not while they stand there",
    brief: `No banner while an enemy stands on the hex. But Bree's other town hex is free.`,
    hexes: town,
    text: `Bree is still nobody's, but their ${foe("adjutantA")} brought the ${foe("pathA")} {foe:pathA} a new card, and they stand in it. By the Normandy rule no banner goes up on an objective while an enemy unit stands on it, whoever holds it: drive them off first. Bree's other town hex is free, and worth {vp:2}.`,
  },
  {
    title: "Into the town",
    brief: `${n("pathA")} open the way: one hex, into the free town.`,
    card: "pathA",
    acts: ["move"],
    to: east,
    text: `${n("pathA")}: {act:move} ${act("pathA", "move")} one hex, into the free town hex. It becomes your path, for a Dread {dread}.`,
    expect: played("move", "pathA"),
  },
  {
    title: "Follow them",
    brief: `${n("riflesA")} follow into the town.`,
    card: "riflesA",
    acts: ["move"],
    to: east,
    text: `${n("riflesA")}: {act:move} ${act("riflesA", "move")} along the new path, into the town hex.`,
    expect: played("move", "riflesA"),
  },
  {
    title: "Raise your banner",
    brief: `No enemy here: raise your banner {ours:2}. That makes {vp:8}.`,
    card: "riflesA",
    acts: ["capture"],
    text: `No enemy stands here. {act:capture} ${act("riflesA", "capture")}: the pennant turns blue {ours:2} and you control {vp:8}.`,
    expect: played("capture", "riflesA"),
  },
  {
    title: `The ${SIDES[1].name} answers`,
    brief: `The ${SIDES[1].name} strikes back. Your banner stays up while your unit stands there.`,
    spot: ["prompt"],
    text: `The ${SIDES[1].name} strikes back. Your banner stays until they capture the hex with their ${lookName("rifles", 1)} {foe:riflesA}, and they cannot while a unit of yours stands on it.`,
    when: round(4),
  },
  {
    title: "Your losses",
    brief: `Your ${n("pathA")} were hit and left the map. Play their card later and they return at your camp {camp}.`,
    hexes: camp,
    text: `One of their attacks hit your ${n("pathA")}. They had no card left to lose: the one they played this round is safe. So they left the map. Play that card later for an action and they come back at your camp {camp}.`,
  },
  {
    title: "Dread",
    brief: `Two Dread {dread} {dread} clog your hand: the price of your paths. Bid one.`,
    text: `Two Dread {dread} {dread} in your hand: the paths your ${kind("pathfinder")} opened. They clog your hand. Bid one of them.`,
    card: "static",
    expect: bid,
  },
  {
    title: act("pathA", "fix"),
    brief: `${kind("pathfinder")} can throw the other Dread out for good, and you draw a card instead.`,
    acts: ["fix"],
    text: `${kind("pathfinder")}: {act:fix} ${act("pathA", "fix")} takes the other Dread out of the game for good, and you draw a card in its place.`,
    expect: played("fix"),
  },
  {
    title: "Cover and falling back",
    brief: `${kind("heavy")} can pin a target {act:suppress}. And any card can fall back {act:fallback} to your reserve, for a thinner deck.`,
    text: `${kind("heavy")} can {act:suppress} ${act("heavyA", "suppress")} {dice:4}: a hit drives the target into cover, and its next card must {act:recover} ${RECOVER.name}. And any card but Dread can {act:fallback} ${FALL_BACK.name} to your reserve: a thinner deck brings your best cards round more often. A unit whose last card falls back stays on the map with no dots, until a hit takes it off.`,
  },
  {
    title: "The buttons",
    brief: `Forces, Analyse and Log are on the map. The book holds all the rules; ☰ is the way out.`,
    spot: ["tools", "rulebook", "menu"],
    text: "Forces lists every unit's cards; Analyse steps back through the battle; Log lists all that happened. The book opens the Rulebook; ☰ holds Settings, your battles and the way out.",
  },
  {
    title: "You are ready",
    brief: `Now win it: reach {vp:${bree.target}}. Tap a card's i to read what it can do.`,
    spot: ["vp"],
    text: `Play on and win: control {vp:${bree.target}}. A side without ${lookName("rifles", 1)} {foe:riflesA} on the map plays on; when neither side has infantry left, the most victory points win. Tap a card's i to read all its actions.`,
  },
];

/** The parts of the tutorial, each from the step with this title on: what the player goes back to. */
export const CHAPTERS: { name: string; from: number }[] = [
  { name: "The field", from: 0 },
  { name: "Round 1", from: TUTORIAL.findIndex((s) => s.title === "Bid for the initiative") },
  { name: "Round 2", from: TUTORIAL.findIndex((s) => s.title === "Round 2") },
  { name: "Round 3", from: TUTORIAL.findIndex((s) => s.title === "Round 3") },
  { name: "Round 4", from: TUTORIAL.findIndex((s) => s.title === "Dread") },
];
export const chapterOf = (step: number) => CHAPTERS.reduce((at, c, i) => (step >= c.from ? i : at), 0);

/** The step "Back" goes to: the one before, past steps that only wait for the enemy (they would run on by themselves). Null at the start. */
export function stepBefore(step: number): number | null {
  for (let i = step - 1; i >= 0; i--) if (!TUTORIAL[i].when) return i;
  return null;
}

/**
 * How many actions had been given when each step up to `far` began. The script
 * is walked over the actions, so nothing of this has to be saved.
 */
export function stepMarks(start: GameState, actions: Action[], far: number): number[] {
  const marks: number[] = [];
  let g = start;
  let i = 0;
  const give = () => {
    const a = actions[i++];
    const type = a.t === "drive" ? null : cardTypeOf(g, a.side, a.cardId);
    g = applyAction(g, a);
    return { a, type };
  };
  for (let s = 0; s <= far; s++) {
    marks.push(i);
    const step = TUTORIAL[s];
    if (!step || s === far) continue;
    if (step.expect) {
      while (i < actions.length) {
        const { a, type } = give();
        if (step.expect(a, type)) break;
      }
    } else if (step.when) while (i < actions.length && !step.when(g)) give();
  }
  return marks;
}

/** Where the player is in the tutorial. */
export interface TutorialProgress {
  step: number;
  /** The number of actions when the last waiting step was done. */
  mark: number;
  /** The script it follows: TUTORIAL_VERSION. */
  v?: number;
  /** After going back: the furthest step reached, and every action given up to there, to go forward again. */
  far?: number;
  log?: Action[];
}

const startsWith = (log: Action[], actions: Action[]) => actions.length <= log.length && actions.every((a, i) => JSON.stringify(a) === JSON.stringify(log[i]));

/** The furthest step the player can go to: where they came from, as long as they gave the same orders since. */
export const furthest = (t: TutorialProgress, actions: Action[]) => (t.log && startsWith(t.log, actions) ? Math.max(t.far ?? 0, t.step) : t.step);

/** Go to an earlier step, or on again to one already reached: the battle as it stood when that step began. */
export function goToStep(start: GameState, actions: Action[], t: TutorialProgress, to: number): { tutorial: TutorialProgress; actions: Action[]; game: GameState } {
  const far = furthest(t, actions);
  const log = t.log && startsWith(t.log, actions) ? t.log : actions;
  const step = Math.max(0, Math.min(to, far));
  const mark = stepMarks(start, log, far)[step];
  // At the furthest step the battle goes on where it was left; a wait there would otherwise begin again.
  const kept = log.slice(0, step === far ? log.length : mark);
  return { tutorial: { ...t, step, mark, far, log }, actions: kept, game: kept.reduce((g, a) => applyAction(g, a), start) };
}
