// Where the units of a hex go when they fan out beside it (crowd.ts).
import type { Side } from "./engine/data";
import { fanRows, fanSpots, onTile } from "./crowd";

const crowd = (shadow: number, alliance: number) => [...Array<Side>(alliance).fill(0), ...Array<Side>(shadow).fill(1)];

describe("the rows of a fan", () => {
  it("has every unit once, the Shadow above", () => {
    const { rows, order } = fanRows(crowd(5, 2), 4, false);
    expect(rows).toEqual([3, 2, 2]);
    expect(order).toEqual([2, 3, 4, 5, 6, 0, 1]);
  });
  it("has the Alliance above on a map turned round", () => {
    expect(fanRows(crowd(1, 2), 4, true).order).toEqual([0, 1, 2]);
  });
  it("takes fewer rows when the sides share them", () => {
    expect(fanRows(crowd(5, 5), 4, false).rows).toHaveLength(4);
    expect(fanRows(crowd(5, 5), 4, false, true).rows).toEqual([4, 3, 3]);
  });
});

describe("the places of a fan", () => {
  const cell = { w: 78, h: 76 };
  const open = { left: 4, right: 316, top: 6, bottom: 260 };
  it("stays inside the open part of the map and keeps the units apart, wherever the hex is", () => {
    for (const x of [10, 160, 310])
      for (const y of [10, 130, 340])
        for (const rows of [[1], [2], [4], [2, 2], [3, 3, 4]]) {
          const spots = fanSpots(rows, cell, { x, y }, 40, open).map((s) => ({ x: s.x + x, y: s.y + y }));
          for (const s of spots) {
            expect(s.x - cell.w / 2).toBeGreaterThanOrEqual(open.left - 2);
            expect(s.x + cell.w / 2).toBeLessThanOrEqual(open.right + 2);
            expect(s.y - cell.h / 2).toBeGreaterThanOrEqual(open.top);
            expect(s.y + cell.h / 2).toBeLessThanOrEqual(open.bottom + 1);
          }
          spots.forEach((a, i) => spots.slice(i + 1).forEach((b) => expect(Math.abs(a.x - b.x) >= 44 || Math.abs(a.y - b.y) >= 44).toBe(true)));
        }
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
});
