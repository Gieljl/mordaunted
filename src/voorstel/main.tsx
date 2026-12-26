import * as React from "react";
import { createRoot } from "react-dom/client";
import saves from "../game/fixtures/battles-before-reinforcements.json";
import { RELEASES } from "../game/news";
import { useThemeChoice } from "../game/theme";
import { setFresh, setVariant, useFresh, useVariant, type Variant } from "./look";

// Where the browser refuses storage, keep it in memory, so the battle still opens.
try {
  window.localStorage.setItem("mordaunted:voorstel", "1");
} catch {
  const m = new Map<string, string>();
  const mem = {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, String(v)),
    removeItem: (k: string) => void m.delete(k),
    key: (i: number) => [...m.keys()][i] ?? null,
    get length() {
      return m.size;
    },
  };
  Object.defineProperty(window, "localStorage", { value: mem, configurable: true });
}

const put = (k: string, v: string) => {
  try {
    localStorage.setItem(k, v);
  } catch {
    /* no storage: the camp opens without a battle in progress */
  }
};
const get = (k: string) => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
// A battle to step into, and no pop-up with news in front of it.
const seed = () => put("mordaunted:v1", JSON.stringify(saves.osgiliath));
const playable = () => {
  try {
    const v = JSON.parse(get("mordaunted:v1") ?? "null");
    return !!v?.game && v.game.phase !== "over" && !v.tutorial;
  } catch {
    return false;
  }
};
if (!get("mordaunted:v1")) seed();
if (!get("mordaunted:tutorial-done")) put("mordaunted:tutorial-done", "1");
put("mordaunted:news-seen", RELEASES[0].id);

// The proposal has no server: the waiting room shows made-up players, and anything else online says so.
const server = window.fetch.bind(window);
window.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input instanceof Request ? input.url : input);
  if (!url.startsWith("https://voorstel.invalid")) return server(input, init);
  const json = (b: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(b), { status, headers: { "Content-Type": "application/json" } }));
  if (url.endsWith("/waiting"))
    return json({
      games: [
        { id: "v1", invite: "x", host: "Voorbeeld 1", scenarioId: "walledtown", clock: "realtime", side: 1, control: "normandy", reinforcements: false, createdAt: Date.now() - 180_000 },
        { id: "v2", invite: "x", host: "Voorbeeld 2", scenarioId: "amonsul", clock: "async", side: 0, control: "normandy", reinforcements: true, createdAt: Date.now() - 2_400_000 },
      ],
    });
  return json({ error: "Online play does not work in this proposal." }, 503);
}) as typeof fetch;

type Screen = "home" | "camp" | "battle" | "settings";
const SCREENS: [Screen, string][] = [
  ["camp", "Camp"],
  ["battle", "Slag"],
];

const press = (re: RegExp) => {
  const b = [...document.querySelectorAll<HTMLElement>(".vs-stage button")].find((x) => re.test(`${x.textContent} ${x.getAttribute("aria-label") ?? ""}`.trim()));
  b?.click();
  return !!b;
};

async function start() {
  const [{ Home }, { MordauntedGame }, { ErrorBoundary }] = await Promise.all([import("../home/Home"), import("../game/MordauntedGame"), import("../game/ErrorBoundary")]);
  await import("./voorstel.css");
  await import("./cards.css");

  function App() {
    const fresh = useFresh();
    const variant = useVariant();
    useThemeChoice();
    const [at, setAt] = React.useState<{ s: Screen; n: number }>({ s: "battle", n: 0 });
    const go = (s: Screen) => {
      if (s === "battle" && !playable()) seed();
      setAt((a) => ({ s, n: a.n + 1 }));
    };
    // Straight to the battle or the settings: press the buttons a player would.
    React.useEffect(() => {
      if (at.s === "settings") press(/Settings$/);
      if (at.s === "battle") {
        press(/^Battles/);
        requestAnimationFrame(() => press(/^Skirmish .*Continue|^Skirmish vs/));
      }
    }, [at]);
    const onClick = (e: React.MouseEvent) => {
      const a = (e.target as Element).closest<HTMLAnchorElement>("a[href]");
      if (!a || !/\/play\//.test(a.getAttribute("href")!)) return;
      e.preventDefault();
      const tutorial = a.href.includes("tutorial");
      if (a.href.includes("continue") && playable()) return go("battle");
      go("camp");
      if (a.href.includes("skirmish")) setTimeout(() => press(/^Skirmish/), 30);
      if (a.href.includes("online")) setTimeout(() => press(/^Online/), 30);
      if (tutorial) setTimeout(() => {
        if (press(/^(Play|Start|Continue) the tutorial/)) return;
        press(/Menu$/);
        setTimeout(() => press(/^Play the tutorial/), 60);
      }, 60);
    };
    return (
      <>
        <div className={`vs-stage${at.s === "home" ? " vs-home" : ""}`} onClickCapture={onClick}>
          {at.s === "home" ? (
            <Home />
          ) : (
            <ErrorBoundary key={at.n}>
              <MordauntedGame onExit={() => go("home")} />
            </ErrorBoundary>
          )}
        </div>
        <nav className="vs-bar" aria-label="Voorstel">
          <div className="vs-look" role="group" aria-label="Stijl">
            <button id="vs-nu" aria-pressed={!fresh} onClick={() => setFresh(false)}>
              Nu
            </button>
            {(["a", "b", "c"] as Variant[]).map((v) => (
              <button key={v} id={`vs-${v}`} aria-pressed={fresh && variant === v} aria-label={`Optie ${v.toUpperCase()}`} onClick={() => setVariant(v)}>
                {v.toUpperCase()}
              </button>
            ))}
          </div>
          <div className="vs-screens">
            {SCREENS.map(([s, name]) => (
              <button key={s} id={`vs-${s}`} aria-current={at.s === s ? "page" : undefined} onClick={() => go(s)}>
                {name}
              </button>
            ))}
          </div>
        </nav>
      </>
    );
  }
  createRoot(document.getElementById("root")!).render(<App />);
}
void start();
