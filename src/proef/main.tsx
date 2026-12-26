// Schermvullende proef: het echte spel van deze branch op een pagina, zonder iets eromheen.
import * as React from "react";
import "./pick.css";
import { createRoot } from "react-dom/client";
import saves from "../game/fixtures/battles-before-reinforcements.json";
import shadow from "./shadow.json";
import { CardDesign, setCardDesign } from "../game/cardDesign";
import { RELEASES } from "../game/news";
import { useThemeChoice } from "../game/theme";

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
const DESIGNS: [CardDesign, string][] = [
  ["speelkaart", "1 Speelkaart"],
  ["actiekaarten", "2 Actiekaarten"],
  ["regels", "3 Regels"],
  ["stempels", "4 Stempels"],
];
const store2 = store;
let design = (store.getItem("proef-ontwerp") as CardDesign) || "speelkaart";
setCardDesign(design);
/** Een lopende slag, met de kaarten met de meeste acties in de hand. */
function begin(side: number) {
  store2.setItem("proef-kant", String(side));
  const save = JSON.parse(JSON.stringify(side ? shadow : saves.osgiliath));
  if (!side) {
    const me = save.game.players[0];
    me.reserve.static += 1;
    for (const t of ["pathB", "heavyA"]) me.reserve[t] -= 1;
    me.hand = [{ id: 901, type: "pathB" }, { id: 902, type: "heavyA" }, me.hand[1], { id: 903, type: "major" }];
    save.start = save.game;
    save.actions = [];
    save.times = [];
  }
  store2.setItem("mordaunted:v1", JSON.stringify(save));
}
if (store.getItem("proef-versie") !== "ontwerpen") {
  store.setItem("proef-versie", "ontwerpen");
  store.setItem("mordaunted:tutorial-done", "1");
  store.setItem("mordaunted:news-seen", RELEASES[0].id);
  store.removeItem("mordaunted:piles");
  begin(0);
}
function Pick({ again }: { again: () => void }) {
  const [d, set] = React.useState(design);
  const [side, setSide] = React.useState(store2.getItem("proef-kant") ?? "0");
  return (
    <div className="px-pick">
      <select aria-label="Ontwerp" value={d} onChange={(e) => {
        design = e.target.value as CardDesign;
        store2.setItem("proef-ontwerp", design);
        setCardDesign(design);
        set(design);
      }}>
        {DESIGNS.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
      </select>
      <select aria-label="Kant" value={side} onChange={(e) => (setSide(e.target.value), begin(+e.target.value), again())}>
        <option value="0">Alliance</option>
        <option value="1">Shadow</option>
      </select>
    </div>
  );
}
const press = (sel: string, re: RegExp) => {
  const b = [...document.querySelectorAll<HTMLElement>(sel)].find((x) => re.test(`${x.textContent} ${x.getAttribute("aria-label") ?? ""}`.trim()));
  b?.click();
  return !!b;
};
const later = (ms: number, f: () => void) => setTimeout(f, ms);

async function start() {
  const [{ Home }, { MordauntedGame }, { ErrorBoundary }] = await Promise.all([import("../home/Home"), import("../game/MordauntedGame"), import("../game/ErrorBoundary")]);
  function App() {
    useThemeChoice();
    const [at, setAt] = React.useState({ s: "battle", n: 0 });
    React.useEffect(() => {
      if (at.s === "camp") later(30, () => press(".md-tab", /^Skirmish/));
      if (at.s === "battle") {
        later(30, () => press(".md-choice", /Continue/));
      }
    }, [at]);
    const onClick = (e: React.MouseEvent) => {
      const a = (e.target as Element).closest<HTMLAnchorElement>("a[href]");
      if (!a || !/\/play\//.test(a.getAttribute("href")!)) return;
      e.preventDefault();
      const to = a.getAttribute("href")!;
      setAt((x) => ({ s: to.includes("continue") ? "battle" : to.includes("skirmish") ? "camp" : "start", n: x.n + 1 }));
      if (to.includes("online")) later(60, () => press(".md-tab", /^Online/));
      if (to.includes("tutorial")) later(60, () => (press("button", /Menu$/), later(60, () => press("button", /^Play the tutorial/))));
    };
    return (
      <div onClickCapture={onClick}>
        {at.s === "battle" && <Pick again={() => setAt((x) => ({ s: "battle", n: x.n + 1 }))} />}
        {at.s === "home" ? (
          // de opmaak van het spel zet het scrollen van de pagina uit
          <div style={{ height: "100dvh", overflowY: "auto" }}>
            <Home />
          </div>
        ) : (
          <ErrorBoundary key={at.n}>
            <MordauntedGame onExit={() => setAt((x) => ({ s: "home", n: x.n + 1 }))} />
          </ErrorBoundary>
        )}
      </div>
    );
  }
  createRoot(document.getElementById("root")!).render(<App />);
}
void start();
