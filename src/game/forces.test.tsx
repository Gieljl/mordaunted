// @vitest-environment jsdom
// Forces: both armies beside each other, with the cards of a unit as small cards.
import { act } from "react";
import { createRoot } from "react-dom/client";
import { ForcesTable } from "./ForcesTable";
import { newGame, strength, unitOf } from "./engine/engine";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe("Forces", () => {
  const box = document.createElement("div");
  const root = createRoot(box);
  const game = newGame("walledtown", 5);
  const mine = game.players[0];
  mine.lost.riflesA = 1;
  unitOf(game, 0, "riflesB").hex = -1;
  const seen: string[] = [];
  act(() => root.render(<ForcesTable game={game} viewer={0} deck={6} discard={3} onInfo={(type, side) => seen.push(`${side} ${type}`)} />));
  afterAll(() => act(() => root.unmount()));
  const row = (name: string) => box.querySelector<HTMLElement>(`button[aria-label^="${name}:"]`)!;
  const shown = (name: string) => ["play", "reserve", "lost"].map((as) => row(name).querySelectorAll(`.md-one-${as}`).length);

  it("shows a small card for each card of a unit, and nothing for none", () => {
    expect(shown("Spearmen A")).toEqual([strength(game, 0, "riflesA"), mine.reserve.riflesA, 1]);
    expect(row("Spearmen A").querySelector(".md-force-cards")!.textContent).toBe("");
    expect(row("King").querySelectorAll(".md-one")).toHaveLength(1);
  });
  it("gives a number to more than five", () => {
    expect(mine.reserve.static).toBeGreaterThan(5);
    expect(row("Dread").querySelector(".md-many")!.textContent).toBe(String(mine.reserve.static));
  });
  it("says in words what the small cards show, and what became of a unit", () => {
    expect(row("Spearmen A").getAttribute("aria-label")).toBe(`Spearmen A: ${strength(game, 0, "riflesA")} in play, ${mine.reserve.riflesA} in reserve, 1 lost`);
    expect(row("Spearmen B").textContent).toContain("off the board");
  });
  it("opens a card with a tap, of both sides", () => {
    act(() => row("Orc Warband A").click());
    act(() => row("King").click());
    expect(seen).toEqual(["1 riflesA", "0 major"]);
  });
});
