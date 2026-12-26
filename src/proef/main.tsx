// Vier sets actie-iconen: een overzicht op de echte tegels, en het echte spel om elke set in te proberen.
import * as React from "react";
import { createRoot } from "react-dom/client";
import saves from "../game/fixtures/battles-before-reinforcements.json";
import { RELEASES } from "../game/news";
import { useThemeChoice } from "../game/theme";
import { cardDef, CardType, HOLD, SIDES, Side } from "../game/engine/data";
import { chooseSet, SetId, SetScope, useSet } from "./ActSets";
import { CardMotion, setCardMotion, useCardMotion } from "../game/cardMotion";
import "./proef.css";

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
store.setItem("mordaunted:tutorial-done", "1");
store.setItem("mordaunted:news-seen", RELEASES[0].id);
function begin() {
  // Een lopende slag, met voor deze proef de kaarten met de meeste acties in de hand.
  const save = JSON.parse(JSON.stringify(saves.osgiliath));
  const me = save.game.players[0];
  me.reserve.static += 1;
  for (const t of ["pathB", "heavyA"]) me.reserve[t] -= 1;
  me.hand = [{ id: 901, type: "pathB" }, { id: 902, type: "heavyA" }, me.hand[1], { id: 903, type: "major" }];
  save.start = save.game;
  save.actions = [];
  save.times = [];
  store!.setItem("mordaunted:v1", JSON.stringify(save));
}
if (!store.getItem("mordaunted:v1")) begin();

const MOTIONS: { id: CardMotion; name: string; text: string }[] = [
  { id: "edge", name: "Uit de rand", text: "De kaarten lopen door tot onder de rand van het scherm. Kies er een en hij schuift omhoog, met zijn acties erop. De andere zakken weg onder de rand." },
  { id: "stack", name: "Over elkaar", text: "Grotere kaarten die deels over elkaar liggen, zoals je ze echt vasthoudt. Initiatief en embleem staan in de hoek die zichtbaar blijft. Kies er een en je trekt hem omhoog uit de hand." },
  { id: "spire", name: "Slay the Spire", text: "De hand is een waaier. Tik een kaart aan of trek hem omhoog: hij springt eruit en de andere wijken uiteen. Een gespeelde kaart zwiept met een staart naar de aflegstapel, en een boog van pijlen wijst naar het gekozen vak." },
  { id: "flip", name: "Omdraaien", text: "De kaart gaat omhoog en draait om. Op de achterkant staan de acties. Nieuwe kaarten komen dicht uit de stapel en draaien op hun plek open." },
  { id: "fold", name: "Openvouwen", text: "Eerst komt de bovenrand met de naam omhoog, daarna vouwen de acties er een voor een onder uit." },
  { id: "rise", name: "Opkomen", text: "De versie die je al had: de kaart groeit recht omhoog uit zijn plek." },
];
setCardMotion("edge");

const SETS: { id: SetId; name: string; text: string }[] = [
  { id: "naam", name: "Eigen teken", text: "Elke actie krijgt het beeld van haar naam: Range Ahead laarsafdrukken, Prowl wolvenpoten, Lightning een bliksem. Gevuld, zoals de iconen van de units." },
  { id: "houtsnede", name: "Houtsnede", text: "Dezelfde gevulde stijl, maar één teken per soort actie. Elke aanval is een zwaard en elke beweging een laars, bij beide kanten." },
  { id: "lijn", name: "Lijn", text: "Dunne lijnen in één dikte, dezelfde stijl als de knoppen op de kaart. Eén teken per soort actie." },
  { id: "bord", name: "Speelbord", text: "Laat zien wat er op tafel gebeurt, met vakken, fiches en kaarten. Eén teken per soort actie." },
  { id: "nu", name: "Nu in het spel", text: "De iconen zoals ze nu live staan." },
];
const press = (sel: string, re: RegExp) => [...document.querySelectorAll<HTMLElement>(sel)].find((x) => re.test(`${x.textContent}`.trim()))?.click();

const CARDS_SHOWN: CardType[] = ["pathA", "riflesA", "heavyA", "marksman", "mortar", "giantLight", "giantCommander", "major", "captain", "adjutantA"];

