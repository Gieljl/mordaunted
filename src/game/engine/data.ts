// Mordaunted: static game data: card definitions, the two factions' themes,
// terrain, scenarios and hex-grid maths. Everything here is plain data so the
// same module can be shared by the browser and (later) an online game server.

import { EXTRA_BATTLEFIELDS } from "./battlefields";

export type Side = 0 | 1;
export const other = (s: Side): Side => (s === 0 ? 1 : 0);

/** A faction: its name (one word, in the singular: texts say "the Shadow wins") and its colours. */
export interface Faction {
  name: string;
  full: string;
  color: string;
  dark: string;
  light: string;
  /** Its colour for text on the vellum page. */
  ink: string;
}
/**
 * The two factions. Both play by exactly the same rules; only names and looks
 * differ. Side 0 (bottom of the map, the player against the computer) is the
 * Alliance of Elves and Men, side 1 the armies of the Shadow.
 */
export const SIDES: readonly [Faction, Faction] = [
  { name: "Alliance", full: "Alliance of Elves and Men", color: "#3d6fb6", dark: "#1d3a66", light: "#a9cbff", ink: "#2a5390" },
  { name: "Shadow", full: "Armies of the Shadow", color: "#b0382c", dark: "#5c1711", light: "#ffb2a3", ink: "#962b1f" },
];

export type Squad = "A" | "B" | "C";
export const SQUADS: Squad[] = ["A", "B", "C"];
/** Company colours: the disc behind the company letter on each token. */
export const SQUAD_COLORS: Record<Squad, string> = { A: "#d9a93a", B: "#aab1b8", C: "#74a94f" };
export const SQUAD_COLOR_NAMES: Record<Squad, string> = { A: "gold", B: "silver", C: "green" };
/** The two heavy giants of a side are the same but for a letter of their own, as a company has one. */
export type Twin = "X" | "Y";
/** The colour behind each letter on a card or a token. */
export const LETTER_COLORS: Record<Squad | Twin, string> = { ...SQUAD_COLORS, X: "#6fb3b8", Y: "#d99a6c" };
export type UnitKind = "rifles" | "pathfinder" | "heavy" | "marksman" | "mortar" | "giantLight" | "giantHeavy";

export type UnitId =
  | "riflesA"
  | "riflesB"
  | "riflesC"
  | "pathA"
  | "pathB"
  | "pathC"
  | "heavyA"
  | "heavyB"
  | "heavyC"
  | "marksman"
  | "mortar"
  | "giantLight"
  | "giantHeavy1"
  | "giantHeavy2";
export const UNIT_IDS: UnitId[] = [
  "riflesA",
  "riflesB",
  "riflesC",
  "pathA",
  "pathB",
  "pathC",
  "heavyA",
  "heavyB",
  "heavyC",
  "marksman",
  "mortar",
  "giantLight",
  "giantHeavy1",
  "giantHeavy2",
];
/** The giants of the Reinforcements: a light one and two heavy ones on each side. */
export const GIANT_IDS: UnitId[] = ["giantLight", "giantHeavy1", "giantHeavy2"];

export type CardType = UnitId | "major" | "captain" | "adjutantA" | "adjutantB" | "adjutantC" | "giantCommander" | "static";
export const CARD_TYPES: CardType[] = [
  "major",
  "captain",
  "adjutantA",
  "adjutantB",
  "adjutantC",
  "giantCommander",
  ...UNIT_IDS,
  "static",
];

export type ActionId =
  | "move"
  | "shoot"
  | "capture"
  | "suppress"
  | "fix"
  | "conceal"
  | "rally"
  | "reinforce"
  | "guide"
  | "push"
  | "recover"
  | "hold"
  | "fallback"
  | "aim"
  | "blast"
  | "advance"
  | "fell"
  | "camp";

export interface ActionSpec {
  id: ActionId;
  name: string;
  /** Move distance, cards drawn or cards picked. */
  n?: number;
  dice?: number;
  text: string;
}

export interface CardDef {
  type: CardType;
  name: string;
  /** Short label used on compact cards. */
  short: string;
  initiative: number;
  role: "command" | "unit" | "dead";
  /** Unit cards: the kind of unit. */
  kind?: UnitKind;
  /** Unit and Adjutant cards: the squad they belong to. */
  squad?: Squad;
  /** Which of the two heavy giants it is. */
  twin?: Twin;
  blurb: string;
  actions: ActionSpec[];
}

/** The fewest hexes from a siege engine to the hex it aims at (its own hex not counted). */
export const AIM_RANGE = 3;

/**
 * Neutral role names. The cards each side actually sees come from its theme
 * (see `cardDef`); these base definitions hold the rules both sides share.
 */
export const KIND_NAME: Record<UnitKind, string> = {
  rifles: "Infantry",
  pathfinder: "Scouts",
  heavy: "Archers",
  marksman: "Hero",
  mortar: "Siege engine",
  giantLight: "Light giant",
  giantHeavy: "Heavy giant",
};

const squadUnit = (kind: Exclude<UnitKind, "marksman" | "mortar" | "giantLight" | "giantHeavy">, squad: Squad): CardDef => {
  const base = { name: `${KIND_NAME[kind]} ${squad}`, squad, kind, role: "unit" as const };
  switch (kind) {
    case "rifles":
      return {
        ...base,
        type: `rifles${squad}`,
        short: `R${squad}`,
        initiative: 5,
        blurb: `Infantry of company ${squad}. The only unit that can capture objectives.`,
        actions: [
          { id: "move", name: "Advance", n: 1, text: "Move 1 hex along your paths." },
          { id: "shoot", name: "Attack", dice: 1, text: "Attack any enemy unit with 1 d10." },
          { id: "capture", name: "Capture", text: "Raise your banner on the objective this company stands on, if no enemy unit keeps you off it (see Control in the rulebook)." },
        ],
      };
    case "pathfinder":
      return {
        ...base,
        type: `path${squad}`,
        short: `P${squad}`,
        initiative: 6,
        blurb: `Scouts of company ${squad}. They open paths for the other units and fill the enemy deck with Dread.`,
        actions: [
          { id: "move", name: "Dash", n: 2, text: "Move up to 2 hexes, anywhere. You choose each hex they enter, the one on the way first; both may lie next to where they start. Every hex they enter becomes a path for your other units. Each new path marker costs 1 Dread from your supply onto your discard pile." },
          { id: "shoot", name: "Attack", dice: 1, text: "Attack any enemy unit with 1 d10." },
          { id: "fix", name: "Fix", n: 1, text: "Remove 1 Dread in your hand from the game and draw 1 card." },
          { id: "conceal", name: "Conceal", n: 1, text: "Put 1 Dread from the enemy's supply on the enemy's discard pile." },
        ],
      };
    case "heavy":
      return {
        ...base,
        type: `heavy${squad}`,
        short: `H${squad}`,
        initiative: 3,
        blurb: `Archers of company ${squad}. They drive enemies into cover.`,
        actions: [
          { id: "move", name: "Reposition", n: 1, text: "Move 1 hex along your paths." },
          { id: "shoot", name: "Barrage", dice: 2, text: "Attack any enemy unit with 2 d10." },
          { id: "suppress", name: "Suppress", dice: 4, text: "Roll 4 d10 at an enemy unit. A hit removes no card but drives it into cover: it must Regroup before it can act again." },
        ],
      };
  }
};

const adjutant = (squad: Squad): CardDef => ({
  type: `adjutant${squad}`,
  name: `Lieutenant ${squad}`,
  short: `L${squad}`,
  initiative: 7,
  role: "command",
  squad,
  blurb: `Command card of company ${squad}. No token on the map.`,
  actions: [
    { id: "reinforce", name: "Reinforce", n: 2, text: `Add up to 2 company ${squad} cards from your reserve to your discard pile.` },
    { id: "push", name: "Push", n: 1, text: `Take 1 company ${squad} card you played this turn back into your hand, to play it again.` },
  ],
});

/**
 * A giant. The sides' giants differ, as the tanks of Undaunted: Reinforcements
 * do: the Ents follow the American Stuart and Shermans, the trolls the German
 * Panther and Panzer IVs. CARDS holds the Ents' numbers, SHADOW_CARDS what
 * differs for the trolls, GIANT_ARMOR the armour of both.
 */
const giant = (type: UnitId, kind: "giantLight" | "giantHeavy", short: string, initiative: number, steps: number, fell: number, twin?: Twin): CardDef => ({
  type,
  ...(twin && { twin }),
  name: KIND_NAME[kind],
  short,
  initiative,
  role: "unit",
  kind,
  blurb: "A giant. Not part of a company. Only another giant's Fell can hurt it, and nothing drives it into cover.",
  actions: [
    { id: "move", name: "Move", n: steps, text: `Move ${steps === 1 ? "1 hex" : `up to ${steps} hexes`} along your paths. Giants cannot enter a walled town.` },
    { id: "shoot", name: "Attack", dice: 1, text: "Attack any enemy unit but a giant with 1 d10." },
    { id: "suppress", name: "Suppress", dice: 3, text: "Roll 3 d10 at an enemy unit, but not at a giant. A hit removes no card but drives it into cover: it must Regroup before it can act again." },
    { id: "fell", name: "Fell", dice: fell, text: `Attack an enemy giant with ${fell} d10. Only giants can be felled.` },
  ],
});

