import { SHOWN_FROM, activeLines } from "./active";

describe("how many play, on the homepage", () => {
  it("tells the battles in progress, and the players and battles of the week", () => {
    expect(activeLines({ players: 86, battles: 1214, running: 17 })).toEqual({ now: "17 battles in progress", week: "86 players and 1,214 battles in the last 7 days" });
  });

  it("leaves out what is not counted yet, and a number that looks deserted", () => {
    const { running, week } = SHOWN_FROM;
    expect(activeLines({ players: null, battles: 214, running })).toEqual({ now: "3 battles in progress", week: "214 battles in the last 7 days" });
    expect(activeLines({ players: week - 1, battles: week, running: running - 1 })).toEqual({ now: null, week: "10 battles in the last 7 days" });
    expect(activeLines({ players: week, battles: week - 1, running: 0 })).toEqual({ now: null, week: "10 players in the last 7 days" });
    expect(activeLines({ players: 2, battles: 3, running: 1 })).toEqual({ now: null, week: null });
  });
});
