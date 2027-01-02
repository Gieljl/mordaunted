---
name: trial-version
description: Make a playable trial version or screenshots of a change to the game, before it ships. Use when the owner wants to try, see or compare a change to the screen, or when you want to look at your own change.
---

# A trial version and screenshots

The trial version (`trial/`) is the real game from `src/`, opened at a chosen
moment of a battle. Do not write a new test page or screenshot script: extend
this one, so that the next change has it too.

## Look at it yourself first

```sh
yarn trial                                    # http://localhost:5173/mordaunted/trial/?at=orders
yarn shots --before                           # your orders on a phone and a computer, before and after
yarn shots --at bid,foe --screen small,landscape --theme light,dark
yarn shots --tap '[data-card]' --tap '[data-act=move]'   # with a card chosen and its action
```

- The moments (`at`) are at the top of `trial/main.tsx`: `bid`, `wait`,
  `orders`, `foe`, `away` (History, at what was missed), `computer`, `rouse`
  (the Ent Elder with three Ents), `banner` (one to take from the enemy), `reserve`
  (the King, with the whole reserve to pick from), `joins` (the card of a unit that is not on the map yet), `pinned` (an enemy without infantry), `played` (your last order, the others beside your hand),
  `dice` (an attack is thrown as it opens; `dice=1` to `4` for how many, `dice=blast`,
  `dice=foe` for one of the enemy, `dice=hand` for one that takes a card from my hand,
  `result=miss` and so on for what comes of it), `supply` (the enemy takes cards from its reserve),
  `round` (your last card ends the round and new ones are dealt), `reshuffle` (the same, and the draw pile runs out),
  `tutorial`, `camp`, `battles` (Camp, with a battle in every group), and the end of a battle: `end`, `lost`, `rematch`. The online ones play against a computer called
  Thoran, on a server inside the page (`trial/server.ts`).
  `style` is the style sheet: every colour, letter size, button, message and
  card on one page (`trial/StyleSheet.tsx`).
  `sounds` is the sound sheet: every sound under a button, and an attack as it
  sounds in a battle, in each world (`trial/SoundSheet.tsx`). A change to the
  sound is tried there, by ear: screenshots show nothing of it.
  `tiles` is the tile sheet: every kind of tile of the map, seen from above and
  as a woodcut (`trial/TileSheet.tsx`).
  `yarn shots --at home` takes the homepage, from top to bottom, and
  `--at stats` the statistics page, with made-up figures (`trial/stats.ts`).
- Others in the address: `map`, `side` (1 leads the Shadow), `world` (`roman`
  or `ww2`: the Roman world or 1944; `yarn shots --with world=ww2` shows it beside
  Middle-earth), `tiles` (`print`: the tiles of the map as a woodcut), `zoom`
  (`hex`: a hex whose units come large comes out of the map alone, as Settings,
  Look can set it; without, the map zooms in on it), `round`, `tap`
  (what to tap once it is open) and `bar` for a bar on top to go from one
  moment to another. `phones` shows the game on a computer in an iPhone 13 mini
  and an iPhone 17, as a build does by itself (below): `phones=17` that one
  alone, `phones=17,pixel-9` beside a Pixel 9, `phones=androids` the Galaxy S25
  and the Pixel 9, `phones=all` all four, `turned` on its side. `notify=on` gives the device notifications, which a
  browser without a push service cannot have: Settings then has the row that
  sends a test notification (`notify=lapsed`: and that test fails).
- A proposal with a switch in the address: `yarn shots --with <switch>=<on>`
  makes one picture for each moment, with and without it on every screen.
- Pictures go to `shots/` (not in git), with `--before` side by side. **Look at
  every picture before you show it**: cut-off text, buttons over each other, a
  message still on screen.
- A moment that is missing (a full reserve): add it to
  `trial/main.tsx` and to `MOMENTS` in `trial/browser.test.ts`. One that is
  worth trying by hand also goes into `PICKS` in `trial/picks.ts`: the list the
  owner picks from on /test/, which `trial/build.test.ts` opens one by one.

## Something to try: /test/

The site has the newest trial version at `https://mordaunted.yasat.nl/test/`:
on a phone the game itself, on a computer the game in phones. It is the trial
version of the branch `test`, and a push puts it there in about a minute.