export const CARDS: Record<CardType, CardDef> = {
  major: {
    type: "major",
    name: "Ruler",
    short: "RU",
    initiative: 9,
    role: "command",
    blurb: "Senior command card. Only one in the deck. No token on the map.",
    actions: [
      { id: "reinforce", name: "Reinforce", n: 3, text: "Add up to 3 cards of your choice from your reserve to your discard pile." },
      { id: "rally", name: "Rally", n: 2, text: "Draw 2 cards now and play them this turn." },
    ],
  },
  captain: {
    type: "captain",
    name: "Captain",
    short: "CP",
    initiative: 8,
    role: "command",
    blurb: "Command card. Only one in the deck. No token on the map.",
    actions: [
      { id: "reinforce", name: "Reinforce", n: 1, text: "Add 1 card of your choice from your reserve to your discard pile." },
      { id: "guide", name: "Guide", n: 1, text: "Move any one of your units (not taking cover) 1 hex, onto a hex on your paths or under your banner. Scouts and the hero too; a scout moved this way marks no new paths." },
    ],
  },
  adjutantA: adjutant("A"),
  adjutantB: adjutant("B"),
  adjutantC: adjutant("C"),
  riflesA: squadUnit("rifles", "A"),
  riflesB: squadUnit("rifles", "B"),
  riflesC: squadUnit("rifles", "C"),
  pathA: squadUnit("pathfinder", "A"),
  pathB: squadUnit("pathfinder", "B"),
  pathC: squadUnit("pathfinder", "C"),
  heavyA: squadUnit("heavy", "A"),
  heavyB: squadUnit("heavy", "B"),
  heavyC: squadUnit("heavy", "C"),
  marksman: {
    type: "marksman",
    name: "Hero",
    short: "HE",
    initiative: 4,
    role: "unit",
    kind: "marksman",
    blurb: "A lone hero. Not part of a company. Moves without needing a path.",
    actions: [
      { id: "move", name: "Reposition+", n: 1, text: "Move 1 hex, also where you have no path yet." },
      { id: "shoot", name: "Attack", dice: 3, text: "Attack any enemy unit with 3 d10." },
    ],
  },
  mortar: {
    type: "mortar",
    name: "Siege engine",
    short: "SE",
    initiative: 2,
    role: "unit",
    kind: "mortar",
    blurb: "A siege engine and its crew. Not part of a company. It does not attack a unit but a hex: first it aims, then it hurls at every unit there.",
    actions: [
      { id: "move", name: "Move", n: 1, text: "Move 1 hex along your paths. Your target marker leaves the map." },
      {
        id: "aim",
        name: "Target",
        text: `Put your target marker on a hex ${AIM_RANGE} or more hexes away (its own hex not counted). If it is on the map already, move it to another hex.`,
      },
      {
        id: "blast",
        name: "Blast",
        dice: 1,
        text: "Attack every unit on the hex with your target marker, your own included: the enemy's first, then yours, 1 d10 at each. Distance adds nothing to their defence. Only with your target marker on the map.",
      },
    ],
  },
  giantCommander: {
    type: "giantCommander",
    name: "Giant commander",
    short: "GC",
    initiative: 5,
    role: "command",
    blurb: "Command card of the giants. Only one in the deck. No token on the map.",
    actions: [
      { id: "reinforce", name: "Reinforce", n: 2, text: "Add up to 2 giant cards from your reserve to your discard pile." },
      { id: "advance", name: "Advance", n: 1, text: "Move any number of your giants on one hex together to a hex next to it where you have a unit, on your paths or not." },
    ],
  },
  giantLight: giant("giantLight", "giantLight", "GL", 4, 2, 1),
  giantHeavy1: giant("giantHeavy1", "giantHeavy", "G1", 2, 1, 2, "X"),
  giantHeavy2: giant("giantHeavy2", "giantHeavy", "G2", 2, 1, 2, "Y"),
  static: {
    type: "static",
    name: "Dread",
    short: "~",
    initiative: 1,
    role: "dead",
    blurb: "Fear and doubt. No unit and no actions. It clogs your deck: your own scouts' new paths bring it, and enemy scouts sow it. It can only be bid (initiative 1) or discarded; your own scouts can remove it from the game.",
    actions: [],
  },
};

/** Cards on which the Shadow has rules of its own: the Olog is no light giant like the Young Ent, but the heaviest of all. */
const SHADOW_CARDS: Partial<Record<CardType, CardDef>> = {
  giantLight: { ...giant("giantLight", "giantLight", "GO", 1, 1, 3), name: "Greatest giant" },
};

export const kindOf = (id: UnitId): UnitKind => CARDS[id].kind!;
/** The letter on a card and its token: its company's, or which of the two heavy giants it is. */
export const letterOf = (type: CardType): Squad | Twin | undefined => CARDS[type].squad ?? CARDS[type].twin;
/** Card types belonging to a squad (its three units). */
export const squadTypes = (squad: Squad): UnitId[] => UNIT_IDS.filter((id) => CARDS[id].squad === squad);

/** Giants: only Fell hurts them, they never take cover, and they stay out of walled towns. */
export const isGiant = (id: CardType): boolean => CARDS[id].kind === "giantLight" || CARDS[id].kind === "giantHeavy";

/**
 * Whose camp a unit returns to on a battlefield with a camp per company: its
 * company's, the hero's, the siege engine's or the giants'. The siege engine
 * camps with the hero, and the giants on the spawn hex, unless the battlefield
 * gives them a camp of their own.
 */
export type CampKey = Squad | "hero" | "siege" | "giants";
export const CAMP_KEYS: CampKey[] = ["A", "B", "C", "hero", "siege", "giants"];
export const campKey = (id: UnitId): CampKey => CARDS[id].squad ?? (isGiant(id) ? "giants" : kindOf(id) === "mortar" ? "siege" : "hero");
/** Units that may move where their side has no path yet. */
export const movesFreely = (id: UnitId) => kindOf(id) === "pathfinder" || kindOf(id) === "marksman";

// ---------------------------------------------------------------- themes
// Each faction names its own cards and actions. Only names and blurbs change:
// numbers, rules and action ids come from the base definitions above.
//
// There are three worlds to play in (Settings, Look; src/game/world.ts). The one
// here, Middle-earth, is also the one the engine writes the log in: on every
// device, on the server and in every saved battle, whatever world a player
// looks at it in. Another world's words are translated on the screen only.

export type Look = "major" | "captain" | "adjutant" | "giantCommander" | "static" | UnitKind;
export interface Flavour {
  name: string;
  /** The name of one person ("Civilis"), who gets no "the". */
  person?: true;
  blurb: (squad?: Squad) => string;
  acts: Partial<Record<ActionId, string>>;
}

/** What a world calls everything that is not the same in every world. */
export interface Words {
  sides: readonly [Faction, Faction];
  cards: Record<Side, Record<Look, Flavour>>;
  /** The giants: what a side calls one of its own and all of them, and what both sides' are called together. */
  giants: { one: [string, string]; many: [string, string]; all: string };
  /** A text of the rules, which speak of giants, in this world's words. */
  say: (text: string) => string;
}

const THEMES: Words["cards"] = {
  0: {
    rifles: {
      name: "Spearmen",
      blurb: (q) => `Men of company ${q}: a wall of spears and shields. The only unit that can capture objectives.`,
      acts: { move: "March", shoot: "Strike", capture: "Raise Banner" },
    },
    pathfinder: {
      name: "Rangers",
      blurb: (q) => `Rangers of company ${q}, at home in the wild. They open paths for the other units and spread Dread among the enemy.`,
      acts: { move: "Range Ahead", shoot: "Ambush", fix: "Kindle Hope", conceal: "Harry" },
    },
    heavy: {
      name: "Elf Archers",
      blurb: (q) => `Elven bowmen of company ${q}. Their arrow storms drive enemies into cover.`,
      acts: { move: "Shift", shoot: "Volley", suppress: "Arrow Storm" },
    },
    marksman: {
      name: "Wizard",
      blurb: () => "A grey-cloaked wizard. Not part of a company. Walks where he will, without needing a path.",
      acts: { move: "Wander", shoot: "Lightning" },
    },
    mortar: {
      name: "Trebuchet",
      blurb: () => "A trebuchet of Gondor and its crew. Not part of a company. It does not attack a unit but a hex: first it takes aim, then it hurls stones at every unit there.",
      acts: { move: "Reposition", aim: "Take Aim", blast: "Hurl Stones" },
    },
    giantLight: {
      name: "Young Ent",
      blurb: () => "A hasty young Ent, quicker than its elders. Not part of a company. Only a troll's Splinter can hurt it, and nothing drives it into cover.",
      acts: { move: "Stride", shoot: "Strike", suppress: "Hurl Rocks", fell: "Break" },
    },
    giantHeavy: {
      name: "Oak Ent",
      blurb: () => "One of two old Ents, X and Y, slow to rouse and hard to stop. Not part of a company. Only a troll's Splinter can hurt it, and nothing drives it into cover.",
      acts: { move: "Stride", shoot: "Strike", suppress: "Hurl Rocks", fell: "Break" },
    },
    giantCommander: {
      name: "Ent Elder",
      blurb: () => "The eldest of the Ents, who calls the others to war. Only one in the deck. No token on the map.",
      acts: { reinforce: "Entmoot", advance: "Rouse" },
    },
    major: {
      name: "King",
      blurb: () => "The King of Men. Only one in the deck. No token on the map.",
      acts: { reinforce: "Call the Banners", rally: "Sound the Horns" },
    },
    captain: {
      name: "Marshal",
      blurb: () => "Marshal of the host. Only one in the deck. No token on the map.",
      acts: { reinforce: "Muster", guide: "Lead" },
    },
    adjutant: {
      name: "Herald",
      blurb: (q) => `Herald of company ${q}. No token on the map.`,
      acts: { reinforce: "Summon", push: "Inspire" },
    },
    static: {
      name: "Dread",
      blurb: () =>
        "Fear and doubt. No unit and no actions. It clogs your deck: your Rangers' new paths bring it, and enemy Warg Riders who Spread Fear. You can only bid it (initiative 1) or discard it; your Rangers' Kindle Hope removes it from the game.",
      acts: {},
    },
  },
  1: {
    rifles: {
      name: "Orc Warband",
      blurb: (q) => `Orcs of company ${q}: many, cruel and hungry. The only unit that can capture objectives.`,
      acts: { move: "March", shoot: "Hack", capture: "Raise Banner" },
    },
    pathfinder: {
      name: "Warg Riders",
      blurb: (q) => `Wolf riders of company ${q}. They open paths for the other units and spread Dread among the enemy.`,
      acts: { move: "Prowl", shoot: "Bite", fix: "Shake Off", conceal: "Spread Fear" },
    },
    heavy: {
      name: "Great Orcs",
      blurb: (q) => `Great orcs of company ${q}, bred for war and armed with crossbows. Their hail of bolts drives enemies into cover.`,
      acts: { move: "Shift", shoot: "Crossbows", suppress: "Hail of Bolts" },
    },
    marksman: {
      name: "Wraith",
      blurb: () => "A shadow in a black cloak. Not part of a company. Glides where it will, without needing a path.",
      acts: { move: "Glide", shoot: "Shriek" },
    },
    mortar: {
      name: "Catapult",
      blurb: () => "A catapult of Mordor and its orc crew. Not part of a company. It does not attack a unit but a hex: first it takes aim, then it hurls fire at every unit there.",
      acts: { move: "Reposition", aim: "Take Aim", blast: "Hurl Fire" },
    },
    giantLight: {
      name: "Olog",
      blurb: () => "One of the Olog-hai, the great trolls the Dark Lord bred for war: slow, cunning, and harder than any other giant. Not part of a company. Only an Ent's Break can hurt it, and nothing drives it into cover.",
      acts: { move: "Lumber", shoot: "Club", suppress: "Hurl Rocks", fell: "Splinter" },
    },
    giantHeavy: {
      name: "Stone Troll",
      blurb: () => "One of two great trolls, X and Y, with a hide like rock. Not part of a company. Only an Ent's Break can hurt it, and nothing drives it into cover.",
      acts: { move: "Lumber", shoot: "Club", suppress: "Hurl Rocks", fell: "Splinter" },
    },
    giantCommander: {
      name: "Troll Master",
      blurb: () => "The keeper of the trolls, with chain and goad. Only one in the deck. No token on the map.",
      acts: { reinforce: "Unchain", advance: "Goad" },
    },
    major: {
      name: "Dark Lord",
      blurb: () => "The Dark Lord himself. Only one in the deck. No token on the map.",
      acts: { reinforce: "Summon the Hordes", rally: "War Drums" },
    },
    captain: {
      name: "Warlord",
      blurb: () => "The Warlord of the armies. Only one in the deck. No token on the map.",
      acts: { reinforce: "Muster", guide: "Drive" },
    },
    adjutant: {
      name: "Taskmaster",
      blurb: (q) => `Taskmaster of company ${q}. No token on the map.`,
      acts: { reinforce: "Summon", push: "Whip" },
    },
    static: {
      name: "Dread",
      blurb: () =>
        "Fear and doubt. No unit and no actions. It clogs your deck: your Warg Riders' new paths bring it, and enemy Rangers who Harry you. You can only bid it (initiative 1) or discard it; your Warg Riders' Shake Off removes it from the game.",
      acts: {},
    },
  },
};

