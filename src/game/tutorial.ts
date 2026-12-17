// Mordaunted tutorial: a short scripted match against the computer. A coach
// box walks through the rules and the screen one step at a time, and a
// spotlight points at the part of the screen the step is about. A step either
// waits for "Next", for a specific action of the player, or for the game to
// reach a certain point (for example the enemy finishing its turn).

import { ActionId, CardType, SCENARIOS, SIDES, Side, TERRAIN, TUTORIAL_DECK, TUTORIAL_RESERVE, actName, cardDef, getScenario, lookName, startVp } from "./engine/data";
import { Action, Card, GameState, newGame, spawnHex } from "./engine/engine";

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

export interface TutorialStep {
  title: string;
  text: string;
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
  /** The step is done once the player makes a matching action. */
  expect?: (action: Action, type: CardType | null) => boolean;
  /** The step is done once the game reaches this point. */
  when?: (game: GameState) => boolean;
  /** A picture under the text: how a die hits ("dice"), or the dice of the player's own attack ("roll"). */
  figure?: "dice" | "roll";
}

export const TUTORIAL_SCENARIO = "crossroads";
const tutorialMap = getScenario(TUTORIAL_SCENARIO);
const goal = `${tutorialMap.target} victory points`;
/** A battlefield where both sides start with banners up, for the coach to name. */
const bannerMap = SCENARIOS.find((sc) => startVp(sc) > 0);
const hill = TERRAIN.ridge;

/** The tutorial match: fixed seed, stacked decks so the lesson plays out as written. */
export const newTutorialGame = (): GameState =>
  newGame(TUTORIAL_SCENARIO, 20261214, {
    initiative: 0,
    // The lesson bids the Marshal in round 1: it keeps the old deck, with the Marshal in it.
    deck: TUTORIAL_DECK,
    reserve: TUTORIAL_RESERVE,
    stacks: [
      // You: round 1, then round 2.
      ["captain", "pathA", "riflesA", "adjutantA", "static", "major", "riflesB", "pathB"],
      // The computer: low initiative in round 1, so you go first.
      ["static", "static", "riflesA", "pathA"],
    ],
  });

/** The type of a card the player owns, wherever it is now. */
export function cardTypeOf(game: GameState, side: Side, id: number): CardType | null {
  const p = game.players[side];
  const all: Card[] = [...p.hand, ...p.played, ...p.discard, ...p.deck];
  return all.find((c) => c.id === id)?.type ?? null;
}

// The player leads side 0: names below are that faction's names.
const n = (type: CardType) => cardDef(type, 0).name;
const act = (type: CardType, id: ActionId) => actName(type, id, 0);
const kind = (look: Parameters<typeof lookName>[0]) => lookName(look, 0);

const played = (act: ActionId | ActionId[], card?: CardType) => (a: Action, type: CardType | null) =>
  a.t === "play" && a.side === 0 && (Array.isArray(act) ? act : [act]).includes(a.act) && (!card || type === card);

/** Where the player's units stand. */
const myUnits = (g: GameState) => [...new Set(g.units.filter((u) => u.side === 0 && u.hex >= 0).map((u) => u.hex))];
const objectives = (g: GameState) => Object.keys(getScenario(g.scenarioId).objectives).map(Number);
const hills = (g: GameState) => getScenario(g.scenarioId).terrain.flatMap((t, hex) => (t === "ridge" ? [hex] : []));

