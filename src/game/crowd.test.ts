// Where the units go on a hex that is drawn large (crowd.ts).
import type { Side } from "./engine/data";
import { CELL, nameWidth, onTile, overEdge, rowsOf, widthFor } from "./crowd";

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
  const print = { pennant: true, shield: true, marks: true };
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
    const drawn = { Spearmen: 61.8, Rangers: 51.5, "Elf Archers": 67.2, "Orc Warband": 81.3, "Warg Riders": 76.9, "Great Orcs": 62.8, "Young Ent": 62.1, "Oak Ent": 48, "Ash Ent": 46.5, Olog: 28.5, "Cave Troll": 61.5, "Stone Troll": 66.5 };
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
    expect(over({ w: 312, h: 262 })).toEqual([false, false, false, false, true, true]);
  });
});