const lookOf = (def: CardDef): Look => def.kind ?? (def.type.startsWith("adjutant") ? "adjutant" : (def.type as Look));

/** The cards and the texts of the rules in the words of one world. */
export function namesFrom({ sides, cards, giants, say }: Words) {
  const themed = (side: Side, def: CardDef): CardDef => {
    const t = cards[side][lookOf(def)];
    return {
      ...def,
      name: [t.name, letterOf(def.type)].filter(Boolean).join(" "),
      blurb: t.blurb(def.squad),
      actions: def.actions.map((a) => ({ ...a, name: t.acts[a.id] ?? a.name, text: say(a.text) })),
    };
  };
  const defs = ([0, 1] as Side[]).map(
    (side) => Object.fromEntries(CARD_TYPES.map((type) => [type, themed(side, (side === 1 && SHADOW_CARDS[type]) || CARDS[type])])) as Record<CardType, CardDef>,
  );
  /** A card as one side has it: that faction's names, and its own numbers where the sides differ (the giants). */
  const cardDef = (type: CardType, side: Side): CardDef => defs[side][type];
  /** The faction name of a unit kind or command card, without company letter ("Spearmen", "King"). */
  const lookName = (look: Look, side: Side) => cards[side][look].name;
  /** The same in a sentence: "the King", but "Civilis". */
  const theLook = (look: Look, side: Side) => (cards[side][look].person ? "" : "the ") + lookName(look, side);
  /** A faction's name for one action of a card type, e.g. the Rangers' "Kindle Hope". */
  const actName = (type: CardType, act: ActionId, side: Side) => cardDef(type, side).actions.find((a) => a.id === act)?.name ?? act;
  /** What can hurt the giants of this side, in a sentence: "Only an Ent's Break can hurt trolls." */
  const giantRule = (side: Side) => `Only ${giants.one[other(side)]}'s ${actName("giantLight", "fell", other(side))} can hurt ${giants.many[side]}.`;
  return { SIDES: sides, giants, say, cardDef, lookName, theLook, actName, giantRule };
}
export type Names = ReturnType<typeof namesFrom>;

export const MIDDLE_EARTH: Names = namesFrom({
  sides: SIDES,
  cards: THEMES,
  giants: { one: ["an Ent", "a troll"], many: ["Ents", "trolls"], all: "Ents and trolls" },
  say: (text) => text,
});
export const { cardDef, lookName, actName, giantRule } = MIDDLE_EARTH;

export const HOLD: ActionSpec = { id: "hold", name: "Discard", text: "Discard this card without effect." };
/** Fall Back: thin the deck by sending a card back to the reserve, until it is reinforced again. */
export const FALL_BACK: ActionSpec = {
  id: "fallback",
  name: "Fall Back",
  text: "Return this card to your reserve. It leaves your deck until you reinforce it again.",
};
export const RECOVER: ActionSpec = {
  id: "recover",
  name: "Regroup",
  text: "This unit is taking cover. Spend the card to get it moving again.",
};

/** Move the camp: only where the battlefield lets it (Scenario.movingCamp), with the two senior command cards. */
export const MOVE_CAMP: ActionSpec = {
  id: "camp",
  name: "Move Camp",
  text: "Move your camp to another objective you control. Your units return there from now on.",
};
export const canMoveCamp = (sc: Scenario, type: CardType) => !!sc.movingCamp && (type === "major" || type === "captain");

/** Card counts per type: a starting deck, or a reserve. */
export type CardCounts = Partial<Record<CardType, number>>;

/**
 * The standard starting deck per side: the Lord, Lieutenants A and B, 1
 * infantry and 1 scouts card for companies A and B, and 2 Dread. The Marshal
 * and Lieutenant C wait in the reserve. Company C, the archers and the hero
 * start with no cards: they begin off the board, and join once Reinforce has
 * brought in a card of theirs and that card is played.
 * A battlefield can deal its own deck instead (Scenario.deck).
 */
export const START_DECK: CardCounts = {
  major: 1,
  adjutantA: 1,
  adjutantB: 1,
  riflesA: 1,
  riflesB: 1,
  pathA: 1,
  pathB: 1,
  static: 2,
};

/**
 * The standard reinforcements per side, plus the Dread supply: 10 Dread in
 * all, 2 of them already in the starting deck. The Marshal and Lieutenant C
 * are called in by Reinforce like any other card.
 */
export const START_RESERVE: CardCounts = {
  captain: 1,
  adjutantC: 1,
  riflesA: 4,
  riflesB: 4,
  riflesC: 5,
  pathA: 2,
  pathB: 2,
  pathC: 3,
  heavyA: 3,
  heavyB: 3,
  heavyC: 3,
  marksman: 3,
  mortar: 3,
  static: 8,
};

export const HAND_SIZE = 4;
/** Attacks roll ten-sided dice numbered 0 to 9. A 0 always hits. */
export const DIE = 10;
/** Base defence of each unit kind. */
export const ARMOR_BY_KIND: Record<Exclude<UnitKind, "giantLight" | "giantHeavy">, number> = { rifles: 4, pathfinder: 5, heavy: 4, marksman: 6, mortar: 4 };
/** Armour of each side's giants, from the counters: Stuart 3 and Sherman 5, Panther 6 and Panzer IV 4. It counts only against Fell: nothing else can attack a giant. */
const GIANT_ARMOR: Record<Side, Record<"giantLight" | "giantHeavy", number>> = {
  0: { giantLight: 3, giantHeavy: 5 },
  1: { giantLight: 6, giantHeavy: 4 },
};
/** A unit's armour: the same for both sides, but for the giants. */
export const armorOf = (id: UnitId, side: Side): number => {
  const kind = kindOf(id);
  return kind === "giantLight" || kind === "giantHeavy" ? GIANT_ARMOR[side][kind] : ARMOR_BY_KIND[kind];
};

// ---------------------------------------------------------------- terrain

export type Terrain =
  | "plains"
  | "woods"
  | "ridge"
  | "ruins"
  | "water"
  | "bridge"
  | "forest"
  | "village"
  | "orchard"
  | "farm"
  | "grain"
  | "hedges"
  | "town"
  | "hall"
  | "summit"
  | "fort";

export interface TerrainDef {
  name: string;
  /** Cover bonus: added to the defence of a unit on this hex. */
  cover: number;
  /**
   * Hills: the cover bonus when the attacker stands on a hill too (this one or
   * another). Against any other attacker the hex gives `cover`.
   */
  hill?: number;
  passable: boolean;
  /** Giants cannot enter (see canEnter). */
  noGiants?: boolean;
  note: string;
}

export const TERRAIN: Record<Terrain, TerrainDef> = {
  plains: { name: "Fields", cover: 0, passable: true, note: "No cover." },
  woods: { name: "Woods", cover: 1, passable: true, note: "Cover +1." },
  ridge: { name: "Hills", cover: 3, hill: 1, passable: true, note: "Cover +3, but only +1 against an attacker on a hill." },
  ruins: { name: "Ruins", cover: 2, passable: true, note: "Old stone walls. Cover +2." },
  water: { name: "Stream", cover: 0, passable: true, note: "A shallow stream through the fields. No cover." },
  bridge: { name: "Old bridge", cover: 0, passable: true, note: "An old stone bridge over the stream. No cover." },
  forest: { name: "Dense forest", cover: 3, passable: true, note: "Old trees, close together. Cover +3." },
  village: { name: "Village", cover: 1, passable: true, note: "Houses and gardens. Cover +1." },
  orchard: { name: "Orchard", cover: 1, passable: true, note: "A few fruit trees in the grass. Cover +1." },
  farm: { name: "Farm", cover: 1, passable: true, note: "A farmstead and its ploughed land. Cover +1." },
  grain: { name: "Grain fields", cover: 1, passable: true, note: "Tall grain around a barn. Cover +1." },
  hedges: { name: "Hedged fields", cover: 2, passable: true, note: "Ploughed fields and meadows between thick hedgerows and ditches. Cover +2." },
  town: { name: "Walled town", cover: 1, passable: true, noGiants: true, note: "Inside the town's wooden palisade. Cover +1. No giants." },
  hall: { name: "Great hall", cover: 1, passable: true, note: "The long hall of a lord, with its wings and gardens. Cover +1." },
  summit: { name: "Hilltop ruins", cover: 3, hill: 1, passable: true, note: "The broken ring of an old watchtower. A hill: cover +3, but only +1 against an attacker on a hill." },
  fort: { name: "Hill fort", cover: 3, hill: 1, passable: true, note: "Broken towers inside the old walls of a hilltop. A hill: cover +3, but only +1 against an attacker on a hill." },
};

/** Are giants kept off this hex: by its terrain (a walled town), or because the battlefield closes it to them? */
export const noGiantsOn = (sc: Scenario, hex: number) => !!TERRAIN[sc.terrain[hex]!].noGiants || sc.noGiants.includes(hex);

/** May this unit enter the hex at all? */
export const canEnter = (sc: Scenario, id: UnitId, hex: number) => {
  const t = sc.terrain[hex];
  return !!t && TERRAIN[t].passable && !(isGiant(id) && noGiantsOn(sc, hex));
};

/** Hill tiles: their cover drops when the attacker stands on a hill too. */
export const isHill = (t: Terrain | null | undefined) => !!t && TERRAIN[t].hill !== undefined;

const TERRAIN_CHARS: Record<string, Terrain> = {
  ".": "plains",
  w: "woods",
  r: "ridge",
  u: "ruins",
  "~": "water",
  b: "bridge",
  f: "forest",
  v: "village",
  o: "orchard",
  m: "farm",
  g: "grain",
  h: "hedges",
  t: "town",
  H: "hall",
  s: "summit",
  k: "fort",
};

/**
 * Which Undaunted rule decides when infantry may capture an objective with enemy units on it.
 * "normandy": the original rule of Undaunted: Normandy: never while an enemy unit stands on it. A hit on a unit
 * with no card left takes it off the board.
 * "northafrica": the rule of North Africa and Reinforcements: only not while the enemy controls it and has a unit
 * there. A hit on a unit with no card left takes it off the board, as in Normandy.
 * "stalingrad": the rule of Stalingrad (2200: Callisto decides control the same way): as North Africa, but a hit on
 * a unit with no card left routs it instead. A routed unit stays where it stands, inactive: it does not hold a tile,
 * and the attacker may drive it back. Reinforce, or playing a card it still has, rallies it (see `Unit.routed`).
 */