export const TUTORIAL: TutorialStep[] = [
  {
    title: "Welcome to Mordaunted",
    text: `A short battle against the computer that teaches you the game as you play. You lead the ${SIDES[0].full}: the round tokens at the bottom. The ${SIDES[1].name} has the square tokens at the top.`,
  },
  {
    title: "Help at hand",
    spot: ["rulebook", "settings", "menu"],
    text: "The book opens the Rulebook. The cog opens Settings: the Beginner or Advanced view, music and sound, and a guide to every button. The ☰ menu ends this battle, or takes you back to the homepage. On a computer, hover over a button to see what it does.",
  },
  {
    title: "Your troops",
    hexes: myUnits,
    text: `You start with two companies, A and B, each with ${kind("rifles")} and ${kind("pathfinder")} on one hex. The letter on a token is its company. The number in its shield is its armour: the higher, the harder to hit. More troops wait in your reserve and join later. Each battlefield deals its own starting deck and reserve.`,
  },
  {
    title: "Objectives",
    hexes: objectives,
    text: `A hex with a pennant is an objective, worth the number on the pennant. Only ${kind("rifles")} can capture them. Control ${goal} and you win at once.${
      bannerMap
        ? ` Here every pennant starts unclaimed; on ${bannerMap.name} both sides start with their own banners, ${startVp(bannerMap)} points each, which the enemy can take.`
        : ""
    }`,
  },
  {
    title: "The score",
    spot: ["vp", "init", "round"],
    text: `The top bar shows the victory points of both sides, the round, and the goal: ${tutorialMap.target}. The button in the middle shows who holds the initiative: here you start with it. Some battlefields give it to one side at the start, on others chance decides. Tap the button to learn more.`,
  },
  {
    title: "Look around",
    spot: ["zoom"],
    text: "Tap a hex to see what is on it. Drag to move the map; pinch or use + and − to zoom.",
  },
  {
    title: "Your hand",
    spot: ["hand"],
    text: `These are your cards: each round both sides draw 4. The number in the corner is the card's initiative. A unit card gives orders to its token; the ${kind("major")}, the ${kind("captain")} and the ${kind("adjutant")}s command your whole host.`,
  },
  {
    title: "Bid for initiative",
    card: "captain",
    text: `Each round starts with a secret bid: both sides give up one card, and the higher initiative goes first. Tap the ${n("captain")} (8) and press Bid. A bid card is discarded without using its actions.`,
    expect: (a) => a.t === "bid" && a.side === 0,
  },
  {
    title: "You go first",
    spot: ["init"],
    text: "Your 8 beat the enemy's bid: the initiative button turns your colour and you give your orders first. Now play your other cards, one at a time. Each card does one action.",
  },
  {
    title: "Paths",
    hexes: (g) => g.paths[0],
    text: `The boot prints mark your paths. ${kind("pathfinder")} can go anywhere; your other troops only move along your paths.`,
  },
  {
    title: "Scout the way",
    card: "pathA",
    acts: ["move"],
    text: `Tap ${n("pathA")}, choose ${act("pathA", "move")}, tap a lit hex towards the centre and press Confirm. Every hex they enter becomes a path. Each new path costs 1 Dread: a useless card that goes onto your discard pile.`,
    expect: played("move", "pathA"),
  },
  {
    title: `${act("riflesA", "move")}`,
    card: "riflesA",
    acts: ["move"],
    text: `Now tap ${n("riflesA")} and choose ${act("riflesA", "move")}. ${kind("rifles")} move 1 hex, along your paths only. They are the only troops that capture objectives.`,
    expect: played("move", "riflesA"),
  },
  {
    title: `${act("adjutantA", "push")}`,
    card: "adjutantA",
    acts: ["push"],
    option: "push-riflesA",
    text: `A ${kind("adjutant")} takes a card of its company that you played this round back into your hand. Tap ${n("adjutantA")} and choose ${act("adjutantA", "push")} ${n("riflesA")}.`,
    expect: played("push", "adjutantA"),
  },
  {
    title: "Play it again",
    card: "riflesA",
    acts: ["move", "shoot"],
    text: `${n("riflesA")} is back in your hand. Play it again: ${act("riflesA", "move")} once more, or ${act("riflesA", "shoot")} at an enemy with 2 dice.`,
    // Whichever company A card was sent back, playing it again completes the step.
    expect: (a, type) => a.t === "play" && a.side === 0 && (type === "riflesA" || type === "pathA"),
  },
  {
    title: "The enemy's turn",
    spot: ["prompt"],
    text: `Your hand is empty, so the ${SIDES[1].name} gives its orders now. The bar above the map tells you what happens.`,
    when: (g) => g.round >= 2 || g.phase === "over",
  },
  {
    title: "A new round",
    card: "static",
    text: "Both sides drew 4 new cards. One of yours is a Dread: it has no actions, so it makes a cheap bid. Tap the Dread and press Bid.",
    expect: (a) => a.t === "bid" && a.side === 0,
  },
  {
    title: "Call in reinforcements",
    card: "major",
    acts: ["reinforce"],
    text: `When it is your turn, tap the ${n("major")} and choose ${act("major", "reinforce")}. Pick ${n("heavyA")} and the ${n("marksman")} with their + buttons and press Add.`,
    expect: played("reinforce", "major"),
  },
  {
    title: "Your camp",
    hexes: (g) => [spawnHex(g, 0)],
    text: "New troops join at your camp, the tent at your edge of the map. Every card you call in goes onto your discard pile: the more cards a unit has, the more often it acts and the more hits it survives.",
  },
  {
    title: "How attacks work",
    figure: "dice",
    text: `An attack rolls ten-sided dice, 0 to 9: ${kind("rifles")} roll 2. A die hits if it reaches the target's armour + cover + distance in hexes, or if it rolls a 0. For example:`,
  },
  {
    title: "Hill cover bonus",
    hexes: hills,
    text: `Hills have two shields. A unit on a hill gets cover +${hill.cover} (the front shield), but only +${hill.hill} (the white shield behind it) when its attacker stands on a hill too. Attack a hill from a hill, or keep your own troops up there.`,
  },
  {
    title: "Attack",
    card: "riflesB",
    acts: ["shoot", "suppress"],
    text: `Tap ${n("riflesB")} (or another unit), choose ${act("riflesB", "shoot")} and tap an enemy. Before you confirm, the panel shows the dice, the number needed and your chance to hit.`,
    // Any attack completes the step: the infantry of company B may have lost its only card to an enemy hit.
    expect: played(["shoot", "suppress"]),
  },
  {
    title: "Your dice",
    figure: "roll",
    text: `Red dice hit. One hit is enough: the target loses a card for good, and a unit without cards leaves the map. A side with no ${kind("rifles")} on the map at the end of a round is pinned and loses.`,
  },
  {
    title: "Forces, Analyse and Log",
    spot: ["forces", "tools"],
    text: "Forces lists every unit's cards: on the map, in reserve and lost. Analyse steps back through the battle, and Log lists everything that happened.",
  },
  {
    title: "You are ready",
    spot: ["rulebook"],
    text: `Play on and win: control ${goal}, or leave the enemy without ${kind("rifles")}. Select a card and tap i to read all its actions. The Rulebook has every card and action at a glance, the chance to hit for every attack, and each battlefield's goal, starting banners, initiative and starting deck.`,
  },
];
