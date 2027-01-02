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
- **A rule that changes gets a field in `GameState`** (`turnDiscard`,
  `joinOnPlay`), because History, Undo and the server play a battle again from
  its start. A battle begun before it goes over to the new rule from its next
  order on: add the field to `RuleChange`, `withRules` and `rulesSince`, and to
  `openingOf` on the server. `Saved.rules` and `Match.rules` keep from which
  action it holds. The owner chose this on 30 December 2026 over battles that
  keep their old rules to the end. Only the tutorial keeps them: its steps tell
  what happens.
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
  buttons are drawn, all in `Sign.tsx`, `ActIcon.tsx` (actions, and the prints)
  and `Glyph.tsx` (marks of the game). An `<svg>` anywhere else is a figure and
  no sign. `style.test.ts` checks both.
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
- **Where a battlefield is chosen it tells what it is like, and Forces shows both
  armies** (`BattlefieldPicker.tsx`): its description stands under the row of
  small maps on a phone, under its large map on a wide screen, then its goal, and
  the button Forces. That opens the table of Forces of a battle before there is
  one (`FieldForces.tsx`, `ForceRow`): what each side starts with in its colour,
  the reserve blank, "off the board" under a unit that is not on the map yet,
  and a tap on a unit for its card. On a phone that popup is as wide as the
  sheet of a battle, so that no name is cut off. The owner asked for this on
  31 December 2026.
  - **A map there is drawn once it comes into view** (`useSeen`): the small
    ones as the row slides to them, the large one only on a wide screen. Every
    battlefield at once made Camp slow to open, more so with the tiles of
    1 January 2027. A test without a screen draws none: the browser test does.
- **A battlefield has labels** (`FieldTags.tsx`; `tags` in `engine/data.ts`), on
  the corner of its small map and behind its name in the rulebook: Beta while it
  is new, Original after a scenario of the board game (`original: true`) and
  Giants where they always take part. The owner asked for them on 31 December
  2026, when the six battlefields of the game's own came out of beta: until then
  what was not in beta was after the board game. Original does not name that
  game, as the site is public: that word is Claude's choice.
- **The battles in Camp stand in groups by whose move it is** (`BattleList.tsx`):
  Your move, Their move, Waiting for an opponent, Finished. What waits for the
  player is on a lighter row, with the time left. A battle has the mark of the
  player's own side with "You" under it, and beside it "vs" and the opponent:
  a mark or a name alone was not clear. The owner chose this on 30 December
  2026 over a small score for every battle. That name has the letters of the
  battlefields' names under Skirmish, no larger: larger was too heavy.
  - **That row is only a little lighter than the page** (`--row-on`), without a
    shadow: the owner found a white block for each row too loud, and chose this
    over a brown dot. The time left is a clock and letters, without a plate.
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
- **"While you were away" closes by itself.** After the last missed order the
  battle goes on; only a player who takes over (Pause, an arrow) leaves it
  themselves. The hand under it is the hand as it is now, in full colour, and a
  tap on a card goes to the battle with that card open. In History a tap on the
  dimmed hand goes back too. The owner chose this on 29 December 2026 over one
  large button over the hand.
- **An order that waits for Confirm is a playing card too** (`OrderCard.tsx`):
  where the open card has its picture, it has the sign and the name of the
  order, with the unit that carries it out, and Back. Under it one sentence of
  what it comes down to, without arrows or dots, with Confirm beside it. The
  owner chose this on 28 December 2026 over keeping the stamps in sight: it is
  the lowest, and the map is what you look at then.
- **An order for cards from the reserve is such a card too**
  (`ReinforceOrder.tsx`): the reserve lies on it as cards, and a tap on one picks
  it, another tap one more of it. No popup. Its height never changes with what
  is picked: the sentence under it always has room for two lines.
- **Pinned is a word over the score**, in the colour of its side and on the line of
  "Round": no label, no sign, no pulse. The score is one button; its popup then
  explains Pinned first.
- **An explanation is a plain sentence on a line of its own**, such as
  `.md-order-note`: not in a chip, and no longer than it must be.
