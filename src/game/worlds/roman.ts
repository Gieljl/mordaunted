// The Roman world: the Batavian Revolt of the years 69 and 70, on the Rhine and
// the Waal round Noviomagus (Nijmegen), after Tacitus (Histories, books 4 and
// 5). It has the words of Middle-earth in the same places (engine/data.ts):
// same cards, same rules. Its emblems are in romanEmblems.tsx.
//
// A name of a side is one word in the singular ("the Revolt wins"). A card's
// name has to fit under its counter on a hex, also on a narrow phone: 14
// letters at most. No name stands for two things, but for the plain ones both
// worlds share (Spearmen, Herald, Catapult): worlds.test.ts checks it.
import { SIDES, type Scenario, type Words } from "../engine/data";

/** What the rules call a giant. */
const say = (text: string) => text.replace(/([Gg])iant(s?)\b/g, (_, g: string, s: string) => (g === "G" ? "C" : "c") + (s ? "olossi" : "olossus"));

export const ROMAN: Words = {
  sides: [
    { ...SIDES[0], name: "Revolt", full: "Batavian Revolt" },
    { ...SIDES[1], name: "Empire", full: "Roman Empire" },
  ],
  giants: { one: ["a Batavian colossus", "a Roman colossus"], many: ["Batavian colossi", "Roman colossi"], all: "Colossi" },
  say,
  cards: {
    0: {
      rifles: {
        name: "Spearmen",
        blurb: (q) => `Batavians of company ${q}: a wall of spears and shields. The only unit that can capture objectives.`,
        acts: { move: "March", shoot: "Strike", capture: "Raise Banner" },
      },
      pathfinder: {
        name: "River Riders",
        blurb: (q) => `Batavian riders of company ${q}, who swim a river in full arms. They open paths for the other units and spread Dread among the enemy.`,
        acts: { move: "Ford Ahead", shoot: "Ambush", fix: "Kindle Hope", conceal: "Harry" },
      },
      heavy: {
        name: "Frisians",
        blurb: (q) => `Frisian bowmen of company ${q}. Their arrow storms drive enemies into cover.`,
        acts: { move: "Shift", shoot: "Volley", suppress: "Arrow Storm" },
      },
      marksman: {
        name: "Veleda",
        person: true,
        blurb: () => "The seer of the Bructeri, who foretold the fall of the legions. Not part of a company. Walks where she will, without needing a path.",
        acts: { move: "Wander", shoot: "Omen" },
      },
      mortar: {
        name: "Stone Thrower",
        blurb: () => "A stone thrower, built as deserters from the legions taught it, and its crew. Not part of a company. It does not attack a unit but a hex: first it takes aim, then it hurls stones at every unit there.",
        acts: { move: "Reposition", aim: "Take Aim", blast: "Hurl Stones" },
      },
      giantLight: {
        name: "Battering Ram",
        blurb: () => "A ram under a roof of hides, quicker than the towers. Not part of a company. Only a Roman colossus's Splinter can hurt it, and nothing drives it into cover.",
        acts: { move: "Roll", shoot: "Strike", suppress: "Hurl Rocks", fell: "Break" },
      },
      giantHeavy: {
        name: "Oak Tower",
        blurb: () => "One of two towers, X and Y, of two storeys on wheels, slow to move and hard to stop. Not part of a company. Only a Roman colossus's Splinter can hurt it, and nothing drives it into cover.",
        acts: { move: "Roll", shoot: "Strike", suppress: "Hurl Rocks", fell: "Break" },
      },
      giantCommander: {
        name: "Tower Builder",
        blurb: () => "A deserter from the legions who knows how to build in timber. Only one in the deck. No token on the map.",
        acts: { reinforce: "Cut Timber", advance: "Heave" },
      },
      major: {
        name: "Civilis",
        person: true,
        blurb: () => "Julius Civilis, the one-eyed prince who leads the revolt. Only one in the deck. No token on the map.",
        acts: { reinforce: "Call the Tribes", rally: "Sound the Horns" },
      },
      captain: {
        name: "Brinno",
        person: true,
        blurb: () => "Leader of the Cananefates, chosen by being lifted on a shield. Only one in the deck. No token on the map.",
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
          "Fear and doubt. No unit and no actions. It clogs your deck: your River Riders' new paths bring it, and enemy Trackers who Spread Fear. You can only bid it (initiative 1) or discard it; your River Riders' Kindle Hope removes it from the game.",
        acts: {},
      },
    },
    1: {
      rifles: {
        name: "Legionaries",
        blurb: (q) => `Legionaries of company ${q}, shield to shield. The only unit that can capture objectives.`,
        acts: { move: "March", shoot: "Thrust", capture: "Raise Banner" },
      },
      pathfinder: {
        name: "Trackers",
        blurb: (q) => `Trackers of company ${q}, who leave the print of their nailed boots. They open paths for the other units and spread Dread among the enemy.`,
        acts: { move: "Scout Ahead", shoot: "Skirmish", fix: "Discipline", conceal: "Spread Fear" },
      },
      heavy: {
        name: "Scorpions",
        blurb: (q) => `Crews of company ${q} with scorpions, the bolt throwers of the legions. Their hail of bolts drives enemies into cover.`,
        acts: { move: "Shift", shoot: "Bolts", suppress: "Hail of Bolts" },
      },
      marksman: {
        name: "Augur",
        blurb: () => "A priest who reads the will of the gods, his head covered. Not part of a company. Walks where he will, without needing a path.",
        acts: { move: "Stride", shoot: "Ill Omen" },
      },
      mortar: {
        name: "Catapult",
        blurb: () => "A catapult of the legion and its crew. Not part of a company. It does not attack a unit but a hex: first it takes aim, then it hurls fire at every unit there.",
        acts: { move: "Reposition", aim: "Take Aim", blast: "Hurl Fire" },
      },
      giantLight: {
        name: "Elephant",
        blurb: () => "A war elephant, brought from far away: slow, and harder than any other colossus. Not part of a company. Only a Batavian colossus's Break can hurt it, and nothing drives it into cover.",
        acts: { move: "Lumber", shoot: "Trample", suppress: "Trumpet", fell: "Splinter" },
      },
      giantHeavy: {
        name: "Siege Tower",
        blurb: () => "One of two siege towers of the legion, X and Y, on wheels. Not part of a company. Only a Batavian colossus's Break can hurt it, and nothing drives it into cover.",
        acts: { move: "Roll", shoot: "Strike", suppress: "Hurl Rocks", fell: "Splinter" },
      },
      giantCommander: {
        name: "Camp Prefect",
        blurb: () => "The officer who keeps the engines of the camp. Only one in the deck. No token on the map.",
        acts: { reinforce: "Roll Out", advance: "Haul" },
      },
      major: {
        name: "Cerialis",
        person: true,
        blurb: () => "Petillius Cerialis, the general Rome sent to end the revolt. Only one in the deck. No token on the map.",
        acts: { reinforce: "Summon the Legions", rally: "Trumpets" },
      },
      captain: {
        name: "Legate",
        blurb: () => "Commander of a legion. Only one in the deck. No token on the map.",
        acts: { reinforce: "Muster", guide: "Drive" },
      },
      adjutant: {
        name: "Centurion",
        blurb: (q) => `Centurion of company ${q}. No token on the map.`,
        acts: { reinforce: "Summon", push: "Vine Staff" },
      },
      static: {
        name: "Dread",
        blurb: () =>
          "Fear and doubt. No unit and no actions. It clogs your deck: your Trackers' new paths bring it, and enemy River Riders who Harry you. You can only bid it (initiative 1) or discard it; your Trackers' Discipline removes it from the game.",
        acts: {},
      },
    },
  },
};

