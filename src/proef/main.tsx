// Voorstellen voor de statusbalk: het overzicht, en het echte spel om elk voorstel in te proberen.
import * as React from "react";
import { createRoot } from "react-dom/client";
import * as server from "./fakeServer";
import saves from "../game/fixtures/battles-before-reinforcements.json";
import { setCardStyle } from "../game/cardStyle";
import { RELEASES } from "../game/news";
import { useThemeChoice } from "../game/theme";
import { setLook } from "./look";
import { LOOKS, Overview } from "./Overview";
import { type StatusLook, setStatusLook, useStatusLook } from "./statusLook";

let store: Storage | null = null;
try {
  localStorage.setItem("proef", "1");
  store = localStorage;
} catch {
  // geen opslag op deze pagina: dan in het geheugen
}
if (!store) {
  const m = new Map<string, string>();
  store = {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, String(v)),
    removeItem: (k: string) => void m.delete(k),
    key: (i: number) => [...m.keys()][i] ?? null,
    clear: () => m.clear(),
    get length() {
      return m.size;
    },
  };
  Object.defineProperty(window, "localStorage", { configurable: true, value: store });
}
const kept = store;
kept.setItem("mordaunted:tutorial-done", "1");
kept.setItem("mordaunted:news-seen", RELEASES[0].id);
setCardStyle("vlak");
setLook("gewicht");

const press = (sel: string, re: RegExp) => {
  const b = [...document.querySelectorAll<HTMLElement>(sel)].find((x) => re.test(`${x.textContent}`.trim()));
  b?.click();
  return !!b;
};
export type Where = "bid" | "wait" | "orders" | "foe" | "ai";
/** Klaarzetten: een online slag tegen Thoran op dit moment van de ronde, of een slag tegen de computer. */
function ready(where: Where) {
  kept.removeItem("mordaunted:online");
  if (where === "ai") return kept.setItem("mordaunted:v1", JSON.stringify(saves.osgiliath));
  const q = new URLSearchParams(location.search);
  server.begin(where, (+(q.get("k") ?? 0)) as 0 | 1, q.get("sc") ?? "wold", +(q.get("r") ?? 8));
  kept.setItem("mordaunted:online", JSON.stringify([server.entry()]));
}

async function start() {
  const [{ MordauntedGame }, { ErrorBoundary }] = await Promise.all([import("../game/MordauntedGame"), import("../game/ErrorBoundary")]);
  function Game({ where, n, exit }: { where: Where; n: number; exit: () => void }) {
    React.useEffect(() => {
      let tries = 0;
      const t = window.setInterval(() => {
        if (document.querySelector(".md-game") || ++tries > 60) return window.clearInterval(t);
        if (where === "ai") press(".md-choice", /Continue/);
        else press(".md-choice", /vs Thoran/) || press(".md-tab", /^Battles/);
      }, 50);
      return () => window.clearInterval(t);
    }, [where, n]);
    return <ErrorBoundary key={`${where}${n}`}><MordauntedGame onExit={exit} /></ErrorBoundary>;
  }
  /** Voor schermfoto's: ?w=moment&l=voorstel opent meteen het spel, zonder iets eromheen. */
  const only = new URLSearchParams(location.search);
  const shot = only.get("w") as Where | null;
  if (shot) {
    setStatusLook((only.get("l") ?? "nu") as StatusLook);
    ready(shot);
  }
  const WHERE: [Where, string][] = [["wait", "Wachten op bod"], ["bid", "Jouw bod"], ["orders", "Jouw orders"], ["foe", "Orders van Thoran"], ["ai", "Computer"]];
  function App() {
    useThemeChoice();
    const look = useStatusLook();
    const [at, setAt] = React.useState<{ where: Where; n: number } | null>(shot ? { where: shot, n: 0 } : null);
    const go = (where: Where) => {
      ready(where);
      setAt((x) => ({ where, n: (x?.n ?? 0) + 1 }));
      // Laat eerst zien dat je wacht; daarna komt Thoran in beweging.
      if (where === "wait" || where === "foe") server.letFoeMove(12_000);
    };
    if (!at) return <Overview play={(l) => (setStatusLook(l), go("bid"))} />;
    const game = <Game where={at.where} n={at.n} exit={() => go(at.where)} />;
    if (shot) return game;
    return (
      <>
        <div className="px-bar md-root">
          <button onClick={() => (server.stop(), setAt(null))}>Uitleg</button>
          <select id="optie" aria-label="Optie" value={look} onChange={(e) => setStatusLook(e.target.value as StatusLook)}>
            {LOOKS.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
            <option value="nu">Zoals nu</option>
          </select>
          <select id="moment" aria-label="Moment" value={at.where} onChange={(e) => go(e.target.value as Where)}>
            {WHERE.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select>
        </div>
        <div className="px-game">{game}</div>
      </>
    );
  }
  createRoot(document.getElementById("root")!).render(<App />);
}
(window as any).proef = { server, setStatusLook };
void start();
