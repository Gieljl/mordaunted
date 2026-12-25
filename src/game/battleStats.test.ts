import { battleId, battleReport, reportDue } from "./battleStats";
import { newGame } from "./engine/engine";
import { offlineRecord } from "../../server/src/stats";

const T0 = Date.parse("2026-12-10T12:00:00Z");

describe("battle statistics", () => {
  const start = newGame("crossroads", 12345);
  const battle = { mode: "ai" as const, start, game: start, startedAt: T0, times: [], ai: "commander" };

  it("names a battle by its seed and start time, without storing anything", () => {
    expect(battleId(battle)).toBe(`${(start.seed >>> 0).toString(36)}-${T0.toString(36)}`);
    expect(battleId({ start, startedAt: undefined })).toBeNull();
  });

  it("reports the start of a battle, which the server accepts", () => {
    const body = battleReport(battle, T0 + 1000)!;
    expect(body).toEqual({ id: battleId(battle), mode: "ai", scenario: "crossroads", level: "commander", ageMs: 1000, rounds: 1, ended: false, playerSide: 0 });
    expect(offlineRecord(body, T0 + 1000)).toMatchObject({ mode: "ai", level: "commander", createdAt: T0, endedAt: null });
  });

  it("says which side the player led against the computer", () => {
    expect(battleReport({ ...battle, me: 1 }, T0 + 1000)).toMatchObject({ playerSide: 1 });
  });

  it("reports the end with the winner and the playing time", () => {
    const over = { ...battle, game: { ...start, phase: "over" as const, round: 7, winner: 1 as const }, times: [T0 + 60_000, T0 + 120_000] };
    const body = battleReport(over, T0 + 200_000)!;
    expect(body).toMatchObject({ ended: true, rounds: 7, winner: 1, playMs: 120_000 });
    expect(offlineRecord(body, T0 + 200_000)).toMatchObject({ endedAt: T0 + 200_000, winner: 1, playMs: 120_000, endedBy: "victory" });
  });

  it("tells the tutorial and pass and play apart, and leaves online battles to the server", () => {
    expect(battleReport({ ...battle, tutorial: { step: 0 } }, T0)).toMatchObject({ mode: "tutorial" });
    const hotseat = battleReport({ ...battle, mode: "hotseat" }, T0)!;
    expect(hotseat).toMatchObject({ mode: "hotseat", level: null });
    expect(hotseat).not.toHaveProperty("playerSide");
    expect(battleReport({ ...battle, mode: "online" }, T0)).toBeNull();
  });

  it("reports a battle when it begins and when it ends on screen, once each", () => {
    const fresh = { ...battle, actions: [] as unknown[] };
    const going = { ...battle, actions: [1, 2, 3] };
    const over = { ...going, game: { ...start, phase: "over" as const } };
    // A new battle (or one opened again before its first action: the server counts it once).
    const first = reportDue(null, fresh);
    expect(first.due).toBe(true);
    expect(reportDue(first.seen, fresh).due).toBe(false);
    // Opened again in the middle, then played to the end.
    const mid = reportDue(null, going);
    expect(mid.due).toBe(false);
    const end = reportDue(mid.seen, over);
    expect(end.due).toBe(true);
    expect(reportDue(end.seen, over).due).toBe(false);
    // A finished battle opened again.
    expect(reportDue(null, over).due).toBe(false);
    // The next battle replaces it.
    expect(reportDue(end.seen, { ...fresh, startedAt: T0 + 5000 }).due).toBe(true);
  });
});
