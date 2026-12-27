// Voorbeelden van elke melding, uit echte slagen met willekeurige bevelen.
import { writeFileSync } from "node:fs";
import { test } from "vitest";
import { CONTROL_RULES, SCENARIOS, Side } from "../game/engine/data";
import { aiAction } from "../game/engine/ai";
import { applyAction, cardOptions, concede, newGame, reinforceable } from "../game/engine/engine";
test("save", () => {
  for (let seed = 1; seed < 400; seed++) {
    const start = newGame("osgiliath", seed);
    let s = start;
    const actions: any[] = [];
    for (let i = 0; i < 60 && s.phase !== "over"; i++) {
      const a = aiAction(s, s.phase === "bid" ? (s.bidReady[0] ? 1 : 0) : s.active);
      if (!a) break;
      s = applyAction(s, a);
      actions.push(a);
      const e = s.events[s.events.length - 1];
      if (s.round >= 2 && s.phase === "play" && s.active === 0 && !s.retreat?.length && s.players[0].hand.length > 1 && s.events.length === 1 && e.kind === "attack" && e.result === "hit") {
        writeFileSync("/tmp/save.json", JSON.stringify({ mode: "ai", ai: "veteran", start, actions, game: s, startedAt: Date.now() - 6e5, times: actions.map(() => Date.now()) }));
        return;
      }
    }
  }
  throw new Error("none");
});
test("collect", { timeout: 60_000 }, () => {
  const got = new Map<string, unknown>();
  let seed = 7;
  const rnd = (n: number) => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff), (seed >> 8) % n);
  const seen = new Set<string>();
  for (let g = 0; g < 260; g++) {
    const sc = SCENARIOS[g % SCENARIOS.length];
    const rules = Object.keys(CONTROL_RULES);
    let s = newGame(sc.id, g + 1, { control: rules[g % rules.length], reinforcements: g % 2 === 0 } as never);
    for (let i = 0; i < 260 && s.phase !== "over"; i++) {
      let a: any;
      if (s.phase === "bid") {
        const side: Side = s.bidReady[0] ? 1 : 0;
        a = { t: "bid", side, cardId: s.players[side].hand[rnd(s.players[side].hand.length)].id };
      } else if (s.retreat?.length) a = { t: "drive", side: s.active, ...(rnd(3) ? { hex: s.retreat[0].hexes[0] } : {}) };
      else {
        const side = s.active;
        const card = s.players[side].hand[rnd(s.players[side].hand.length)];
        let os = cardOptions(s, side, card).filter((o) => o.enabled);
        const hot = os.filter((o) => ["shoot", "suppress", "fell", "blast", "aim", "capture", "camp"].includes(o.act));
        if (hot.length && rnd(3)) os = hot;
        const o = os[rnd(os.length)];
        a = { t: "play", side, cardId: card.id, act: o.act, back: o.back, mover: o.mover, movers: o.movers };
        if (o.units) a.target = o.units[rnd(o.units.length)];
        else if (o.needs === "hex") a.hex = o.targets![rnd(o.targets!.length)];
        else if (o.needs === "picks") { const pool = reinforceable(s, side, o.pool); a.picks = pool.slice(0, 1 + rnd(o.spec.n ?? 1)); }
      }
      s = applyAction(s, a);
      const k = s.events.map((e: any) => `${e.kind}:${e.act ?? ""}:${e.result ?? ""}:${e.blast ? (e.targetSide === e.side ? "own" : "b") : ""}:${e.by !== undefined ? "by" : ""}:${e.tie ? "tie" : ""}:${e.kind === "other" ? (e.text.match(/returns? to|rall(y|ies)|leaves|marker|path/g) ?? []).join("+") : ""}`).join("|");
      const key = `${k}#${s.active}`;
      if (s.events.length && !seen.has(key)) {
        seen.add(key);
        got.set(key, { sc: sc.id, events: s.events, vp: s.players.map((p) => p.vp) });
      }
    }
    if (g === 0) { const c = concede(newGame(sc.id, 1), 1, "Shadow resigns."); got.set("concede", { sc: sc.id, events: c.events, vp: [0, 0] }); }
  }
  writeFileSync("/tmp/examples.json", JSON.stringify([...got].map(([key, v]) => ({ key, ...(v as object) }))));
  console.log(got.size, [...got.keys()].slice(0, 400).join("\n"));
});
