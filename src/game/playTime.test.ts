import { BREAK_MS, playingTime, playingTimeText } from "./playTime";

describe("playing time", () => {
  it("adds up the gaps between actions, a long break counting as BREAK_MS", () => {
    const start = 1_000_000;
    const times = [start + 30_000, start + 90_000, start + 90_000 + 3 * 3600_000, start + 90_000 + 3 * 3600_000 + 20_000];
    expect(playingTime({ startedAt: start, times })).toBe(30_000 + 60_000 + BREAK_MS + 20_000);
  });

  it("is unknown for battles saved before times were kept", () => {
    expect(playingTime({})).toBeNull();
    expect(playingTime({ startedAt: 5, times: [] })).toBeNull();
  });

  it("reads as minutes, or hours and minutes", () => {
    expect(playingTimeText(20_000)).toBe("under a minute of play");
    expect(playingTimeText(60_000)).toBe("1 minute of play");
    expect(playingTimeText(47 * 60_000)).toBe("47 minutes of play");
    expect(playingTimeText(65 * 60_000)).toBe("1 h 05 min of play");
  });
});
