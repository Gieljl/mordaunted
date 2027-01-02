import banner from "./newsPictures/banner.webp";
import hand from "./newsPictures/hand.webp";
import open from "./newsPictures/open.webp";
import status from "./newsPictures/status.webp";
import tilesAbove from "./newsPictures/tilesAbove.webp";
import tilesWoodcut from "./newsPictures/tilesWoodcut.webp";

/**
 * What's new: the important news of each release, newest first. A player who
 * opens the game after an update sees, once, the releases they have not seen
 * yet. Add an entry only for news worth a popup (a new battlefield, rules that
 * change, a big new feature); fixes and small touches need none, and then the
 * update shows nothing. A fix worth telling can go along in such an entry.
 *
 * Write the notes as they were true on the day: they are history, so they do
 * not follow later changes to the rules.
 */
export interface Release {
  /** The release's date (YYYY-MM-DD), with a letter after it for a second release that day. Never changed once out. */
  id: string;
  title: string;
  /** The date as shown. */
  date: string;
  items: NewsItem[];
  /** A major update: said above its title, with a line on what it is about and screenshots before the items. */
  major?: { intro: string; pictures: NewsPicture[] };
}

/** A screenshot of the change (750 x 400, in newsPictures/), with what it shows. */
export interface NewsPicture {
  src: string;
  alt: string;
  title: string;
  text: string;
}

/**
 * What a line of news is about, shown as a label before it: something new
 * (a battlefield, a unit, a feature), something that works or reads better,
 * a rule that works differently now, or a mistake put right.
 */
export type NewsTag = "new" | "improved" | "changed" | "fixed";

export const NEWS_TAG_NAME: Record<NewsTag, string> = { new: "New", improved: "Improved", changed: "Changed", fixed: "Fixed" };

export interface NewsItem {
  tag: NewsTag;
  text: string;
}

