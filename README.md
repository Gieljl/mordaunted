# Mordaunted

A deck-building battle for two on a hex map: the Alliance of Elves and Men against the armies of the Shadow. Bid for initiative, give your orders and hold the objectives.

Play it at **https://gieljl.github.io/mordaunted/**.

## Tech stack

**The app**
- React 18 and TypeScript 6, with no other runtime libraries: no UI kit, state library or router.
- Vite 8 builds three pages: the homepage (`index.html`), the game (`play/`) and the statistics page (`stats/`).
- Plain CSS (`src/game/style/`, named in order in `mordaunted.css`, and `home.css`), with CSS variables for the light and dark themes. Fonts: Almendra and Brygada 1918, served by the site itself (`src/fonts.css`).
- The map, tiles, counters and icons are hand-made SVG in React components (`MapView.tsx`, `Glyph.tsx`, `ActIcon.tsx`, `CardPicture.tsx`).
- A web app manifest and a service worker (`public/sw.js`): Add to Home Screen, play without a connection, push notifications and a badge on the app icon.
- Battles and settings are kept in the browser (localStorage). There are no accounts.

**Rules and the computer opponent**
- The rules engine (`src/game/engine/`) is plain TypeScript: a pure reducer (`applyAction`) with a seeded RNG. The server runs the very same code, so the rules are the same everywhere.
- Two computer opponents:
  - the simple one (`engine/ai.ts`), which the tutorial plays;
  - the planner (`src/game/ai/`), at three levels (Recruit, Veteran, Commander). It thinks in a Web Worker, so the page does not stall.

**Online server** (`server/`)
- A Cloudflare Worker, deployed with wrangler 4.
- Durable Objects backed by SQLite:
  - one per match (`GameRoom`);
  - one that limits feedback;
  - one for the statistics.
- Live updates over a WebSocket. Web Push with VAPID keys for notifications.
- Feedback sent from the game becomes an issue in this repository.

**Hosting and CI**
- The site is on GitHub Pages, at the custom domain mordaunted.yasat.nl.
- GitHub Actions:
  - every pull request runs typecheck, tests, `yarn test:saves`, build and `yarn test:browser`, on several machines at once: about 2 minutes;
  - every push to main runs tests, `yarn test:saves` and build, then deploys to Pages;
  - every push to the branch `test` puts its trial version on the site, at `/test/`;
  - a separate workflow deploys the server, only when something in `server/` or the rules engine changes.
- yarn, Node 22.12 or later.

**Tests**
- Vitest 5, for:
  - the rules engine, the computer opponent and the battlefields;
  - online play and the server.
- Tests run in Node; a test file that needs a browser (the DOM, localStorage) starts with `// @vitest-environment jsdom` and gets jsdom.
- Battles in progress outlive updates (see `CLAUDE.md`):
  - `savedBattles.test.ts` and `oldBattle.test.tsx` open every battle an older version saved (`src/game/fixtures/`): in the engine, by the computer, on the server and in the whole game on screen;
  - `yarn test:saves` has the version before a change play battles in a git worktree, and opens them with this one. It also stops at a fixture that was changed or removed. CI runs it on every pull request and before every deploy.
- `yarn test:browser` (`trial/browser.test.ts`) plays in Chrome, with playwright-core: every moment of a battle on phones and a computer, orders given on each, and battles of older versions played on. `trial/offline.test.ts` builds the site and plays it without a connection, after an update too. Both use the Chrome on the machine (`CHROME_PATH` names another). They take six minutes on one machine, which keeps four pages busy at once and no more. So on GitHub the tests of `browser.test.ts` run in five parts, each on a machine of its own (`trial/part.ts`): `PART=2/5 yarn test:browser` runs the second of five. A new test goes to a part by itself, and a new test file in `trial/` runs on the machine of the built site.
- The arena (`src/game/ai/arena.test.ts`, skipped unless `ARENA` is set) has the computer play itself many times, to measure a battlefield's balance.

## Project