- **In the camp and in Settings an explanation is one sentence of at most 25
  words**, or none where the name says enough; the rulebook has the rest.
  `settings.test.tsx` checks it.
- **A setting is a `Setting`** (`Settings.tsx`) in the tab of its kind: its name
  on the left and the choice on the right, a choice out of three under the name.
- **Red is the Shadow, blue the Alliance.** Besides that, red is only for what
  cannot be undone (`.md-danger`), not for a warning such as a clock running out.
- **The style is "Uit de doos": every part belongs to one printed board game.**
  The owner chose this on 27 December 2026 from a proof on the real screens:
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
  - Almendra (`--display`) is for titles, names (a battlefield, a card, a unit,
    an action, a player) and the main button. Tabs, choices, rows, labels and
    other buttons are in Brygada (`--book`) in 600. A new place for Almendra
    goes into `TITLED` in the test.
  - All digits are Brygada's, also in a title (`fonts.css`): the 1 of Almendra
    reads as an I. A number that changes in its place (score, round, clock,
    piles) has `font-variant-numeric: lining-nums tabular-nums` in the rule that
    has its `font:`, which would put it back.
  - On a phone Forces comes from below, as the chat does. On its side, a phone
    has no height for that: there it comes from the left.
- **The tiles of the map are drawn in two hands** (`src/game/tiles/`): seen from
  above (`above.tsx`), which everyone starts with, and as a woodcut
  (`print.tsx`), chosen in Settings, Look, Tiles, on this device. The owner
  chose this on 1 January 2027 from two proposals for the tiles, which had not
  changed since the first version; the drawings of before are out of the game.
  - **A tile is filled to its edge, and no two are the same**: what is on it
    follows from where it lies (`dice`), the same every time. What lies flat
    (`land`) is under the roads; what stands (`out`) is beside them (`free`).
  - **A new kind of tile gets a drawing in both hands**: `tiles.test.tsx`
    fails on one without. A town is drawn over all its hexes (`AboveTown`,
    `PrintTown`).
  - **Each hand has its own grounds** (`--land-*` in `tokens.css`; the
    woodcut's under `[data-tiles="print"]`). The dense forest seen from above
    is dark: its cover shield lies on a lighter green, and a hex that can be
    chosen there is told by its tint more than by its edge.
  - Like a world, a hand is only drawings: the engine, saved battles and the
    server know nothing of it. The picture on the homepage and the one for a
    shared link show the tiles from above.
  - To see them: the tile sheet, `?at=tiles`, with every kind in both hands,
    and `?tiles=print` for a battle as a woodcut.
- **On the map a dashed edge can be chosen, a solid one is chosen**
  (`.md-hl-*`). In the dark theme the solid one is light: the table there is as
  dark as the ink of the others.
- **The units on a hex are read and chosen on the hex itself, large**
  (`BigHex.tsx`): a tapped hex with units is large, its units each a button of
  at least 44 px, also for the target of an attack and the unit to lead. The
  chance to hit a target is on a small parchment tab that sticks out from
  behind its counter, as the number of cards does at a pile: no pennant. The
  chosen one is a little nearer, with the light edge of the large hex round it
  in the counter's own shape: no red round a red one.
  - **The map itself zooms in on that hex, and goes back when it is let go of**
    (`bringNear` in `MapView.tsx`). The owner chose this on 1 January 2027 over
    the hex alone coming out of the map, which stays as a choice on this device:
    Settings, Look, "Zoom on a hex", Whole map or Hex only (`near` in
    `mapLook.ts`). On the 3D table the hex alone comes out, whatever is chosen.
    A change to the large hex is tried with both: `?zoom=map` and `?zoom=hex`.
  - **It is the hex of the map, larger** (`onTile` in `crowd.ts`): its units in
    the rows they have there, each mark by its own place, its ground in its own
    colours. Where the map zooms in, its pennant and its shield are as large as
    those of the hexes round it, on a hex with one row of units; two rows leave
    them no room, and have them small in its corners, as the hex alone has.
  - **A tap beside it on the map puts it back; a tap on another hex with units
    goes straight on to that one**, and the map with it. A tap counts while the
    map still glides. A player who moves the map keeps it where they leave it.
    Where the player has zoomed in that far already, the hex stays in its place
    and nothing moves.
  - On a large battlefield on a small phone the map comes nearer for a hex than
    the player can zoom in (`NEAREST`): its units are to be as large there.
  - **Its name is lettered on the ground, as on an old map** (`BigHex.tsx`): in
    Almendra, in the black of the playing cards, straight under the counter. No
    label, no plate, no arc and no light edge round the letters: a thin paper
    lies over the colours of the tile (`.md-lift-paper`, thicker on the dense
    forest seen from above), so that black is clear on every ground. Only a name
    that has no room on the hex has that edge. Two names beside each other never
    read as one (`widthFor`).
- **The two heavy giants of a side have one name, one drawing and a letter each**,
  X and Y (`twin` in `engine/data.ts`, colours in `LETTER_COLORS`), as a company
  has: "Oak Ent X". On a counter the letter stands left of the giants' sign. The
  owner asked for this on 30 December 2026: two names for the same unit were
  not clear.
- **The cards of a unit in Forces are small cards over each other**
  (`ForcesTable.tsx`): in play in the colour of their side, blank in reserve,
  grey and askew when lost. The owner chose this on 29 December 2026 over
  strokes, one card with a number, and a score. Both armies stand beside each
  other and no name is cut off, also at 320 px.
- **A new icon is like the ones beside it.** A part of the game (an action, a
  unit, the rulebook, Settings, History, the chat, and what stands beside them
  on the map) is a woodcut: slim shapes with a shaded right half and no
  outline (`woodcut.tsx`; `PARTS` in `Sign.tsx`). What works the screen (close,
  back, arrows, zoom, menu) is lines (`LINES` there). A sign has one of three
  sizes, 16, 20 or 24, and at each its lines are as thick. The style sheet shows
  them all in one grid: compare a new one there.
- **The buttons on the map stand in one column at its bottom right, all as large
  and without words** (`--map-btn` in `style/map.css`): Forces, History and Chat
  above the map's own (compass, 3D, whole map), in the battle as in History. The
  owner chose this on 30 December 2026 over names under the signs, a row at the
  foot and a column on each side. The Button guide in Settings names them, and
  the tutorial shows their signs in its words (`{sign:helm}`).
- **On a phone a message comes at the foot of the map, in the middle**
  (`.md-at-foot` in `toasts.css`), beside that column, with the dice of an attack
  above it. The owner chose this with the column. It lies above what is open over
  the foot (an open card, a sheet, the note on a hex, the strip of History:
  `footRoom.ts`), and an attack comes out from under it (`messageTop` in
  `MapView.tsx`).
- **The rules are shown with the pieces of the game**: its cards, hexes and
  units, not an icon with a heading and a sentence. The homepage and "The rules
  in brief" are the same strip (`InBrief.tsx`). The print on those pieces is in
  `style/pieces.css`, which the homepage reads too.
- **The map gets the room.** Nothing new takes height from it on a phone. On a
  phone on its side the bars, the hand and the chosen card stand in one column
  left of the map (`style/landscape.css`), and the map keeps the whole height.
- **The card piles of both sides lie at the head of the map, beside each other**,
  each under the name of its side, and what the enemy plays by its piles
  (`FoeCards.tsx`). The owner chose this on 30 December 2026 over the piles at the
  foot.
  - The enemy's discard pile is closed: the rules of Undaunted do not say whether
    you may look through it, and its designers play that you may not.
  - On a phone held upright the piles are as wide as the map: an attack and a
    large hex keep clear of them (`--head` in `piles.css`, `coveredTop` in
    `MapView.tsx`). What the enemy plays lies between the piles there, and down
    the side of the map on a wide screen.
  - The battlefield moves up or down for the piles and the buttons where it has
    room (`clearOfCorners` in `MapView.tsx`).
  - On a phone the buttons go away while a card is open over the foot of the map,
    and the piles too while a sheet is: never half in sight. A message then has
    the whole width.
- **The reserves of both sides lie on the table beside the board, as in the board
  game** (`Supply.tsx`; `supplies` in `MapView.tsx`), as open as each other. Each
  card has a stack of its own, as thick as it has cards up to four, with how
  many are left on a tab as at a pile; a tap on one tells what the card does.
  The owner chose this on 2 January 2027 over a sheet from the right and a
  strip beside the board.
  - **The Alliance's lies left of the board and the Shadow's right, whichever
    side the player leads** (`RESERVE_AT`): each under the score and the piles
    of its side at the head of the screen. The owner chose this on 2 January
    2027 over the player's own always on the right, for which the score, the
    bar under it and the piles would have changed sides.
  - **They are part of the table**: the player drags and zooms the map to them
    as to any part of it, with a finger and with a mouse. No panel, and nothing
    on the map goes away for them: the piles and the buttons stay.
  - **"Show the whole map" shows the board alone.** They lie just out of sight
    then (`besideOf`), also where the board is narrower than its box and on a
    phone on its side.
  - **The cards of a reserve stick out at its edge of the map, a little under
    the piles of its side** (`EdgeSign`; `EDGE_DROP`): three cards in the colour
    of their side, no button in the column. A tap on them, or a swipe from that
    edge, brings the map to that reserve (`toBeside`), as the map goes to a hex:
    it lies life-size under the piles and beside the buttons. On a phone the
    map comes nearer for it; a box from 600 px wide only slides the board aside.
    The owner chose them on 2 January 2027 over a button at the top of the
    column, a parchment tab with a number and a dashed line with an arrow, and
    asked for them near the piles: not right under them, but a little lower.
  - At the edge the map has left, an arrow on a small tab goes back to the
    board; so do a tap on the board, a swipe back and Escape. A tap on a
    reserve that lies in sight brings the map to it. A player who moves the map
    keeps it where they leave it.
  - They make room: on a wide screen they stand under what the enemy has
    played down the side of the map; on a small phone nearer to the piles,
    above the column of buttons, and beside that column where it begins as
    high as they do.
  - How many stacks lie beside each other follows from the box (`layBeside`):
    as few as leaves them all in sight, and where they cannot all be, the
    player drags the map for the rest.
  - The 3D table has no room beside its board: there a tap on those cards
    opens both as one sheet, the tapped one first.
- **The cards you play lie beside your hand until your turn ends**
  (`PlayedCards` in `Piles.tsx`), small and over each other, as in Undaunted's
  play area. The owner asked for this on 30 December 2026: they are not on the
  discard pile yet. They take no room from the map: on a phone they lie on the
  right of the hand, on its side in the last place of the hand, on a computer in
  the right corner under the map, where the hand stays in the middle.
- **A card moves from where it lay to where it comes to lie, and counts where it
  has landed** (`ToPile.tsx`): what is played flies to its place beside the hand,
  and after the last one they slide together and go to the discard pile as one
  stack, without turning round. What comes from the reserve, a bid and Dread go
  straight there. The piles wait with the new hand until the last card of a round
  has landed (`CLEARED` in `cardMotion.ts`).
  - The enemy's hand and reserve are above the screen: its bid, what it takes from
    its reserve and its Dread fall from there onto its discard pile, one by one, and
    turn over as they land (`FoeCards.tsx`). The owner chose this on 30 December 2026.
  - New cards come out of the draw pile one by one (`deal.ts`): yours fly to the hand and
    turn over halfway (`dealCard` in `cardMotion.ts`), the enemy's go up out of the picture, and the number on the
    pile goes down with each. When it runs out the discard pile slides onto it first (`Mixes` in `DealFx.tsx`). The
    banner of a round has no cards on it. The owner chose this on 30 December 2026 over cards that come up from
    under the hand.
  - A card that Undo gives back comes from beside the hand. Where a sheet lies over the piles, new cards come from
    under the edge of the screen.
- **Nothing gives an attack away before it lands** (`untilLanded.ts`): the map shows the position before
  the attack until then, and so do the hand, the piles of both sides and Forces. A card that a hit takes lies where it
  lay. When the attack lands it flies from there to its unit, where the attack destroys it (`HitFx.tsx`), and the pile it
  leaves dips. In History it comes up out of its unit, for there no hand and piles of that moment are on screen. What the attack led to, such as the end of the round, is said
  then too (`Later` in `Toasts.tsx`), and the enemy's piles wait for the new round as the player's own do.
- **The dice of an attack are thrown over the battlefield, large** (`DiceRoll.tsx`):
  they roll over the map from the attacker's side of the table and come to rest one
  after the other by the message: above it on a phone, under it on a computer. A hit turns red, larger, with a light edge; a miss
  is pale and small. Under them stands which numbers hit. The owner chose this on 30 December 2026 over a tray with a
  compartment for each die and a ruler with the numbers.
  - The first die that hits decides the attack (`decider`): it lands as that die lies still
    (`lateBy`), and the dice after it roll out small and pale. A miss waits for the last die.
    The owner chose this on 30 December 2026: the dice and the loss of a card run into each
    other. No line goes from the die to the unit: the owner had it taken out. The dice
    themselves stay by the message.
  - A Blast has a die in the message of each unit. History throws them again: over the
    battlefield on a phone, in the log on a computer.
  - There is one die, `Die.tsx`, also in the rulebook and the tutorial.
- **A unit that goes off the board is tipped up and flung over its edge**
  (`offBoard.ts`): one side of its counter comes up, as by a finger under it, and it
  turns over and over in the air. The owner asked for this on 30 December 2026: falling
  over and fading was easily missed. It lasts no longer than an attack (`ATTACK_END`).
- **What decides a battle is seen before it is said**: the banner goes up, then
  the score counts, and only then comes the end. A new round waits for the last
  attack to finish (`timeline` in `battleSound.ts`).
- **On a computer nothing lies over the map that can stand beside it**, but for the
  piles in its corners. Messages
  stand in the middle of the bar under the score (`.md-messages`), with only thrown
  dice under them on the table, for which the map makes room; the hand in
  the middle under the map, and the open card in the row of the hand, never over
  the column with Forces. What moves the map aside puts it back (`settles` in
  `MapView.tsx`).
- It has to fit a phone of 320 px wide, a phone on its side and a computer, in
  the light and the dark theme.

## Three worlds: Middle-earth, Roman and 1944

Settings, Look, Theme chooses the world on this device: Middle-earth (what
everyone starts with), Roman, the Batavian revolt of the year 69 round
Nijmegen, or 1944 (`ww2`), infantry platoons with the words of Undaunted. The
owner asked for the switch and for both other worlds on 30 December 2026.

- **A world is only names, drawings and music.** The engine, the log, events, saved
  battles and the server know nothing of it and always speak of Middle-earth.
  So the world can change in the middle of a battle, and two players online can
  each have their own.
- **The screen takes every name from `src/game/world.ts`**, never from
  `engine/data.ts`: `SIDES`, `cardDef`, `lookName`, `actName`, `getScenario`,
  `say`. `worlds.test.tsx` fails on an import past it.
  - They change with the world: read them while drawing, not once when a file
    loads. What must be made once goes in `onWorld`; a component that would not
    draw again by itself calls `useWorld`.
  - A sentence of the engine (the log, an event) goes through `told` first.
  - A text that leaves the device (an invitation, feedback) uses `plain`: the
    other player may have the other world.
- **A new card, action, unit or battlefield gets every world**: its words in
  `worlds/roman.ts` (`ROMAN`, and `ROMAN_FIELDS` for a battlefield) and
  `worlds/ww2.ts` (`WW2`, `WW2_FIELDS`), and an emblem in `romanEmblems.tsx` and
  `ww2Emblems.tsx` where the first one belongs to Middle-earth.
  `worlds.test.tsx` fails on one that is missing.
- **1944 has other words for the rules too**: a tile for a hex, a squad for a
  company, the supply for the reserve, Fog of War for Dread. The texts of the
  game are written once, in the words of Middle-earth, and `say` puts them into
  these (`TERMS` in `worlds/ww2.ts`).
  - A file that draws such texts starts with `/** @jsxImportSource ./words */`:
    then everything it draws goes through `say` by itself (`words/jsx-runtime.ts`).
    What a player wrote gets `translate="no"` there. Elsewhere call `say`.
  - `worlds.test.tsx` fails on a word of the rules that 1944 calls otherwise.
    Put a new one in `TERMS`, and in `OLD_WORDS` in that test.
- **1944 takes only words from Undaunted**: what units, actions and parts of the
  game are called. Its drawings, texts, battlefields and music are this game's
  own, and so is its name: take none of those from another game, and never call
  it Undaunted. The site is public.
- **Each world has battle music of its own** (`Piece` in `music.ts`): the Roman
  one, in `worlds/romanMusic.ts`, opens with the Song of Seikilos; that of 1944,
  in `worlds/ww2Music.ts`, is a slow march written for the game. Another world
  chosen in a battle changes the music at once; in Camp its first line sounds.
  Compare a new piece in loudness with the one there is, melody and all.
- **A card's name has at most 13 characters**, or it does not fit the card. The
  names of 1944 are given, up to 16, and are printed smaller (`nameFit`).
- To see it: `?world=roman` or `?world=ww2` in the trial version, or `yarn shots
  --with world=ww2`, which lays it beside Middle-earth. The style sheet shows
  every card of a world under Emblems.

## How the game sounds

The owner asked for this on 30 December 2026, from an analysis of the sound and
a proposal in six steps. Do not go back on it without asking.

- **Every sound is made in the browser**, from noise and tones (`audio.ts`): no
  sound files. What each thing sounds like is in `sounds.ts`, which sound a unit
  has in `voices.ts`, and when it sounds in `battleSound.ts`.
- **A sound belongs to what is seen, at the moment it is seen.** One sound is one
  thing that happens: a die touching the table, an arrow leaving its bow, a
  counter landing beside the board. `timeline` takes every moment from the
  animation itself (`touches`, `DICE_ROLL`, `salvoOf`, `TIP`, `FLUNG`, `LAND`,
  `RAISE_UP`): change an animation and its sound moves along. Never give a sound
  a moment of its own. `sound.test.tsx` checks them.
  - What the device does not show is not waited for (`seenNow`): with the
    animations off nothing flies, and where the device asks for no movement the
    result sounds at once.
  - A Blast is one throw: its dice roll together and it lands once.
- **Every sound is heard on a phone.** Its small loudspeaker makes next to
  nothing below 300 Hz, so a blow or a drum has a part between 300 and 2500 Hz
  (`low` in `audio.ts`). `trial/sound.test.ts` (in `yarn test:browser`) draws
  every sound in Chrome and measures it, as `style.test.ts` works out contrast:
  a phone takes at most 8 dB of it, none is softer than -39 or louder than
  -13 LUFS, a blow is louder than a card and a fanfare than a blow.
  `node trial/loudness.mjs` prints the figures.
- **Every world has every sound, and none of another age** (`voices.ts`): what a
  unit sounds like follows from what the screen shows of it there. Horn and war
  drum are Middle-earth's, the cornu and a hand drum the Roman world's, whistle
  and snare those of 1944 (`CALLS` in `sounds.ts`). `worlds.test.tsx` fails on a
  bow in 1944 or a rifle in Middle-earth. A new unit, weapon or attack gets its
  sound in every world.
- **Only what happens in the battle has a sound, and three things the player
  does:** a card picked up, an order given, and two notes when the move comes to
  them. No sound on menus, tabs and other buttons.
- **A battle that opens is silent**, and so is an order that is taken back
  (`useBattleSounds`): each battle counts its own orders.
- **History is heard as it is seen** (`useStepSounds`): every order that comes
  on screen there plays out again and sounds as it does, by itself ("While you
  were away") or by hand, also after a step back. The owner asked for this on
  31 December 2026: it was silent by hand.
  - An order that leaves the screen is cut off, with what was still to come of
    it (`sounding` in `playSfx.ts`): no sound of what is no longer shown.
  - Steps that are run along (the frame dragged over the timeline) are silent.
    The one the run rests on is heard from where it is by then.
- **To listen:** the sound sheet, `yarn trial`, `?at=sounds`: every sound under
  a button, an attack as in a battle, in each world, also as a phone makes it. A
  new sound shows there by itself. Claude cannot hear: measure, and let the
  owner listen before it ships.

## Trying out a change

- `yarn trial` serves the trial version: the real game, opened at any moment of
  a battle, also online against a computer without a server
  (`/mordaunted/trial/?at=orders`; `trial/main.tsx` lists the moments).
- `yarn shots` takes screenshots of it on phones and a computer, `yarn shots
  --before` with the version before beside them. The owner likes to see every
  change on screen that way.
- **On a computer a trial version shows the game in an iPhone 13 mini and an
  iPhone 17** (`trial/Phones.tsx`): beside each other or one alone, upright or
  on its side, each with the status bar, the camera and the home line of that
  iPhone, or as wide as the window. The owner asked for this on 2 January 2027,
  as the test versions of the owner's other game have it. A build does it by
  itself; `yarn trial` and `yarn shots --with phones` with `phones` in the
  address. On a phone a trial version is the game itself, on the whole screen.
  - **A Galaxy S25 and a Pixel 9 stand beside them at a tap** (`PHONES` in
    `trial/screens.ts`): the owner asked for Android too, on 2 January 2027.
    Each phone in the bar is on or off, so an iPhone stands beside an Android
    phone; the two iPhones are what it begins with. An Android phone has the
    page between its status bar and its bar for gestures, and no edge to keep
    clear. The heights of those bars are about right, not measured.
  - `trial/build.test.ts` (in `yarn test:browser`) builds it, and checks that
    the game's styles come in the order the site has them: a build that puts
    them together otherwise shows a screen the game does not have.
- **The newest trial version is always on the site, at /test/**
  (`https://mordaunted.yasat.nl/test/`): the trial version of the branch
  `test`, which every deploy builds and puts beside the game
  (`scripts/test-version.mjs`, `deploy.yml`). The owner asked for this on
  2 January 2027, to try a change quickly: it is there within a minute of a
  push (39 seconds when it was measured).
  - **To show the owner a change, push it to `test`**: `git push --force
    origin HEAD:test`. `test` is no history: what was pushed last stands
    there, and the owner has asked for this push. The branch must have main's
    `.github/workflows/test.yml`, which asks for the deploy: merge main into an
    older one. Then give the address with the moment where the change shows
    (`/test/?at=reserve`), once the run "Test and Deploy to GitHub Pages" that
    follows has passed.
  - **It says what is new as it opens** (`trial/TestNotes.tsx`): the commits
    that main does not have, a merge apart, in a popup, once on each device,
    and on a computer under "What is new" in the bar. So the first line of a
    commit says what the owner will see, in plain words. A line
    `Trial: at=reserve&map=osgiliath` in a commit message is the moment /test/
    opens at when its address names none.
  - **A page that is open goes to a newer test version**: by itself when it has
    only just opened, else with a notice and a button.
  - **On a phone it is an app of its own on the home screen**, beside the
    game: "Mord Test", which opens at /test/ (`trial/app/`; `TRIAL_APP` in
    `trial/vite.config.ts`). Its icon is the crest of the game by candlelight
    over a strip of parchment with the word TEST: the owner asked for an icon
    of its own on 2 January 2027, and the drawing is Claude's choice. The PNG
    files are the drawings `icon.svg` and `icon-maskable.svg` at the sizes a
    phone asks for: change them together. A trial version built by hand has
    none of this.
  - **On a phone a tab at the edge of the screen opens its menu** (`Tab` in
    `trial/TestNotes.tsx`): the moments to open the game at (`trial/picks.ts`),
    in groups, with a battlefield and a side to go with one, beside what is
    new. The owner asked on 2 January 2027 to load a state in the test app,
    such as a battle in progress; the tab, where it lies and the list of
    moments are Claude's choice. A computer has the same list in its bar.
    - A finger drags the tab along its edge, out of the way of what is tried,
      and it stays there. On a phone on its side the left edge is the hand's:
      there it hangs from the top edge.
    - **A moment worth trying goes into `PICKS`**, with a name that says what
      is on screen: `build.test.ts` opens every one. A moment that only its
      own battlefield and side get to is `own`; any other that no battle gets
      to with what was picked opens on its own (`start` in `main.tsx`).
    - The menu says that Thoran is the computer, inside the page: the owner
      took the battle against him for a real one.
  - **A device can ask it for a notification of a new test version**, at the
    foot of that popup (`trial/tellMe.ts`). The owner asked for this on
    2 January 2027, for the test app on the phone.
    - The online server keeps the devices and sends it (`server/src/testers.ts`,
      `Testers` in `worker.ts`). A deploy says no more than "look" (`POST
      /test/built`, the last step of `deploy.yml`): the server reads from the
      site itself which test version is there (`version.json`), and tells the
      devices when it is another one that has something the game does not,
      with the first line of its newest commit. So nobody else can have one
      sent, or put words in it.
    - A device that asks gets one at once, which says that it is on: it shows
      that they arrive, and the server keeps no device that gets none.
    - The test version has a service worker of its own for it
      (`trial/app/sw.js`), which has /test/ alone and keeps nothing on the
      device. Until a device asks, the game's worker has /test/ too: `worker()`
      in `tellMe.ts` takes only the one whose scope is /test/ itself, or the
      player's own subscription would be turned off there.
    - It is there only with the server's address, which a deploy gives the
      build (`VITE_ONLINE_SERVER` for `scripts/test-version.mjs`). No push
      service is behind a test: `withPushService` in `trial/browser.mjs`
      stands in for the browser's part.
  - **It leaves the game alone.** The owner plays on the same phone: a build
    keeps its things on the device under names of its own (`trial/...`), and
    finds none of the game's notifications (`leaveTheGameAlone` in
    `trial/main.tsx`). What a trial version keeps or asks of the device goes
    through there; its own notification took the device's own before that.
    `trial/offline.test.ts` opens it beside the game, with the player's
    notifications on.
  - **It never stands in the way of the site.** A deploy for `test` takes the
    site of main as it was tested and built (kept by its commit), so the game
    is not built again for it. When `test` cannot be built, /test/ says so;
    when it has nothing that main has not, /test/ is the game as it is.
- **The README draws the way of a change to /test/ and into the game**
  (`docs/setup.svg`, under Deployment), with a table of how long each way
  takes. The owner asked for both on 2 January 2027: keep them true when a
  workflow, a branch or what a deploy does changes.
- The skill `trial-version` tells how to give the owner something to try, on
  /test/ or as an artifact, the skill `new-battlefield` how to add a
  battlefield from a scenario.
- Do not write a new test page or screenshot script: extend these.

## The tests on GitHub

A pull request waited eight to ten minutes for its tests, on one machine. The
owner asked on 2 January 2027 why, and to have them faster: since then they
run on nine machines at once (`deploy.yml`) and take about two minutes, as
long as the slowest of those. The repository is public, so machines cost
nothing.

- **Each kind of work has a machine of its own**: the checks (types, `yarn
  test:saves`, build), `yarn test`, the tests in the browser, and the built
  site in a browser. A new step goes into the job it belongs to, or into one
  of its own: not in a row behind the slowest.
- **The tests of `browser.test.ts` run in five parts, each on its own machine**
  (`trial/part.ts`): `PART=2/5 yarn test:browser browser.test.ts` runs the
  second. A machine keeps four pages busy at once (`maxConcurrency`): more only
  wait for each other. A new test goes to a part by itself, and so does a new
  group, as long as it is a `describe.concurrent` with its tests straight in
  it. When the parts take over two minutes, add one to the list in
  `deploy.yml`.
- **A new test file in `trial/` runs on the machine of the built site**, by
  itself: that one runs every file but `browser.test.ts`.
- **In a test, tap a thing once it lies still** (`closeSheet` in
  `browser.test.ts`). Playwright tries a tap on a thing that moves again, and
  from the second try on it first scrolls that thing to another place in its
  box. The table (`.md-main`) scrolls along where the map is larger than its
  box, and the map lies elsewhere from then on. Such a test passes alone and
  fails on a busy machine.
- Every job begins with `.github/actions/setup`: Node, and the installed
  packages from a cache for as long as `yarn.lock` stays the same.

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
