# Mordaunted: notes for Claude

## Battles in progress must survive every update

Battles in progress live on players' devices (localStorage `mordaunted:v1`)
and on the server (each match in its Durable Object), and the next version of
the game opens them again. A battle begun before a change must still open on
screen and play on after it. A battle begun before the siege engines once
opened on an empty screen because the screen looked for a unit that battle
did not have: check every change for this before it ships.

- **Adding a unit, card type or `GameState` field:** extend `upgradeState` in
  `src/game/engine/engine.ts`. Every game state that is loaded goes through it:
  - saved battles in `loadSaved` (`MordauntedGame.tsx`);
  - what the server sends, in `upgradeIn` (`online.ts`);
  - matches the server reads back, in `upgradeMatch` (`server/src/match.ts`).
- **Never assume a loaded state has every unit or count** in `UNIT_IDS` or
  `CARD_TYPES` unless `upgradeState` puts it there. Screens that list every
  card type must cope with a type the battle never had.
- **Test with battles saved by an older version.**
  `src/game/engine/upgrade.test.ts` and `src/game/oldBattle.test.tsx` open the
  battles in `src/game/fixtures/`, which an older version saved, in the engine
  and in the whole game on screen. When a change alters what a battle stores
  again:
  - check out the version before it;
  - play a battle a few rounds in with that version's code;
  - save it as a new fixture and add it to those tests.
- **Check by hand before merging such a change:**
  1. start a battle on the version before it (a git worktree on another port);
  2. open that battle's save in the new version;
  3. play on.

## Release notes

`src/game/news.ts`: the text of an entry already merged to main is history.
Don't change it; add a new entry instead. Every line has a tag: new, improved,
changed or fixed.