| Path | What |
| --- | --- |
| `index.html`, `src/home/` | The homepage |
| `play/index.html`, `src/game/` | The game: React UI, map and tutorial |
| `src/style/tokens.css` | Every colour, size and shape of the game, the homepage and the statistics page, by name |
| `src/game/engine/` | Rules engine (pure reducer, seeded RNG), card data, faction themes and the computer opponent |
| `src/game/online.ts`, `src/game/OnlineScreens.tsx` | Online play in the app: invites, live link, clocks, push notifications |
| `src/game/news.ts` | What's new: release notes, shown once to returning players after an update |
| `public/sw.js`, `public/manifest.webmanifest` | Service worker that keeps the game on the device and shows notifications; web app manifest (Add to Home Screen) |
| `server/` | Online server: a Cloudflare Worker with one Durable Object per match |
| `trial/` | The trial version (not on the site): the real game opened at any moment of a battle, for trying out changes, screenshots and the test in the browser |
| `.claude/skills/` | Instructions for Claude Code: a trial version for the owner, a new battlefield from a scenario |
| `stats/index.html`, `src/stats/` | The statistics page (`/stats/`), open only with the statistics token |
| `src/game/battleStats.ts`, `server/src/stats.ts` | Statistics: offline battles reported by the app, online ones recorded by the server, and the summary |
| `src/game/playerCount.ts`, `server/src/active.ts`, `src/home/active.ts` | How many play, on the homepage: the battles in progress, and the players and battles of the last 7 days |

```sh
yarn install
yarn dev        # local server
yarn test       # unit tests (vitest)
yarn test:saves # battles saved by the version before this change open in this one
yarn test:browser # the game played in Chrome
yarn trial      # the trial version: /mordaunted/trial/?at=orders
yarn shots      # screenshots of it (yarn shots --help)
yarn build      # typecheck and build into dist/
```

## Trial version

`trial/` opens the real game at a chosen moment of a battle, to try out a change without playing up to it. It is not part of the site.

