import type { Side } from "./engine/data";
import { HexContent, boxesOverlap, layoutBoxes, layoutHex, printBoxes, wallBoxes } from "./hexLayout";

const unitSets: HexContent["units"][] = [
  [],
  [{ side: 0, takingCover: false }],
  [{ side: 1, takingCover: true }],
  [{ side: 0, takingCover: false }, { side: 0, takingCover: false }],
  [{ side: 0, takingCover: false }, { side: 0, takingCover: false }, { side: 0, takingCover: false }],
  [{ side: 0, takingCover: false }, { side: 1, takingCover: false }],
  [{ side: 0, takingCover: false }, { side: 0, takingCover: true }, { side: 1, takingCover: false }],
  [
    { side: 0, takingCover: false },
    { side: 0, takingCover: false },
    { side: 0, takingCover: false },
    { side: 1, takingCover: false },
    { side: 1, takingCover: false },
    { side: 1, takingCover: false },
  ],
];
const pathSets: Side[][] = [[], [0], [1], [0, 1]];

describe("hex layout", () => {
  it("never puts a marker, token or print on top of another", () => {
    let smallest = 1;
    for (const units of unitSets)
      for (const objective of [false, true])
        for (const [cover, hill] of [[0, false], [1, false], [3, true]] as const)
          for (const paths of pathSets)
            for (const camps of [0, 1, 2]) {
                const content: HexContent = { units, objective, cover, hill, camps, paths };
                const l = layoutHex(content);
                const boxes = [...printBoxes(objective, cover, hill), ...layoutBoxes(content, l)];
                for (let i = 0; i < boxes.length; i++)
                  for (let j = i + 1; j < boxes.length; j++) expect(boxesOverlap(boxes[i], boxes[j]), JSON.stringify(content)).toBe(false);
                for (const u of l.units) smallest = Math.min(smallest, u.s);
              }
    // Even the most crowded hex keeps its tokens readable.
    expect(smallest).toBeGreaterThan(0.25);
  });

  it("keeps camp and path marks clear of a wall", () => {
    const walls = ["nw", "w", "sw"] as const;
    for (const units of unitSets.slice(0, 4))
      for (const camps of [1, 2]) {
        const content: HexContent = { units, objective: true, cover: 3, hill: true, camps, paths: [0], walls: [...walls] };
        const l = layoutHex(content);
        const marks = layoutBoxes({ ...content, units: [] }, { ...l, units: [] });
        for (const m of marks) for (const w of wallBoxes([...walls])) expect(boxesOverlap(m, w), JSON.stringify(content)).toBe(false);
      }
  });

  it("keeps a lone unit large on a quiet hex", () => {
    const l = layoutHex({ units: [{ side: 0, takingCover: false }], objective: false, cover: 0, camps: 0, paths: [0] });
    expect(l.units[0].s).toBeGreaterThan(0.7);
  });
});