/** The battlefields by id: the same maps, on other ground. */
export const ROMAN_FIELDS: Record<string, Pick<Scenario, "name" | "blurb"> & Partial<Pick<Scenario, "fronts">>> = {
  crossroads: { name: "The Old Crossroads", blurb: "A small vale with a line of hills, a stream and the ruins of old watchtowers. Quick to learn." },
  riverline: { name: "The River Fords", blurb: "A small vale cut by a shallow river with two old bridges." },
  walledtown: {
    name: "The Battle for Noviomagus",
    blurb: "Two hosts dug in at the forest edges, the town of Noviomagus between them behind its wooden palisade. Each side has its own banners to keep and a town to take.",
  },
  amonsul: {
    name: "Vetera – The Broken Camp",
    blurb: "The Empire comes out of the west against Vetera. On the hilltop the Revolt holds the ruined camp of the legions, walled on its western side with a single gate below the summit and its broken watchtower. Each company has a camp of its own.",
  },
  brandywine: {
    name: "Nabalia – The Broken Bridge",
    blurb: "The Empire has crossed into the farmlands and stands on both banks of the Nabalia, by the old bridge where this war will one day end, but has raised no banner there yet. The Revolt comes down from the estate and the farmstead in the north, Veleda already behind the enemy lines by the great hall in the south.",
    fronts: ["at the top, in the north, with Veleda in the south", "on the river in the middle"],
  },
  osgiliath: {
    name: "The Hunerberg – The Forts above the Waal",
    blurb: "A town on both banks of the Waal. The Empire holds the quarters at the top, the Revolt three forts on the heights at the bottom. Seven banners stand unclaimed in the streets between them. Each company has a camp of its own.",
  },
  entwash: {
    name: "Vada – The Two Bridges",
    blurb: "The Empire has crossed the Waal with two great towers and burns its way through the villages on the northern bank. The Revolt comes up from the south to win back the bridges, the villages and the old hall. It does not come alone: an Oak Tower and a Battering Ram have come down the river on rafts, slow to build, and ready now.",
  },
  wold: {
    name: "Arenacum – The March of the Towers",
    blurb: "While the Revolt strikes at four camps in one day, a second host of the Empire has come down on Arenacum, a tower in its ranks. Riders are cut off on the high downs. To reach them the Revolt drives in from the west, a Battering Ram rolling ahead, but among the farms around the old hall the Empire comes to meet it. The front never stands still here, and neither do the camps.",
  },
  helmsdeep: {
    name: "Carvium – The Dam of Drusus",
    blurb: "Fight through the wet meadows for the gate of Carvium and the ruined wall by the dam. Both hosts approach the central fortifications from opposite ends of the vale.",
  },
  minastirith: {
    name: "Batavodurum – The Burning Town",
    blurb: "The Empire lays siege to Batavodurum, and the fires have started. The Revolt must break out and take back the gates and courts before the siege closes; the Empire only has to hold its ground, or pin the defenders.",
  },
  moria: {
    name: "The Holdeurn – The Kilns of the Tenth",
    blurb: "The Revolt must force a way through the potteries of the Tenth Legion, by the bridge, the drying sheds or the great kilns, before the Empire closes them; the Empire only has to hold the halls, or pin the Revolt. Missing hexes are clay pits between the halls.",
  },
  rivendell: {
    name: "Groesbeek – The Aqueduct",
    blurb: "Secure the crossings of the stream that feeds the aqueduct, and the wooded terraces on either bank. The shallow water can be forded under the usual movement rules.",
  },
  numenor: {
    name: "The Island – Land of the Batavi",
    blurb: "Contest the chief town, the landing places and the inland watchposts. The great rivers lie beyond the playable island; the two hosts muster on opposite shores.",
  },  shipisland: {
    name: "Grinnes – The Narrow Bank",
    blurb: "A long spit of land between the Waal and the Maas, narrow as a ship, with an old fort amidships. Both hosts have landed, one at each end, and neither came without its shooters: the Frisians and the Scorpions are ashore from the first turn, with a hill before them to shoot from.",
  },
  forestroad: {
    name: "The Ketelwald – The Road to Vetera",
    blurb: "A road through the dark of the Ketelwald, with a ruined hall in a glade beside it. Where the road comes in from the west, Veleda and the Augur already lie in wait under the trees, one on each side of it: whoever steps onto the road there is seen by both.",
  },
  fourmeres: {
    name: "Mook – The Open Heath",
    blurb: "A bare heath with four dark meres, a few mounds and the broken stone of older wars. Almost nothing here gives cover, and both sides have dragged an engine along: the Stone Thrower and the Catapult stand on their mounds from the first turn, and reach most of the heath.",
  },
  brokencitadel: {
    name: "Gelduba – The Burnt Fort",
    blurb: "The ruins of a fort on the high bank of the Rhine, its burnt headquarters on the hill in the middle of the old rampart. Both sides come with all they have: three companies take the field from the first turn, Brinno and the Legate at their head.",
  },
  stonering: {
    name: "Elst – The Temple on the Mound",
    blurb: "Flat fields with a marsh, a sacred wood and river dunes too steep for any colossus. Each side keeps two altars of its own and wants the temple on the mound between them. An Oak Tower and a Siege Tower have rolled up with the hosts, and more may follow.",
  },
  eyotford: {
    name: "Ceuclum – The Ford on the Maas",
    blurb: "The Maas is too deep for colossi, and it has one ford: by the island in the middle of it, with its ruined toll house. The Revolt holds the dikes on the near bank, its two colossi in the fort behind them. The Empire holds the far bank, and its two colossi already stand at the water's edge. Whoever holds the island holds the crossing.",
  },
};
