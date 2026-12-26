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
- **Battles saved by an older version are tested.** `yarn test` opens every
  battle in `src/game/fixtures/` (each saved by an older version):
  `src/game/savedBattles.test.ts` brings it up to this version and plays it on
  to the end, by the computer at every level and through the server;
  `src/game/oldBattle.test.tsx` opens it in the whole game on screen.
- **`yarn test:saves` checks the version before this change.** In a git
  worktree, that version (where the branch left main, or `--ref <commit>`)
  plays battles as it saves them, on the device and on the server
  (`src/game/fixtures/play.ts`); this version then opens them in those two
  tests. CI runs it on every pull request and before every deploy of the site
  and of the server. Run it yourself before pushing a change to the engine,
  to what a battle stores or to the server's matches.
- **A change to what a battle stores comes with a fixture.** `yarn test:saves`
  fails when the version before stored its battles differently (a unit, card
  type or field more or fewer) and no fixture holds battles stored like that.
  Then:
  - extend `upgradeState` (above);
  - run `yarn fixture:save battles-before-<this change>` and commit the file:
    the version before's battles, which every later version is tested against.
    No test needs changing for it.
  A fixture is history, like a release note: never change or save it again.
- **A new kind of saved battle goes into `play.ts`**: a mode, a stage of the
  round, or a field only some battles have. Then the next version is tested
  against it. Keep `play.ts` to the engine's oldest calls: it also runs on
  versions from before it existed.
- **Check by hand a change to the battle screen itself.** The tests open the
  battle screen and let the computer bid, but give no orders on it. Start a
  battle on the version before it (a git worktree on another port), open that
  battle's save in the new version, and play on.

## Release notes

`src/game/news.ts`: the text of an entry already merged to main is history.
Don't change it; add a new entry instead. Every line has a tag: new, improved,
changed or fixed.