async function start() {
  const [{ MordauntedGame }, { ErrorBoundary }, { ActIcon, ActChip }] = await Promise.all([import("../game/MordauntedGame"), import("../game/ErrorBoundary"), import("../game/Glyph")]);

  function Tiles({ type, side }: { type: CardType; side: Side }) {
    const def = cardDef(type, side);
    return (
      <div className="px-card" data-acts={React.useContext(SetScope) ?? undefined}>
        <h3 style={{ color: side ? "var(--px-red)" : "var(--px-blue)" }}>{def.name}</h3>
        <div className="px-tiles">
          {def.actions.map((a) => (
            <div className="md-opt" key={a.id}>
              <span className="md-opt-name">
                <ActIcon act={a.id} name={type.startsWith("giant") && a.name === "Strike" ? "Ent Strike" : a.name} size={18} />
                {a.name}
                <ActChip spec={a} />
              </span>
            </div>
          ))}
        </div>
      </div>
    );
  }
  const Row = ({ set, type, side }: { set: SetId; type: CardType; side: Side }) => (
    <SetScope.Provider value={set}>
      <Tiles type={type} side={side} />
    </SetScope.Provider>
  );
  const seg = (at: SetId, pick: (s: SetId) => void) => (
    <div className="px-seg" role="group" aria-label="Set">
      {SETS.map((s) => (
        <button key={s.id} aria-pressed={s.id === at} onClick={() => pick(s.id)}>
          {s.id === "nu" ? "Nu" : s.name}
        </button>
      ))}
    </div>
  );

  function Overview({ play }: { play: () => void }) {
    const set = useSet();
    const [side, setSide] = React.useState<Side>(0);
    const cur = SETS.find((s) => s.id === set)!;
    return (
      <div className="px-page md-root">
        <div className="px-in">
          <h1>Kaartanimatie en iconen</h1>
          <h2>Zes animaties voor de kaarten</h2>
          <div className="px-motions">
            {MOTIONS.map((m) => (
              <section key={m.id}>
                <h3>{m.name}</h3>
                <p>{m.text}</p>
                <button className="md-btn md-primary" data-motion={m.id} onClick={() => (setCardMotion(m.id), play())}>Speel</button>
              </section>
            ))}
          </div>
          <p>Met Sound the Horns van de King trek je twee kaarten, dus daarmee zie je ook het trekken.</p>
          <h2>Vier sets iconen, naast de huidige</h2>
          <div className="px-side" role="group" aria-label="Kant">
            {([0, 1] as Side[]).map((s) => (
              <button key={s} aria-pressed={side === s} onClick={() => setSide(s)}>{SIDES[s].name}</button>
            ))}
          </div>
          <div className="px-compare">
            {SETS.map((s) => (
              <section key={s.id}>
                <h3>{s.name}</h3>
                <Row set={s.id} type={"pathA"} side={side} />
              </section>
            ))}
          </div>
          <h2>Alle acties van één set</h2>
          {seg(set, chooseSet)}
          <p className="px-text">{cur.text}</p>
          <button className="md-btn md-primary" id="speel" onClick={play}>Speel met deze set</button>
          <div className="px-all">
            {CARDS_SHOWN.map((t) => <Row key={t} set={set} type={t} side={side} />)}
            <SetScope.Provider value={set}>
              <div className="px-card">
                <h3>Elke kaart</h3>
                <div className="px-tiles">
                  {([["recover", "Regroup"], ["camp", "Move Camp"], ["hold", HOLD.name], ["fallback", "Fall Back"]] as const).map(([a, n]) => (
                    <div key={a} className={`md-opt${a === "hold" || a === "fallback" ? " md-opt-hold" : ""}`}>
                      <span className="md-opt-name"><ActIcon act={a} size={18} />{n}</span>
                    </div>
                  ))}
                </div>
              </div>
            </SetScope.Provider>
          </div>
        </div>
      </div>
    );
  }

  function Play({ back }: { back: () => void }) {
    const set = useSet();
    const motion = useCardMotion();
    React.useEffect(() => void (document.documentElement.dataset.acts = set), [set]);
    const [n, setN] = React.useState(0);
    React.useEffect(() => void setTimeout(() => press(".md-choice", /Continue/), 60), [n]);
    return (
      <>
        <div className="px-pick">
          <select id="motion" aria-label="Kaartanimatie" value={motion} onChange={(e) => setCardMotion(e.target.value as CardMotion)}>
            {MOTIONS.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
          <select id="set" aria-label="Meer" value="" onChange={(e) => {
            const v = e.target.value;
            if (v === "terug") back();
            else if (v === "opnieuw") (begin(), setN(n + 1));
            else chooseSet(v as SetId);
          }}>
            <option value="" disabled>Meer</option>
            <option value="opnieuw">Slag opnieuw</option>
            {SETS.map((s) => <option key={s.id} value={s.id}>{s.id === set ? "✓ " : ""}Iconen: {s.name}</option>)}
            <option value="terug">Naar het overzicht</option>
          </select>
        </div>
        <ErrorBoundary key={n}>
          <MordauntedGame onExit={() => setN(n + 1)} />
        </ErrorBoundary>
      </>
    );
  }
  function App() {
    useThemeChoice();
    const [at, setAt] = React.useState<"list" | "play">("list");
    return at === "list" ? <Overview play={() => setAt("play")} /> : <Play back={() => setAt("list")} />;
  }
  createRoot(document.getElementById("root")!).render(<App />);
}
void start();