export type ControlRule = "normandy" | "northafrica" | "stalingrad";

export const DEFAULT_CONTROL: ControlRule = "normandy";

export const CONTROL_RULES: Record<ControlRule, { name: string; games: string; text: string; short: string }> = {
  normandy: {
    name: "Normandy",
    games: "Undaunted: Normandy",
    text: "Your infantry cannot capture an objective while an enemy unit stands on it, whoever controls it: drive every enemy unit off first. A unit hit with no card left to lose leaves the map.",
    short: "No capture while an enemy unit stands on the objective.",
  },
  northafrica: {
    name: "North Africa",
    games: "Undaunted: North Africa and Reinforcements",
    text: "Your infantry can capture an objective with enemy units on it, unless the enemy controls it: an objective the enemy controls cannot be captured while one of its units stands there. A unit hit with no card left to lose leaves the map.",
    short: "No capture of an enemy objective while an enemy unit stands on it.",
  },
  stalingrad: {
    name: "Stalingrad",
    games: "Undaunted: Stalingrad",
    text: "As North Africa, but a unit hit with no card left to lose is routed instead of leaving the map. A routed unit stays where it stands, turned grey: it cannot act, does not keep the enemy off an objective, and its attacker may drive it back 1 hex. Reinforce, or playing a card it still has, rallies it where it stands.",
    short: "As North Africa, and a unit hit with no card left is routed: it stays, inactive, and holds no objective.",
  },
};

export const CONTROL_ORDER: ControlRule[] = ["normandy", "northafrica", "stalingrad"];

/** Under this rule a hit on a unit with no card left routs it, instead of taking it off the board. */
export const routs = (rule: ControlRule): boolean => rule === "stalingrad";

/** How far a battlefield is along: played and balanced, or new and still being tested. */
export type MapStatus = "tested" | "beta";

/**
 * What a battlefield is known by where one is chosen: "original", after a scenario of the board game (Undaunted:
 * Normandy and Reinforcements); "giants", always played with the giants.
 */
export type MapTag = "original" | "giants";

export interface Scenario {
  id: string;
  name: string;
  blurb: string;
  /** "tested": balanced through play; "beta": new or not yet balanced. */
  status: MapStatus;
  /** Its labels in the pickers and the rulebook, in the order they are shown. */
  tags: MapTag[];
  cols: number;
  rows: number;
  /** One entry per grid cell; null where the map has no hex. */
  terrain: (Terrain | null)[];
  /** hex index -> victory points for the side that controls it */
  objectives: Record<number, number>;
  /**
   * Objectives side 0 controls at the start (side 1 controls their mirror
   * images): each side starts with their victory points, and can lose them.
   */
  held: number[];
  /** Hexes side 0 leaves without its path mark, although a unit starts or camps there (side 1 is mirrored). */
  unscouted: number[];
  /** Starting hex per unit, for side 0 (bottom); -1 for units that start off the board. Side 1 is mirrored. */
  starts: Record<UnitId, number>;
  /** Spawn hex for side 0, where units off the board come in. Side 1 is mirrored. */
  spawn: number;
  /**
   * Side 0's camp for each company and for the hero (side 1 is mirrored):
   * where that unit returns to the board. All of them are the spawn hex,
   * except on a battlefield that gives the companies camps of their own.
   */
  camps: Record<CampKey, number>;
  /** The goal: control this many victory points and you win at once. */
  target: number;
  /**
   * Asymmetric goals: the victory points each side needs, in place of
   * target; null: that side cannot win on points (it wins by holding out,
   * see capWinner, or by pinning). Use goalOf to read a side's goal.
   */
  targets?: [number | null, number | null];
  /** The battlefield's last round, if it has one (there is no round limit otherwise). */
  roundCap?: number;
  /** Who wins when the last round ends without a winner (when not set: who controls the most victory points). */
  capWinner?: Side;
  /**
   * Pinning is a goal here: a side with no infantry left on the board loses at
   * once. Elsewhere, as in Undaunted, a pinned side plays on and can bring
   * infantry back; on every battlefield both sides pinned at once ends the
   * battle, and the most victory points win.
   */
  pinWins?: boolean;
  /** Each side's starting deck on this battlefield (side 1's own where side1 gives one: read either side's with setupOf). */
  deck: CardCounts;
  /** Each side's reserve on this battlefield, with the Dread supply (side 1's own where side1 gives one). */
  reserve: CardCounts;
  /** Who holds the initiative token at the start; chance decides when not set. */
  initiative?: Side;
  /**
   * Side 0's starting paths besides its start hexes and camp (side 1 is
   * mirrored). Null: every hex next to the start hexes and the camp.
   */
  paths: number[] | null;
  /** The rulebook's words for those starting paths, when the map marks them. */
  pathsNote?: string;
  /** Roads: decoration only. Each is a line of points in map units (hex radius 40), drawn as a smooth curve. */
  roads: [x: number, y: number][][];
  /**
   * Side 1's own setup, on a battlefield where the sides do not mirror each
   * other (one attacks from the west, say). Absent: side 1's setup is the
   * mirror image of side 0's. Read either side's with setupOf.
   */
  side1?: SideSetup;
  /** Where each side starts on the map, in words: "at the bottom" and "at the top" unless the battlefield says otherwise. */
  fronts: [string, string];
  /** Turned half round, the south at the top: only ever set on the copy the map draws (turnedMap in MapView). */
  turned?: boolean;
  /** Walls along the edges of hexes: part of the tile's look, they give no cover of their own. */
  walls: Wall[];
  /** Always played with the Reinforcements: each side's deck and reserve here already hold its giants and their commander. */
  giants?: boolean;
  /** Hexes no giant can enter, besides walled towns; the map marks them. None of them is an objective. */
  noGiants: number[];
  /** The Ruler and the Captain can move their side's camp to an objective it controls (see MOVE_CAMP). All its units share that camp. */
  movingCamp?: boolean;
}

/** One side's setup: where its units start, its camps, its starting paths and the objectives it holds. */
export interface SideSetup {
  /** Starting hex per unit; -1 for units that start off the board. */
  starts: Record<UnitId, number>;
  /** Spawn hex: the camp of every unit that has no camp of its own. */
  spawn: number;
  camps: Record<CampKey, number>;
  /** Starting paths besides the start hexes and camps; null: every hex next to them. */
  paths: number[] | null;
  /** Objectives this side controls at the start. */
  held: number[];
  /** Hexes left without this side's path mark, although a unit of it starts or camps there. */
  unscouted: number[];
  /** This side's starting deck. */
  deck: CardCounts;
  /** This side's reserve, with the Dread supply. */
  reserve: CardCounts;
}

/** A hex's sides, clockwise from the right: east, south-east, south-west, west, north-west, north-east. */
export type HexEdge = "e" | "se" | "sw" | "w" | "nw" | "ne";
export const HEX_EDGES: HexEdge[] = ["e", "se", "sw", "w", "nw", "ne"];
/** A wall along some edges of a hex, with a gate in one of them. */
export interface Wall {
  hex: number;
  edges: HexEdge[];
  gate?: HexEdge;
}

type Cell = [col: number, row: number];

/** A side's setup: side 0's as the battlefield gives it, side 1's its own or else side 0's mirror image. */
export function setupOf(sc: Scenario, side: Side): SideSetup {
  if (side === 1 && sc.side1) return sc.side1;
  const mine = (hex: number) => (side === 0 || hex < 0 ? hex : mirrorHex(sc, hex));
  return {
    starts: Object.fromEntries(UNIT_IDS.map((id) => [id, mine(sc.starts[id])])) as Record<UnitId, number>,
    spawn: mine(sc.spawn),
    camps: Object.fromEntries(CAMP_KEYS.map((key) => [key, mine(sc.camps[key])])) as Record<CampKey, number>,
    paths: sc.paths ? sc.paths.map(mine) : null,
    held: sc.held.map(mine),
    unscouted: sc.unscouted.map(mine),
    deck: sc.deck,
    reserve: sc.reserve,
  };
}

/**
 * What the Reinforcements add to each side: cards in the reserve only, the
 * giants' commander and 3 of each giant. Nothing in the battlefield's setup
 * changes: the same decks and units, and the giants come in by Reinforce.
 */
export const REINFORCEMENTS: CardCounts = { giantCommander: 1, giantLight: 3, giantHeavy1: 3, giantHeavy2: 3 };
/** A side's setup for a battle with or without the giants; a battlefield that always has them gives their cards itself. */
export const setupWith = (sc: Scenario, side: Side, giants: boolean): SideSetup => {
  const setup = setupOf(sc, side);
  return giants && !sc.giants ? { ...setup, reserve: { ...setup.reserve, ...REINFORCEMENTS } } : setup;
};

/** Do both sides start with the same cards here? */
export const sameForces = (sc: Scenario) => !sc.side1 || (sameCounts(sc.side1.deck, sc.deck) && sameCounts(sc.side1.reserve, sc.reserve));

/** Two card counts with the same number of every card type. */
export const sameCounts = (a: CardCounts, b: CardCounts) => CARD_TYPES.every((t) => (a[t] ?? 0) === (b[t] ?? 0));

/** Do the two sides mirror each other here, or does each have its own setup? */
export const mirrored = (sc: Scenario) => !sc.side1;

/**
 * Start cells: the infantry and scouts of companies A and B each share one
 * hex. Units with no card in the starting deck (company C, the archers and
 * the hero) start off the board and are left out.
 */
function squadStarts(a: Cell, b: Cell, deck: CardCounts = START_DECK): Partial<Record<UnitId, Cell>> {
  const at: Partial<Record<Squad, Cell>> = { A: a, B: b };
  return Object.fromEntries(
    UNIT_IDS.filter((id) => (deck[id] ?? 0) > 0).map((id) => [id, at[CARDS[id].squad!]!]),
  ) as Partial<Record<UnitId, Cell>>;
}

/** Map geometry, in map units: what MapView draws with (hex radius 40, 6 padding). */
const MAP_S = 40;
const MAP_PAD = 6;
/** The centre of a cell in map units, plus an offset. */
const at = (col: number, row: number, dx = 0, dy = 0): [number, number] => [
  MAP_PAD + Math.sqrt(3) * MAP_S * (col + 0.5 + 0.5 * (row & 1)) + dx,
  MAP_PAD + MAP_S + 1.5 * MAP_S * row + dy,
];

