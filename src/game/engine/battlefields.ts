// Original, mirrored Middle-earth-inspired skirmish layouts.
// Rows use odd-r pointy-top hexes. Spaces are absent cells; water is a fordable
// stream, not an obstacle. All coordinates are zero-based [column, row].
type Cell = [column: number, row: number];
type Side = 0 | 1;

export interface BattlefieldDefinition {
  id: string;
  name: string;
  blurb: string;
  map: string[];
  objectives: [column: number, row: number, value: number][];
  companies: [Cell, Cell];
  spawn: Cell;
  /** Camps of their own for companies (A, B, C) or the hero; the others use the spawn hex. */
  camps?: Partial<Record<"A" | "B" | "C" | "hero", Cell>>;
  target: number;
  /** Who holds the initiative at the start: the Shadow (1), as on The Battle for Bree. */
  initiative: Side;
  /** Asymmetric goals per side; null: that side cannot win on points (see Scenario.targets). */
  targets?: [number | null, number | null];
  /** The last round, and who wins when it ends with no winner (see Scenario.roundCap and capWinner). */
  roundCap?: number;
  capWinner?: Side;
  /** Roads, decoration only: points as [column, row, dx, dy], a cell's centre plus an offset in map units. */
  roads?: [column: number, row: number, dx?: number, dy?: number][][];
}

export const EXTRA_BATTLEFIELDS: BattlefieldDefinition[] = [
  {
    id: "helmsdeep",
    name: "Helmsdeep – The Hornburg",
    blurb: "Fight through the Deeping-coomb for the Hornburg gate and the ruined Deeping Wall. Both hosts approach the central fortifications from opposite ends of the vale.",
    map: [
      "  r.r  ",
      " w...w ",
      "r.u.u.r",
      "ruu.uur",
      "r.u.u.r",
      " w...w ",
      "  r.r  ",
    ],
    // Gate (2), wall ends (1 each), approaches (1 each).
    objectives: [[3, 3, 2], [1, 3, 1], [5, 3, 1], [3, 2, 1], [3, 4, 1]],
    companies: [[2, 5], [4, 5]],
    spawn: [3, 6],
    target: 4,
    initiative: 1,
  },
  {
    id: "minastirith",
    name: "Minas Tirith – The White City",
    blurb: "The Shadow lays siege to the White City. The Alliance must break out and take back the gates and courts before the siege closes; the Shadow only has to hold its ground, or pin the defenders.",
    map: [
      "  ...  ",
      " r...r ",
      ".u.u.u.",
      "ruuuuur",
      ".u.u.u.",
      " r...r ",
      "  ...  ",
    ],
    // Citadel (2), two outer courts, two gates.
    objectives: [[3, 3, 2], [1, 3, 1], [5, 3, 1], [3, 2, 1], [3, 4, 1]],
    companies: [[2, 5], [4, 5]],
    spawn: [3, 6],
    target: 2,
    initiative: 1,
    // The Alliance needs 2 victory points within 15 rounds; the Shadow wins by holding out (or pinning).
    targets: [2, null],
    roundCap: 15,
    capWinner: 1,
  },
  {
    id: "moria",
    name: "Moria – The Mines of Khazad-dûm",
    blurb: "The Alliance must force a way through the Mines, by the bridge, the galleries or the stone doors, before the Shadow closes them; the Shadow only has to hold the halls, or pin the Alliance. Missing hexes are chasms between the stone halls.",
    map: [
      "  uuu  ",
      " u.u.u ",
      "u.....u",
      "u. b .u",
      "u.....u",
      " u.u.u ",
      "  uuu  ",
    ],
    // Bridge (2), flanking galleries, stone doors.
    objectives: [[3, 3, 2], [1, 3, 1], [5, 3, 1], [3, 1, 1], [3, 5, 1]],
    companies: [[1, 5], [5, 5]],
    spawn: [3, 6],
    target: 2,
    initiative: 1,
    // The Alliance needs 2 victory points within 15 rounds; the Shadow wins by holding out (or pinning).
    targets: [2, null],
    roundCap: 15,
    capWinner: 1,
  },
  {
    id: "rivendell",
    name: "Rivendell – The Hidden Valley",
    blurb: "Secure the crossings of the Bruinen and the wooded terraces on either bank. The shallow river can be forded under the usual movement rules.",
    map: [
      "  w.w  ",
      "wr...rw",
      "w.u.u.w",
      "~b~b~b~",
      "w.u.u.w",
      "wr...rw",
      "  w.w  ",
    ],
    // Main crossing (2), flanking crossings, terraces.
    objectives: [[3, 3, 2], [1, 3, 1], [5, 3, 1], [2, 2, 1], [2, 4, 1]],
    companies: [[2, 5], [4, 5]],
    spawn: [3, 6],
    target: 4,
    initiative: 1,
  },
  {
    id: "numenor",
    name: "Númenor – The Island Kingdom",
    blurb: "Contest the capital, coastal havens and inland watchposts. The ocean lies beyond the playable island; the two hosts muster on opposite shores.",
    map: [
      "  ...  ",
      " w.r.w ",
      "r.rur.r",
      "u.rur.u",
      "r.rur.r",
      " w.r.w ",
      "  ...  ",
    ],
    // Capital (2), western and eastern havens, inland watchposts.
    objectives: [[3, 3, 2], [0, 3, 1], [6, 3, 1], [3, 2, 1], [3, 4, 1]],
    companies: [[2, 5], [4, 5]],
    spawn: [3, 6],
    target: 4,
    initiative: 1,
  },
  {
    id: "amonsul",
    name: "Amon Sûl – Weathertop",
    blurb: "Weathertop: a bald hill crowned by the broken ring of an old watchtower, a wooded dell at its western foot and fallen stones to the east. Hold the summit and the dell or the stones to win. The hill shelters its holders from the fields below, but not from enemies on the slopes.",
    // A hexagon of hexes around the summit. Slopes ring the hilltop ruins; the
    // last ridge of the Weather Hills runs along the east, thickets to the west.
    map: [
      "  w..w ",
      " w...w ",
      " f.rr.r",
      ".wrsrur",
      " f.rr.r",
      " w...w ",
      "  w..w ",
    ],
    // The summit (2), the dell (1) and the fallen stones (1).
    objectives: [[3, 3, 2], [1, 3, 1], [5, 3, 1]],
    companies: [[1, 5], [5, 5]],
    // A camp per company: A on the western flank, B on the eastern one, C and the hero behind the middle.
    camps: { A: [1, 5], B: [5, 5] },
    spawn: [3, 6],
    target: 3,
    initiative: 1,
    // The old path that winds up from the western edge, through the dell, to the ring on the summit.
    roads: [[[0, 3, -36, 6], [0, 3, 4, 4], [1, 3, 2, 10], [2, 3, -6, 6], [2, 3, 12, -6], [3, 3, -10, -2]]],
  },
];
