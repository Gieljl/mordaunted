// Where the units go on a hex that is drawn large (crowd.ts).
import type { Side } from "./engine/data";
import { CELL, FICHE, nameWidth, onTile, overEdge, rowsAsOnMap, rowsOf, widthFor } from "./crowd";
import { layoutHex } from "./hexLayout";

const crowd = (shadow: number, alliance: number) => [...Array<Side>(alliance).fill(0), ...Array<Side>(shadow).fill(1)];

describe("the rows of units", () => {
  it("has every unit once, the Shadow above", () => {
    const { rows, order } = rowsOf(crowd(5, 2), 4, false);
    expect(rows).toEqual([3, 2, 2]);
    expect(order).toEqual([2, 3, 4, 5, 6, 0, 1]);
  });
  it("has the Alliance above on a map turned round", () => {
    expect(rowsOf(crowd(1, 2), 4, true).order).toEqual([0, 1, 2]);
  });
  it("takes fewer rows when the sides share them", () => {
    expect(rowsOf(crowd(5, 5), 4, false).rows).toHaveLength(4);
    expect(rowsOf(crowd(5, 5), 4, false, true).rows).toEqual([4, 3, 3]);
  });
});

describe("a hex drawn large", () => {
  const print = { pennant: true, shield: true };
  it("has room for its units where the map has, and grows no larger than that", () => {
    const room = { w: 330, h: 420 };
    for (const [shadow, alliance] of [[1, 0], [2, 0], [2, 2], [4, 1], [7, 0]]) {
      const { r, tight, w, h, spots } = onTile(crowd(shadow, alliance), false, room, print);
      expect(tight).toBe(0);
      expect(spots).toHaveLength(shadow + alliance);
      expect(Math.max(w, r * Math.sqrt(3))).toBeLessThanOrEqual(room.w);
      expect(Math.max(h, 2 * r)).toBeLessThanOrEqual(room.h);
    }
  });
  it("keeps ten units inside a small map, partly over its edge", () => {
    const { r, w, h, tight } = onTile(crowd(5, 5), false, { w: 312, h: 260 }, print);
    expect(tight).toBeGreaterThan(0);
    expect([w <= 312, h <= 260, 2 * r <= 260]).toEqual([true, true, true]);
  });
  it("has the name in the middle of the last row clear of the shield under it", () => {
    for (const units of [1, 2, 3]) {
      const { r, spots } = onTile(crowd(units, 0), false, { w: 330, h: 420 }, print);
      const lowest = Math.max(...spots.map((at) => at.y));
      // The shield is drawn from 44 above the lowest corner (BigHex.tsx).
      expect(lowest + CELL.h / 2 - 4).toBeLessThanOrEqual(r - 44);
    }
  });
  it("keeps long names beside each other apart, and leaves short ones as they are", () => {
    // As wide as Chrome draws them, in 14 px.
    const drawn = { Spearmen: 61.8, Rangers: 51.5, "Elf Archers": 67.2, "Orc Warband": 81.3, "Warg Riders": 76.9, "Great Orcs": 62.8, "Young Ent": 62.1, "Oak Ent": 48, Olog: 28.5, "Stone Troll": 66.5 };
    for (const [name, width] of Object.entries(drawn)) {
      expect(nameWidth(name)).toBeGreaterThanOrEqual(width);
      expect(nameWidth(name)).toBeLessThan(width + 4);
    }
    expect(widthFor(["Spearmen", "Elf Archers"])).toEqual({ w: CELL.w, fits: true });
    expect(widthFor(["Orc Warband", "Orc Warband"]).w).toBeGreaterThan(81.3 + 6);
  });
  it("knows which names run over its edge, where a small map has no room for them", () => {
    const over = (room: { w: number; h: number }) => {
      const { r, spots } = onTile(crowd(0, 6), false, room, print);
      return spots.map((at) => overEdge(r, at, "Elf Archers"));
    };
    expect(over({ w: 330, h: 420 })).toEqual([false, false, false, false, false, false]);
    expect(over({ w: 312, h: 262 })).toEqual([true, false, true, true, false, true]);
  });
});