export const RELEASES: Release[] = [
  {
    id: "2027-01-02",
    title: "The reserves lie beside the board",
    date: "2 January 2027",
    items: [
      { tag: "new", text: "The reserves of both sides lie on the table, as in the board game: the Alliance's left of the board, the Shadow's right, each under its score and its piles. Each card has a stack of its own, with how many are left of it." },
      { tag: "new", text: "Cards stick out at both edges of the map, a little under the piles. Tap them, or swipe from that edge, and the map goes to that reserve; the arrow at the other edge goes back." },
      { tag: "new", text: "Or drag and zoom the map there yourself, as to any part of the table. Tap a stack to read what its card does." },
      { tag: "improved", text: "Show the whole map shows the board alone, as it did: the reserves lie just out of sight then." },
    ],
  },
  {
    id: "2027-01-01b",
    title: "The map zooms in on a hex",
    date: "1 January 2027",
    items: [
      { tag: "changed", text: "Tap a hex with units and the map itself zooms in on it, until each unit is large enough to read and to tap. Tap beside it and the map lies as it lay." },
      { tag: "improved", text: "The large hex is the hex of the map: its units stand as they stand there, each mark lies by its own place, and the ground keeps its colours." },
      { tag: "improved", text: "From one hex to the next takes one tap: tap another hex with units and the map goes on to that one." },
      { tag: "new", text: "Rather have the hex alone come out of the map, as it did? Choose Hex only in Settings, under Look, Zoom on a hex." },
    ],
  },
  {
    id: "2027-01-01",
    title: "New tiles on the map",
    date: "1 January 2027",
    major: {
      intro: "The tiles of the map are drawn anew, for the first time since the game began. The rules stay the same, and battles in progress go on.",
      pictures: [
        {
          src: tilesAbove,
          alt: "A walled town with orchards, farms and grain fields round it, all seen from straight above",
          title: "Seen from above",
          text: "Woods, villages, farmland and hills fill their whole tile, and no two tiles are the same. This is what everyone starts with.",
        },
        {
          src: tilesWoodcut,
          alt: "The same part of the map as a woodcut: the houses, the trees and the tower of the town stand upright",
          title: "Or as a woodcut",
          text: "Rather see trees and houses standing upright? Choose Woodcut in Settings, under Look, Tiles.",
        },
      ],
    },
    items: [
      { tag: "improved", text: "The rulebook, the tutorial and the small maps in Camp show the new tiles too, in the way you chose." },
      { tag: "improved", text: "Roads stay clear: trees and houses stand beside them. A dense forest is darker than open woods, so you can tell them apart at a glance." },
    ],
  },
  {
    id: "2026-12-31b",
    title: "Six new battlefields",
    date: "31 December 2026",
    items: [
      { tag: "new", text: "Six battlefields more. On each of them something is on the map from the first turn that you have to call in elsewhere." },
      { tag: "new", text: "The Ship Island: a narrow island with a fort, and the archers of both companies ashore. The Forest Road: both heroes lie in wait by the same stretch of road. The Four Meres: a bare plain within reach of both siege engines." },
      { tag: "new", text: "The Broken Citadel: all three companies and both senior commanders from the start. The Stone Ring and The Ford at the Eyot: giants always take part, one with each host on the moors, two on each bank of the river." },
      { tag: "new", text: "Choosing a battlefield: what it is like stands under it, and Forces shows what both sides start with and what they have in reserve." },
      { tag: "new", text: "Labels on the battlefields: Original for the six after a scenario of the board game, Giants where giants always take part." },
    ],
  },
  {
    id: "2026-12-31a",
    title: "History is heard",
    date: "31 December 2026",
    items: [
      { tag: "improved", text: "History has sound: every order you look back at is heard as it plays out again, also when you step back. An order you leave stops at once." },
    ],
  },
  {
    id: "2026-12-30h",
    title: "A sound for everything you see",
    date: "30 December 2026",
    items: [
      { tag: "new", text: "Every weapon has a sound of its own, in every world: bows, spears and stone throwers in Middle-earth and the Roman world, and rifles, machine guns, mortars and tanks in 1944." },
      { tag: "new", text: "Each world has its own calls for a new round, fresh troops, a banner and the end of a battle: horn and war drum, the cornu of the legions with a hand drum, or whistle and snare." },
      { tag: "improved", text: "The dice are heard each time they touch the table. A unit that goes off the board is heard as it is flung away and as it lands beside it, and a horn sounds as its banner is up." },
      { tag: "improved", text: "Blows, steps and drums are heard on a phone too. Most of them were too low for its small loudspeaker." },
      { tag: "new", text: "A card you pick up and an order you give have a sound, and two notes tell you that it is your move. While you were away is no longer silent." },
      { tag: "fixed", text: "A battle could stay silent after another one, and an online battle that opened played the sound of its last order. A Blast is heard as one throw, as it is seen." },
      { tag: "fixed", text: "With the animations off, or on a device that asks for no movement, a sound no longer comes later than what it belongs to." },
    ],
  },
  {
    id: "2026-12-30g",
    title: "Units join when you play them",
    date: "30 December 2026",
    items: [
      { tag: "changed", text: "Cards from your reserve only go to your discard pile, as in Undaunted. A unit that is not on the map comes to its camp once you play one of its cards, no longer at once. This holds for Call the Banners, Muster, Summon and every other order that brings in cards." },
      { tag: "changed", text: "Battles that are under way go over to this too, on this device and online, from their next order on. The same goes for the cards you play, which now go to your discard pile when your turn ends in every battle. Units that are on the map stay there." },
      { tag: "improved", text: "The card of a unit that is off the map says that it starts at its camp." },
    ],
  },
  {
    id: "2026-12-30f",
    title: "Every card has its way",
    date: "30 December 2026",
    items: [
      { tag: "improved", text: "The first die that hits decides an attack, which lands at once. The dice after it no longer hold it up." },
      { tag: "improved", text: "A card that is lost comes from the hand or the pile where it lay, and is destroyed at its unit." },
      { tag: "improved", text: "What the enemy takes from its reserve, its Dread and its bid fall onto its discard pile one by one. Before, only the number changed." },
      { tag: "improved", text: "At the end of your turn the cards you played go to your discard pile as one stack." },
      { tag: "improved", text: "New cards come out of the draw pile one by one, and the number on it goes down with them. When it runs out you see the discard pile slide onto it." },
    ],
  },
  {
    id: "2026-12-30e",
    title: "A place for the cards you play",
    date: "30 December 2026",
    items: [
      { tag: "new", text: "The cards you play lie beside your hand during your turn. Tap them to look at them." },
      { tag: "changed", text: "When your turn ends they go to your discard pile together, as in Undaunted. From then on a hit can take them. Before, they were safe until the end of the round. Battles that are under way keep the old rule." },
      { tag: "new", text: "You see the enemy's cards too: its draw pile, its discard pile (closed) and the cards it plays this turn. Tap those to look at them." },
      { tag: "changed", text: "The piles of both sides lie beside each other at the top of the map. Its buttons stand in one column at the bottom right, all as large and without words; the Button guide in Settings names them." },
      { tag: "changed", text: "On a phone messages and the dice of an attack come at the foot of the map, in the middle. They move up above an open card." },
      { tag: "fixed", text: "The piles, your hand and Forces no longer give an attack away: a card that is hit stays where it lay until the dice lie still." },
    ],
  },
  {
    id: "2026-12-30d",
    title: "1944",
    date: "30 December 2026",
    items: [
      { tag: "new", text: "A third theme: 1944. US against Axis, with Riflemen, Scouts, Machine Gunners, a Sniper, a Mortar and tanks. Choose it in Settings, under Look." },
      { tag: "new", text: "In 1944 the rules speak its language too: tiles, squads, supply and Fog of War, in the rulebook, the tutorial and the log. The rules themselves stay the same." },
      { tag: "new", text: "The battlefields are the same, under other names, and the attacks and the battle music are its own. A battle that goes on changes along; online each player keeps their own theme." },
    ],
  },
  {
    id: "2026-12-30b",
    title: "The dice roll",
    date: "30 December 2026",
    items: [
      { tag: "new", text: "The dice of an attack roll over the battlefield, large, and come to rest one after the other: a hit turns red, a miss stays pale. Under them stands which numbers hit." },
      { tag: "improved", text: "What came of an attack is told when its last die lies, and the attack lands on the map at that moment." },
      { tag: "improved", text: "In History the dice of an attack roll again, on a phone too. The rulebook and the tutorial show the same dice." },
    ],
  },
  {
    id: "2026-12-30",
    title: "The Roman theme",
    date: "30 December 2026",
    items: [
      { tag: "new", text: "Play the Batavian revolt against Rome, round Nijmegen in the year 69: choose Roman in Settings, under Look. It has its own names, pictures and battle music, with the same rules. You can switch during a battle too." },
      { tag: "improved", text: "Your battles in Camp stand in groups, with the ones that wait for your move on top. Each shows which side you lead and who you play against." },
      { tag: "improved", text: "Tap a hex and it comes out of the map, large enough to read its units and to tap the one you want, also as the target of an attack." },
      { tag: "improved", text: "An order that waits for Confirm is printed on its card, with one sentence on what it comes down to." },
      { tag: "new", text: "The rulebook has a chapter on companies: a card with a letter orders only the unit with the same letter." },
      { tag: "changed", text: "The two heavy giants of a side have one name now, with a letter to tell them apart: Oak Ent X and Y, and Stone Troll X and Y." },
      { tag: "improved", text: "On a phone fewer hexes lie under your card piles, and in the dark theme the hex you chose is easier to see." },
    ],
  },
  {
    id: "2026-12-29b",
    title: "Back to the battle",
    date: "29 December 2026",
    items: [
      { tag: "improved", text: "Back in an online battle, what happened while you were away plays out and the battle then goes on by itself: nothing to close." },
      { tag: "improved", text: "Tap a card in your hand while you look back in History, and you are back in the battle with that card open." },
      { tag: "fixed", text: "A card you play lands on your discard pile and stays in sight there. Its number now counts the cards played this round too." },
      { tag: "improved", text: "Pinned stands over the score of the side without infantry. Tap the score to read what it means." },
    ],
  },
  {
    id: "2026-12-29",
    title: "Banners and reserves",
    date: "29 December 2026",
    items: [
      { tag: "new", text: "Raise Banner is seen on the battlefield: the banner goes up, then the score counts, and only then does a won battle end." },
      { tag: "improved", text: "Cards from the reserve are picked on the order itself, with the battlefield in view. Tap a card again for one more of it." },
      { tag: "improved", text: "The Ent Elder has one Rouse button: choose the Ent on its hex." },
      { tag: "improved", text: "Forces shows both armies side by side, with the cards of every unit: in play, in reserve and lost." },
      { tag: "improved", text: "A new round starts sooner after an attack." },
    ],
  },
  {
    id: "2026-12-28b",
    title: "Find players",
    date: "28 December 2026",
    items: [
      { tag: "new", text: "Find players, on the homepage and under Online in Camp: it takes you to whoever waits for an opponent, or puts a battle of your own in the waiting room." },
      { tag: "new", text: "The homepage shows how many battles are in progress, and how many were played this week." },
    ],
  },
  {
    id: "2026-12-28",
    title: "One set of signs",
    date: "28 December 2026",
    items: [
      { tag: "improved", text: "The rulebook, Settings, Forces, History and the chat have a new sign, cut like the ones on the cards, and it is the same wherever you meet it." },
      { tag: "changed", text: "On a phone the buttons on the map have their name under the sign during a battle too, as they had in History." },
      { tag: "improved", text: "Buttons, tabs and choices are easier to read: only titles, names and the main button keep the old letters." },
      { tag: "fixed", text: "The clock and the score no longer shift as their digits change, and the 1 in a title no longer looks like an I." },
    ],
  },
  {
    id: "2026-12-27j",
    title: "One table, one kind of sheet",
    date: "27 December 2026",
    items: [
      { tag: "improved", text: "The chat, the discard pile, the details of a card and, on a phone, Forces now slide up over the map in the same way. Close one with the cross or a tap on the map: the card you had chosen is still waiting." },
      { tag: "changed", text: "The details of a card no longer cover the whole battle, so you can read them beside the map." },
      { tag: "improved", text: "The bars, sheets and buttons are printed flat, without the grain and the dark edges." },
      { tag: "fixed", text: "On a phone on its side the field to write a chat message no longer falls off the screen." },
    ],
  },
  {
    id: "2026-12-27i",
    title: "More room on a computer",
    date: "27 December 2026",
    items: [
      { tag: "improved", text: "On a computer the messages of a battle stand in the bar above the map, so they no longer cover hexes." },
      { tag: "improved", text: "On a wide screen your hand lies in the middle under the map. The other cards make room for the one you choose, and you can still tap them." },
      { tag: "improved", text: "On a computer the map goes back to its place after it made room for a card or an attack, and Forces has the whole height of the screen." },
    ],
  },
  {
    id: "2026-12-27h",
    title: "Start a battle in one tap",
    date: "27 December 2026",
    items: [
      { tag: "improved", text: "In Camp the button that starts a battle is always in sight, with the battlefield, your army and the opponent beside it." },
      { tag: "new", text: "Camp remembers what you picked for the last battle, so the next one is one tap away." },
      { tag: "changed", text: "Skirmish and Online ask the same things in the same order: battlefield, army, opponent." },
    ],
  },
  {
    id: "2026-12-27g",
    title: "The end of a battle",
    date: "27 December 2026",
    items: [
      { tag: "new", text: "A battle ends with a screen of its own, in the place of your hand: your banner raised or fallen, the score, how long it took and the order that decided it. Last order in History goes back to that order." },
      { tag: "improved", text: "Close it to look at the battlefield, and tap the outcome in the bar at the top to open it again." },
    ],
  },
  {
    id: "2026-12-27f",
    title: "Red is the Shadow",
    date: "27 December 2026",
    items: [
      { tag: "improved", text: "Red now means the Shadow, a hit, or something you cannot undo. Titles are in ink, and what you have chosen has a brown line." },
      { tag: "improved", text: "The dark theme is the same table by candlelight: warm brown in place of night blue." },
      { tag: "fixed", text: "In the dark theme you can read the number of the cover when you attack." },
    ],
  },
  {
    id: "2026-12-27e",
    title: "Play with the phone on its side",
    date: "27 December 2026",
    items: [
      { tag: "improved", text: "With the phone on its side the map has the whole height of the screen: its hexes are twice as wide. The scores and your hand stand beside it, and a card you choose opens there too, not over the map." },
      { tag: "improved", text: "In History the log also stands beside the map with the phone on its side." },
    ],
  },
  {
    id: "2026-12-27d",
    title: "The rules in four pictures",
    date: "27 December 2026",
    items: [
      { tag: "improved", text: "The homepage and the rulebook show the rules in one strip of real cards, hexes and units: bid, give orders, lose cards, raise banners." },
      { tag: "improved", text: "On a computer the homepage has a larger board and larger cards." },
      { tag: "fixed", text: "In the dark theme you can read the letter of its company on every unit and camp." },
    ],
  },
  {
    id: "2026-12-27c",
    title: "Shorter settings",
    date: "27 December 2026",
    items: [
      { tag: "improved", text: "Settings has a tab for each kind: Look, Sound and Online, and during a battle its control rule under Battle. What a setting or a choice in the camp does is said in one sentence." },
      { tag: "improved", text: "The guide to the buttons, in Settings and in the rulebook, has one sentence for each button." },
      { tag: "changed", text: "Back up your battles is in the camp now, under Battles. Open a link is there too, and Add to Home Screen is in the menu." },
    ],
  },
  {
    id: "2026-12-27b",
    title: "Play without a connection",
    date: "27 December 2026",
    items: [
      { tag: "new", text: "The game also opens without a connection, on a plane for example: against the computer, pass and play, or the tutorial. Open it once while you are online and it is ready." },
      { tag: "new", text: "After a battle against the computer or on one device, Play again starts the same battle anew, with new cards and dice." },
      { tag: "fixed", text: "With the phone on its side, the buttons on the map no longer lie over each other." },
    ],
  },
  {
    id: "2026-12-27",
    title: "A new battle screen",
    date: "27 December 2026",
    major: {
      intro: "The whole battle screen is new: real playing cards, new icons and a clear view of whose move it is. The rules stay the same, and battles in progress go on.",
      pictures: [
        {
          src: hand,
          alt: "A hand of four playing cards below the map, with the draw and discard pile on the map",
          title: "Real playing cards",
          text: "Your hand has a picture on every card and its initiative in the corner. The draw and discard pile lie on the map, unless you chose another place in Settings.",
        },
        {
          src: open,
          alt: "An open Rangers card with its actions as stamps",
          title: "The actions are on the card",
          text: "Tap a card, or swipe it up, and it opens. Every action is a stamp with a new icon, the same for both sides. Swipe it down to put it back.",
        },
        {
          src: status,
          alt: "The bar under the scores: You, play a card; Shadow, done",
          title: "See whose move it is",
          text: "Under each score stands what that side is doing, with the round in the middle. Online you also see the time left for a move. The map no longer shifts.",
        },
        {
          src: banner,
          alt: "A blue message over the map: Banner raised, Spearmen A, worth 2 VP",
          title: "Messages at a glance",
          text: "What was done, what came of it and the dice. When a banner goes up or a unit is routed or leaves the board, the message takes the colour of that side.",
        },
      ],
    },
    items: [
      { tag: "improved", text: "Back in an online battle, History opens at the first order you missed and plays what happened while you were away. Pause it, step through it, or tap To battle to go to your move." },
      { tag: "changed", text: "Your other online battles are in the menu now, in place of a button of their own. A number on the menu button says how many wait for you: your move, or a new chat message." },
      { tag: "improved", text: "The rulebook, the tutorial, Details and the look into your discard pile show the same cards and stamps." },
      { tag: "improved", text: "The rulebook and the tutorial say more exactly how Dread gets into your deck and what a unit in cover can still do." },
      { tag: "improved", text: "Popups are lighter, and in the log of History a brown frame marks the order that is on the map." },
    ],
  },
  {
    id: "2026-12-26c",
    title: "Look back at the battle",
    date: "26 December 2026",
    items: [
      { tag: "new", text: "History takes the place of Analyse and Log. It opens the map at the last order, and the arrows go through the battle one order at a time." },
      { tag: "new", text: "There you can turn on a timeline with every hit and banner, with a frame to drag through the battle, and the whole log. Tap a line to see that moment on the map. The game remembers what you turned on." },
      { tag: "improved", text: "While you look back, a dark bar shows that this is not the battle as it is now." },
      { tag: "improved", text: "Every sign on a button is now drawn, so it looks the same on every phone." },
      { tag: "improved", text: "The menu now opens like every other popup, in the middle of the screen with the battle dimmed behind it." },
      { tag: "improved", text: "The buttons on the map have icons in one style: Forces, History, Timeline, Log, Chat, 3D, the compass and zoom." },
      { tag: "improved", text: "The tutorial, the rulebook and its guide to the buttons tell about all of this, and about Undo and the rematch." },
    ],
  },
  {
    id: "2026-12-26b",
    title: "One set of buttons",
    date: "26 December 2026",
    items: [
      { tag: "improved", text: "What a card can do is now a tile with its icon on brown, so you no longer take it for a button like Confirm." },
      { tag: "improved", text: "Buttons, choices and menus look the same everywhere: a brown plate is the main button, a red line marks what you chose, and an arrow opens something." },
      { tag: "changed", text: "The i on a chosen card is now a button that says Details." },
      { tag: "changed", text: "Ending a battle and resigning have a red button, because you cannot take them back." },
    ],
  },
  {
    id: "2026-12-26",
    title: "New emblems and a calmer look",
    date: "26 December 2026",
    items: [
      { tag: "new", text: "Every unit and card has a new emblem, the same on the cards, the map and in the rulebook." },
      { tag: "new", text: "The homepage starts at the table: pick Skirmish, Online or the tutorial from your hand, or continue your battle." },
      { tag: "improved", text: "The battle log is easy to scan: a heading for every round, a row for every order, and how it ended on the right." },
      { tag: "changed", text: "The camp has a menu, with What's new, About and how to put Mordaunted on your Home Screen. You find them in the menu of a battle too, no longer in Settings." },
      { tag: "improved", text: "Fewer frames and less text around the buttons, in the camp, the settings and the battle." },
    ],
  },
  {
    id: "2026-12-25",
    title: "The waiting room, rematches and Undo",
    date: "25 December 2026",
    items: [
      { tag: "new", text: "No opponent at hand? The Online tab has a waiting room: take a battle that stands there, or start one against anyone and wait for a player to join." },
      { tag: "new", text: "Undo takes back an order that showed you nothing new: a march, a banner or a card you fell back, as long as no dice rolled, no card was drawn and your turn is not over. Offline and online." },
      { tag: "new", text: "Lead the Shadow against the computer: pick your army when you start a skirmish." },
      { tag: "new", text: "After an online battle, ask for a rematch with one tap. The sides are swapped." },
      { tag: "improved", text: "Come back to an online battle and you see what your opponent did while you were away, order by order." },
    ],
  },
  {
    id: "2026-12-24c",
    title: "Turn the map round",
    date: "24 December 2026",
    items: [
      { tag: "changed", text: "You always play up the screen now, also as the Shadow: your own side starts at the bottom of the map. Where the sides face each other from west and east, the map lies as before." },
      { tag: "new", text: "A compass on the map turns it round, flat and on the 3D table. Its red needle points north." },
    ],
  },
  {
    id: "2026-12-24b",
    title: "The Entwash and the Wold leave beta",
    date: "24 December 2026",
    items: [
      { tag: "changed", text: "The Entwash – The Two Bridges and The Wold – The March of the Ents are no longer in beta. You find them further to the front of the battlefields, before the ones in beta." },
    ],
  },
  {
    id: "2026-12-24",
    title: "Reinforcements: Ents and trolls",
    date: "24 December 2026",
    items: [
      { tag: "new", text: "Start a battle with Reinforcements and giants take the field: Ents for the Alliance, trolls for the Shadow. Each side finds three giants and their commander in its reserve; the battlefields themselves do not change. The Ents have a quick one, the trolls the mighty Olog. It works on every battlefield, offline and online." },
      { tag: "new", text: "Only a giant can hurt a giant, and nothing drives one into cover. A fist marks every giant and the one attack that hurts it. But giants raise no banners and cannot enter a walled town. The rulebook has a chapter on them." },
      { tag: "new", text: "Two battlefields where the giants always march. The Entwash – The Two Bridges: win back the villages and the bridges from the Shadow and its trolls. The Wold – The March of the Ents: both sides drive for the old hall, and the Ruler and the Captain can move their camp. Both are in beta." },
      { tag: "new", text: "Hexes with a red sign are closed to giants: soft river banks, old forests and steep downs." },
    ],
  },
  {
    id: "2026-12-23",
    title: "Brandywine Bridge",
    date: "23 December 2026",
    items: [
      { tag: "fixed", text: "Brandywine Bridge starts as its scenario does: only the Alliance's estate and farmstead fly banners. The bridge, both banks and Brandy Hall start neutral, so the Shadow starts with 0 victory points. Battles already under way keep their banners." },
    ],
  },
  {
    id: "2026-12-22b",
    title: "Attacks you can see, and a 3D table",
    date: "22 December 2026",
    items: [
      { tag: "new", text: "Every attack plays out on the map: spears and arrows fly, the wizard's lightning strikes, siege engines hurl stones and fire. A unit that is hit loses a card before your eyes. Settings can switch this off." },
      { tag: "new", text: "The 3D button on the map lays the battle out on a table. Turn it, tilt it, slide it and zoom in; you give your orders there as on the flat map." },
      { tag: "improved", text: "Units are wooden counters now, as thick as a poker chip. Settings still has the flat ones." },
      { tag: "fixed", text: "The map no longer gives an attack's outcome away while the dice still roll." },
    ],
  },
  {
    id: "2026-12-22a",
    title: "Your draw and discard pile",
    date: "22 December 2026",
    items: [
      { tag: "new", text: "Your draw and discard pile lie beside your hand, with the number of cards in each. Tap the discard pile to look through it, and tap a card there to read what it does. The cards you played this round are listed apart." },
      { tag: "new", text: "Settings has two other places for the piles: on the map, or in a bar above your hand that shows at a glance what you discarded." },
    ],
  },
  {
    id: "2026-12-21h",
    title: "A shorter rulebook, in pictures",
    date: "21 December 2026",
    items: [
      { tag: "improved", text: "The rulebook is about a third as long: symbols and pictures tell the rules, with a key at the top. New pictures show a round step by step, the way of your cards, how scouts open paths, where a hit takes a card, how a siege engine aims, how you take and lose an objective, and what each control rule allows." },
      { tag: "improved", text: "Exceptions sit under Fine print in each chapter. Each battlefield is one line now: open it for its map, its mission and both sides' starting cards." },
    ],
  },
  {
    id: "2026-12-21g",
    title: "Siege engines are slower",
    date: "21 December 2026",
    items: [
      { tag: "changed", text: "The Trebuchet and the Catapult have initiative 2 now, instead of 4: a siege engine card wins a bid only against another low card. Battles under way play by the new number too." },
    ],
  },
  {
    id: "2026-12-21f",
    title: "Siege engines on Osgiliath, and new camp marks",
    date: "21 December 2026",
    items: [
      { tag: "changed", text: "On Osgiliath the Shadow's Catapult starts on the southern fort, with 2 cards in the Shadow's deck and 1 in its reserve. The Alliance's Trebuchet waits in its reserve, 3 cards, and joins at the high castle." },
      { tag: "new", text: "A siege engine can have a camp of its own now, with its own mark. On Osgiliath the Catapult returns to the southern fort." },
      { tag: "improved", text: "Camp marks are smaller squares now, so a crowded camp leaves more room for the units. Pick how they look in Settings: Light (the default), Filled or Letter." },
    ],
  },
  {
    id: "2026-12-21e",
    title: "On your Home Screen",
    date: "21 December 2026",
    items: [
      { tag: "new", text: "Settings → Add to Home Screen shows, step by step and with a moving picture, how to put Mordaunted on your iPhone, iPad or Android phone. It then opens full screen, and can notify you when it is your move. The homepage has the same button." },
    ],
  },
  {
    id: "2026-12-21d",
    title: "A new battlefield: Osgiliath",
    date: "21 December 2026",
    items: [
      { tag: "new", text: "Osgiliath: a city on both banks of a great river. The Shadow holds the quarters at the top, the Alliance three forts on the heights. Seven banners stand unclaimed between them, worth 10 victory points; the first to control 7 wins. The Alliance holds the initiative." },
      { tag: "new", text: "Each side starts with forces of its own: the Shadow with three Orc Warbands and its Great Orcs on the board, the Alliance with two companies of Spearmen and Rangers. No siege engine on either side." },
    ],
  },
  {
    id: "2026-12-21c",
    title: "Brandywine Bridge",
    date: "21 December 2026",
    items: [
      { tag: "new", text: "A new battlefield: Brandywine Bridge – The Bridge of Stonebows. The Shadow holds the old bridge and both banks of the river; the Alliance comes down from the estate and the farmstead, its Wizard already behind the enemy lines by Brandy Hall. The Alliance holds the initiative; control 5 of the 8 victory points to win." },
      { tag: "new", text: "Here each side has its own cards: the Alliance brings three Wizard cards and no archers, the Shadow its Great Orcs." },
      { tag: "changed", text: "Pinning works as in Undaunted: a side with no infantry on the board no longer loses at once, but plays on and can bring infantry back. Only Amon Sûl, Minas Tirith and Moria name pinning as a goal, and there it still wins at once. On every battlefield, when neither side has infantry on the board the battle ends and the most victory points win; on a tie, the initiative. Battles under way play by the new rule too." },
      { tag: "new", text: "New ground: hedged fields, ploughed land and meadows between hedgerows. Cover +2." },
    ],
  },
  {
    id: "2026-12-21b",
    title: "The camp",
    date: "21 December 2026",
    items: [
      { tag: "changed", text: "The start screen is now the camp, in three tabs: Battles (those in progress, here and online), Skirmish and Online. Each fits on about one screen of a phone." },
      { tag: "changed", text: "From a battle there is one way out: Back to camp. It is in the menu, on the ⚔ button and on the screen at the end of a battle." },
      { tag: "improved", text: "Choose a battlefield from a row of small maps; on a wide screen the chosen one shows large beside the form. The control rule waits under More options." },
      { tag: "changed", text: "The homepage is only the introduction now: enter the camp, play the tutorial, read About." },
      { tag: "improved", text: "The camp's links are buttons now." },
    ],
  },
  {
    id: "2026-12-21a",
    title: "The goal beside the score",
    date: "21 December 2026",
    items: [
      { tag: "changed", text: "The top bar shows each side's score with its goal beside it: 6 /10. On Minas Tirith and Moria the Shadow shows an hourglass with the rounds it still has to hold out. Tap a score for what it means." },
      { tag: "changed", text: "The round now stands with the steps above the map: Round 3 of 15, in red for the last three rounds. Settings moved to the menu." },
      { tag: "improved", text: "The rulebook opens on the battlefield you are on: its goal, banners, rounds and the control rule that holds." },
      { tag: "improved", text: "The menu: your battles and a new game, also offline, without ending the battle; ending it and leaving stand apart at the bottom." },
      { tag: "improved", text: "Forces, Analyse, Log and Chat stand together on the right. On a wide screen Forces, the log and the chat have a column of their own beside the map." },
      { tag: "new", text: "Keys: Esc closes what lies on top, 1 to 9 pick a card, Enter carries out the order, F Forces, L the log, ? the rulebook." },
      { tag: "new", text: "The homepage offers to continue your battle in progress." },
      { tag: "fixed", text: "The Forces panel's close button lay under the top bar, and the menu stayed open when you tapped beside it." },
    ],
  },
  {
    id: "2026-12-20e",
    title: "A way back when something goes wrong",
    date: "20 December 2026",
    items: [
      {
        tag: "improved",
        text: "Should the game ever fail to draw a screen, you no longer face an empty page: it says so and takes you back to the menu. A battle that will not open can be put aside, kept on your device, so that the game starts afresh.",
      },
    ],
  },
  {
    id: "2026-12-20d",
    title: "The tutorial in landscape",
    date: "20 December 2026",
    items: [
      { tag: "fixed", text: "With a phone on its side, the tutorial's coach and your hand left no room for the map. The coach now stands beside the map." },
    ],
  },
  {
    id: "2026-12-20c",
    title: "Turning your phone",
    date: "20 December 2026",
    items: [
      {
        tag: "fixed",
        text: "After turning an iPhone to landscape and back, buttons such as the menu and the rulebook could stop answering: the page stayed shifted under the game. It now settles back after every turn, and its text no longer grows in landscape.",
      },
    ],
  },
  {
    id: "2026-12-20b",
    title: "The tutorial on small phones",
    date: "20 December 2026",
    items: [
      {
        tag: "fixed",
        text: "On a small phone, such as an iPhone 13 mini, the tutorial's Next button could slip below your hand on a long step, and you could not go on. It now stays at the foot of the coach while the text scrolls above it.",
      },
      { tag: "fixed", text: "When you reinforce, the Add and Back buttons stay in view on a short screen, below the list of cards." },
    ],
  },
  {
    id: "2026-12-20",
    title: "Control by the Undaunted rules",
    date: "20 December 2026",
    items: [
      {
        tag: "changed",
        text: "Your infantry can no longer capture an objective while an enemy unit stands on it, whoever controls it: drive every enemy unit off first. This is the control rule of Undaunted: Normandy, now the default.",
      },
      {
        tag: "new",
        text: "Choose the control rule when you start a battle: Normandy; North Africa, where only an objective the enemy controls is closed to you while one of its units stands there; or Stalingrad. Against the computer and in pass and play you can change it during the battle, in Settings.",
      },
      {
        tag: "new",
        text: "Under the Stalingrad rule a unit hit with no card left is routed instead of leaving the map: its token turns grey, a dark band across it reads ROUTED, and it stays, holds no objective, and its attacker may drive it back 1 hex. Reinforce, or playing a card it still has, rallies it where it stands.",
      },
      { tag: "new", text: "An online battle is played by the rule its host chose, and the invite shows it." },
      { tag: "new", text: "The rulebook explains the three rules and routed units, and which rule the battle on screen is played by." },
      {
        tag: "improved",
        text: "A unit taking cover is greyed out, in place of the yellow ring and tag around its token: it no longer takes extra room on a crowded hex.",
      },
      {
        tag: "improved",
        text: "Tap a hex, or select a card, to read why a unit is greyed out and what brings it back: taking cover, or routed.",
      },
      { tag: "fixed", text: "The tutorial no longer lets you capture Bree with an enemy unit on it: you take the town's other hex instead, by the Normandy rule." },
    ],
  },
  {
    id: "2026-12-19d",
    title: "Older battles open again",
    date: "19 December 2026",
    items: [
      {
        tag: "fixed",
        text: "A battle begun before the siege engines came opened on an empty screen. It opens again, on this device and online, and plays on as it began: without siege engines.",
      },
    ],
  },
  {
    id: "2026-12-19c",
    title: "Amon Sûl: no last round",
    date: "19 December 2026",
    items: [
      { tag: "changed", text: "Amon Sûl – Weathertop has no round limit any more. The Shadow wins by taking one of the fort's three hexes; the Alliance wins only by pinning the Shadow, so that it has no infantry left on the board." },
      { tag: "improved", text: "The rulebook only speaks of rounds for battlefields that have a last round." },
    ],
  },
  {
    id: "2026-12-19b",
    title: "Siege engines",
    date: "19 December 2026",
    items: [
      { tag: "new", text: "A new unit for both sides: the siege engine, the Alliance's Trebuchet and the Shadow's Catapult. Each side has 3 of its cards in the reserve, to bring in with Reinforce. It belongs to no company and returns at the hero's camp." },
      { tag: "new", text: "It does not attack a unit but a hex. Take Aim puts your target marker on a hex 3 or more hexes away, or moves it there. Hurl Stones (Hurl Fire for the Shadow) then attacks every unit on that hex, the enemy's first, then your own: one die at each, and distance adds nothing to their defence." },
      { tag: "new", text: "The marker stays for the next throw until the engine moves or leaves the board. Before you confirm, the action panel lists every unit that will be attacked, yours marked; the banner shows each roll with the unit it was for." },
    ],
  },
  {
    id: "2026-12-19",
    title: "Amon Sûl, and a camp for each company",
    date: "19 December 2026",
    items: [
      { tag: "new", text: "A new battlefield: Amon Sûl – Weathertop. The Shadow comes out of the west against the ruined fort on the hilltop, walled on its western side with a single gate below the summit, and dense forest right up to the wall. The Shadow wins by taking one of the fort's three hexes within 22 rounds; the Alliance holds out until dawn, or wins by pinning. Tell us how it plays with Send feedback." },
      { tag: "new", text: "Here the sides do not mirror each other: the Alliance defends from the east, the Shadow attacks from the west, each with a setup of its own, and only the Alliance starts with its banners raised." },
      { tag: "new", text: "A camp for each company: on Amon Sûl every company has a tent of its own, marked with its letter, and the hero has a mark of its own. A unit off the map returns only at its own camp." },
      { tag: "new", text: "New ground: the hill fort and the hilltop ruins. Both are hills: cover +3, but only +1 against an attacker on a hill. The fort's wall is part of its tile: it gives no cover of its own, and units cross it anywhere." },
    ],
  },
  {
    id: "2026-12-18c",
    title: "A number on the app icon",
    date: "18 December 2026",
    items: [
      { tag: "new", text: "The app icon shows how many online battles wait for you: for your move, or with a chat line you have not read. It goes down as you play." },
      { tag: "new", text: "On iPhone and iPad it needs the app on your Home Screen with notifications allowed, and Badges on under Settings → Notifications → Mordaunted." },
    ],
  },
  {
    id: "2026-12-18b",
    title: "Scouts: you choose the way",
    date: "18 December 2026",
    items: [
      { tag: "improved", text: "A scouts' Dash of 2 hexes goes the way you choose: tap the hex they pass through, then the hex they stop on. The map shows the way, numbered, and the panel what it costs before you confirm." },
      { tag: "changed", text: "Only the hexes the scouts enter become paths. Before, a Dash also marked the other hex between the two, and cost a Dread for it." },
      { tag: "changed", text: "A hex that is already your path costs no Dread again: where two hexes lead on, going through your own path costs a Dread less, through new ground opens more of the map." },
    ],
  },
  {
    id: "2026-12-18",
    title: "A new computer opponent",
    date: "18 December 2026",
    items: [
      { tag: "new", text: "The computer opponent is new. It knows the goal: it goes for the objectives, weighs how many rounds a capture will take and the odds of every attack, and keeps its deck lean. It sees only what you would see in its place. The tutorial keeps the old one." },
      { tag: "new", text: "Choose its level when you start a skirmish: Recruit for your first battles, Veteran for a fair fight, Commander at full strength." },
      { tag: "new", text: "The end of a battle shows how long you played." },
    ],
  },
  {
    id: "2026-12-17e",
    title: "Rules tightened",
    date: "17 December 2026",
    items: [
      { tag: "changed", text: "Pinned at once: a side with no infantry left on the board loses straight away, in the middle of a round too. Both pinned: the most victory points win, on a tie the initiative." },
      { tag: "changed", text: "No round limit any more; only Minas Tirith and Moria keep their 15 rounds." },
      { tag: "changed", text: "Bid cards go straight to the discard pile, so a hit that round can take the card you bid." },
      { tag: "changed", text: "Lead and Drive move a unit only onto your paths or a hex under your banner, scouts and the hero too, and a scout moved this way marks no new paths." },
      { tag: "changed", text: "A unit whose last card falls back stays on the board with no cards, until a hit takes it off." },
      { tag: "changed", text: "Enemies on your camp no longer keep your units from coming back there." },
    ],
  },
  {
    id: "2026-12-17d",
    title: "Infantry roll 1 die",
    date: "17 December 2026",
    items: [
      { tag: "changed", text: "Infantry now attack with 1 die instead of 2. Battles already under way use the new number too." },
    ],
  },
  {
    id: "2026-12-17c",
    title: "A new tutorial",
    date: "17 December 2026",
    items: [
      { tag: "new", text: "The tutorial is new: four rounds of The Battle for Bree that teach the main rules of the rulebook, from bidding for the initiative to banners, hill cover, attacks and Dread. Try it from the start screen: Play the tutorial again." },
      { tag: "improved", text: "The coach points at tiles with a hex outline now, shows pictures of what it explains, and uses the game's own icons: the shield for armour, the banner for victory points, the die for a roll." },
    ],
  },
  {
    id: "2026-12-17b",
    title: "Five new battlefields",
    date: "17 December 2026",
    items: [
      { tag: "new", text: "Five new battlefields in beta: Helmsdeep, Minas Tirith, Moria, Rivendell and Númenor. Tell us how they play with Send feedback." },
      { tag: "new", text: "On Minas Tirith and Moria the Alliance must take 2 victory points within 15 rounds, or the Shadow holds out and wins." },
    ],
  },
  {
    id: "2026-12-17",
    title: "One deck for every battlefield",
    date: "17 December 2026",
    items: [
      { tag: "changed", text: "Every battlefield now deals the deck of The Battle for Bree: you start with 9 cards, and the Marshal and Herald C wait in your reserve until you call them in. Battles are shorter and end with a winner more often. Battles already under way keep the cards they were dealt." },
    ],
  },
  {
    // Replaces 2026-12-16c, which gave wrong numbers: a new id, so it shows again to those who saw that one.
    id: "2026-12-16d",
    title: "New armour",
    date: "16 December 2026",
    items: [
      { tag: "changed", text: "New armour: infantry 4, archers 4, scouts 5, the hero 6. Battles already under way use the new numbers too." },
    ],
  },
  {
    id: "2026-12-16b",
    title: "Dark mode",
    date: "16 December 2026",
    items: [
      { tag: "new", text: "The game can be dark now: open Settings and choose Appearance: Light, Dark, or Device to follow your phone. Dark is night-blue, with the map under a moonlit shade so the counters stand out." },
    ],
  },
  {
    id: "2026-12-16",
    title: "The Battle for Bree",
    date: "16 December 2026",
    items: [
      { tag: "new", text: "A new battlefield: The Battle for Bree. A town behind a wooden palisade between two forests. Each side starts with its own banners, worth 6 victory points; control 10 to win. The Shadow holds the initiative at the start, and both sides start with a smaller deck." },
      { tag: "new", text: "Every battlefield has its own mission now: the goal, the starting banners, who holds the initiative and the starting deck. See Battlefields in the rulebook." },
      { tag: "changed", text: "New armour: infantry 4, archers 3, scouts and the hero 6. Battles already under way use the new numbers too." },
      { tag: "changed", text: "Hills give cover +3, but only +1 against an attacker on a hill: that is the white shield. New ground: dense forest (+3), and villages, orchards, farms, grain fields and the town (+1)." },
      { tag: "improved", text: "Calmer maps, with softer streams and roads. The chance table in the rulebook now starts at 3+." },
    ],
  },
];