function makeScenario(def: {
  id: string;
  name: string;
  blurb: string;
  /** Balanced and tested; battlefields are in beta until they are. */
  status?: MapStatus;
  /** After a scenario of the board game, not one of this game's own. */
  original?: boolean;
  map: string[];
  objectives: Array<[col: number, row: number, value: number]>;
  held?: Cell[];
  /** Hexes left without the side's path mark, although a unit starts or camps there. */
  unscouted?: Cell[];
  starts: Partial<Record<UnitId, Cell>>;
  spawn: [col: number, row: number];
  /** Camps of their own, per company, for the hero or for the siege engine (else at the hero's); the others use the spawn hex. */
  camps?: Partial<Record<CampKey, Cell>>;
  target: number;
  targets?: [number | null, number | null];
  roundCap?: number;
  capWinner?: Side;
  pinWins?: boolean;
  deck?: CardCounts;
  reserve?: CardCounts;
  initiative?: Side;
  paths?: Cell[];
  pathsNote?: string;
  /** Road points as [col, row, dx, dy]: a cell's centre plus an offset in map units. */
  roads?: Array<Array<[col: number, row: number, dx?: number, dy?: number]>>;
  /** Side 1's own setup where the sides do not mirror each other: starts, spawn, camps, paths, banners, and cards of its own (else side 0's). */
  side1?: {
    starts: Partial<Record<UnitId, Cell>>;
    spawn: Cell;
    camps?: Partial<Record<CampKey, Cell>>;
    paths?: Cell[];
    held?: Cell[];
    unscouted?: Cell[];
    deck?: CardCounts;
    reserve?: CardCounts;
  };
  fronts?: [string, string];
  /** Walls as [col, row, edges, gate]: the edges, space-separated ("nw w sw"), and the one with a gate. */
  walls?: Array<[col: number, row: number, edges: string, gate?: HexEdge]>;
  giants?: boolean;
  noGiants?: Cell[];
  movingCamp?: boolean;
}): Scenario {
  const rows = def.map.length;
  const cols = def.map[0].length;
  const terrain = def.map.flatMap((line) => [...line].map((ch) => TERRAIN_CHARS[ch] ?? null));
  const cell = ([c, r]: Cell) => r * cols + c;
  const objectives: Record<number, number> = {};
  for (const [c, r, v] of def.objectives) objectives[r * cols + c] = v;
  const startsOf = (given: Partial<Record<UnitId, Cell>>) =>
    Object.fromEntries(UNIT_IDS.map((id) => [id, given[id] ? cell(given[id]!) : -1])) as Record<UnitId, number>;
  const campsOf = (given: Partial<Record<CampKey, Cell>> | undefined, spawn: Cell) =>
    Object.fromEntries(CAMP_KEYS.map((key) => [key, cell(given?.[key] ?? (key === "siege" ? given?.hero : undefined) ?? spawn)])) as Record<CampKey, number>;
  const starts = startsOf(def.starts);
  const side1 = def.side1;
  return {
    id: def.id,
    status: def.status ?? "beta",
    tags: [...(def.original ? (["original"] as MapTag[]) : []), ...(def.giants ? (["giants"] as MapTag[]) : [])],
    name: def.name,
    blurb: def.blurb,
    cols,
    rows,
    terrain,
    objectives,
    held: (def.held ?? []).map(cell),
    unscouted: (def.unscouted ?? []).map(cell),
    starts,
    spawn: cell(def.spawn),
    camps: campsOf(def.camps, def.spawn),
    target: def.target,
    targets: def.targets,
    roundCap: def.roundCap,
    capWinner: def.capWinner,
    pinWins: def.pinWins,
    deck: def.deck ?? START_DECK,
    reserve: def.reserve ?? START_RESERVE,
    initiative: def.initiative,
    paths: def.paths ? def.paths.map(cell) : null,
    pathsNote: def.pathsNote,
    roads: (def.roads ?? []).map((road) => road.map(([c, r, dx, dy]) => at(c, r, dx, dy))),
    side1: side1
      ? {
          starts: startsOf(side1.starts),
          spawn: cell(side1.spawn),
          camps: campsOf(side1.camps, side1.spawn),
          paths: side1.paths ? side1.paths.map(cell) : null,
          held: (side1.held ?? []).map(cell),
          unscouted: (side1.unscouted ?? []).map(cell),
          deck: side1.deck ?? def.deck ?? START_DECK,
          reserve: side1.reserve ?? def.reserve ?? START_RESERVE,
        }
      : undefined,
    fronts: def.fronts ?? ["at the bottom", "at the top"],
    walls: (def.walls ?? []).map(([c, r, edges, gate]) => ({ hex: cell([c, r]), edges: edges.split(" ") as HexEdge[], gate })),
    giants: def.giants,
    noGiants: (def.noGiants ?? []).map(cell),
    movingCamp: def.movingCamp,
  };
}