describe("a hex drawn large is the hex of the map", () => {
  const print = { pennant: true, shield: true };
  const room = { w: 330, h: 420 };
  /** A hex of the map with these units and marks, and what the large hex keeps of it. */
  const hexOf = (shadow: number, alliance: number, marks: { camps?: number; paths?: (0 | 1)[]; aims?: (0 | 1)[] } = {}) => {
    const sides = crowd(shadow, alliance);
    const lies = layoutHex({ units: sides.map((side) => ({ side })), objective: true, cover: 1, camps: marks.camps ?? 0, paths: marks.paths ?? [], aims: marks.aims });
    const all = [...lies.aims, ...lies.camps, ...lies.paths];
    return { sides, lies, all, map: { rows: rowsAsOnMap(lies.units), marks: all.map(({ x, y }) => ({ x, y, half: 14 })), labels: sides.map(() => 36), hill: false } };
  };
  it("reads the rows of the map, from the top and from the left", () => {
    expect(rowsAsOnMap(hexOf(2, 0).lies.units)).toEqual([[0, 1]]);
    expect(rowsAsOnMap(hexOf(3, 0).lies.units)).toEqual([[0], [1, 2]]);
    expect(rowsAsOnMap(hexOf(2, 2).lies.units)).toEqual([[2, 3], [0, 1]]);
    expect(rowsAsOnMap(hexOf(7, 0).lies.units)).toEqual([[0, 1, 2], [3, 4], [5, 6]]);
  });
  it("has its units in the rows they have on the map", () => {
    for (const [shadow, alliance] of [[1, 0], [2, 0], [3, 0], [2, 2], [4, 1], [7, 0]]) {
      const { sides, lies, map } = hexOf(shadow, alliance);
      const { spots, tight } = onTile(sides, false, room, print, CELL, map);
      expect(tight).toBe(0);
      expect(rowsAsOnMap(spots)).toEqual(rowsAsOnMap(lies.units));
    }
  });
  it("has other rows where a small map has no room for those of the map", () => {
    const { sides, lies, map } = hexOf(7, 0);
    const { spots } = onTile(sides, false, { w: 200, h: 420 }, print, CELL, map);
    expect(rowsAsOnMap(spots)).not.toEqual(rowsAsOnMap(lies.units));
  });
  it("has each mark on the side of the hex where the map has it, clear of the units, their names and the prints", () => {
    for (const [shadow, alliance, marks] of [
      [2, 0, { paths: [1] }],
      [1, 0, { camps: 1, paths: [0, 1] }],
      [2, 2, { camps: 2, paths: [0, 1], aims: [1] }],
      [4, 0, { camps: 3, paths: [0], aims: [0] }],
    ] as [number, number, Parameters<typeof hexOf>[2]][]) {
      const { sides, all, map } = hexOf(shadow, alliance, marks);
      const { r, spots, marks: at } = onTile(sides, false, room, print, CELL, map);
      expect(at).toHaveLength(all.length);
      at.forEach((mark, i) => {
        // On the same side of the middle as on the map, where it lies clearly on one.
        if (Math.abs(all[i].x) > 12) expect(Math.sign(mark.x)).toBe(Math.sign(all[i].x));
        if (Math.abs(all[i].y) > 12) expect(Math.sign(mark.y)).toBe(Math.sign(all[i].y));
        // Inside the rim.
        expect(Math.abs(mark.x) + 14).toBeLessThanOrEqual((r * Math.sqrt(3)) / 2);
        expect(Math.abs(mark.y) + 14 + (Math.abs(mark.x) + 14) / Math.sqrt(3)).toBeLessThanOrEqual(r);
        // Clear of every counter and name, and of the other marks.
        for (const unit of spots) {
          const counter = Math.abs(mark.x - unit.x) < FICHE / 2 + 14 && mark.y + 14 > unit.y - CELL.h / 2 + 2 && mark.y - 14 < unit.y - CELL.h / 2 + FICHE + 6;
          const name = Math.abs(mark.x - unit.x) < 36 + 14 && mark.y + 14 > unit.y + CELL.h / 2 - 20 && mark.y - 14 < unit.y + CELL.h / 2 - 3;
          expect([counter, name]).toEqual([false, false]);
        }
        at.forEach((other, j) => j !== i && expect(Math.max(Math.abs(other.x - mark.x), Math.abs(other.y - mark.y))).toBeGreaterThanOrEqual(28));
      });
    }
  });
  describe("where the map itself comes near", () => {
    const asOnMap = { ...print, asOnMap: true };
    /** The pennant and the shield as the map has them on a hex this large (hexLayout.ts): from, to (px from its middle). */
    const prints = (r: number) => ({ pennant: [(-30 * r) / 40, (-15 * r) / 40], shield: [(21 * r) / 40, (35.6 * r) / 40] });
    it("has its pennant and its shield as large as the hexes round it, clear of one row of units and their names", () => {
      for (const [shadow, alliance, marks] of [
        [1, 0, {}],
        [2, 0, {}],
        [0, 2, { paths: [0] }],
        [2, 0, { camps: 1, paths: [0, 1] }],
      ] as [number, number, Parameters<typeof hexOf>[2]][]) {
        const { sides, map } = hexOf(shadow, alliance, marks);
        const { r, spots, whole, crowded, marks: at } = onTile(sides, false, room, asOnMap, CELL, map);
        expect([whole, crowded]).toEqual([true, false]);
        const { pennant, shield } = prints(r);
        for (const unit of spots) {
          // The pennant hangs over the counters, the shield stands under the names.
          expect(pennant[1]).toBeLessThan(unit.y - CELL.h / 2 + 2);
          expect(shield[0]).toBeGreaterThan(unit.y + CELL.h / 2 - 3);
        }
        // No mark on a print: the pennant is 12 wide on the map, the shield 13.2.
        for (const mark of at) {
          expect(Math.abs(mark.x) < 14 + (6 * r) / 40 && mark.y - 14 < pennant[1] && mark.y + 14 > pennant[0]).toBe(false);
          expect(Math.abs(mark.x) < 14 + (6.6 * r) / 40 && mark.y - 14 < shield[1] && mark.y + 14 > shield[0]).toBe(false);
        }
        // It grows for that no further than a hex with two units is anyway.
        expect(r).toBeLessThanOrEqual(120);
      }
    });
    it("keeps them small, in its corners, where two rows of units leave them no room", () => {
      for (const [shadow, alliance] of [[1, 1], [3, 0], [2, 2], [7, 0]]) {
        const { sides, map } = hexOf(shadow, alliance);
        const near = onTile(sides, false, room, asOnMap, CELL, map);
        expect(near.whole).toBe(false);
        // Then it is the hex that comes out of the map, print for print.
        expect(near).toEqual(onTile(sides, false, room, print, CELL, map));
      }
    });
    it("keeps them small where the hex alone comes out of the map", () => {
      const { sides, map } = hexOf(2, 0);
      expect(onTile(sides, false, room, print, CELL, map).whole).toBe(false);
    });
  });
});
