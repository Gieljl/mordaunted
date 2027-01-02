// On a computer the trial version shows the game as a phone has it: in an iPhone 13 mini and an iPhone 17, beside each
// other or one alone, upright or on its side, and as the computer itself has it, as wide as the window.
// Each screen is a frame with the trial version itself in it (phone.html), so each has a battle of its own.
import * as React from "react";
import "../src/fonts.css";
import "../src/style/tokens.css";
import "./phones.css";
import { type Colours, PHONES, type Phone, frameName } from "./screens";

const VIEWS = [{ id: "both", name: "Both" }, ...PHONES, { id: "computer", name: "Computer" }];
/** The body of a phone round its screen, the room round a phone on the table, and the line with its name under it. */
const BEZEL = 12;
const ROOM = 24;
const NAME = 36;
/** A phone is never drawn larger than it is, and not so small that nothing can be read on it. */
const SMALLEST = 0.35;

/** What was chosen last time, where the page has storage. */
function kept(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function keep(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* no storage: the choice lasts until the page is loaded again */
  }
}

const isColour = (value: unknown): value is string => typeof value === "string" && /^#[\da-f]{3,8}$/i.test(value);

/**
 * @param moments every moment the trial version opens at, with its name
 * @param first the moment to begin with
 * @param query what the trial version was opened with: the frames get it too, each with the moment that is chosen.
 *   `phones` names the screen to begin with and `turned` lays the phones on their side; without, it is as it was left
 */
export function Phones({ moments, first, query }: { moments: Record<string, string>; first: string; query: URLSearchParams }) {
  const [view, setView] = React.useState(() => (VIEWS.find((v) => v.id === query.get("phones")) ?? VIEWS.find((v) => v.id === kept("trial:screen")) ?? VIEWS[0]).id);
  const [turned, setTurned] = React.useState(() => query.has("turned") || kept("trial:turned") === "1");
  const [at, setAt] = React.useState(first);
  const choose = (id: string) => {
    setView(id);
    keep("trial:screen", id);
  };
  const turn = (to: boolean) => {
    setTurned(to);
    keep("trial:turned", to ? "1" : "0");
  };

  // The room there is for the phones, under the bar.
  const table = React.useRef<HTMLDivElement>(null);
  const [room, setRoom] = React.useState({ width: innerWidth, height: innerHeight });
  React.useLayoutEffect(() => {
    const measure = () => setRoom({ width: table.current!.clientWidth, height: table.current!.clientHeight });
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(table.current!);
    return () => watch.disconnect();
  }, []);

  // The colours a phone takes from the page on its screen: each frame tells its own, and again when its theme changes.
  const frames = React.useRef(new Map<string, HTMLIFrameElement>());
  const [colours, setColours] = React.useState<Record<string, { bar: string; ink: string }>>({});
  React.useEffect(() => {
    const hear = ({ data, source }: MessageEvent<Partial<Colours> | null>) => {
      if (data?.trial !== "colours" || !isColour(data.bar) || !isColour(data.ink)) return;
      const { bar, ink } = data;
      for (const [id, frame] of frames.current) if (frame.contentWindow === source) setColours((all) => ({ ...all, [id]: { bar, ink } }));
    };
    addEventListener("message", hear);
    return () => removeEventListener("message", hear);
  }, []);

  /** A frame with the trial version in it, at the moment that is chosen. Another moment is another frame: the page begins again. */
  const frame = (id: string, title: string, size?: { width: number; height: number }) => {
    const opens = new URLSearchParams(query);
    for (const own of ["phones", "turned", "bar"]) opens.delete(own);
    // What to tap belongs to the moment the page was opened at.
    if (at !== first) opens.delete("tap");
    opens.set("at", at);
    return (
      <iframe
        key={at}
        ref={(el) => void (el ? frames.current.set(id, el) : frames.current.delete(id))}
        title={title}
        name={frameName(id, String(opens))}
        src="phone.html"
        allow="autoplay"
        style={size}
      />
    );
  };

  const shown = PHONES.filter((p) => view === "both" || view === p.id);
  const screen = (p: Phone) => (turned ? { width: p.height, height: p.width } : { width: p.width, height: p.height });
  // One scale for both, so that their sizes can be compared.
  const wide = shown.reduce((sum, p) => sum + screen(p).width + 2 * BEZEL, 0);
  const high = Math.max(0, ...shown.map((p) => screen(p).height + 2 * BEZEL));
  const scale = Math.max(SMALLEST, Math.min(1, (room.width - ROOM * (shown.length + 1)) / wide, (room.height - NAME - 2 * ROOM) / high));

  return (
    <div className="tp">
      <header className="tp-head">
        <div className="tp-seg" role="group" aria-label="Screen">
          {VIEWS.map(({ id, name }) => (
            <button key={id} type="button" aria-pressed={view === id} onClick={() => choose(id)}>
              {name}
            </button>
          ))}
        </div>
        <div className="tp-seg" role="group" aria-label="How the phone is held">
          <button type="button" aria-pressed={!turned} disabled={!shown.length} onClick={() => turn(false)}>
            Upright
          </button>
          <button type="button" aria-pressed={turned} disabled={!shown.length} onClick={() => turn(true)}>
            On its side
          </button>
        </div>
        <label className="tp-moment">
          Moment
          <select value={at} onChange={(e) => setAt(e.target.value)}>
            {Object.entries(moments).map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </label>
      </header>
      <div className="tp-table" ref={table}>
        {!shown.length && frame("computer", "Computer")}
        {shown.length > 0 && (
          <div className="tp-phones" style={{ gap: ROOM, padding: ROOM }}>
            {shown.map((p) => {
              const { width, height } = screen(p);
              const top = turned ? 0 : p.top;
              const told = colours[p.id];
              return (
                <figure key={p.id} className={turned ? "tp-turned" : undefined} style={told && ({ "--tp-bar": told.bar, "--tp-ink": told.ink } as React.CSSProperties)}>
                  <div style={{ width: (width + 2 * BEZEL) * scale, height: (height + 2 * BEZEL) * scale }}>
                    <div className="tp-phone" style={{ padding: BEZEL, transform: `scale(${scale})` }}>
                      <div className="tp-screen" style={{ width, height }}>
                        <div className="tp-status" style={{ height: top }} aria-hidden>
                          <span>9:41</span>
                          <i className="tp-battery" />
                        </div>
                        {frame(p.id, p.name, { width, height: height - top })}
                        <i className={`tp-camera tp-${p.camera}`} aria-hidden />
                        <i className="tp-home" aria-hidden />
                      </div>
                    </div>
                  </div>
                  <figcaption style={{ height: NAME }}>
                    {p.name} · {width} × {height}
                    {scale < 1 && ` · ${Math.round(scale * 100)}%`}
                  </figcaption>
                </figure>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
