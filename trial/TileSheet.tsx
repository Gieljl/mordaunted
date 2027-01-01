// The tile sheet: every kind of tile of the map, three of each beside each other with a counter on one, in each hand
// the tiles are drawn in (src/game/tiles/look.ts): `yarn trial`, ?at=tiles, with `tiles=print` or `tiles=above` for
// one hand alone. A new kind of tile shows here by itself: compare it with the ones beside it.
import { Board, TokenArt, hexCenter, mapSize } from "../src/game/MapView";
import { TERRAIN, type Scenario, type Terrain } from "../src/game/engine/data";
import { TILE_LOOKS, TileLookContext, type TileLook } from "../src/game/tiles/look";
import { getScenario } from "../src/game/world";
import "./styleSheet.css";

const KINDS = Object.keys(TERRAIN) as Terrain[];

/** Three tiles of one kind, as a battlefield of their own. */
function patch(terrain: Terrain, look: TileLook): Scenario {
  const town = terrain === "town";
  return { ...getScenario("crossroads"), id: `sheet-${look}-${terrain}`, cols: 2, rows: 2, terrain: [terrain, town ? "plains" : terrain, terrain, null], roads: [], walls: [], objectives: {}, noGiants: [] };
}

function Patch({ terrain, look }: { terrain: Terrain; look: TileLook }) {
  const sc = patch(terrain, look);
  const { W, H } = mapSize(sc);
  const at = hexCenter(sc, 1);
  return (
    <svg viewBox={`0 0 ${W.toFixed(1)} ${H.toFixed(1)}`} className="trial-patch" role="img" aria-label={`${TERRAIN[terrain].name}, ${TILE_LOOKS[look]}`}>
      <TileLookContext.Provider value={look}>
        <Board sc={sc} />
      </TileLookContext.Provider>
      <g transform={`translate(${at.x} ${at.y})`}>
        <TokenArt side={terrain === "ruins" || terrain === "ridge" ? 1 : 0} id="riflesA" cards={3} />
      </g>
    </svg>
  );
}

export function TileSheet({ only }: { only: TileLook | null }) {
  const looks = only ? [only] : (Object.keys(TILE_LOOKS) as TileLook[]);
  return (
    <div className={`md-root trial-sheet trial-tiles${only ? " trial-tiles-one" : ""}`}>
      <div className="trial-tiles-head">
        <span />
        {looks.map((look) => (
          <b key={look}>{TILE_LOOKS[look]}</b>
        ))}
      </div>
      {KINDS.map((terrain) => (
        <div key={terrain} className="trial-tiles-row">
          <span>
            {TERRAIN[terrain].name}
            <small>{TERRAIN[terrain].cover ? `cover +${TERRAIN[terrain].cover}` : "no cover"}</small>
          </span>
          {looks.map((look) => (
            <Patch key={look} terrain={terrain} look={look} />
          ))}
        </div>
      ))}
    </div>
  );
}