/** At most this many releases in one popup: someone back after a long time gets the latest. */
const MAX_SHOWN = 3;

/**
 * The releases a player has not seen, newest first. `seen` is the id of the
 * latest one they saw. A new player (`returning` false) gets none: to them
 * everything is new. A player from before there was news gets the latest,
 * and so does one whose last seen release is no longer on the list.
 */
export function unseenReleases(seen: string | null, returning: boolean, releases: Release[] = RELEASES): Release[] {
  if (seen === null) return returning ? releases.slice(0, 1) : [];
  const i = releases.findIndex((r) => r.id === seen);
  return (i === -1 ? releases.slice(0, 1) : releases.slice(0, i)).slice(0, MAX_SHOWN);
}

/** How many releases Settings → What's new shows, newest first. */
export const HISTORY_SHOWN = 10;

/** The latest releases, for reading them again. */
export const latestReleases = () => RELEASES.slice(0, HISTORY_SHOWN);

const SEEN_KEY = "mordaunted:news-seen";

/** Mark every release as seen on this device. */
export function markNewsSeen() {
  try {
    if (RELEASES.length) localStorage.setItem(SEEN_KEY, RELEASES[0].id);
  } catch {
    /* no storage: the news shows again next time */
  }
}

/**
 * The news to show when the game opens on this device. A new player's
 * device is marked up to date at once. With `holdOff` (the game opens for
 * something else, such as the tutorial) nothing shows now, and the news
 * waits for the next time.
 */
export function newsOnOpening(holdOff: boolean): Release[] {
  try {
    const seen = localStorage.getItem(SEEN_KEY);
    // Anything else this game keeps on the device means the player was here before.
    const returning = Object.keys(localStorage).some((k) => k.startsWith("mordaunted:") && k !== SEEN_KEY);
    if (seen === null && !returning) {
      markNewsSeen();
      return [];
    }
    return holdOff ? [] : unseenReleases(seen, returning);
  } catch {
    return [];
  }
}
