// The drawings on the tiles of the map (tiles/): every kind of tile has one in each hand the player can choose, every
// tile is its own, and nothing stands on a road.
import { renderToStaticMarkup } from "react-dom/server";
import { TERRAIN, type Terrain } from "./engine/data";
import { AboveTown, aboveArt } from "./tiles/above";
import { TILE_LOOKS, type TileLook } from "./tiles/look";
import { PrintTown, printArt } from "./tiles/print";

const HANDS: Record<TileLook, typeof printArt> = { above: aboveArt, print: printArt };
const LOOKS = Object.keys(TILE_LOOKS) as TileLook[];
const KINDS = Object.keys(TERRAIN) as Terrain[];

/** What a tile's drawing comes to: what lies flat on it, and what stands on that. */
const drawn = (look: TileLook, terrain: Terrain, x: number, y: number, free?: (x: number, y: number) => boolean) => {
  const art = HANDS[look](terrain, x, y, free);
  return { land: renderToStaticMarkup(<svg>{art.land}</svg>), out: renderToStaticMarkup(<svg>{art.out}</svg>) };
};

/** All of it as one text, as if the tile lay at 240, 180. */
const whole = (look: TileLook, terrain: Terrain, x = 240, y = 180) => {
  const { land, out } = drawn(look, terrain, x, y);
  return (land + out).replaceAll(`translate(${x.toFixed(1)} ${y.toFixed(1)})`, "translate(240.0 180.0)");
};

describe("the tiles of the map", () => {
  it("has a drawing for every kind of tile in each hand", () => {
    // A new kind of tile (TERRAIN in engine/data.ts) gets its drawing in tiles/above.tsx and in tiles/print.tsx. A
    // stream and a bridge lie on plain fields (MapView.tsx), and a town is drawn over all of its tiles at once.
    const kinds = KINDS.filter((terrain) => !["water", "bridge", "town"].includes(terrain));
    expect(kinds.length).toBe(KINDS.length - 3);
    expect(LOOKS.flatMap((look) => kinds.filter((terrain) => !whole(look, terrain).includes("<path")).map((terrain) => `${look}: ${terrain}`))).toEqual([]);
    // And one of its own: none is only the grass of the fields.
    expect(LOOKS.flatMap((look) => kinds.filter((terrain) => terrain !== "plains" && whole(look, terrain) === whole(look, "plains")).map((terrain) => `${look}: ${terrain}`))).toEqual([]);
    for (const Town of [AboveTown, PrintTown]) expect(renderToStaticMarkup(<svg><Town centres={[{ x: 240, y: 180 }]} /></svg>)).toContain("<path");
  });

  it("draws every tile as its own, and the same tile the same way every time", () => {
    for (const look of LOOKS)
      for (const terrain of ["plains", "woods", "forest", "village", "orchard", "farm", "ruins"] as Terrain[]) {
        expect(whole(look, terrain)).toBe(whole(look, terrain));
        expect(whole(look, terrain, 309.3, 180)).not.toBe(whole(look, terrain));
      }
  });

  it("lets nothing stand where a road runs", () => {
    // A road straight across the tile, from left to right: what stands on the tile keeps off it, so less stands there.
    const offRoad = (_x: number, y: number) => Math.abs(y) > 7.5;
    for (const look of LOOKS)
      for (const terrain of ["woods", "forest", "village", "orchard"] as Terrain[]) expect(drawn(look, terrain, 0, 0, offRoad).out.length).toBeLessThan(drawn(look, terrain, 0, 0).out.length);
  });
});
