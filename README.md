# Mordaunted

A deck-building battle for two on a hex map: the Alliance of Elves and Men against the armies of the Shadow. Bid for initiative, give your orders and hold the objectives.

Play it at **https://gieljl.github.io/mordaunted/**.

## Project

| Path | What |
| --- | --- |
| `index.html`, `src/home/` | The homepage |
| `play/index.html`, `src/game/` | The game: React UI, map and tutorial |
| `src/game/engine/` | Rules engine (pure reducer, seeded RNG), card data, faction themes and the computer opponent |

```sh
yarn install
yarn dev        # local server
yarn test       # unit tests (vitest)
yarn build      # typecheck and build into dist/
```

## Deployment

`.github/workflows/deploy.yml` runs the tests on pull requests. Every push to `main` builds the site and deploys it to GitHub Pages. The build takes its base path from the Pages settings, so a custom domain works without changes.