export const SCENARIOS: Scenario[] = [
  makeScenario({
    id: "crossroads",
    name: "The Old Crossroads",
    blurb: "A small vale with a line of hills, a stream and the ruins of old watchtowers. Quick to learn.",
    map: [
      " .w.u~ ",
      "..r.~..",
      ".u.rbu.",
      "..r.~..",
      " .w.u~ ",
    ],
    objectives: [
      [3, 2, 2],
      [1, 2, 1],
      [5, 2, 1],
      [2, 1, 1],
      [2, 3, 1],
    ],
    // Companies A and B start together on one hex each; company C joins through Reinforce.
    starts: squadStarts([2, 4], [4, 4]),
    spawn: [3, 4],
    target: 4,
  }),
  makeScenario({
    id: "riverline",
    name: "The River Fords",
    blurb: "A small vale cut by a shallow river with two old bridges.",
    map: [
      " w.u ",
      "..r..",
      "w...u",
      "~b~b~",
      "w...u",
      "..r..",
      " w.u ",
    ],
    objectives: [
      [1, 3, 1],
      [3, 3, 1],
      [2, 2, 1],
      [2, 4, 1],
    ],
    starts: squadStarts([1, 5], [3, 5]),
    spawn: [2, 6],
    target: 3,
  }),
  makeScenario({
    id: "walledtown",
    status: "tested",
    original: true,
    name: "The Battle for Bree",
    blurb: "Two hosts dug in at the forest edges, the town of Bree between them behind its wooden palisade. Each side has its own banners to keep and a town to take.",
    map: [
      "frf ",
      "vom ",
      "vttg",
      "vom ",
      "frf ",
    ],
    objectives: [
      // Each side's own edge: three banners worth 2, held from the start.
      [0, 4, 2],
      [1, 4, 2],
      [2, 4, 2],
      [0, 0, 2],
      [1, 0, 2],
      [2, 0, 2],
      // In between: the town (1 and 2) and the villages on its flanks.
      [0, 2, 1],
      [1, 2, 1],
      [2, 2, 2],
      [3, 2, 1],
    ],
    held: [
      [0, 4],
      [1, 4],
      [2, 4],
    ],
    // Both companies start together in the corner forest.
    starts: squadStarts([0, 4], [0, 4]),
    spawn: [1, 4],
    target: 10,
    initiative: 1,
    // Paths along the own edge and one hex towards the town.
    paths: [
      [2, 4],
      [1, 3],
    ],
    pathsNote: "the rest of your own edge, and one hex towards the town",
    roads: [
      // From the town's west gate across the village to the map's edge.
      [[1, 2, -14, 1], [0, 2, 2, 5], [0, 2, -33, 5]],
      // From the town's east gate past the grain fields.
      [[2, 2, 14, 1], [3, 2, -16, 3], [3, 2, 29, 16]],
      // From the south gate down to the villages and farms.
      [[1, 2, 34.6, 19], [1, 2, 14, 31], [0, 3, 4, -6]],
      [[1, 2, 34.6, 19], [2, 2, -14, 31], [2, 3, 4, 2]],
      // The same from the north gate.
      [[1, 2, 34.6, -19], [1, 2, 14, -31], [0, 1, 4, 6]],
      [[1, 2, 34.6, -19], [2, 2, -14, -31], [2, 1, 4, -2]],
    ],
  }),
  ...EXTRA_BATTLEFIELDS.map(({ companies, ...def }) => makeScenario({ ...def, starts: squadStarts(...companies) })),
  makeScenario({
    id: "amonsul",
    status: "tested",
    original: true,
    name: "Amon Sûl – Weathertop",
    blurb: "The Shadow comes out of the west against Weathertop. On the hilltop the Alliance holds the ruined fort of Amon Sûl, walled on its western side with a single gate below the summit and its broken watchtower. Each company has a camp of its own.",
    // The sides do not mirror each other: the Shadow musters in the woods to
    // the west, the Alliance holds the fort on the hilltop to the east. Dense
    // forest lies between, right up to the wall on all three tiles in front
    // of the fort, and fallen stones of the outer works north and south.
    map: [
      "wwu ",
      "wfk ",
      "uffs",
      "wfk ",
      "wwu ",
    ],
    // The north tower, the summit and the south tower, 1 each.
    objectives: [
      [2, 1, 1],
      [3, 2, 1],
      [2, 3, 1],
    ],
    // The Alliance (side 0) holds all three, a company on each, with its camp there; the hero camps on the summit.
    held: [
      [2, 1],
      [3, 2],
      [2, 3],
    ],
    starts: { riflesA: [2, 1], riflesB: [3, 2], riflesC: [2, 3] },
    spawn: [3, 2],
    camps: { A: [2, 1], B: [3, 2], C: [2, 3] },
    paths: [
      [2, 0],
      [2, 2],
      [2, 4],
    ],
    pathsNote: "the hexes the map marks with your path",
    side1: {
      starts: { riflesA: [0, 0], riflesB: [0, 2], riflesC: [0, 4] },
      spawn: [0, 2],
      camps: { A: [0, 0], B: [0, 2], C: [0, 4] },
      paths: [
        [1, 0],
        [0, 1],
        [0, 3],
        [1, 4],
      ],
    },
    fronts: ["on the right, in the east", "on the left, in the west"],
    target: 1,
    // The Shadow wins by taking one of the three; the Alliance only by
    // pinning the Shadow. There is no last round.
    targets: [null, 1],
    pinWins: true,
    initiative: 1,
    // Three companies on the map from the start, each with one infantry card; scouts, archers and the hero wait in the reserve.
    deck: { major: 1, adjutantA: 1, adjutantB: 1, adjutantC: 1, riflesA: 1, riflesB: 1, riflesC: 1, static: 2 },
    reserve: { captain: 1, riflesA: 4, riflesB: 4, riflesC: 4, pathA: 3, pathB: 3, pathC: 3, heavyA: 3, heavyB: 3, heavyC: 3, marksman: 3, mortar: 3, static: 8 },
    // The fort's wall runs along its western side, with one gate: below the summit, between the two towers.
    walls: [
      [2, 1, "nw w sw"],
      [3, 2, "w", "w"],
      [2, 3, "nw w sw"],
    ],
    // Three tracks from the woods in the west, meeting in the forest before the gate.
    roads: [
      [[0, 0, 8, 14], [0, 1, 4, 2], [1, 1, -12, 8], [1, 1, 12, 18], [2, 2, -6, -8], [2, 2, 10, 3]],
      [[0, 2, -34, 6], [0, 2, 6, 8], [1, 2, -12, 12], [1, 2, 18, 8], [2, 2, -4, 6], [2, 2, 22, 2], [3, 2, -30, 2]],
      [[0, 4, 8, -14], [0, 3, 4, -2], [1, 3, -12, -8], [1, 3, 12, -18], [2, 2, -6, 20], [2, 2, 10, 3]],
    ],
  }),
  makeScenario({
    id: "brandywine",
    status: "tested",
    original: true,
    name: "Brandywine Bridge – The Bridge of Stonebows",
    blurb: "The Shadow has crossed into the farmlands and stands on both banks of the Brandywine, by the old stone bridge, but has raised no banner there yet. The Alliance comes down from the estate and the farmstead in the north, its Wizard already behind the enemy lines by Brandy Hall in the south.",
    // The sides do not mirror each other: the Alliance holds the estate and
    // the farmstead in the north, the Shadow the river in the middle, and
    // Brandy Hall in the south is still neutral. Rows of 3, 4, 3, 4 and 3 hexes.
    map: [
      " vfm",
      "hhhm",
      " ~b~",
      "....",
      " mvf",
    ],
    // The estate (1), the farmstead (2), the west bank (1), the bridge (2), the east bank (1) and Brandy Hall (1): 8 in all.
    objectives: [
      [1, 0, 1],
      [3, 0, 2],
      [1, 2, 1],
      [2, 2, 2],
      [3, 2, 1],
      [2, 4, 1],
    ],
    held: [
      [1, 0],
      [3, 0],
    ],
    // Company A on the estate, company B on the farmstead; the Wizard in the hideout in the south.
    starts: { riflesA: [1, 0], pathA: [1, 0], riflesB: [3, 0], pathB: [3, 0], marksman: [1, 4] },
    spawn: [1, 0],
    camps: { A: [1, 0], B: [3, 0], hero: [1, 4] },
    // The Alliance has already scouted the fields and the farm on its flanks.
    paths: [
      [0, 1],
      [3, 1],
    ],
    pathsNote: "the fields and the farm on your flanks, which the map marks with your path",
    // No archers in the deck, the Wizard's three cards instead; no Marshal, company C or siege engine.
    deck: { major: 1, adjutantA: 1, adjutantB: 1, riflesA: 1, riflesB: 1, pathA: 1, pathB: 1, marksman: 3, static: 2 },
    reserve: { riflesA: 4, riflesB: 4, pathA: 2, pathB: 2, heavyA: 3, heavyB: 3, static: 8 },
    side1: {
      // Company A on the west bank, company B on the east bank, each with its Great Orcs; no hero.
      starts: { riflesA: [1, 2], pathA: [1, 2], heavyA: [1, 2], riflesB: [3, 2], pathB: [3, 2], heavyB: [3, 2] },
      spawn: [1, 2],
      camps: { A: [1, 2], B: [3, 2] },
      paths: [],
      // The banks and the bridge start unclaimed, like Brandy Hall: only the Alliance's estate and farmstead fly banners.
      held: [],
      deck: { major: 1, adjutantA: 1, adjutantB: 1, riflesA: 1, riflesB: 1, pathA: 1, pathB: 1, heavyA: 1, heavyB: 1, static: 2 },
      reserve: { riflesA: 4, riflesB: 4, pathA: 2, pathB: 2, heavyA: 2, heavyB: 2, static: 8 },
    },
    fronts: ["at the top, in the north, with the Wizard in the south", "on the river in the middle"],
    target: 5,
    initiative: 0,
    roads: [
      // From the estate and the farmstead down to the bridge, and on to Brandy Hall.
      [[1, 0, 6, 16], [1, 1, 14, 0], [2, 2, 0, -22]],
      [[3, 0, -6, 16], [2, 1, 20, 0], [2, 2, 0, -22]],
      [[2, 2, 0, 22], [2, 3, -8, 0], [2, 4, -2, -14]],
      [[1, 4, 6, 4], [1, 4, 30, -8], [2, 3, -8, 0]],
    ],
  }),
  makeScenario({
    id: "osgiliath",
    status: "tested",
    original: true,
    name: "Osgiliath",
    blurb: "A city on both banks of a great river. The Shadow holds the quarters at the top, the Alliance three forts on the heights at the bottom. Seven banners stand unclaimed in the streets between them. Each company has a camp of its own.",
    // The sides do not mirror each other, and each starts with forces of its
    // own. The river runs from the wooden bridge at the top through the city
    // to the stone bridge, and on past the southern fort.
    map: [
      "  vb ",
      " vv~ ",
      " vtv~",
      "..vb ",
      "kk.~k",
    ],
    // The west gate, the watch house, the market and the quay 1 each; the north quarter, the great hall and the east quarter 2 each.
    objectives: [
      [2, 0, 1],
      [1, 1, 1],
      [2, 1, 1],
      [1, 2, 2],
      [2, 2, 2],
      [3, 2, 1],
      [2, 3, 2],
    ],
    // The Alliance (side 0): company A at the upper gate, company B in the high castle, where company C, the Wizard and the Trebuchet camp too.
    starts: { riflesA: [1, 4], pathA: [1, 4], riflesB: [0, 4], pathB: [0, 4] },
    spawn: [0, 4],
    camps: { A: [1, 4], B: [0, 4], C: [0, 4], hero: [0, 4], siege: [0, 4] },
    paths: [
      [0, 3],
      [1, 3],
      [2, 4],
    ],
    pathsNote: "the hexes the map marks with your path",
    // The Shadow: company A with its Great Orcs on the quay, B at the watch house, C at the west gate, where the Wraith camps too.
    // Its Catapult starts on the southern fort, behind the Alliance's lines, and camps there.
    side1: {
      starts: { riflesA: [3, 2], heavyA: [3, 2], riflesB: [1, 1], riflesC: [2, 0], mortar: [4, 4] },
      spawn: [2, 0],
      camps: { A: [3, 2], B: [1, 1], C: [2, 0], hero: [2, 0], siege: [4, 4] },
      paths: [],
      // The southern fort is not scouted: the Catapult stands there, but the Shadow's other units have no path to it.
      unscouted: [[4, 4]],
      deck: { major: 1, adjutantA: 1, adjutantB: 1, riflesA: 1, riflesB: 1, riflesC: 1, heavyA: 2, mortar: 2, static: 2 },
      reserve: { captain: 1, adjutantC: 1, riflesA: 4, riflesB: 4, riflesC: 4, pathA: 3, pathB: 3, pathC: 3, heavyA: 1, heavyB: 3, heavyC: 3, marksman: 3, mortar: 1, static: 8 },
    },
    target: 7,
    initiative: 0,
    // The Alliance: the standard deck and reserve.
    deck: START_DECK,
    reserve: START_RESERVE,
  }),
  makeScenario({
    id: "entwash",
    status: "tested",
    original: true,
    name: "The Entwash – The Two Bridges",
    blurb: "The Shadow has crossed the Entwash with two great trolls and burns its way through the villages on the northern bank. The Alliance comes up from the south to win back the bridges, the villages and the old hall. It does not come alone: out of Fangorn an Oak Ent and a Young Ent have come down the river, slow to anger, and angry now.",
    // Undaunted: Reinforcements, Normandy scenario 101. The sides do not mirror
    // each other. The river runs from west to east with a bridge at both ends;
    // between the bridges its banks are too soft for giants.
    map: [
      "hovmv",
      "b~~b ",
      " m.vo",
      " Hhhf",
      "    f",
    ],
    // Three villages on the northern bank (1 each), the west and the east bridge (2 each), three hamlets on the southern bank (1 each) and the hall (2): 12 in all.
    objectives: [
      [2, 0, 1],
      [3, 0, 1],
      [4, 0, 1],
      [0, 1, 2],
      [3, 1, 2],
      [1, 2, 1],
      [3, 2, 1],
      [4, 2, 1],
      [1, 3, 2],
    ],
    giants: true,
    noGiants: [
      [1, 1],
      [2, 1],
    ],
    // The Alliance (side 0): company A with both Ents in the hedged fields, B in the forest, the Trebuchet in the forest behind them.
    starts: { riflesA: [3, 3], pathA: [3, 3], giantLight: [3, 3], giantHeavy1: [3, 3], riflesB: [4, 3], pathB: [4, 3], mortar: [4, 4] },
    spawn: [3, 3],
    camps: { A: [3, 3], B: [4, 3], C: [4, 3], hero: [4, 4], siege: [4, 4], giants: [3, 3] },
    paths: [
      [2, 3],
      [3, 2],
      [4, 2],
    ],
    pathsNote: "the hexes the map marks with your path",
    // Two companies, with the Trebuchet and two of the three Ents on the map from the start.
    deck: { major: 1, captain: 1, adjutantA: 1, adjutantB: 1, riflesA: 1, riflesB: 1, pathA: 1, pathB: 1, mortar: 1, giantCommander: 1, giantLight: 1, giantHeavy1: 1, static: 2 },
    reserve: { riflesA: 4, riflesB: 4, pathA: 2, pathB: 2, heavyA: 3, heavyB: 3, mortar: 2, marksman: 3, giantLight: 2, giantHeavy1: 2, giantHeavy2: 3, static: 8 },
    side1: {
      // Three companies: A and B in the hedged fields, C in the orchard with both great trolls.
      starts: { riflesA: [0, 0], pathA: [0, 0], riflesB: [0, 0], pathB: [0, 0], riflesC: [1, 0], pathC: [1, 0], giantHeavy1: [1, 0], giantHeavy2: [1, 0] },
      spawn: [0, 0],
      camps: { A: [0, 0], B: [0, 0], C: [1, 0], hero: [0, 0], siege: [0, 0], giants: [1, 0] },
      paths: [
        [2, 0],
        [0, 1],
        [1, 1],
      ],
      deck: { major: 1, adjutantA: 1, adjutantB: 1, adjutantC: 1, riflesA: 1, riflesB: 1, riflesC: 1, pathA: 1, pathB: 1, pathC: 1, giantCommander: 1, giantHeavy1: 1, giantHeavy2: 1, static: 2 },
      reserve: { captain: 1, riflesA: 4, riflesB: 4, riflesC: 4, pathA: 2, pathB: 2, pathC: 2, heavyA: 3, heavyB: 3, heavyC: 3, mortar: 3, marksman: 3, giantLight: 3, giantHeavy1: 2, giantHeavy2: 2, static: 8 },
    },
    fronts: ["at the bottom right, south of the river", "at the top left, north of it"],
    target: 6,
    initiative: 1,
    roads: [
      // The village street along the northern bank, and down over both bridges.
      [[0, 1, -4, -30], [1, 0, 4, 14], [2, 0, 0, 14], [3, 0, 0, 14], [4, 0, 10, 14]],
      [[3, 0, 6, 16], [3, 1, 0, -18]],
      [[3, 1, 0, 18], [3, 2, 6, 14], [2, 2, 0, 4], [1, 2, 0, 14], [1, 3, 0, 18]],
      [[0, 1, 0, 18], [1, 2, -10, 12]],
    ],
  }),
  makeScenario({
    id: "wold",
    status: "tested",
    original: true,
    name: "The Wold – The March of the Ents",
    blurb: "While the great war is fought in the south, a second host of the Shadow has come down into the Wold of Rohan, a troll in its ranks. Riders are cut off on the high downs. To reach them the Alliance drives in from the west, a Young Ent striding ahead, but among the farms around the old hall the Shadow comes to meet it. The front never stands still here, and neither do the camps.",
    // Undaunted: Reinforcements, Normandy scenario 102, turned a quarter: its
    // bottom is the west (left) here. The sides do not mirror each other. No
    // giant can pass through the two old forests or climb the downs.
    map: [
      "fvmfo",
      "hhmvh",
      " oHgf",
      "fvmr ",
    ],
    // The western village (2), the mill farm (1), the long farm (1), the eastern village (2), the orchard (2), the hall (2), the grain barns (1), the southern village (1) and the lonely farm (2): 14 in all.
    objectives: [
      [1, 0, 2],
      [2, 0, 1],
      [2, 1, 1],
      [3, 1, 2],
      [1, 2, 2],
      [2, 2, 2],
      [3, 2, 1],
      [1, 3, 1],
      [2, 3, 2],
    ],
    giants: true,
    noGiants: [
      [3, 0],
      [4, 2],
      [3, 3],
    ],
    movingCamp: true,
    // The Alliance (side 0) all together in the western forest, with the Young Ent.
    starts: { riflesA: [0, 0], pathA: [0, 0], riflesB: [0, 0], pathB: [0, 0], giantLight: [0, 0] },
    spawn: [0, 0],
    paths: [
      [1, 0],
      [0, 1],
    ],
    pathsNote: "the hexes the map marks with your path",
    deck: { major: 1, captain: 1, adjutantA: 1, adjutantB: 1, riflesA: 1, riflesB: 1, pathA: 1, pathB: 1, giantCommander: 1, giantLight: 1, static: 2 },
    reserve: { adjutantC: 1, riflesA: 4, riflesB: 4, riflesC: 5, pathA: 2, pathB: 2, pathC: 3, heavyA: 3, heavyB: 3, heavyC: 3, mortar: 3, marksman: 3, giantLight: 2, giantHeavy1: 3, giantHeavy2: 3, static: 8 },
    side1: {
      // The Shadow all together in the hedged fields in the east, with a Stone Troll.
      starts: { riflesA: [4, 1], pathA: [4, 1], riflesB: [4, 1], pathB: [4, 1], giantHeavy2: [4, 1] },
      spawn: [4, 1],
      paths: [
        [3, 1],
        [4, 2],
      ],
      deck: { major: 1, captain: 1, adjutantA: 1, adjutantB: 1, riflesA: 1, riflesB: 1, pathA: 1, pathB: 1, giantCommander: 1, giantHeavy2: 1, static: 2 },
      reserve: { adjutantC: 1, riflesA: 4, riflesB: 4, riflesC: 5, pathA: 2, pathB: 2, pathC: 3, heavyA: 3, heavyB: 3, heavyC: 3, mortar: 3, marksman: 3, giantLight: 3, giantHeavy1: 3, giantHeavy2: 2, static: 8 },
    },
    fronts: ["on the left, in the west", "on the right, in the east"],
    target: 7,
    initiative: 1,
    roads: [
      // From the western village past the farms to the eastern one, and south by the hall.
      [[1, 0, -10, 14], [2, 0, -6, 16], [2, 1, -6, 14], [3, 1, 0, 14], [3, 1, 30, 6]],
      [[2, 1, 4, 16], [2, 2, 14, 18], [2, 3, -8, 8], [1, 3, 4, 14]],
    ],
  }),
  // Six battlefields of the game's own, each for a kind of battle the others did not have yet: a unit that is on
  // the map from the first turn (archers, the hero, the siege engine), a whole host, and two more with giants.
  makeScenario({
    id: "shipisland",
    status: "tested",
    name: "The Ship Island",
    blurb: "A long island in a wide river, narrow as a ship, with an old fort amidships. Both hosts have landed, one at each end, and neither left its bows behind: the archers of both companies are ashore from the first turn, with a hill before them to shoot from.",
    // Rows of 2, 3, 4, 3, 4, 3 and 2 hexes: the bows at the top and the bottom, the fort in the middle.
    map: [
      " .. ",
      "wrw ",
      "w.uo",
      "hkh ",
      "w.uo",
      "wrw ",
      " .. ",
    ],
    // The fort (3) and the hedged fields beside it (1 each); a ruined watch house on each half of the island (1 each): 7 in all.
    objectives: [
      [1, 3, 3],
      [0, 3, 1],
      [2, 3, 1],
      [2, 2, 1],
      [2, 4, 1],
    ],
    // Each company in a wood beside the hill, its archers with it.
    starts: { riflesA: [0, 5], pathA: [0, 5], heavyA: [0, 5], riflesB: [2, 5], pathB: [2, 5], heavyB: [2, 5] },
    spawn: [1, 6],
    target: 4,
    // The standard deck with a card for the archers of both companies, taken from the reserve.
    deck: { ...START_DECK, heavyA: 1, heavyB: 1 },
    reserve: { ...START_RESERVE, heavyA: 2, heavyB: 2 },
  }),
  makeScenario({
    id: "forestroad",
    status: "tested",
    name: "The Forest Road",
    blurb: "A road through the dark of an old forest, with a ruined hall in a glade beside it. Where the road comes in from the west, the heroes of both sides already lie in wait under the trees, one on each side of it: whoever steps onto the road there is seen by both.",
    // Rows of 4, 5, 6, 5 and 4 hexes. The road runs through the middle row; dense forest closes the map in on both ends of it.
    map: [
      " fwwf ",
      "ww.wf ",
      "f.wu.f",
      "ww.wf ",
      " fwwf ",
    ],
    // The ruined hall (3), the west and the east end of the road (1 each), and a glade on each side of it (1 each): 7 in all.
    objectives: [
      [3, 2, 3],
      [1, 2, 1],
      [4, 2, 1],
      [2, 3, 1],
      [2, 1, 1],
    ],
    // The companies at the forest's edge; the hero ahead of them in the wood by the west end of the road.
    starts: { riflesA: [2, 4], pathA: [2, 4], riflesB: [3, 4], pathB: [3, 4], marksman: [0, 3] },
    spawn: [2, 4],
    paths: [
      [1, 4],
      [4, 4],
      [1, 3],
      [2, 3],
      [3, 3],
    ],
    pathsNote: "the hexes the map marks with your path",
    target: 4,
    // The standard deck with two of the hero's three cards.
    deck: { ...START_DECK, marksman: 2 },
    reserve: { ...START_RESERVE, marksman: 1 },
  }),
  makeScenario({
    id: "fourmeres",
    status: "tested",
    name: "The Four Meres",
    blurb: "A bare plain with four dark meres, a few mounds and the broken stone of older wars. Almost nothing here gives cover, and both sides have dragged a siege engine along: it stands on its mound from the first turn, and reaches most of the plain.",
    // Rows of 6, 7, 6, 7 and 6 hexes.
    map: [
      " .r..r.",
      ".~.u.~.",
      " u....u",
      ".~.u.~.",
      " .r..r.",
    ],
    // Two banners in the open middle, the broken stone on both flanks and the one before each side's lines: 1 each, 6 in all.
    objectives: [
      [3, 2, 1],
      [4, 2, 1],
      [1, 2, 1],
      [6, 2, 1],
      [3, 3, 1],
      [3, 1, 1],
    ],
    // Both companies in the open, the siege engine on the western mound.
    starts: { riflesA: [3, 4], pathA: [3, 4], riflesB: [4, 4], pathB: [4, 4], mortar: [2, 4] },
    spawn: [3, 4],
    target: 4,
    // The standard deck with two of the siege engine's three cards.
    deck: { ...START_DECK, mortar: 2 },
    reserve: { ...START_RESERVE, mortar: 1 },
  }),
  makeScenario({
    id: "brokencitadel",
    status: "tested",
    name: "The Broken Citadel",
    blurb: "The ruins of a city on the downs, its broken citadel on the hill in the middle of the old dike. Both sides come with all they have: three companies take the field from the first turn, with both senior commanders at their head.",
    // Rows of 4, 5, 6, 5, 6, 5 and 4 hexes. The dike runs through the middle row, from down to down.
    map: [
      " w..w ",
      "r.w.r ",
      "wu..uw",
      "rusur ",
      "wu..uw",
      "r.w.r ",
      " w..w ",
    ],
    // The citadel (3) and the gates on both sides of it (1 each); two ruined quarters before each side's lines (1 each): 9 in all.
    objectives: [
      [2, 3, 3],
      [1, 3, 1],
      [3, 3, 1],
      [1, 4, 1],
      [4, 4, 1],
      [1, 2, 1],
      [4, 2, 1],
    ],
    // Company A on the western down, B in the wood between, C on the eastern down.
    starts: { riflesA: [0, 5], pathA: [0, 5], riflesB: [2, 5], pathB: [2, 5], riflesC: [4, 5], pathC: [4, 5] },
    spawn: [2, 6],
    target: 5,
    // All three companies and both senior commanders in the deck from the start.
    deck: { major: 1, captain: 1, adjutantA: 1, adjutantB: 1, adjutantC: 1, riflesA: 1, riflesB: 1, riflesC: 1, pathA: 1, pathB: 1, pathC: 1, static: 2 },
    reserve: { riflesA: 4, riflesB: 4, riflesC: 4, pathA: 2, pathB: 2, pathC: 2, heavyA: 3, heavyB: 3, heavyC: 3, marksman: 3, mortar: 3, static: 8 },
  }),
  makeScenario({
    id: "stonering",
    status: "tested",
    name: "The Stone Ring",
    blurb: "High moors with a bog, a wood of old pines and bare fells that no giant can climb. Each side keeps two cairns of its own and wants the ring of standing stones on the hill between them. A giant has come up with each host, and more may follow.",
    // Rows of 3, 4, 5, 4 and 3 hexes.
    map: [
      " w.w ",
      "ru.u ",
      "~.s.f",
      "ru.u ",
      " w.w ",
    ],
    // The stone ring (2) and the moor on both sides of it (1 each); two cairns before each side's lines (1 each), under its banners from the start: 8 in all.
    objectives: [
      [2, 2, 2],
      [1, 2, 1],
      [3, 2, 1],
      [1, 3, 1],
      [3, 3, 1],
      [1, 1, 1],
      [3, 1, 1],
    ],
    held: [
      [1, 3],
      [3, 3],
    ],
    giants: true,
    // The fells in the west and the pine wood in the east.
    noGiants: [
      [0, 1],
      [0, 3],
      [4, 2],
    ],
    // Company A with the giant in the western wood, company B in the eastern one.
    starts: { riflesA: [1, 4], pathA: [1, 4], giantHeavy1: [1, 4], riflesB: [3, 4], pathB: [3, 4] },
    spawn: [2, 4],
    target: 5,
    deck: { ...START_DECK, giantCommander: 1, giantHeavy1: 1 },
    reserve: { ...START_RESERVE, giantLight: 3, giantHeavy1: 2, giantHeavy2: 3 },
  }),
  makeScenario({
    id: "eyotford",
    status: "tested",
    name: "The Ford at the Eyot",
    blurb: "A river too deep for giants, and one ford: by the eyot in the middle of it, with its ruined toll house. The Alliance holds the dikes on the southern bank, its two giants in the fort behind them. The Shadow holds the northern bank, and its two giants already stand at the water's edge. Whoever holds the eyot holds the crossing.",
    // Rows of 5, 4, 5, 4 and 5 hexes, the river through the middle row with the
    // eyot in it. The ground is the same on both banks; the sides are not, for
    // their giants differ (side1).
    map: [
      "w.k.w",
      "h..h ",
      "~~u~~",
      "h..h ",
      "w.k.w",
    ],
    // The eyot (2), the way down to the ford on each bank (1 each) and the two dikes on each bank (1 each), under the banners of the side that starts there: 8 in all.
    objectives: [
      [2, 2, 2],
      [2, 1, 1],
      [2, 3, 1],
      [0, 1, 1],
      [3, 1, 1],
      [0, 3, 1],
      [3, 3, 1],
    ],
    giants: true,
    // The river but for the eyot.
    noGiants: [
      [0, 2],
      [1, 2],
      [3, 2],
      [4, 2],
    ],
    // The Alliance (side 0): company A on the western dike, company B on the eastern one, both giants in the fort behind them.
    starts: { riflesA: [0, 3], pathA: [0, 3], riflesB: [3, 3], pathB: [3, 3], giantLight: [2, 4], giantHeavy1: [2, 4] },
    spawn: [2, 4],
    held: [
      [0, 3],
      [3, 3],
    ],
    // Both hexes between the fort and the eyot.
    paths: [
      [1, 3],
      [2, 3],
    ],
    pathsNote: "the hexes the map marks with your path",
    deck: { ...START_DECK, giantCommander: 1, giantLight: 1, giantHeavy1: 1 },
    reserve: { ...START_RESERVE, giantLight: 2, giantHeavy1: 2, giantHeavy2: 3 },
    side1: {
      // The Shadow the same on the northern bank, but its two heavy giants already stand on the way down to the ford:
      // they are slower than the Alliance's light one, which would reach the eyot first from the fort.
      starts: { riflesA: [0, 1], pathA: [0, 1], riflesB: [3, 1], pathB: [3, 1], giantHeavy1: [2, 1], giantHeavy2: [2, 1] },
      spawn: [2, 0],
      held: [
        [0, 1],
        [3, 1],
      ],
      paths: [
        [1, 1],
        [2, 1],
      ],
      deck: { ...START_DECK, giantCommander: 1, giantHeavy1: 1, giantHeavy2: 1 },
      reserve: { ...START_RESERVE, giantLight: 3, giantHeavy1: 2, giantHeavy2: 2 },
    },
    target: 5,
  }),
];

