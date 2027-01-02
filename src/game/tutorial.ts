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
// {dice:2} two dice, {act:move:March} an action's stamp.

import { armorOf, ActionId, CardType, FALL_BACK, RECOVER, Side, TERRAIN, UnitId, mirrorHex } from "./engine/data";
import { Action, Card, GameState, applyAction, newGame, spawnHex } from "./engine/engine";
import { SIDES, actName, cardDef, getScenario, inWorld, lookName, onWorld, say } from "./world";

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
  | "edge"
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
  /** What is good to know but can wait: shown under the text when the player asks for it. The text never leans on it. */
  more?: string;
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
  /** Reinforce: the cards the coach picks; the order offers just these. */
  picks?: CardType[];
  /** The step is done once the player makes a matching action. */
  expect?: (action: Action, type: CardType | null) => boolean;
  /** The step is done once the game reaches this point. */
  when?: (game: GameState) => boolean;
  /** A picture under the text. */
  figure?: CoachFigure;
  /** What it says instead in a battle begun before this was the rule (a field of GameState that it lacks). */
  before?: Pick<TutorialStep, "text" | "hexes"> & { lacks: "turnDiscard" | "joinOnPlay" };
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
/** An action of a card: its icon and its name. */
const order = (type: CardType, id: ActionId) => `{act:${id}:${actName(type, id, 0)}} ${actName(type, id, 0)}`;
const kind = (look: Parameters<typeof lookName>[0]) => lookName(look, 0);
/** The town the battle is about. */
const townName = () => getScenario(TUTORIAL_SCENARIO).name.replace("The Battle for ", "");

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

