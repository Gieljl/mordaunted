/**
 * What's new: the important news of each release, newest first. A player who
 * opens the game after an update sees, once, the releases they have not seen
 * yet. Add an entry only for news worth a popup (a new battlefield, rules that
 * change, a big new feature); fixes and small touches need none, and then the
 * update shows nothing.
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
  items: string[];
}

export const RELEASES: Release[] = [
  {
    id: "2026-12-19c",
    title: "Amon Sûl: no last round",
    date: "19 December 2026",
    items: [
      "Amon Sûl – Weathertop has no round limit any more. The Shadow wins by taking one of the fort's three hexes; the Alliance wins only by pinning the Shadow, so that it has no infantry left on the board.",
      "The rulebook only speaks of rounds for battlefields that have a last round.",
    ],
  },
  {
    id: "2026-12-19b",
    title: "Siege engines",
    date: "19 December 2026",
    items: [
      "A new unit for both sides: the siege engine, the Alliance's Trebuchet and the Shadow's Catapult. Each side has 3 of its cards in the reserve, to bring in with Reinforce. It belongs to no company and returns at the hero's camp.",
      "It does not attack a unit but a hex. Take Aim puts your target marker on a hex 3 or more hexes away, or moves it there. Hurl Stones (Hurl Fire for the Shadow) then attacks every unit on that hex, the enemy's first, then your own: one die at each, and distance adds nothing to their defence.",
      "The marker stays for the next throw until the engine moves or leaves the board. Before you confirm, the action panel lists every unit that will be attacked, yours marked; the banner shows each roll with the unit it was for.",
    ],
  },
  {
    id: "2026-12-19",
    title: "Amon Sûl, and a camp for each company",
    date: "19 December 2026",
    items: [
      "A new battlefield: Amon Sûl – Weathertop. The Shadow comes out of the west against the ruined fort on the hilltop, walled on its western side with a single gate below the summit, and dense forest right up to the wall. The Shadow wins by taking one of the fort's three hexes within 22 rounds; the Alliance holds out until dawn, or wins by pinning. Tell us how it plays with Send feedback.",
      "Here the sides do not mirror each other: the Alliance defends from the east, the Shadow attacks from the west, each with a setup of its own, and only the Alliance starts with its banners raised.",
      "A camp for each company: on Amon Sûl every company has a tent of its own, marked with its letter, and the hero has a mark of its own. A unit off the map returns only at its own camp.",
      "New ground: the hill fort and the hilltop ruins. Both are hills: cover +3, but only +1 against an attacker on a hill. The fort's wall is part of its tile: it gives no cover of its own, and units cross it anywhere.",
    ],
  },
  {
    id: "2026-12-18c",
    title: "A number on the app icon",
    date: "18 December 2026",
    items: [
      "The app icon shows how many online battles wait for you: for your move, or with a chat line you have not read. It goes down as you play.",
      "On iPhone and iPad it needs the app on your Home Screen with notifications allowed, and Badges on under Settings → Notifications → Mordaunted.",
    ],
  },
  {
    id: "2026-12-18b",
    title: "Scouts: you choose the way",
    date: "18 December 2026",
    items: [
      "A scouts' Dash of 2 hexes goes the way you choose: tap the hex they pass through, then the hex they stop on. The map shows the way, numbered, and the panel what it costs before you confirm.",
      "Only the hexes the scouts enter become paths. Before, a Dash also marked the other hex between the two, and cost a Dread for it.",
      "A hex that is already your path costs no Dread again: where two hexes lead on, going through your own path costs a Dread less, through new ground opens more of the map.",
    ],
  },
  {
    id: "2026-12-18",
    title: "A new computer opponent",
    date: "18 December 2026",
    items: [
      "The computer opponent is new. It knows the goal: it goes for the objectives, weighs how many rounds a capture will take and the odds of every attack, and keeps its deck lean. It sees only what you would see in its place. The tutorial keeps the old one.",
      "Choose its level when you start a skirmish: Recruit for your first battles, Veteran for a fair fight, Commander at full strength.",
      "The end of a battle shows how long you played.",
    ],
  },
  {
    id: "2026-12-17e",
    title: "Rules tightened",
    date: "17 December 2026",
    items: [
      "Pinned at once: a side with no infantry left on the board loses straight away, in the middle of a round too. Both pinned: the most victory points win, on a tie the initiative.",
      "No round limit any more; only Minas Tirith and Moria keep their 15 rounds.",
      "Bid cards go straight to the discard pile, so a hit that round can take the card you bid.",
      "Lead and Drive move a unit only onto your paths or a hex under your banner, scouts and the hero too, and a scout moved this way marks no new paths.",
      "A unit whose last card falls back stays on the board with no cards, until a hit takes it off.",
      "Enemies on your camp no longer keep your units from coming back there.",
    ],
  },
  {
    id: "2026-12-17d",
    title: "Infantry roll 1 die",
    date: "17 December 2026",
    items: ["Infantry now attack with 1 die instead of 2. Battles already under way use the new number too."],
  },
  {
    id: "2026-12-17c",
    title: "A new tutorial",
    date: "17 December 2026",
    items: [
      "The tutorial is new: four rounds of The Battle for Bree that teach the main rules of the rulebook, from bidding for the initiative to banners, hill cover, attacks and Dread. Try it from the start screen: Play the tutorial again.",
      "The coach points at tiles with a hex outline now, shows pictures of what it explains, and uses the game's own icons: the shield for armour, the banner for victory points, the die for a roll.",
    ],
  },
  {
    id: "2026-12-17b",
    title: "Five new battlefields",
    date: "17 December 2026",
    items: [
      "Five new battlefields in beta: Helmsdeep, Minas Tirith, Moria, Rivendell and Númenor. Tell us how they play with Send feedback.",
      "On Minas Tirith and Moria the Alliance must take 2 victory points within 15 rounds, or the Shadow holds out and wins.",
    ],
  },
  {
    id: "2026-12-17",
    title: "One deck for every battlefield",
    date: "17 December 2026",
    items: [
      "Every battlefield now deals the deck of The Battle for Bree: you start with 9 cards, and the Marshal and Herald C wait in your reserve until you call them in. Battles are shorter and end with a winner more often. Battles already under way keep the cards they were dealt.",
    ],
  },
  {
    // Replaces 2026-12-16c, which gave wrong numbers: a new id, so it shows again to those who saw that one.
    id: "2026-12-16d",
    title: "New armour",
    date: "16 December 2026",
    items: ["New armour: infantry 4, archers 4, scouts 5, the hero 6. Battles already under way use the new numbers too."],
  },
  {
    id: "2026-12-16b",
    title: "Dark mode",
    date: "16 December 2026",
    items: [
      "The game can be dark now: open Settings and choose Appearance: Light, Dark, or Device to follow your phone. Dark is night-blue, with the map under a moonlit shade so the counters stand out.",
    ],
  },
  {
    id: "2026-12-16",
    title: "The Battle for Bree",
    date: "16 December 2026",
    items: [
      "A new battlefield: The Battle for Bree. A town behind a wooden palisade between two forests. Each side starts with its own banners, worth 6 victory points; control 10 to win. The Shadow holds the initiative at the start, and both sides start with a smaller deck.",
      "Every battlefield has its own mission now: the goal, the starting banners, who holds the initiative and the starting deck. See Battlefields in the rulebook.",
      "New armour: infantry 4, archers 3, scouts and the hero 6. Battles already under way use the new numbers too.",
      "Hills give cover +3, but only +1 against an attacker on a hill: that is the white shield. New ground: dense forest (+3), and villages, orchards, farms, grain fields and the town (+1).",
      "Calmer maps, with softer streams and roads. The chance table in the rulebook now starts at 3+.",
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

/** The latest releases, for reading them again. */
export const latestReleases = () => RELEASES.slice(0, MAX_SHOWN);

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