/** All victory points on the map: the pennant values of every objective added up. */
export const totalVp = (sc: Scenario) => Object.values(sc.objectives).reduce((a, b) => a + b, 0);

/** Does each company have a camp of its own here (and the hero one too), or do all units share one camp? */
export const ownCamps = (sc: Scenario) => ([0, 1] as Side[]).some((side) => new Set(Object.values(setupOf(sc, side).camps)).size > 1);

/** A side's camps, each hex once, with what returns there. */
export function campSites(sc: Scenario, side: Side = 0): { hex: number; keys: CampKey[] }[] {
  const out: { hex: number; keys: CampKey[] }[] = [];
  const camps = setupOf(sc, side).camps;
  for (const key of CAMP_KEYS) {
    const hex = camps[key];
    const site = out.find((c) => c.hex === hex);
    if (site) site.keys.push(key);
    else out.push({ hex, keys: [key] });
  }
  return out;
}

/** Victory points a side controls at the start of a battle on this map. */
export const startVp = (sc: Scenario, side: Side = 0) => setupOf(sc, side).held.reduce((sum, hex) => sum + sc.objectives[hex], 0);

/** Dread cards per side in all on a map: in the starting deck plus the supply. */
export const staticTotal = (sc: Scenario) => (sc.deck.static ?? 0) + (sc.reserve.static ?? 0);
/** Dread cards per side in all with the standard deck and reserve. */
export const STATIC_TOTAL = (START_DECK.static ?? 0) + (START_RESERVE.static ?? 0);