const steps = (): TutorialStep[] => [
  {
    title: "Welcome to Mordaunted",
    text: `Win a short battle for ${townName()} and learn the game on the way. You lead the ${SIDES[0].name}: the round tokens at the bottom. A gold outline shows what each step is about.`,
    figure: "sides",
  },
  {
    title: "The goal",
    text: `Every banner is worth points. Hold {vp:${bree.target}} and you win at once. Both sides start with three banners {ours:2}: {vp:6} each. The score is at the top.`,
    spot: ["vp"],
    hexes: banners,
    figure: "banners",
  },
  {
    title: townName(),
    text: `These four are still nobody's: {vp:1} {vp:1} {vp:2} {vp:1}. Win four points here and the battle is yours. Only your ${kind("rifles")} {unit:riflesA} can raise a banner.`,
    more: `A banner stays up when your unit moves on, until enemy ${lookName("rifles", 1)} {foe:riflesA} raise theirs there. You can take ${SIDES[1].name} banners {theirs:2} the same way.`,
    hexes: unclaimed,
  },
  {
    title: "Your host",
    text: `Your ${kind("rifles")} and ${kind("pathfinder")}, in companies A and B. A unit has cards of its own, a dot on its token for each. They are its orders and also its lives: a hit takes one away.`,
    more: `The higher a unit's armour {armour:${armorOf("riflesA", 0)}}, the harder it is to hit. More troops wait in your reserve.`,
    hexes: myUnits,
    figure: "token",
  },
  {
    title: "Your hand",
    text: `Every round you draw 4 cards: one to bid, the others to give one order each. A unit's card orders that unit. ${inWorld({ middleEarth: `Your ${kind("major")} and`, roman: `${kind("major")} and your`, ww2: `Your ${kind("major")} and` })} ${kind("adjutant")}s have no token: they command the others.`,
    more: `The large number in the corner of a card is its initiative {init:7}: it only counts when you bid the card. The letter at its picture is the company: a card of ${n("riflesA")} orders only ${n("riflesA")}, never ${n("riflesB")}.`,
    spot: ["hand"],
  },
  {
    title: "Bid for the initiative",
    text: `Who goes first? Both sides secretly give up a card, and the higher number goes first. Tap the Dread {dread}, or swipe it up out of your hand: the card opens. Then press Bid. A Dread can give no orders, so you lose nothing.`,
    more: `A card you bid gives no order this round: it goes to your discard pile. Opened the wrong card? Swipe it down, or tap its cross, and it slides back into your hand.`,
    card: "static",
    expect: bid,
  },
  {
    title: `The ${SIDES[1].name} goes first`,
    text: `Both sides bid {init:1}. On a tie the side that holds the initiative {lead:1} goes first: the ${SIDES[1].name}. Read its orders at the top of the map.`,
    spot: ["prompt", "init"],
    when: (g) => (g.phase === "play" && g.active === 0) || g.round > 1 || g.phase === "over",
  },
  {
    title: "They came on",
    text: `Their ${foe("pathA")} ${inWorld({ middleEarth: "rode into", roman: "crept into", ww2: "slipped into" })} ${townName()}, two cards of ${lookName("heavy", 1)} came from their reserve and their ${foe("riflesA")} advanced. Now it is your turn: play your cards one by one, one order each.`,
    hexes: (g) => [...new Set([...enemyMoved(g), ...theirAttack(g)])],
    before: {
      lacks: "joinOnPlay",
      text: `Their ${foe("pathA")} ${inWorld({ middleEarth: "rode into", roman: "crept into", ww2: "slipped into" })} ${townName()}, ${lookName("heavy", 1)} joined at their camp and their ${foe("riflesA")} advanced. Now it is your turn: play your cards one by one, one order each.`,
      hexes: (g) => [...new Set([...enemyMoved(g), ...theirAttack(g)])],
    },
  },
  {
    title: "Paths",
    text: `${inWorld({ middleEarth: "Boot prints", roman: "Hoof prints", ww2: "Boot prints" })} {path} are your paths. ${kind("rifles")} and ${kind("heavy")} can only go where you have a path. ${kind("pathfinder")} go anywhere, and open a path on every hex they enter.`,
    hexes: (g) => g.paths[0],
    figure: "path",
  },
  {
    title: actName("pathA", "move", 0),
    text: `Tap ${n("pathA")}: the stamps on the open card are its actions. Choose ${order("pathA", "move")}, tap the village, then ${townName()}, and press Confirm. Each new path puts a Dread {dread} on your discard pile: a useless card that you draw later.`,
    more: `They go up to {hexes:2}, and you tap each hex they enter: only those become paths. A hex that is already your path costs no Dread.`,
    card: "pathA",
    acts: ["move"],
    to: town,
    via: () => [LANE],
    expect: (a, type) => played("move", "pathA")(a, type) && a.t === "play" && a.via === LANE,
  },
  {
    title: actName("riflesA", "move", 0),
    text: `Now your ${kind("rifles")} can follow. Tap ${n("riflesA")}, choose ${order("riflesA", "move")}, tap the village and press Confirm. They go one hex per order.`,
    more: `The card of your last order lies beside your hand. When your turn ends, the cards you played go to your discard pile.`,
    card: "riflesA",
    acts: ["move"],
    to: () => [LANE],
    expect: played("move", "riflesA"),
  },
  {
    title: actName("adjutantA", "push", 0),
    text: `Your ${kind("adjutant")} can make company A act twice. Tap ${n("adjutantA")} and choose ${order("adjutantA", "push")} ${n("riflesA")}: their card comes back to your hand, to play again.`,
    more: `A ${kind("adjutant")} takes back a card of its own company that you played this turn, but not the card you bid.`,
    card: "adjutantA",
    acts: ["push"],
    option: "push-riflesA",
    expect: played("push", "adjutantA"),
  },
  {
    title: `Into ${townName()}`,
    text: `Play ${n("riflesA")} again: ${order("riflesA", "move")} into ${townName()}. Its palisade gives cover {cover:1}, so they are harder to hit there. Units can share a hex, even with enemies.`,
    card: "riflesA",
    acts: ["move"],
    to: town,
    expect: played("move", "riflesA"),
  },
  {
    title: "Round 2",
    text: `A new round, and 4 new cards. This time bid high to go first: tap ${n("adjutantB")} {init:7} and press Bid. The price: it gives no orders this round.`,
    card: "adjutantB",
    expect: bid,
  },
  {
    title: actName("major", "reinforce", 0),
    text: `Your {init:7} beat their {init:1}: you go first, and the initiative {lead:0} is yours. Tap ${inWorld({ middleEarth: "your ", roman: "", ww2: "your " })}${n("major")}, choose ${order("major", "reinforce")} and press Confirm: {cards:3} from your reserve.`,
    more: `You get ${n("riflesA")} twice and ${n("heavyA")}. The more cards a unit has, the more often it acts and the more hits it can take.`,
    card: "major",
    acts: ["reinforce"],
    picks: ["riflesA", "riflesA", "heavyA"],
    expect: played("reinforce", "major"),
  },
  {
    title: "Your camp",
    text: `The new cards lie on your discard pile. When your deck runs out, that pile becomes your new deck. A unit that is not on the map yet, such as your ${kind("heavy")}, comes to your camp {camp} when you play its card.`,
    hexes: camp,
    figure: "camp",
    before: {
      lacks: "joinOnPlay",
      text: `The new cards lie on your discard pile. When your deck runs out, that pile becomes your new deck. A unit that was not on the map starts at your camp {camp}: here are your ${kind("heavy")}.`,
      hexes: camp,
    },
  },
  {
    title: "Hill cover bonus",
    text: `Cover makes a unit harder to hit. Both camps stand on a hill: cover {cover:${hill.cover}}. Against an attacker who is on a hill too, it is only {white:${hill.hill}}.`,
    hexes: hills,
    figure: "hill",
  },
  {
    title: "How an attack works",
    text: `Add up the target's armour, its cover and the distance: a die has to roll that number or higher. A {hit:0} always hits. This is ${n("riflesB")} against the ${foe("pathA")} in ${townName()}:`,
    more: `The dice have ten sides, 0 to 9. The more dice an order rolls, the better your chance.`,
    hexes: town,
    figure: "attack",
    aim: { unit: "riflesB", at: () => TOWN },
  },
  {
    title: actName("riflesB", "shoot", 0),
    text: `Tap ${n("riflesB")}, choose ${order("riflesB", "shoot")} {dice:1}, tap ${townName()} and press Confirm. The card shows your chance to hit.`,
    more: `You can attack at any distance: it only makes the target harder to hit.`,
    card: "riflesB",
    acts: ["shoot"],
    to: town,
    expect: played("shoot", "riflesB"),
  },
  {
    title: "Your dice",
    text: `A red die hits. One hit is enough: the target loses one card. More red dice in the same attack take no more cards.`,
    figure: "roll",
  },
  {
    title: "Casualties",
    text: `The ${foe("pathA")} lost their last card: no dots left. They still stand there, but the next hit takes them off the map.`,
    more: `A hit takes a card from the hand first, then the discard pile, then the deck, and it is gone for good. The cards you play lie there too, once your turn is over. A unit without cards needs a new one from the reserve to act again.`,
    hexes: town,
    figure: "casualty",
  },
  {
    title: actName("pathB", "conceal", 0),
    text: `Tap ${n("pathB")} and choose ${order("pathB", "conceal")}. It puts a Dread {dread} on the enemy's discard pile: later they draw it in place of a useful card.`,
    card: "pathB",
    acts: ["conceal"],
    expect: played("conceal", "pathB"),
  },
  {
    title: `The ${SIDES[1].name} answers`,
    text: `Your hand is empty, so the ${SIDES[1].name} gives its orders now. Read them at the top of the map.`,
    spot: ["prompt"],
    when: round(3),
  },
  {
    title: "Round 3",
    text: `Bid the Dread {dread} again. You hold the initiative {lead:0} now, so on a tie you go first.`,
    card: "static",
    expect: bid,
  },
  {
    title: "Not while they stand there",
    text: `No banner can go up here while an enemy unit stands on the hex, and the ${foe("pathA")} are still there. But ${townName()} has a second hex: empty, and worth {vp:2}.`,
    more: `Their ${foe("adjutantA")} gave the ${foe("pathA")} a new card, so they can act again. This is the Normandy control rule; for your own battles you can choose another.`,
    hexes: town,
  },
  {
    title: "Into the town",
    text: `Open the way. Tap ${n("pathA")}, choose ${order("pathA", "move")}, tap the empty town hex and press Confirm. One new path, so one Dread {dread}.`,
    card: "pathA",
    acts: ["move"],
    to: east,
    expect: played("move", "pathA"),
  },
  {
    title: "Follow them",
    text: `Tap ${n("riflesA")}, choose ${order("riflesA", "move")}, tap the same hex and press Confirm. You have their card twice: the second one is for the banner.`,
    card: "riflesA",
    acts: ["move"],
    to: east,
    expect: played("move", "riflesA"),
  },
  {
    title: "Raise your banner",
    text: `No enemy stands here. Tap ${n("riflesA")} and choose ${order("riflesA", "capture")}: the banner {ours:2} is yours, and you hold {vp:8}. The enemy cannot take it while a unit of yours stands here.`,
    card: "riflesA",
    acts: ["capture"],
    expect: played("capture", "riflesA"),
  },
  {
    title: `The ${SIDES[1].name} answers`,
    text: `The ${SIDES[1].name} strikes back. Read its orders at the top of the map.`,
    spot: ["prompt"],
    when: round(4),
  },
  {
    title: "Your losses",
    text: `Your ${n("pathA")} were hit. The card they played lay on your discard pile by then, and it was their last: no dots left. The next hit takes them off the map, unless you bring them a new card from your reserve.`,
    hexes: (g) => g.units.filter((u) => u.side === 0 && u.id === "pathA" && u.hex >= 0).map((u) => u.hex),
    before: {
      lacks: "turnDiscard",
      text: `Your ${n("pathA")} were hit with no card left to lose, so they left the map. The card they played this round was safe: play it later for an order and they return here, at your camp {camp}.`,
      hexes: camp,
    },
  },
  {
    title: "Dread",
    text: `Two Dread {dread} {dread}: the price of your paths. They fill your hand and give no orders. Bid one of them.`,
    card: "static",
    expect: bid,
  },
  {
    title: actName("pathA", "fix", 0),
    text: `Get rid of the other one: tap ${n("pathB")} and choose ${order("pathB", "fix")}. The Dread leaves the game for good, and you draw a card in its place.`,
    acts: ["fix"],
    expect: played("fix"),
  },
  {
    title: "Cover and falling back",
    text: `Two orders to know. ${kind("heavy")} have ${order("heavyA", "suppress")}: a hit takes no card, but the target has to spend a card to {act:recover} ${RECOVER.name} before it can act again. And {act:fallback} ${FALL_BACK.name} puts a card back in your reserve, so that your better cards come round more often.`,
    more: `Every card but Dread can ${FALL_BACK.name}. A unit whose last card falls back stays on the map without dots, until a hit takes it off.`,
  },
  {
    title: "The buttons",
    text: `The buttons at the bottom right of the map have no names. {sign:helm} is Forces: every unit's cards. {sign:history} is History: every order of the battle again. The book holds the rules; the menu has Settings and the way back to camp. At the top of the map lie the piles of both sides: tap your discard pile to see its cards. The cards that stick out under them are the reserves: tap them, or swipe.`,
    more: `History can show a timeline and the whole log: tap a place in them to see that moment on the map. The cross or a tap on your hand goes back to the battle. On a wide screen both are under Log, beside the map. After the battle a tap on the outcome in the bar at the top opens the end screen again. In your own battles Undo takes back an order, as long as no dice rolled and no card was drawn.`,
    spot: ["tools", "edge", "rulebook", "menu"],
  },
  {
    title: "You are ready",
    text: `You hold {vp:8}: {vp:2} more and you win. Now play on by yourself. Tap a card and then Details to read what it can do.`,
    more: `The Button guide in Settings says what every button on the screen is for, such as {sign:whole} for the whole map, which leaves the reserves beside the board out of sight: drag the map to them, or tap the cards at its edges. The cards the enemy plays lie by its piles at the top of the map until its turn ends: tap them to look at them. When neither side has infantry left on the map, the most victory points win. The end screen then shows what decided the battle, and Last order in History goes back to it.`,
    spot: ["vp"],
  },
];
/** The steps, in the words of the world on screen. */
const inWords = () =>
  steps().map((s) => ({ ...s, title: say(s.title), text: say(s.text), ...(s.more && { more: say(s.more) }), ...(s.before && { before: { ...s.before, text: say(s.before.text) } }) }));
export let TUTORIAL = inWords();
onWorld(() => (TUTORIAL = inWords()));

/** A step as this battle shows it. */
export const stepIn = (game: GameState, step: number): TutorialStep | undefined => {
  const s = TUTORIAL[step];
  if (!s?.before || game[s.before.lacks]) return s;
  return { ...s, text: s.before.text, hexes: s.before.hexes };
};

/** The step with this title, as it is written above: `say` may have put it in other words. */
const titled = (title: string) => steps().findIndex((s) => s.title === title);
/** The parts of the tutorial, each from the step with this title on: what the player goes back to. */
export const CHAPTERS: { name: string; from: number }[] = [
  { name: "The field", from: 0 },
  { name: "Round 1", from: titled("Bid for the initiative") },
  { name: "Round 2", from: titled("Round 2") },
  { name: "Round 3", from: titled("Round 3") },
  { name: "Round 4", from: titled("Dread") },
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
