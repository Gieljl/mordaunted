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
  - saved battles in `loadSaved` (`saved.ts`);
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
- **A change to the battle screen itself:** run `yarn test:browser` too. It
  opens the fixtures' battles in Chrome and gives orders in them, which the
  other tests do not. CI runs it on every pull request. Then look at the
  change yourself (below).

## How the game looks

What the owner has decided. Do not go back on it without asking.

- **The styles are in `src/game/style/`, a file for each part of the screen.**
  `mordaunted.css` only names them, in an order that counts: keep it, since a
  later file may adjust an earlier one.
- **Every colour, size and shape has a name in `src/style/tokens.css`**, for the
  game, the homepage, the statistics and the notice of a new version. The other
  style files only use the names; `style.test.ts` fails on a colour, letter
  size, distance, corner, shadow, duration or layer of their own.
  - **Eight letter sizes** (and the title of Camp), eight distances, four
    corners, two shadows, three durations. What does not fit takes the nearest.
  - **Three widths of the screen**: narrow (to 359 px), phone (to 719) and wide
    (from 720), and landscape and low for a low one. Rather than a width of its
    own, give a thing a size that grows with its room.
  - **An exception says why behind it**: `/* own size: ... */` for a drawing in
    its own units, `/* own time: ... */` for an animation with a course of its
    own. The print on a playing card has sizes in `cqw`.
  - The drawings of the map, the pieces and the cards keep their own colours
    (`DRAWINGS` in the test).
  - **Red has names that say what it is for**: `--danger` and `--danger-ink`
    (cannot be undone), `--hit` and `--hit-ink`, `--mark-attack` on the map, and
    the Shadow's own. There is none for a heading, a choice, a warning, a link or
    the focus: those are ink and bark. A new place for red goes into `REDS` in
    the test, with its reason.
  - **Letters have a contrast of at least 4.5 to 1 in both themes.** The test
    works it out for the colours in `tokens.css`: put a new one in its lists.
- **The style sheet shows it all on one page**: `yarn trial`, `?at=style`, or
  `yarn shots --at style`. A new kind of button, message or card gets a place
  on it (`trial/StyleSheet.tsx`); a new name in `tokens.css` shows by itself.
- **No emoji, and no characters that a phone may draw as one.** Signs on
  buttons are drawn: `Sign.tsx`, `ActIcon.tsx`, `Glyph.tsx`. `style.test.ts`
  checks it.
- **Every button is one of the six kinds** at the top of `buttons.css`. Going
  somewhere is a button too, never a link in the text.
- **A new or changed button is explained in three places:** `ButtonGuide` in
  `Settings.tsx` (the rulebook shows it too), and the steps "The buttons" and
  "You are ready" in `tutorial.ts`.
- **Tabs and choices look different.** Tabs (`.md-tabs`) go to another page and
  look like the tabs of a register: the open one runs on into the page under it.
  A choice (`.md-seg`) sets something and has a line under the chosen one.
- **What starts a battle is always in sight in Camp** (`StartBar.tsx`), with one
  line on what it starts. Skirmish and Online ask the same things in the same
  order: battlefield, army, opponent, Reinforcements, Control rule.
- **One main button (`.md-primary`) per screen.** Where the tutorial is offered,
  that is the one.
- **A moment without anything to show has a print**: a stamp in `PRINTS`
  (`ActIcon.tsx`) of 96 px, or 48 px beside its sentence.
- **A popup stops the game, a sheet is read beside the map.** There is no third
  kind of panel, and both have the same head: the title on the left, the cross
  on the right (`style/panels.css`). No Close button beside the cross.
  - **A popup** (`Modal.tsx`) stands in the middle and is for what stops the
    game: the menu, Settings, the rulebook, a question. It is in the colours
    `--pop` and `--pop-dim`, with the shadow `--lifted`.
  - **A sheet** (`Sheet.tsx`) comes from below, over the foot of the map, and is
    for what belongs to the battle: the chat, the discard pile, a card's
    Details, Forces. One is open at a time; the cross, Escape or a tap on the
    map closes it. What was chosen for an order waits under it.
- **The end of a battle is no popup** (`BattleEnd.tsx`): it takes the place of
  the hand, so that the whole battlefield stays in view with the last order on
  it. What decided the battle is one sentence (`lastMove.ts`).
- **An explanation is a plain sentence on a line of its own**, such as
  `.md-confirm-note`: not in a chip, and no longer than it must be.
- **In the camp and in Settings an explanation is one sentence of at most 25
  words**, or none where the name says enough; the rulebook has the rest.
  `settings.test.tsx` checks it.
- **A setting is a `Setting`** (`Settings.tsx`) in the tab of its kind: its name
  on the left and the choice on the right, a choice out of three under the name.