/** The battlefields by status, tested first: for pickers that group them. */
export const MAP_GROUPS: { status: MapStatus; label: string; note: string }[] = [
  { status: "tested", label: "Balanced and tested", note: "" },
  { status: "beta", label: "Beta: new battlefields", note: "New and still being balanced: tell us how it plays with Send feedback." },
];

export const getScenario = (id: string): Scenario => SCENARIOS.find((s) => s.id === id) ?? SCENARIOS[0];

// ---------------------------------------------------------------- hex maths
// Pointy-top hexes in "odd-r" offset layout (odd rows shifted right).

export const colOf = (sc: Scenario, hex: number) => hex % sc.cols;
export const rowOf = (sc: Scenario, hex: number) => Math.floor(hex / sc.cols);

const EVEN_DIRS = [[1, 0], [0, -1], [-1, -1], [-1, 0], [-1, 1], [0, 1]];
const ODD_DIRS = [[1, 0], [1, -1], [0, -1], [-1, 0], [0, 1], [1, 1]];

export function neighbors(sc: Scenario, hex: number): number[] {
  const c = colOf(sc, hex);
  const r = rowOf(sc, hex);
  const out: number[] = [];
  for (const [dc, dr] of r & 1 ? ODD_DIRS : EVEN_DIRS) {
    const nc = c + dc;
    const nr = r + dr;
    if (nc >= 0 && nc < sc.cols && nr >= 0 && nr < sc.rows && sc.terrain[nr * sc.cols + nc]) {
      out.push(nr * sc.cols + nc);
    }
  }
  return out;
}

export function distance(sc: Scenario, a: number, b: number): number {
  const ar = rowOf(sc, a);
  const br = rowOf(sc, b);
  const ax = colOf(sc, a) - (ar - (ar & 1)) / 2;
  const bx = colOf(sc, b) - (br - (br & 1)) / 2;
  const dx = ax - bx;
  const dz = ar - br;
  return Math.max(Math.abs(dx), Math.abs(dz), Math.abs(dx + dz));
}

/**
 * Reflect a hex top to bottom (maps side 0 starts to side 1). With an odd
 * number of rows this is an exact mirror of the hex grid, so both sides get
 * the same geometry; a 180° rotation would not be.
 */
export const mirrorHex = (sc: Scenario, hex: number) => (sc.rows - 1 - rowOf(sc, hex)) * sc.cols + colOf(sc, hex);

/**
 * The cover bonus of a unit on `hex` against an attacker on `from`. A hill
 * gives its full cover, but less when the attacker stands on a hill too (the
 * same hill or another one).
 */
export function coverOf(sc: Scenario, hex: number, from?: number): number {
  const t = TERRAIN[sc.terrain[hex]!];
  return t.hill !== undefined && from !== undefined && isHill(sc.terrain[from]) ? t.hill : t.cover;
}

/** A terrain's cover as printed on its shields: "+1", or "+3/+1" for a hill. */
export const coverLabel = (t: TerrainDef) => (t.hill !== undefined ? `+${t.cover}/+${t.hill}` : `+${t.cover}`);

/** The victory points a side needs to win on this battlefield; null: it cannot win on points. */
export const goalOf = (sc: Scenario, side: Side): number | null => (sc.targets ? sc.targets[side] : sc.target);

/**
 * An asymmetric battlefield's goals in a sentence, e.g. "The Alliance wins by
 * controlling 2 victory points within 15 rounds; if it has not by then, the
 * Shadow holds out and wins." Null on a battlefield where both sides share the goal.
 */
export function goalsText(sc: Scenario, { SIDES } = MIDDLE_EARTH): string | null {
  if (!sc.targets) return null;
  const targets = sc.targets;
  const within = sc.roundCap !== undefined ? ` within ${sc.roundCap} rounds` : "";
  const parts: string[] = [];
  for (const side of [0, 1] as Side[]) {
    const goal = targets[side];
    if (goal !== null) parts.push(`The ${SIDES[side].name} wins by controlling ${goal} victory point${goal === 1 ? "" : "s"}${within}`);
  }
  const holder = sc.capWinner;
  if (holder !== undefined)
    return (
      parts.join(", and ") +
      `; if ${parts.length === 1 ? "it has not" : "neither has"} by then, the ${SIDES[holder].name} holds out and wins. Pinning the enemy, so that it has no infantry left on the board, still wins for either side.`
    );
  // With no last round, a side without a goal in points can only win by pinning.
  const pinner = ([0, 1] as Side[]).find((side) => targets[side] === null);
  return (
    parts.join(", and ") +
    (pinner !== undefined
      ? `. The ${SIDES[pinner].name} wins only by pinning the ${SIDES[other(pinner)].name}, so that it has no infantry left on the board; pinning the ${SIDES[pinner].name} wins for the ${SIDES[other(pinner)].name} too.`
      : ".")
  );
}

/** Who moves the camp where the battlefield allows it: "The King or Marshal". */
const campMovers = (side: Side, { theLook, lookName }: Names) => `${theLook("major", side)} or ${lookName("captain", side)}`;

/** The battlefield's mission in a sentence: the goal, the points each side starts with, and who holds the initiative. */
export function missionText(sc: Scenario, names = MIDDLE_EARTH): string {
  const { SIDES, giants } = names;
  const goals = goalsText(sc, names);
  const banners = startBannersText(sc, names);
  let text = goals ?? `Control ${sc.target} victory points to win`;
  if (banners) text += goals ? ` ${banners[0].toUpperCase()}${banners.slice(1)}.` : `; ${banners}.`;
  else if (!goals) text += ".";
  if (sc.giants) text += ` ${giants.all} always take part here.`;
  const movers = `${campMovers(0, names)} and ${campMovers(1, names)}`;
  if (sc.movingCamp) text += ` ${movers[0].toUpperCase()}${movers.slice(1)} can move their camp to an objective they control.`;
  return text + (sc.initiative !== undefined ? ` The ${SIDES[sc.initiative].name} holds the initiative at the start.` : "");
}

/** What pinning does on this battlefield, in a sentence (see Scenario.pinWins). */
export const pinText = (sc: Scenario) =>
  sc.pinWins
    ? "a side with no infantry left on the board is pinned and loses at once."
    : "a side with no infantry on the board plays on; only when neither side has infantry on the board does the battle end, and then the most victory points win.";

/** The victory points the sides start with, in words ("each side starts with 6 on its own banners"); empty when none. */
export function startBannersText(sc: Scenario, { SIDES } = MIDDLE_EARTH): string {
  const [a, b] = [startVp(sc, 0), startVp(sc, 1)];
  if (a === b) return a ? `each side starts with ${a} on its own banners` : "";
  return ([0, 1] as Side[])
    .filter((side) => startVp(sc, side) > 0)
    .map((side) => `the ${SIDES[side].name} starts with ${startVp(sc, side)} on its banners`)
    .join(" and ");
}