- `yarn trial` serves it: `/mordaunted/trial/?at=orders&map=osgiliath`. `at` is one of `bid`, `wait`, `orders`, `foe` (online, against a computer, on a server inside the page), `computer`, `tutorial`, `camp`, `battles` (the camp, with a battle in every group of its list), `end` and `lost` (the last order against the computer, won and lost) and `rematch` (an online battle that is over), `style` for the style sheet with everything the screen is made of, or `stats` for the statistics page with made-up figures; `side`, `round` and `bar` are explained in `trial/main.tsx`.
- `yarn trial:build` builds it into `dist-trial/`, to put anywhere. What it opens with comes from `VITE_TRIAL`: `VITE_TRIAL="at=orders&map=wold" yarn trial:build`.
- On a computer a build shows the game as a phone has it (`trial/Phones.tsx`): in an iPhone 13 mini and an iPhone 17, in a Galaxy S25 and a Pixel 9, any of them beside each other or one alone, upright or on its side, or as wide as the window, with a list to go to another moment. Each screen is a frame with `phone.html` in it, the same page, and has a battle of its own. On a phone a build is the game itself. `yarn trial` shows the phones with `phones` in the address (`phones=17` for that one alone, `phones=androids` or `all`, `turned` for on its side); `phones=off` leaves them out of a build.
- **The test version**: the site has the newest trial version at [`/test/`](https://mordaunted.yasat.nl/test/), to try a change before it is in the game. It is the trial version of the branch `test`: `git push --force origin HEAD:test` puts a change there in about a minute (`.github/workflows/test.yml` asks for the deploy of main, which builds `test` beside the site with `scripts/test-version.mjs`). As it opens it shows what is new in it, the commits that main does not have, once on each device, and a page that is open goes on to a newer one. On a phone it can be put on the home screen as an app of its own, "Mord Test", with its own icon (`trial/app/`). There a small tab at the edge of the screen opens its menu: the moments to open the game at (`trial/picks.ts`: the camp at a first visit or with battles, a new battle against the computer or one in progress, an attack, the end, an online battle against a computer called Thoran, and more), each with a battlefield and a side, beside what is new; a computer has the same moments in its bar. At the foot of that menu a device can ask for a notification of a new test version (`trial/tellMe.ts`): after a deploy the online server looks on the site which test version is there, and tells the devices that asked when it is another one, with the first line of its newest commit (`server/src/testers.ts`; `POST /test/push`, `/test/unpush` and `/test/built`). The test version has a service worker of its own for that (`trial/app/sw.js`), which has `/test/` alone. It keeps its own things on the device apart from the game's, so the battles and the notifications of a player on that device stay as they are. `node scripts/test-version.mjs --ref HEAD --out dist-trial` builds it from a checkout.
- `yarn shots` takes screenshots of it on phones and a computer, `yarn shots --before` with the version before your change beside them (in `shots/`).

## Online play (1 versus 1)

The host picks a battlefield, a clock and a side, and gets an invite link. Whoever opens the link and accepts it plays the other side. Without an opponent at hand, the host picks *Anyone* and the battle goes to the waiting room. There are no accounts: each player gets a secret token, kept in that browser's localStorage.

- **Realtime**: at most 10 minutes for each turn (a bid, or all of a round's orders).
- **Async**: up to 24 hours for each move.

A player whose clock runs out loses the battle; a player can also resign.

You can have several battles running at once, with different people: every invite is a battle of its own. Players give a name (stored on the device, no account) so the list shows who each battle is against. Async players get one extra notification when an hour of their time is left. *History* (looking back at the battle) works online too: the server rebuilds every earlier position as that player saw it (`GET /games/:id/history`), so nothing hidden is revealed. The menu lists all battles with *your move* first and the time you have left; inside a battle *Other battles* in the menu goes back to camp, to the others, and a badge on it and on the menu button counts those waiting on you. The app checks all battles in one request (`POST /games/status`) every 30 seconds while it is on screen, and notifications name the opponent (“Your turn vs Anna”). The server keeps the full game state, checks every action with the same rules engine (`src/game/engine/`) and sends each player only their own view (`viewFor`): the enemy's hand, deck order, pending bid and the random seed stay on the server. Updates arrive over a WebSocket while the app is open. The same link shows whether the opponent is online: the dot before their name in the status bar is filled while they have this battle on screen. Settings → Online → Online status turns this off, for both players of a battle at once. When a player's app is closed or in the background, the server sends a Web Push notification once it is their move (their bid, or their orders once the opponent has given all of theirs), not for every order the opponent gives, and when the battle ends. On iPhone and iPad, web push only works after *Add to Home Screen*. Settings → Online → *Test notification* (there while notifications are on) has the server send one to that device at once, by the same road and about no battle (`POST /push/test`, at most 12 an hour per sender), and says what stood in the way when it did not go out. The app icon carries a badge with the number of battles waiting for the player (their move, or an unread chat line): the app sets it while it is open, and the service worker counts on from each notification while it is closed (every push says which battle it is about and whether it is now the player's move). On iPhone and iPad the badge needs notifications allowed, like push.

**Links and the installed app**: a tapped link opens in the browser, never in the app added to the Home Screen (on Android only an app installed through Chrome can take links, once *Open supported links* is on for it; iPhone never hands them to the app), and on iPhone and iPad the app keeps its storage apart from Safari's. So the online tab has *Join a battle*, where a pasted invite (the link, the whole message, or the code) is accepted in the app itself, and an invite opened in the browser offers to copy it for the app. A battle already accepted in the browser moves with the menu's *Play in the app or on another device*: it gives the player's own seat link (`?seat=<id>.<token>`), pasted in the app or opened on another device. Both devices then play the same side; the server keeps notifications for up to 5 devices per side. On Android the manifest's `share_target` puts Mordaunted in the share sheet, so an invite can be shared from the chat app straight into the game, and the app's list also picks up battles accepted in a browser tab that shares its storage.

**Find players** (`src/game/FindPlayers.tsx`), on the homepage (`/play/?find`) and in the waiting room, asks only for the pace. It then shows the battle of whoever has waited longest at that pace, to accept as an invite, or puts one of your own on the board, on the battlefield you picked last. A battle of yours that waits already is opened again.

**Waiting room**: the Online tab shows the board of battles whose host plays any opponent (`GET /waiting`, asked again every 10 seconds while it is on screen). Whoever takes one first plays it: the board gives out the same single-use invite a link holds. An async battle stays for 7 days, until someone takes it or the host calls it off (`POST /games/:id/withdraw`); a realtime battle is only shown while its host has it on screen, because its clocks start at once. The board shows a host's name, the battlefield, the clock and the free side, at most 100 battles, and at most 5 from one address (told apart by a hash of it, kept with the battle while it is on the board and never sent to anyone). One Durable Object (`WaitingRoom`) keeps the board; the rules for it are in `server/src/waitingRoom.ts`.

**Undo**: a player can take back their last order while it showed them nothing new (`POST /games/:id/undo`): no dice were rolled, no card was drawn, and the turn is still theirs. A bid, and the last order of a turn, stand. `canTakeBack` in the engine decides, for battles online and offline.

**While you were away**: each device remembers how much of a battle it has shown. When the player comes back, *History* opens at the first of the opponent's orders since then and plays them one by one. After the last one the battle goes on by itself. The player can also pause or step through them, and goes straight to the battle with *To battle* or with a tap on a card in the hand, which opens at once.

**Rematch**: after a battle either player can ask for another one, with the same battlefield, clock and rules and the sides swapped (`POST /games/:id/rematch`). The opponent sees the request in the finished battle and in the list, and gets a notification; accepting it starts the battle.

**Chat**: the speech-bubble button on the map opens a chat with the opponent, during the battle and after it. It has quick phrases ("Good luck!", "Well played") for phones. A new line pops up briefly over the map, the button and the list of battles mark unread messages, and a player whose app is closed gets a notification with the message. Lines are at most 300 characters, at most 5 in 10 seconds, and a match keeps its last 200 (`POST /games/:id/chat`). *Mute* hides the opponent's lines on that player's side and stops their chat notifications (`POST /games/:id/mute`).

Matches are stored in the Durable Object; an invite nobody accepts is deleted after 7 days, a finished match after 30 days.

### Running it locally

```sh
cd server
yarn install
yarn vapid-keys > .dev.vars   # VAPID keys for push notifications
yarn dev                      # http://127.0.0.1:8787
```

Then start the app against it: `VITE_ONLINE_SERVER=http://127.0.0.1:8787 yarn dev`, and open http://localhost:5173/mordaunted/play/ in two browsers.

### Deploying the server

1. Create a Cloudflare account (the free plan includes Durable Objects) and an API token with the *Edit Cloudflare Workers* template.
2. Generate VAPID keys once with `yarn --cwd server vapid-keys`. Store them as repository secrets `VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY`: the deploy workflow puts them on the worker (or store them by hand with `npx wrangler secret put …` in `server/`). Keep the same keys afterwards, or existing notification subscriptions stop working.
3. In the GitHub repository settings add the secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`. `.github/workflows/server.yml` then deploys `server/` on every push to `main` that touches it or the engine (or deploy by hand with `yarn --cwd server deploy`).
4. Add the repository variable `ONLINE_SERVER_URL` with the worker's address (e.g. `https://mordaunted.<account>.workers.dev`) and redeploy the site (the variable is read when the site is built). Without it, the online option is shown as not available.

5. For the feedback button: create a fine-grained GitHub token with access to only this repository and the permission *Issues: Read and write*, and store it as the repository secret `FEEDBACK_GITHUB_TOKEN`. The deploy workflow puts it on the worker, which then turns feedback into issues (labelled `bug`, `enhancement` or `question`, at most 5 per player per hour). Without it the button opens GitHub's own new-issue form, filled in, which needs a GitHub account.

6. For the statistics page: generate a token with `yarn --cwd server stats-token` and store it as the repository secret `STATS_TOKEN` (the deploy workflow puts it on the worker), and in your password manager. Then open `/stats/` on the site and enter it. See [Statistics](#statistics).

`server/wrangler.toml` sets the allowed origins (`ALLOWED_ORIGINS`), the page notifications open (`PLAY_URL`), where the site has its test version (`TEST_URL`) and the repository feedback goes to (`FEEDBACK_REPO`); change them when the site moves to another domain.

## Statistics

`/stats/` shows how many battles are played (online and offline), how many are finished, how long they last (rounds and time), how players do against each level of the computer, which side wins each battlefield, battles per day, and where players are from (by country, in all and for each of the last 30 days). It is linked from nowhere and kept out of search engines, but the page itself is public like the rest of the site (and the code is on GitHub): what keeps the figures private is the token.

- **Access**: `GET /stats` on the server answers only with `Authorization: Bearer <STATS_TOKEN>`. The token is a worker secret, never in the repository or the built site. Without it (or with one shorter than 32 characters) the statistics are closed to everyone. The page asks for the token and keeps it for the tab only, or on the device when *Remember* is ticked; *Sign out* forgets it. To shut out a device that had it, store a new token.
- **What is recorded**: one row per battle in a Durable Object (SQLite): mode, clock or computer level, battlefield, when it began and ended, rounds, time, winner, and the country it was played from (both players' countries online). No names, chat, tokens or addresses. The country is the one Cloudflare gives each request (`request.cf.country`, from the connection, so a VPN counts where it comes out); the server never looks the address up or keeps it, and a report cannot name its own country. The server records online battles itself (invite, start, end). The app reports offline battles (against the computer, pass and play, the tutorial) with `POST /stats/game` when one begins and when it ends; the battle's id comes from its seed and start time, so nothing is stored on the device for it. Anyone could send such a report, so the server checks every field and takes at most 60 an hour from one address (counted by a hash of it, in memory only, never stored).
- **On the homepage**: two numbers for everyone, from `GET /active` (`server/src/active.ts`, `src/home/active.ts`): the battles in progress, and the players and battles of the last 7 days. A low number is left out (`SHOWN_FROM`), and without a connection their place stays empty. In progress is every online battle that is not over, and an offline one that began in the last 24 hours and was not finished (the server does not hear of one that a player leaves for good). The battles of the week are those of *Last 7 days* on the statistics page. A player is a device that had a battle on screen, so someone with two devices counts twice. Once a day such a device sends `POST /stats/player` (`src/game/playerCount.ts`) with only the day it was counted on before, and the server moves it from that day to today: it keeps a number per day, and nothing that tells one player from another. The players show once they have been counted for a whole week.
- Battles count from the first deploy with statistics; battles that ended before it are not in them. Time offline is time spent playing (a pause over 5 minutes counts as 5); online it runs from the accepted invite to the end.

### Errors

The statistics page also lists what goes wrong at players and on the server, so that it does not go unseen.

- **What is reported**: the message and the stack of the error, the mode, battlefield, round and phase of the battle on screen, the kind of browser and the commit the site was built from. No name, token or address; from links in it everything after `?` or `#` is cut off. The app sends it with `POST /stats/error` (`src/game/errorReport.ts`): each error once, at most 5 each time the game is opened. No connection and errors of browser extensions are left out.
- **What is kept**: one row per error with a count (`server/src/errors.ts`), until it has stayed away for 30 days, and at most 100. The server takes at most 60 reports an hour from one address.
- **From an error to the code**: *Copy* it on the page and save it as `error.txt`. Check out the version it names, build it as the site is built (`BASE_PATH=/ VITE_ONLINE_SERVER=<the repository variable ONLINE_SERVER_URL> npx vite build --sourcemap`), and `yarn trace < error.txt` puts the file and line of the source in its stack.
- The server's own log is in the Cloudflare dashboard (Workers > mordaunted > Observability), without a line for each request (`server/wrangler.toml`).

## Deployment

![From a change to the site. To try it: a push to the branch test, for which test.yml asks for a deploy that builds the test version, at /test/ after less than a minute. Into the game: a pull request, its tests, a merge into main and a push, for which the deploy tests and builds the game, at / after about 4 minutes.](docs/setup.svg)

| Way | Until a change is on a phone | Where |
|---|---|---|
| A push to `test` | less than a minute: 39 seconds when it was measured | at [`/test/`](https://mordaunted.yasat.nl/test/), always the same address, and not for the players |
| An artifact in Claude | about half a minute | in Claude only, with a new link each time |
| A merge into `main` | about 4 minutes: the tests of the pull request 2, the deploy 2 | in the game, for every player at once |

The time of a deploy is the median of the 8 on GitHub from 31 December 2026 to 2 January 2027. The tests of a pull request took 8 minutes then (the median of 10 runs), on one machine; since 2 January 2027 they run on nine machines at once, and take as long as the slowest of those, about 2 minutes (the first runs of that day). A push to `test` was measured on 2 January 2027: 39 seconds from the push until the site had the test version, of which 8 for `test.yml` and 30 for the deploy. That deploy leaves out the tests, the battles of older versions and the build of the game, and builds the test version itself in 2 seconds.

`.github/workflows/deploy.yml` runs the tests on pull requests, as four kinds of job side by side: the checks (types, `yarn test:saves`, build), the tests, the five parts of the tests in the browser, and the built site in a browser. Each begins with `.github/actions/setup`, which takes the installed packages from a cache for as long as `yarn.lock` stays the same. Every push to `main` builds the site and deploys it to GitHub Pages. The build takes its base path from the Pages settings, so a custom domain works without changes.

Every deploy also builds the test version, the trial version of the branch `test`, into `/test/` (see "Trial version"). A push to `test` starts the same deploy (`.github/workflows/test.yml`): it takes the site of main as it was tested and built for that commit, from the cache of the workflow, and only builds the test version again. A test version that cannot be built leaves a page that says so, and the site is deployed all the same. Once the site is there, the deploy tells the online server to look for a new test version (`POST /test/built`): the devices that asked for it in the test version get a notification of it.

For news worth telling players (a new battlefield, rules that change, a big new feature), add an entry at the top of `RELEASES` in `src/game/news.ts` before the push. Players who come back after the update see it once, in a "What's new" popup on the start screen; new players do not. Give each line a tag (`new`, `improved`, `changed` or `fixed`), shown as a label before it. An update without a new entry shows nothing. Menu → What's new shows the last 10 releases again.
