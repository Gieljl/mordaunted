---
name: new-battlefield
description: Add a battlefield to Mordaunted from a scenario (usually the owner's PDF) - the map, setup, cards, tests, screenshots and a measurement of its balance. Use when the owner sends a scenario or asks for a new or changed battlefield.
---

# A new battlefield from a scenario

One battlefield is one `makeScenario({...})` in `src/game/engine/data.ts`.
Read `entwash` and `wold` there (sides that differ, giants) and `brandywine`
and `osgiliath` (from the owner's PDFs) before you begin.

## 1. Read the scenario

The owner's PDFs are in Dutch, usually four pages: the map, "Opstelling" (a
table per column of the map, top to bottom: Terrein, Schild, VP, Verkend, Tent,
Eenheden) and "Kaartverdeling" (deck and reserve per side). Look at the pages
as pictures too; the text alone loses which hex is which.

- **Turn the map.** The PDFs have columns of hexes, the game has rows. Turn it
  a quarter turn, with the Shadow at the top and the Alliance at the bottom.
  Write down for each hex of the PDF which `[col, row]` it becomes, and check
  that hexes that touched still touch.
- **Check the scenario against itself:** the points on the map against the goal,
  the cards against the units on the map. Where the PDF contradicts itself,
  choose what fits the rest and tell the owner.
- **Name it after a place in Middle-earth**, as the others are: "Rivierstad"
  became Osgiliath, "Schaduwbrug" the Brandywine Bridge. Say which you chose.
- **It needs a name and text in the other worlds too** ("Three worlds" in
  `CLAUDE.md`): in `ROMAN_FIELDS` (`worlds/roman.ts`) a place round Nijmegen in
  the Batavian revolt, in `WW2_FIELDS` (`worlds/ww2.ts`) a place of 1944.

## 2. Build it

- **Map:** letters from `TERRAIN_CHARS`, a space where there is no hex. The
  second, fourth, ... row lies half a hex to the right.
- **`objectives`** `[col, row, points]`; **`held`** the banners up at the start;
  **`paths`** and **`unscouted`** the hexes with and without a path mark;
  **`camps`** when each company has its own.
- **`side1`** when the sides do not mirror each other, with its own `deck` and
  `reserve`.
- **Winning:** `target` or `targets`, and `roundCap` with `capWinner` when time
  runs out. Pinning the enemy wins only when the scenario says so (`pinWins`).
- **`status`:** the owner's "normale categorie" is `"tested"`, otherwise `"beta"`.
- A terrain that does not exist yet also needs `TERRAIN`, its drawing in
  `MapView.tsx`, its colour in `style/map.css` and its line in `Rulebook.tsx`.
- **`news.ts`:** a new entry, tag "new". The picker and the rulebook show the
  battlefield by themselves.

**Changing a battlefield that is live:** battles on it are under way. Put the
change right in those too, with a fix in `upgradeState` (as
`osgiliath-fort-path` does), and see "Battles in progress" in `CLAUDE.md`.

## 3. Test it

- In `battlefields.test.ts`, as for `brandywine` and `osgiliath`: shape,
  terrain, points, banners, units, paths and cards of each side **as the PDF
  has them**, every hex within reach, and whole battles by the computer.
- Its line in the snapshot in `facing.test.ts`: the side that would play down
  the screen, for which the map is turned round.
- `yarn typecheck`, `yarn test --run`, `yarn test:saves`.
- `yarn shots --map <id> --side 0`, again with `--side 1`: lay the picture
  beside the map in the PDF, hex by hex.

## 4. Measure its balance

```sh
ARENA="commander:commander:<id>:36" ARENA_SEED=100 ARENA_OUT=/tmp/<id>.md npx vitest run src/game/ai/arena.test.ts
```

- One battle takes about 6 seconds (Osgiliath): 36 take some minutes. Run it in
  the background, or in parts with their own `ARENA_SEED` and `ARENA_OUT`.
- The report has how often each side wins, how many rounds it takes and how it
  ends ("cap" is the last round). For comparison, 36 battles each: Osgiliath
  went to the Shadow 36 times, Amon Sûl to the Alliance 35 times.
- The computer is not a person: such a number shows what the computer makes of
  the map, not that the scenario is wrong. Report it, and change nothing in the
  setup unless the owner asks.

## 5. Show it

Tell the owner the name, what you had to choose, the balance in one sentence,
with a screenshot from each side and a trial version (skill `trial-version`,
`map=<id>`). Merging puts it live, so that waits for their word.
