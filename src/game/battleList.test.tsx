// @vitest-environment jsdom
// The battles in Camp: in groups by whose move it is, each with my side and who I play against.
import { act } from "react";
import { createRoot } from "react-dom/client";
import { BattleList, onlineRow, skirmishRow } from "./BattleList";
import type { OnlineEntry } from "./online";

const NOW = 1_800_000_000_000;
const HOUR = 3_600_000;
const entry = (id: string, more: Partial<OnlineEntry>): OnlineEntry => ({ id, token: "t", side: 0, scenarioId: "osgiliath", clock: "async", createdAt: NOW, status: "playing", opponent: "Kwok", round: 4, vp: [2, 0], ...more });
const seen: string[] = [];
const online = (id: string, more: Partial<OnlineEntry>) => onlineRow(entry(id, more), NOW, (g) => seen.push(`open ${g.id}`), (g) => seen.push(`forget ${g.id}`));

async function draw(rows: Parameters<typeof BattleList>[0]["rows"]) {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  const root = document.createElement("div");
  await act(async () => createRoot(root).render(<BattleList rows={rows} />));
  /** What each group says, and what each battle in it does. */
  const groups = () => [...root.querySelectorAll("section")].map((s) => [s.querySelector("h3")!.textContent, ...[...s.querySelectorAll("[data-battle]")].map((b) => b.textContent!.replace(/\s+/g, " "))]);
  return { root, groups };
}

it("puts what waits for me first, then the opponent's moves, invites and what is over", async () => {
  const { groups } = await draw([
    online("over", { status: "over", won: false, scenarioId: "brandywine" }),
    online("invite", { status: "waiting", opponent: null, side: 1 }),
    online("theirs", { opponent: "Thoran", round: 2 }),
    online("mine", { myMove: true, side: 1, deadline: NOW + 21.5 * HOUR }),
    skirmishRow({ mode: "ai", level: "veteran", me: 0, tutorial: false, scenarioId: "crossroads", round: 3, vp: [0, 0] }, () => {}),
  ]);
  expect(groups()).toEqual([
    ["Your move", "Youvs KwokOsgiliath · round 4 21 h", "Youvs the computerThe Old Crossroads · round 3 · Veteran"],
    ["Their move", "Youvs ThoranOsgiliath · round 2"],
    ["Waiting for an opponent", "YouOpen inviteOsgiliath"],
    ["Finished", "Youvs KwokLost · Brandywine Bridge"],
  ]);
});

it("shows only the groups there are, and a battle that no server tells the round of", async () => {
  const { groups } = await draw([online("a", { round: undefined, vp: undefined, opponent: null })]);
  expect(groups()).toEqual([["Their move", "Youvs unnamed opponentOsgiliath"]]);
});

it("says which side I lead, and that both are mine in pass and play", async () => {
  const { root } = await draw([online("a", { side: 1 }), skirmishRow({ mode: "hotseat", level: "veteran", me: null, tutorial: false, scenarioId: "crossroads", round: 1, vp: [0, 0] }, () => {})]);
  expect([...root.querySelectorAll(".cb-you")].map((y) => [y.textContent, y.getAttribute("title")])).toEqual([
    ["Both", "You lead both armies"],
    ["You", "You lead the Shadow"],
  ]);
});

it("opens a battle, and takes one off the list only when it is not under way", async () => {
  const { root } = await draw([online("mine", { myMove: true }), online("invite", { status: "waiting" }), online("over", { status: "over", won: true, rematch: true }), online("gone", { gone: true, myMove: true })]);
  const tap = (el: Element) => act(async () => el.dispatchEvent(new MouseEvent("click", { bubbles: true })));
  document.body.append(root);
  await tap(root.querySelector("[data-battle=mine]")!);
  expect([...root.querySelectorAll("li")].map((li) => !!li.querySelector(".md-icon"))).toEqual([false, true, true, true]);
  expect(root.querySelector<HTMLButtonElement>("[data-battle=gone]")!.disabled).toBe(true);
  expect(root.querySelector("[data-battle=over]")!.textContent).toContain("Won · rematch? · Osgiliath");
  await tap(root.querySelector("[aria-label='Remove the battle on Osgiliath from this list']")!);
  expect(seen).toEqual(["open mine", "forget invite"]);
  root.remove();
});