- **Red is the Shadow, blue the Alliance.** Besides that, red is only for what
  cannot be undone (`.md-danger`), not for a warning such as a clock running out.
- **The style is "Uit de doos": every part belongs to one printed board game.**
  The owner chose this on 27 December 2026 from the proof in `trial/proof/`
  (`yarn trial`, `?proof=box`), which shows each point below on the real
  screens. Where the game does not do so yet, a change goes this way, never
  back:
  - Headings are in ink. Chosen is a solid brown line or frame, never red; a map
    button that is on has a brown sign in a filled frame.
  - The dark theme is the same table by candlelight: warm dark brown, no blue.
    Text keeps a contrast of at least 4.5 to 1.
  - Flat print: no grain and no vignette. Board is one flat colour; only the
    table under the map has light on it (`--table-light`).
  - A shape tells what a thing is. Square: a bar, a popup, a sheet. 9 px
    (`--corner-card`): a playing card, a message, the card slid up from the
    hand. 4 px (`--corner-plate`): a button, a stamp, a field, a label. Round
    or eight-sided: a counter, a seal.
  - Almendra is for titles, names and the main button. Tabs, choices, rows,
    other buttons and all numbers of the score are in Brygada: the 1 of
    Almendra reads as an I.
  - On a phone Forces comes from below, as the chat does. On its side, a phone
    has no height for that: there it comes from the left.
- **On the map a dashed edge can be chosen, a solid one is chosen**
  (`.md-hl-*`).
- **A new icon is like the ones beside it.** A part of the game (an action, a
  unit, the rulebook, Settings, History, the chat, and what stands beside them
  on the map) is a woodcut: slim shapes with a shaded right half and no
  outline. What works the screen (close, back, arrows, zoom, menu) is lines of
  one weight. Compare them at the size they are used.
- **The rules are shown with the pieces of the game**: its cards, hexes and
  units, not an icon with a heading and a sentence. The homepage and "The rules
  in brief" are the same strip (`InBrief.tsx`). The print on those pieces is in
  `style/pieces.css`, which the homepage reads too.
- **The map gets the room.** Nothing new takes height from it on a phone. On a
  phone on its side the bars, the hand and the chosen card stand in one column
  left of the map (`style/landscape.css`), and the map keeps the whole height.
- **On a computer nothing lies over the map that can stand beside it.** Messages
  stand in the middle of the bar under the score (`.md-messages`), the hand in
  the middle under the map, and the open card in the row of the hand, never over
  the column with Forces. What moves the map aside puts it back (`settles` in
  `MapView.tsx`).
- It has to fit a phone of 320 px wide, a phone on its side and a computer, in
  the light and the dark theme.

## With only the keyboard

The whole game can be played without a mouse or a finger, and with a screen
reader. `keyboard.test.tsx` and "only the keyboard" in `trial/browser.test.ts`
play a turn that way.

- **What lies over the rest takes the focus and keeps it** until it closes
  (`dialogFocus.ts`): a popup is a `Modal`, a `Sheet` stands in a `Slide` with
  its name in `dialog`. A tap still reaches the map beside a sheet; the
  keyboard closes the sheet first, with Escape.
- **After a choice the focus goes to the next one by itself** (`turnFocus.ts`):
  from the hand into the open card, on to the hexes, and back to the hand.
- **What is chosen on the map has a button in the panel too** (`HexPicks.tsx`),
  in the row of the order's name, so that it takes no height from the map.
- **Whatever answers a tap is a button**, or has one in it.
- **The line of the focus has two tones** (`--focus`, `--focus-gap`), so that
  it shows on every ground. Do not take it away, and leave it room: in a strip
  that slides or a row from edge to edge it goes inside (`base.css`).

## Trying out a change

- `yarn trial` serves the trial version: the real game, opened at any moment of
  a battle, also online against a computer without a server
  (`/mordaunted/trial/?at=orders`; `trial/main.tsx` lists the moments).
- `yarn shots` takes screenshots of it on phones and a computer, `yarn shots
  --before` with the version before beside them. The owner likes to see every
  change on screen that way.
- The skill `trial-version` tells how to give the owner something to try on a
  phone, the skill `new-battlefield` how to add a battlefield from a scenario.
- Do not write a new test page or screenshot script: extend these.

## Without a connection

The game must open and play offline (`public/sw.js`, `offline.ts`). The build
tells the service worker which files to keep, so a new file needs nothing. Two
things do:

- **Nothing the game needs comes from another site**: a font, picture or
  library is part of the site itself.
- **What needs the server says so** when it cannot be reached, and does not
  stand in the way of a battle on the device.

`trial/offline.test.ts` (in `yarn test:browser`) plays the built site offline
and through an update.

## Release notes

`src/game/news.ts`: the text of an entry already merged to main is history.
Don't change it; add a new entry instead. Every line has a tag: new, improved,
changed or fixed.
