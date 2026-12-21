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
  target: number;
  /** Who holds the initiative at the start: the Shadow (1), as on The Battle for Bree. */
  initiative: Side;
  /** Asymmetric goals per side; null: that side cannot win on points (see Scenario.targets). */
  targets?: [number | null, number | null];
  /** The last round, and who wins when it ends with no winner (see Scenario.roundCap and capWinner). */
  roundCap?: number;
  capWinner?: Side;
  /** Pinning is a goal on this battlefield (see Scenario.pinWins). */
  pinWins?: boolean;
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
    pinWins: true,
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
    pinWins: true,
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
];
