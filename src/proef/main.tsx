// Alle toasts van een battle: nu en in drie voorstellen, en het echte spel om elk voorstel in te proberen.
import * as React from "react";
import { createRoot } from "react-dom/client";
import saves from "../game/fixtures/battles-before-reinforcements.json";
import { RELEASES } from "../game/news";
import { sideInk, useThemeChoice } from "../game/theme";
import { SCENARIOS, Side } from "../game/engine/data";
import { Look, setLook, useLook } from "./look";
import examples from "./examples.json";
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
if (!store.getItem("mordaunted:v1")) store.setItem("mordaunted:v1", JSON.stringify(saves.osgiliath));

const LOOKS: { id: Look; name: string; text: string }[] = [
  { id: "kop", name: "Kop", text: "Links groot het fiche van de unit, daarnaast de uitslag als kop met wie en waar er klein onder. Elke toast heeft dezelfde opbouw." },
  { id: "zin", name: "Zin", text: "Een korte, gewone zin met kleine fiches voor de namen. De uitslag heeft een gekleurd vlak met een eigen icoon." },
  { id: "gewicht", name: "Klein en groot", text: "Hoe belangrijker, hoe groter, en elke uitslag heeft een eigen icoon. Een beweging of een misser is een klein regeltje, een treffer krijgt een kop, en een keerpunt (vlag gehesen, unit van het bord) vult de toast met de kleur van de kant die het deed." },
];
const press = (sel: string, re: RegExp) => [...document.querySelectorAll<HTMLElement>(sel)].find((x) => re.test(`${x.textContent}`.trim()))?.click();

async function start() {
  const [{ MordauntedGame, oldToasts }, { ErrorBoundary }, T] = await Promise.all([import("../game/MordauntedGame"), import("../game/ErrorBoundary"), import("./Toasts")]);
  type Ex = { name: string; sc: string; events: any[]; vp: number[] };

  const Now = ({ x }: { x: Ex }) => {
    const sc = SCENARIOS.find((s) => s.id === x.sc)!;
    return <div className="md-banner px-now">{oldToasts(x.events, { sc, viewer: viewer(x), easy: false, inReplay: false, ai: true })}</div>;
  };
  // Als tegenstander bekeken: dan staat ook een beweging erbij.
  const viewer = (x: Ex): Side => (x.events[0].side === 0 ? 1 : 0);
  const New = ({ x, look }: { x: Ex; look: Look }) => {
    const sc = SCENARIOS.find((s) => s.id === x.sc)!;
    const state = { players: x.vp.map((vp) => ({ vp })) } as never;
    return <div className="px-notes"><T.Notes notes={T.toastNotes(x.events, { sc, viewer: viewer(x), you: true, state })} look={look as Exclude<Look, "nu">} /></div>;
  };

  const Pick = () => {
    const look = useLook();
    return (
      <div className="px-seg" role="group" aria-label="Optie">
        {LOOKS.map((s) => <button key={s.id} aria-pressed={s.id === look} onClick={() => setLook(s.id)}>{s.name}</button>)}
      </div>
    );
  };
  const Pair = ({ name, now, next }: { name: string; now: React.ReactNode; next: React.ReactNode }) => (
    <div className="px-pair">
      <h3>{name}</h3>
      <div className="px-a">{now}</div>
      <div className="px-b">{next}</div>
    </div>
  );

  function Overview({ play }: { play: () => void }) {
    const look = useLook();
    const cur = LOOKS.find((s) => s.id === look)!;
    const all = examples as unknown as { group: string; items: Ex[] }[];
    const four = [all[2].items[0], all[1].items[0], all[1].items[1], all[3].items[0]];
    const online = <><Pair name="Chatbericht"
      now={<div className="md-chat-toast px-still"><b style={{ color: sideInk(1) }}>Sam</b> Nice move, but my trolls are coming for that bridge next round!</div>}
      next={<div className="md-chat-toast tt-flat px-still"><T.ChatToast side={1} name="Sam" text="Nice move, but my trolls are coming for that bridge next round!" /></div>} />
      <Pair name="Geen verbinding" now={<div className="md-net-error px-still">You are offline.</div>} next={<div className="md-net-error px-still"><T.NoLink /> You are offline.</div>} /></>;
    return (
      <div className="px-page md-root">
        <div className="px-in">
          <h1>Toasts in een battle</h1>
          <p>Elke melding die tijdens een battle over de kaart komt, nu en in drie nieuwe opties. De voorbeelden komen uit echte battles.</p>
          <h2>Dezelfde vier momenten in elke optie</h2>
          <div className="px-compare">
            {[{ id: "nu" as Look, name: "Nu" }, ...LOOKS].map((s) => (
              <section key={s.id}>
                <h3>{s.name}</h3>
                <div className="px-notes">
                  {four.map((x, i) => (s.id === "nu" ? <Now key={i} x={x} /> : <New key={i} x={x} look={s.id} />))}
                </div>
              </section>
            ))}
          </div>
          <h2>Alle toasts</h2>
          <Pick />
          <p className="px-text">{cur.text}</p>
          <button className="md-btn md-primary" id="speel" onClick={play}>Speel met deze optie</button>
          <div className="px-head"><span /><b>Nu</b><b>{cur.name}</b></div>
          {all.map((g) => (
            <section key={g.group}>
              <h2>{g.group}</h2>
              {g.group === "Slag en ronde" && (
                <>
                  <Pair name="Nieuwe ronde, midden op de kaart"
                    now={<div className="md-round-banner px-still"><b>Round 3</b><span>Draw 4 new cards · your discard pile is shuffled into a new deck</span></div>}
                    next={<T.RoundToast round={3} first={false} reshuffled />} />
                  <Pair name="History nog leeg"
                    now={<div className="md-chat-toast md-no-history px-still"><b>No history yet.</b> You can look back at the battle once the first bids are revealed.</div>}
                    next={<div className="md-chat-toast tt-flat px-still"><T.NoHistoryToast /></div>} />
                </>
              )}
              {g.items.map((x) => <Pair key={x.name} name={x.name} now={<Now x={x} />} next={<New key={look} x={x} look={look} />} />)}
              {g.group === "Alleen online" && online}
            </section>
          ))}
        </div>
      </div>
    );
  }

  function Play({ back }: { back: () => void }) {
    const look = useLook();
    const [n, setN] = React.useState(0);
    React.useEffect(() => void setTimeout(() => press(".md-choice", /Continue/), 60), [n]);
    return (
      <>
        <div className="px-bar md-root">
          <button className="px-back" onClick={back}>Overzicht</button>
          <select id="optie" aria-label="Optie" value={look} onChange={(e) => setLook(e.target.value as Look)}>
            {LOOKS.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            <option value="nu">Zoals nu</option>
          </select>
        </div>
        <div className="px-game">
          <ErrorBoundary key={n}><MordauntedGame onExit={() => setN(n + 1)} /></ErrorBoundary>
        </div>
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
