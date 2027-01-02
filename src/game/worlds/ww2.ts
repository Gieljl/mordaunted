// The world of 1944: infantry platoons in Normandy and what came after it. It has the words of Middle-earth in the same
// places (engine/data.ts): same cards, same rules. Its emblems are in ww2Emblems.tsx, its music is in ww2Music.ts.
//
// The words are those of the wargames these rules come from: Riflemen and Scouts, squads, Fog of War, tiles, Bolster.
// Everything else is this game's own: the texts, the drawings, the battlefields and the music. Take none of those from
// another game.
//
// Both sides have the same units, so the same names, but for the tanks. A name of a side is one word in the singular.
//
// More changes here than names: where the rules say hex, company or reserve, this world says tile, squad and supply
// (TERMS). The game's texts are written once, in the words of Middle-earth; `say` puts them into these.
import { type Flavour, type Look, type Scenario, SIDES, type Words } from "../engine/data";

// ---------------------------------------------------------------- the words of the rules

/**
 * What the rules call something, and what this world calls it. The first that fits is used, so a phrase stands before
 * the words in it. Nothing that comes out may fit again: a text can pass here twice.
 */
const TERMS: [RegExp, string][] = [
  // Units in cover are suppressed. Cover itself (a wood, a hill) stays cover.
  [/regroups and leaves cover/g, "recovers and is no longer suppressed"],
  [/Regroups and leaves cover/g, "Recovers and is no longer suppressed"],
  [/\bregroup(s?)\b/g, "recover$1"],
  [/\bRegroup\b/g, "Recover"],
  [/\bdrives (it|them|the unit|the target) into cover/g, "suppresses $1"],
  [/\bdrive (it|them) into cover/g, "suppress $1"],
  [/no attack, no Blast, no cover/g, "no Attack, no Blast, no Suppress"],
  [/Hit: takes cover/g, "Hit: suppressed"],
  [/\bnever take cover/g, "are never suppressed"],
  [/\b(?:takes|took) cover/g, "is suppressed"],
  [/\bout of cover/g, "no longer suppressed"],
  [/\bTaking cover|\bIn cover\b/g, "Suppressed"],
  [/\btaking cover|\bin cover\b/g, "suppressed"],
  [/Cover and falling back/g, "Suppressed, and Hunker Down"],
  [/\bFall Back\b/g, "Hunker Down"],
  [/\bfalls back to the reserve/g, "hunkers down, back to the supply"],
  [/\bfalls back\b/g, "hunkers down"],
  // Paths: tiles that were scouted.
  [/(a|onto a) hex on your paths or under your banner/g, "$1 scouted tile or a tile you control"],
  [/No hex next to it on your paths or under your banner/g, "No scouted tile next to it, and none that you control"],
  [/onto your paths or a hex under your banner/g, "onto a scouted tile or a tile you control"],
  [/onto your paths or your banners/g, "onto a scouted tile or a tile you control"],
  [/onto your path or banner/g, "onto a scouted tile or a tile you control"],
  [/onto its own side's path or banner/g, "onto a tile its own side scouted or controls"],
  [/\bon your paths or not/g, "scouted or not"],
  [/,? (?:along|on) your paths(?=\.)/g, ", scouted tiles only"],
  [/(1 hex|hexes) along your paths/g, "$1, scouted tiles only"],
  [/\b([Oo]nly) on(?:to)? your paths/g, "$1 onto scouted tiles"],
  [/from a hex on your paths/g, "from a scouted tile"],
  [/hex already on your paths|hex that is already your path/g, "tile you have scouted already"],
  [/hex on your paths/g, "scouted tile"],
  [/becomes (?:a|your) path\b/g, "is scouted"],
  [/\bMakes no paths?\b/g, "Scouts no tiles"],
  [/\bmarks no new paths/g, "scouts no new tiles"],
  [/They make the paths/g, "They scout the tiles"],
  [/\bopen a path on every hex they enter/g, "scout every tile they enter"],
  [/can only go where you have a path/g, "can only go to scouted tiles"],
  [/also where you have no path yet/g, "also onto a tile you have not scouted"],
  [/the price of your paths/g, "the price of scouting"],
  [/marks with your path/g, "marks as scouted"],
  [/path: opened by their scouts/g, "scouts were here"],
  [/\bpath marker/g, "scout marker"],
  [/\+(\d+) paths?/g, "+$1 scouted"],
  [/\bOne new path\b/g, "One newly scouted tile"],
  [/\bPath(s?)\b/g, "Scouted tile$1"],
  [/\bpath(s?)\b/g, "scouted tile$1"],
  // Banners: control markers.
  [/\bRaise your banner on the objective/g, "Put your control marker on the objective"],
  [/\bRaise your banner/g, "Take control"],
  [/\bRaise banners/g, "Take control"],
  [/\braise a banner/g, "take control"],
  [/\braise theirs there/g, "take control there"],
  [/Banner raised/g, "Objective taken"],
  [/\braised the banner at/g, "took control at"],
  [/start with banners raised/g, "start with control markers in place"],
  [/No banner can go up here/g, "Nobody can take control here"],
  [/A banner stays up/g, "A control marker stays"],
  [/\bbanner(s?)\b/g, "control marker$1"],
  [/\bBanner(s?)\b/g, "Control marker$1"],
  // Hexes, companies, the reserve, the camps. ("To camp" is the way out of a battle, to the screen of that name.)
  [/\bhex(?:es)\b/g, "tiles"],
  [/\bhex\b/g, "tile"],
  [/\bHex(?:es)\b/g, "Tiles"],
  [/\bHex\b/g, "Tile"],
  [/\bcompanies\b/g, "squads"],
  [/\bcompany\b/g, "squad"],
  [/\bCompanies\b/g, "Squads"],
  [/\bCompany\b/g, "Squad"],
  [/\breserve\b/g, "supply"],
  [/\bReserve\b/g, "Supply"],
  [/\breserves\b/g, "supplies"],
  [/\bReserves\b/g, "Supplies"],
  [/\bback from the camp/g, "back on the board"],
  [/\bCamp marks\b/g, "Spawn markers"],
  [/\bMove Camp\b/g, "Move Spawn"],
  [/(?<!\bto )\bcamp(s?)\b/g, "spawn marker$1"],
  [/\bCamp(s?)\b/g, "Spawn marker$1"],
  // Dread.
  [/\b(a|A|one|One) Dread\b(?! card)/g, "$1 Fog of War card"],
  [/\bTwo Dread\b/g, "Two Fog of War cards"],
  [/(?<![+\d])([2-9]|\d\d) Dread\b/g, "$1 Fog of War cards"],
  [/\bDread\b/g, "Fog of War"],
  // What a unit and its counter are called.
  [/\binfantry that captures it takes/g, "Riflemen who capture it take"],
  [/\b[Ii]nfantry captures/g, "Riflemen capture"],
  [/\b([Aa])n infantry/g, "$1 Riflemen"],
  [/\b[Ii]nfantry\b/g, "Riflemen"],
  [/\barchers\b/g, "machine gunners"],
  [/\bArchers\b/g, "Machine Gunners"],
  [/\bhero\b/g, "sniper"],
  [/\bHero\b/g, "Sniper"],
  [/\bSiege engine\b/g, "Mortar"],
  [/\b(?:siege )?engine\b/g, "mortar"],
  [/\bLieutenant\b/g, "Squad Leader"],
  [/\bRuler\b/g, "Platoon Sergeant"],
  [/^Captain$/g, "Platoon Guide"],
  [/\bYour host\b/g, "Your platoon"],
  [/\binitiative token/g, "initiative marker"],
  [/\btoken(s?)\b/g, "counter$1"],
  [/\bToken(s?)\b/g, "Counter$1"],
  [/\barmour\b/g, "base defence"],
  [/\bArmour\b/g, "Base defence"],
  [/\bReinforce(s|d?)\b/g, "Bolster$1"],
  [/\breinforc(?:e|ing)\b/g, "bolster"],
  [/\breinforces\b/g, "bolsters"],
  [/\breinforced\b/g, "bolstered"],
  // Giants: tanks.
  [/Only giants can be felled/g, "Only tanks can be hit this way"],
  [/\bfells\b/g, "knocks out"],
  [/\bGiant commander\b/g, "Tank Commander"],
  [/\bgiant(s?)\b/g, "tank$1"],
  [/\bGiant(s?)\b/g, "Tank$1"],
  // The ground, where it speaks of older times.
  [/Its palisade gives/g, "The town gives"],
  [/the town's wooden palisade/g, "the old walls of the town"],
  [/The long hall of a lord, with its wings and gardens/g, "A manor with its wings and gardens"],
  [/\bGreat hall\b/g, "Manor"],
  [/\bgreat hall\b/g, "manor"],
  [/\bHill fort\b/g, "Old fort"],
  [/\bhill fort\b/g, "old fort"],
  // In the log: "Riflemen A: Attack at Scouts B".
  [/\bAttack at\b/g, "Attack on"],
  [/\bSuppress at\b/g, "Suppress"],
];

const said = new Map<string, string>();
/** A text of the rules in the words of this world. What stands between { and } is a sign and no text (Coach.tsx). */
export function say(text: string): string {
  let out = said.get(text);
  if (out === undefined) {
    out = text
      .split(/(\{[^{}]*\})/)
      .map((part, i) => (i % 2 ? part : TERMS.reduce((t, [from, to]) => t.replace(from, to), part)))
      .join("");
    // Most texts come by again and again; now and then one with a number in it that does not.
    if (said.size > 4000) said.clear();
    said.set(text, out);
  }
  return out;
}

// ---------------------------------------------------------------- the cards

const FOG = {
  name: "Fog of War",
  blurb: () => "Orders that never arrive and maps that are wrong. No unit and no actions. It clogs your deck: your Scouts bring it with every tile they scout, and enemy Scouts who Conceal. You can only bid it (initiative 1) or discard it; your Scouts' Recon removes it from the game.",
  acts: {},
} satisfies Flavour;

/** What both sides have. `who`: how the texts call the soldiers of a side. */
const platoon = (who: string): Omit<Record<Look, Flavour>, "giantLight" | "giantHeavy"> => ({
  rifles: {
    name: "Riflemen",
    blurb: (q) => `${who} riflemen of squad ${q}. The only unit that can take control of an objective.`,
    acts: { move: "Move", shoot: "Attack", capture: "Control" },
  },
  pathfinder: {
    name: "Scouts",
    blurb: (q) => `${who} scouts of squad ${q}, a few hedgerows ahead of the rest. They scout the tiles that the others need, and spread Fog of War among the enemy.`,
    acts: { move: "Scout", shoot: "Attack", fix: "Recon", conceal: "Conceal" },
  },
  heavy: {
    name: "Machine Gunners",
    blurb: (q) => `The machine gun of squad ${q} and its crew. Its long bursts keep the enemy's heads down.`,
    acts: { move: "Move", shoot: "Attack", suppress: "Suppress" },
  },
  marksman: {
    name: "Sniper",
    blurb: () => "One soldier with a good rifle and a great deal of patience. Not part of a squad. Goes anywhere, scouted or not.",
    acts: { move: "Stalk", shoot: "Attack" },
  },
  mortar: {
    name: "Mortar",
    blurb: () => "A mortar and its crew. Not part of a squad. It does not attack a unit but a tile: first it takes aim, then its bombs fall on every unit there.",
    acts: { move: "Move", aim: "Target", blast: "Blast" },
  },
  giantCommander: {
    name: "Tank Commander",
    blurb: () => "Leads the tanks from an open hatch. Only one in the deck. No counter on the map.",
    acts: { reinforce: "Bolster", advance: "Advance" },
  },
  major: {
    name: "Platoon Sergeant",
    blurb: () => "Keeps the platoon together. Only one in the deck. No counter on the map.",
    acts: { reinforce: "Bolster", rally: "Command" },
  },
  captain: {
    name: "Platoon Guide",
    blurb: () => "Shows a unit the way. Only one in the deck. No counter on the map.",
    acts: { reinforce: "Bolster", guide: "Guide" },
  },
  adjutant: {
    name: "Squad Leader",
    blurb: (q) => `Leads squad ${q}. No counter on the map.`,
    acts: { reinforce: "Bolster", push: "Inspire" },
  },
  static: FOG,
});
const TANK_ACTS = { move: "Move", shoot: "Attack", suppress: "Suppress", fell: "AP Shell" };
const tank = (name: string, what: string): Flavour => ({
  name,
  blurb: () => `${what} Not part of a squad. Only the AP Shell (armour-piercing) of an enemy tank can hurt it, and nothing suppresses it.`,
  acts: TANK_ACTS,
});
const cards: Words["cards"] = {
  0: {
    ...platoon("American"),
    giantLight: tank("Stuart", "A light tank: thin steel, a small gun, and quicker than all the others."),
    giantHeavy: tank("Sherman", "One of two medium tanks, X and Y, the workhorses of the army."),
  },
  1: {
    ...platoon("German"),
    giantLight: tank("Panther", "A heavy tank with sloping armour: slow to get going, and harder than any other tank."),
    giantHeavy: tank("Panzer IV", "One of two medium tanks, X and Y, veterans of every front."),
  },
};

export const WW2: Words = {
  sides: [
    { ...SIDES[0], name: "US", full: "United States Army" },
    { ...SIDES[1], name: "Axis", full: "German Army" },
  ],
  giants: { one: ["a US tank", "an Axis tank"], many: ["US tanks", "Axis tanks"], all: "Tanks" },
  say,
  cards,
};

/** The battlefields by id: the same maps, on other ground. The places are real, the battles are the game's own. */
export const WW2_FIELDS: Record<string, Pick<Scenario, "name" | "blurb"> & Partial<Pick<Scenario, "fronts">>> = {
  crossroads: { name: "The Sunken Lane", blurb: "A small valley with a line of hills, a stream and the ruins of old farms. Quick to learn." },
  riverline: { name: "The Taute Fords", blurb: "A small valley cut by a shallow river with two old bridges." },
  walledtown: {
    name: "The Battle for Carentan",
    blurb: "Two platoons dug in at the edges of the woods, the town of Carentan between them behind its old walls. Each side has its own control markers to keep and a town to take.",
  },
  amonsul: {
    name: "Mont Castre – The Old Fort",
    blurb: "The Axis comes out of the west against Mont Castre. On the hilltop the US holds the ruins of an old fort, walled on its western side with a single gate below the summit and its broken watchtower. Each squad has a spawn marker of its own.",
  },
  brandywine: {
    name: "La Fière – The Merderet Bridge",
    blurb: "The Axis has crossed into the farmlands and stands on both banks of the Merderet, by the old stone bridge, but has taken control of nothing there yet. The US comes down from the estate and the farmstead in the north, its Sniper already behind the enemy lines by the manor in the south.",
    fronts: ["at the top, in the north, with the Sniper in the south", "on the river in the middle"],
  },
  osgiliath: {
    name: "Saint-Lô – The Streets by the Vire",
    blurb: "A town on both banks of the Vire. The Axis holds the quarters at the top, the US three forts on the heights at the bottom. Seven objectives in the streets between them belong to nobody. Each squad has a spawn marker of its own.",
  },
  entwash: {
    name: "Pontaubault – The Two Bridges",
    blurb: "The Axis has crossed the Sélune with two Panzer IVs and burns its way through the villages on the northern bank. The US comes up from the south to win back the bridges, the villages and the old manor. It does not come alone: a Sherman and a Stuart have come across the river.",
  },
  wold: {
    name: "Coutances – The Race through the Farms",
    blurb: "While the front breaks open in the south, a second force of the Axis has come down on the farms, a tank in its ranks. Scouts are cut off on the high ground. To reach them the US drives in from the west, a Stuart rolling ahead, but among the farms around the old manor the Axis comes to meet it. The front never stands still here, and neither do the spawn markers.",
  },
  helmsdeep: {
    name: "The Douve – The Flooded Meadows",
    blurb: "Fight through the wet meadows for the gate of the old fort and the ruined wall beside it. Both platoons approach the central fortifications from opposite ends of the valley.",
  },
  minastirith: {
    name: "Bastogne – The Ring",
    blurb: "The Axis has closed a ring around Bastogne. The US must break out and take back the gates and courts before the town falls; the Axis only has to hold its ground, or pin the defenders.",
  },
  moria: {
    name: "Cherbourg – Under the Fort",
    blurb: "The US must force a way through the tunnels under the fort above the harbour, by the bridge, the galleries or the stone doors, before the Axis closes them; the Axis only has to hold the halls, or pin the US. Missing tiles are shafts between the halls.",
  },
  rivendell: {
    name: "The Elle – The Wooded Banks",
    blurb: "Secure the crossings of the Elle and the wooded terraces on either bank. The shallow river can be forded under the usual movement rules.",
  },
  numenor: {
    name: "The Channel Island",
    blurb: "Contest the chief town, the harbours and the inland lookouts. The sea lies beyond the playable island; the two platoons land on opposite shores.",
  },  shipisland: {
    name: "Chef-du-Pont – The Causeway",
    blurb: "A long causeway through the flooded marshes, narrow as a ship, with an old fort halfway along it. Both platoons have reached it, one at each end, and neither left its machine guns behind: the Machine Gunners of both squads are there from the first turn, with a rise before them to fire from.",
  },
  forestroad: {
    name: "Hürtgen – The Forest Track",
    blurb: "A track through the dark of the Hürtgen Forest, with a ruined lodge in a clearing beside it. Where the track comes in from the west, the Snipers of both sides already lie in wait under the trees, one on each side of it: whoever steps onto the track there is seen by both.",
  },
  fourmeres: {
    name: "Son – The Landing Fields",
    blurb: "Bare landing fields with four dark ponds, a few mounds and the rubble of old farms. Almost nothing here gives cover, and both sides have brought a Mortar along: it stands on its mound from the first turn, and reaches most of the fields.",
  },
  brokencitadel: {
    name: "Brest – The Old City Wall",
    blurb: "The ruins of a town on the heights, its broken citadel on the hill in the middle of the old city wall. Both sides come with all they have: three squads are on the map from the first turn, with the Platoon Guide to lead them.",
  },
  stonering: {
    name: "Baraque de Fraiture – The High Moor",
    blurb: "A high moor with a bog, a wood of old pines and steep banks that no tank can climb. Each side keeps two farms of its own and wants the crossroads on the rise between them. A Sherman and a Panzer IV have come up with the platoons, and more may follow.",
  },
  eyotford: {
    name: "Hotton – The Island in the Ourthe",
    blurb: "The Ourthe is too deep for tanks, and it has one crossing: by the island in the middle of it, with its ruined mill. The US holds the dikes on one bank, its two tanks in the old fort behind them. The Axis holds the other bank, and its two tanks already stand at the water's edge. Whoever holds the island holds the crossing.",
  },
};