1. Commit the change. The first line of the message says what the owner will
   see: /test/ shows the commits that main does not have in a popup as it
   opens. A line `Trial: at=orders&map=osgiliath` in the message is the moment
   /test/ opens at when its address names none.
2. Look at it yourself: `node scripts/test-version.mjs --ref HEAD --out
   dist-trial` builds what /test/ will be, popup and all (`python3 -m
   http.server` in `dist-trial/`).
3. `git push --force origin HEAD:test`. The owner asked for this push; `test`
   is no history, and what another thread put there gives way. The branch must
   have `.github/workflows/test.yml` (merge main into an older one): it asks
   for the deploy of main, which builds `test` beside the site.
4. Wait for the run "Test and Deploy to GitHub Pages" that follows (`gh api
   "repos/<owner>/<repo>/actions/runs?event=workflow_dispatch&per_page=1"`),
   and look at its step "Build the test version": when that failed, /test/ says
   so in place of the game. `/test/version.json` names the commit that is there.
5. Give the owner the address with the moment in it
   (`https://mordaunted.yasat.nl/test/?at=reserve`), and say what is different
   and what to choose.

The deploy never builds the game again for it, and a battle of the owner's own
on that phone is left alone: a build keeps its things apart from the game's.

The owner may have /test/ on the home screen of a phone as an app of its own,
"Mord Test". That app opens /test/ without a moment in its address, so always
give the moment in the commit too (the `Trial:` line of step 1): then the app
opens where the change shows.

- **The owner's phone gets a notification of a new test version**, when it
  asked for one: the deploy tells the online server to look, and the server
  sends the first line of the newest commit. One more reason for that line to
  say what the owner will see. The step "Tell the server to look for a new
  test version" of the deploy says how many devices were told (`told`).
- **In that app a tab at the edge of the screen opens the menu**, with the
  moments to open the game at (`trial/picks.ts`), a battlefield and a side. So
  the owner can go to another moment than the one you gave: say which one
  shows the change when it is not where the app opens.

## Something to try: an artifact

For proposals that stand beside each other, each its own trial version, or
when /test/ has another thread's change that the owner is still trying.

1. Build it, opened where the change shows:
   `VITE_TRIAL="at=orders&map=osgiliath" yarn trial:build`. The result is in
   `dist-trial/`, with relative addresses, so it works from any folder.
2. Open that build once yourself (`python3 -m http.server` in `dist-trial/`).
3. Publish the folder as an artifact: `index.html`, `phone.html` and everything
   in `assets/` under the same paths. It needs no server and no storage.

What the owner wants of a trial version:

- **On a phone the game fills the whole screen.** No page around it, no
  explanation above it. Explain in the message.
- **On a computer the game stands in an iPhone 13 mini and an iPhone 17**
  (`trial/Phones.tsx`), beside each other or one alone, upright or on its side,
  or as wide as the window, as a computer has it. A Galaxy S25 and a Pixel 9
  are in the bar too: each phone is on or off. A build does this by itself;
  the bar above them has every moment, so `bar` is for a phone only.
  - Each screen is a frame with `phone.html` in it, the same page: it has a
    battle of its own, and what the address says reaches it through the name of
    its frame (`trial/screens.ts`). A change that is about one screen opens
    there: `VITE_TRIAL="at=orders&phones=17&turned"`.
  - An iPhone's screen has the edges of one: the status bar above the game, and
    room for the camera and the home line that the game keeps clear itself. A
    style that reads `env(safe-area-inset-*)` needs nothing for it
    (`trial/vite.config.ts`).
  - A bar of your own, for a switch between proposals, shows in each phone as
    it does on a real one.
- **A battle that is under way**, with its start and every order from the
  opening on, so that History and Undo work: `againstComputer` in
  `trial/main.tsx` plays one like that.
- **Several proposals:** each its own trial version, or one with a switch in
  the bar (`bar`). Name a proposal by what it looks like, and show them beside
  each other in one picture too.
- The question with it is short: what is different, and what to choose.

## After the choice

Put what was chosen in `src/`, and leave the proposals that lost out of the
branch. If the choice is a rule for later changes, add it to "How the game
looks" in `CLAUDE.md`.
