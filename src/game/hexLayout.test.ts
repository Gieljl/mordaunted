import type { Side } from "./engine/data";
import { HexContent, boxesOverlap, layoutBoxes, layoutHex, printBoxes } from "./hexLayout";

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
            for (const camp of [false, true]) {
                const content: HexContent = { units, objective, cover, hill, camp, paths };
                const l = layoutHex(content);
                const boxes = [...printBoxes(objective, cover, hill), ...layoutBoxes(content, l)];
                for (let i = 0; i < boxes.length; i++)
                  for (let j = i + 1; j < boxes.length; j++) expect(boxesOverlap(boxes[i], boxes[j]), JSON.stringify(content)).toBe(false);
                for (const u of l.units) smallest = Math.min(smallest, u.s);
              }
    // Even the most crowded hex keeps its tokens readable.
    expect(smallest).toBeGreaterThan(0.25);
  });

  it("keeps a lone unit large on a quiet hex", () => {
    const l = layoutHex({ units: [{ side: 0, takingCover: false }], objective: false, cover: 0, camp: false, paths: [0] });
    expect(l.units[0].s).toBeGreaterThan(0.7);
  });
});
