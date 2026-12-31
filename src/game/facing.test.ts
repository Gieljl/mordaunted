import { SCENARIOS, Side, neighbors } from "./engine/data";
import { startsAbove } from "./facing";
import { hexAt, hexCenter, mapSize, turnedMap } from "./MapView";

describe("the map turned round", () => {
  it("puts every hex in the place opposite, next to the same neighbours, and finds it there", () => {
    for (const sc of SCENARIOS) {
      const t = turnedMap(sc);
      const { W, H } = mapSize(sc);
      sc.terrain.forEach((terrain, hex) => {
        if (!terrain) return;
        const [a, b] = [hexCenter(sc, hex), hexCenter(t, hex)];
        expect(a.x + b.x).toBeCloseTo(W);
        expect(a.y + b.y).toBeCloseTo(H);
        expect(hexAt(t, b.x, b.y)).toBe(hex);
        expect(neighbors(t, hex)).toEqual(neighbors(sc, hex));
      });
    }
  });

  it("is turned for at most one side of a battlefield", () => {
    const turned = Object.fromEntries(SCENARIOS.map((sc) => [sc.id, ([0, 1] as Side[]).filter((side) => startsAbove(sc, side))]));
    for (const sides of Object.values(turned)) expect(sides.length).toBeLessThanOrEqual(1);
    expect(turned).toMatchInlineSnapshot(`
      {
        "amonsul": [],
        "brandywine": [
          0,
        ],
        "brokencitadel": [
          1,
        ],
        "crossroads": [
          1,
        ],
        "entwash": [
          1,
        ],
        "eyotford": [
          1,
        ],
        "forestroad": [
          1,
        ],
        "fourmeres": [
          1,
        ],
        "helmsdeep": [
          1,
        ],
        "minastirith": [
          1,
        ],
        "moria": [
          1,
        ],
        "numenor": [
          1,
        ],
        "osgiliath": [
          1,
        ],
        "rivendell": [
          1,
        ],
        "riverline": [
          1,
        ],
        "shipisland": [
          1,
        ],
        "stonering": [
          1,
        ],
        "walledtown": [
          1,
        ],
        "wold": [],
      }
    `);
  });
});
