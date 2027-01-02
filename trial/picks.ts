// The moments a tester picks from: in the bar of a computer (Phones.tsx) and, on a phone, in the menu of a test version
// (TestNotes.tsx). Each is what the address says for it: main.tsx tells what an address can say, and makes the battle.

/** A moment to open the trial version at: its name in the list, and what the address says for it. */
export interface Pick {
  name: string;
  query: string;
  /** Only its own battlefield and side get there: it takes no other. */
  own?: boolean;
}

/** The moments, in groups; `note` is a sentence under the name of a group. */
export const PICKS: { group: string; note?: string; picks: Pick[] }[] = [
  {
    group: "The camp",
    picks: [
      { name: "A first visit", query: "at=first" },
      { name: "The camp, without battles", query: "at=camp" },
      { name: "Your battles", query: "at=battles" },
      { name: "What's new, after an update", query: "at=news" },
      { name: "The tutorial", query: "at=tutorial" },
    ],
  },
  {
    group: "Against the computer",
    picks: [
      { name: "A new battle", query: "at=start" },
      { name: "A battle in progress", query: "at=computer" },
      { name: "Late in a battle", query: "at=computer&round=6" },
      { name: "Your last order", query: "at=played" },
      { name: "A new round", query: "at=round" },
      { name: "A new round, with a shuffle", query: "at=reshuffle" },
      { name: "The end: won", query: "at=end" },
      { name: "The end: lost", query: "at=lost" },
    ],
  },
  {
    group: "An attack",
    picks: [
      { name: "Your attack", query: "at=dice" },
      { name: "Your Blast, on more than one unit", query: "at=dice&dice=blast", own: true },
      { name: "The enemy's attack", query: "at=dice&dice=foe" },
      { name: "A hit on a card in your hand", query: "at=dice&dice=hand" },
    ],
  },
  {
    group: "Cards and units",
    picks: [
      { name: "Cards from the reserve", query: "at=reserve" },
      { name: "The enemy's reserve", query: "at=supply" },
      { name: "A unit joins", query: "at=joins" },
      { name: "Raise a banner", query: "at=banner" },
      { name: "Rouse the Ents", query: "at=rouse", own: true },
      { name: "A pinned enemy", query: "at=pinned" },
    ],
  },
  {
    group: "Online, against Thoran",
    note: "Thoran is the computer, inside this page: no server and no other player.",
    picks: [
      { name: "Your bid", query: "at=bid" },
      { name: "Waiting for Thoran's bid", query: "at=wait" },
      { name: "Your orders", query: "at=orders" },
      { name: "Thoran's orders", query: "at=foe" },
      { name: "While you were away", query: "at=away" },
      { name: "The end, with a rematch", query: "at=rematch" },
    ],
  },
  {
    group: "Sheets",
    picks: [
      { name: "The style sheet", query: "at=style" },
      { name: "The sound sheet", query: "at=sounds" },
      { name: "The tile sheet", query: "at=tiles" },
      { name: "The statistics", query: "at=stats" },
    ],
  },
];

/** What an address says of the moment itself: another moment does not keep it. */
export const OF_MOMENT = ["at", "dice", "result", "round", "tap"];

/** The pick an address is at: the one that says most of it; null for a moment that is not in the list. */
export function pickOf(query: URLSearchParams): Pick | null {
  let found: { pick: Pick; says: number } | null = null;
  for (const pick of PICKS.flatMap((group) => group.picks)) {
    const says = [...new URLSearchParams(pick.query)];
    if (says.every(([key, value]) => query.get(key) === value) && says.length > (found?.says ?? 0)) found = { pick, says: says.length };
  }
  return found?.pick ?? null;
}

/**
 * The address for a pick, from the one the page has (`now`): what that says besides its moment stays (the world, the
 * screens), and `and` is laid over it: a battlefield and a side, where the pick takes them; "" takes one out.
 */
export function addressOf(pick: Pick, now: URLSearchParams, and: Record<string, string> = {}): URLSearchParams {
  const to = new URLSearchParams(now);
  for (const key of OF_MOMENT) to.delete(key);
  for (const [key, value] of Object.entries(and)) value && !pick.own ? to.set(key, value) : to.delete(key);
  for (const [key, value] of new URLSearchParams(pick.query)) to.set(key, value);
  return to;
}
