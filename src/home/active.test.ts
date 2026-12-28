import { SHOWN_FROM, activeLine } from "./active";

describe("how many play, on the homepage", () => {
  it("tells the players and the battles", () => {
    expect(activeLine({ players: 86, battles: 1214 })).toBe("86 players and 1,214 battles in the last 7 days");
  });

  it("leaves out what is not counted yet, and a number that looks deserted", () => {
    expect(activeLine({ players: null, battles: 214 })).toBe("214 battles in the last 7 days");
    expect(activeLine({ players: SHOWN_FROM - 1, battles: SHOWN_FROM })).toBe("10 battles in the last 7 days");
    expect(activeLine({ players: SHOWN_FROM, battles: 3 })).toBe("10 players in the last 7 days");
    expect(activeLine({ players: 2, battles: 3 })).toBeNull();
  });
});
