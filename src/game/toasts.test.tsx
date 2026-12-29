// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { aiAction } from "./engine/ai";
import { SCENARIOS, Side } from "./engine/data";
import { GameState, applyAction, newGame } from "./engine/engine";
import { BattleToasts, toastNotes } from "./Toasts";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
type Events = GameState["events"];
const sc = SCENARIOS.find((s) => s.id === "walledtown")!;
let root: ReturnType<typeof createRoot> | undefined;
let box: HTMLElement;
const show = (events: unknown[], ctx: { viewer?: Side; you?: boolean } = {}) => {
  box = document.createElement("div");
  root = createRoot(box);
  const all = events.map((e, i) => ({ n: i + 1, ...(e as object) })) as Events;
  act(() => root!.render(<BattleToasts notes={toastNotes(all, { sc, viewer: 0, ...ctx })} />));
  return [...box.querySelectorAll(".tt")].map((e) => e.textContent);
};
afterEach(() => act(() => root?.unmount()));

describe("the messages over the map", () => {
  it("says who won the bid, and explains a tie", () => {
    const bid = (types: string[], tie: boolean) => ({ kind: "bid", types, winner: 0, tie, changed: false });
    expect(show([bid(["riflesA", "static"], false)], { you: true })[0]).toMatch(/^You go first5 beats 1/);
    expect(show([bid(["static", "static"], true)])[0]).toMatch(/^Alliance goes firstBoth bid 1: the initiative holder goes first/);
  });

  it("fills the whole message when a banner goes up", () => {
    const to = Number(Object.keys(sc.objectives)[0]);
    expect(show([{ kind: "capture", side: 0, unit: "riflesA", to }])).toEqual([`Banner raisedSpearmen A, worth ${sc.objectives[to]} VP`]);
    expect(box.querySelector(".tt-w3")).not.toBeNull();
  });

  it("shows cards from the reserve once each, with how many", () => {
    const text = "Alliance King: Summon. Spearmen A, Rangers A, Spearmen A added to the discard pile.";
    expect(show([{ kind: "other", side: 0, act: "reinforce", text }])[0]).toMatch(/^\+3 cards2 × Spearmen A, Rangers A/);
    expect(box.querySelectorAll(".tt-cards .md-small")).toHaveLength(2);
    expect([...box.querySelectorAll(".tt-many")].map((e) => e.textContent)).toEqual(["×2"]);
    // On a phone the names are left out (toasts.css), what else happened stays.
    show([{ kind: "other", side: 0, act: "reinforce", text: `${text} Spearmen A returns to the camp.` }]);
    expect(box.querySelector(".tt-names")!.textContent).toBe("2 × Spearmen A, Rangers A, ");
    expect(box.querySelector(".tt p")!.textContent).toMatch(/, back on the board$/);
  });

  it("tells a return to the board along with the order it was for", () => {
    const [text, ...more] = show([
      { kind: "other", side: 1, text: "Shadow Orc Warband A returns to the camp." },
      { kind: "move", side: 1, unit: "riflesA", from: 0, to: 1 },
    ]);
    expect(more).toEqual([]);
    expect(text).toMatch(/^Orc Warband A to the .*, back from the camp$/);
  });

  it("does not tell of your own moves, and shows a sentence it does not know as it is", () => {
    expect(show([{ kind: "move", side: 0, unit: "riflesA", from: 0, to: 1 }])).toEqual([]);
    expect(show([{ kind: "other", side: 0, text: "Something of an older version." }])).toEqual(["Something of an older version."]);
  });

  it("has words for everything that happens in whole battles", () => {
    for (const scenario of SCENARIOS) {
      let g = newGame(scenario.id, 11);
      for (let i = 0; i < 150 && g.phase !== "over"; i++) {
        const side = g.phase === "bid" ? (g.bidReady[0] ? 1 : 0) : g.active;
        const action = aiAction(g, side as Side);
        if (!action) break;
        g = applyAction(g, action);
        for (const viewer of [0, 1] as Side[])
          for (const note of toastNotes(g.events, { sc: scenario, viewer, again: true })) {
            expect(note.head ?? note.line).toBeTruthy();
            expect(note.icon).toBeTruthy();
          }
      }
    }
  });
});
