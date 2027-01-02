// On a computer the trial version shows the game as a phone has it: in an iPhone 13 mini and an iPhone 17, in a Galaxy
// S25 and a Pixel 9, any of them beside each other or one alone, upright or on its side, and as the computer itself
// has it, as wide as the window.
// Each screen is a frame with the trial version itself in it (phone.html), so each has a battle of its own.
import * as React from "react";
import "../src/fonts.css";
import "../src/style/tokens.css";
import "./phones.css";
import { NOTES, fresh, onSeen, seen, showNotes } from "./notes";
import { PICKS, addressOf, pickOf } from "./picks";
import { BARS, type Colours, PHONES, frameName, pageOn, screensOf } from "./screens";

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

/** In the list of moments: the one the page was opened at, when the list has no name for it. */
const AS_OPENED = "";

/**
 * @param query what the trial version was opened with: the frames get it too, each with the moment that is chosen
 *   (picks.ts), and it begins with the moment this says. `phones` names the screens to begin with (screensOf) and
 *   `turned` lays the phones on their side; without, it is as it was left, and the first time the two iPhones
 */
export function Phones({ query }: { query: URLSearchParams }) {
  const [ids, setIds] = React.useState(() => screensOf(query.get("phones")) ?? screensOf(kept("trial:screen")) ?? screensOf("both")!);
  const [turned, setTurned] = React.useState(() => query.has("turned") || kept("trial:turned") === "1");
  const first = pickOf(query)?.query ?? AS_OPENED;
  const [at, setAt] = React.useState(first);
  const show = (screens: string[]) => {
    setIds(screens);
    keep("trial:screen", screens.join(",") || "computer");
  };
  /** One phone more or less beside the others; without any, the computer's own screen. */
  const toggle = (id: string) => show(ids.includes(id) ? ids.filter((other) => other !== id) : [...ids, id]);
  const turn = (to: boolean) => {
    setTurned(to);
    keep("trial:turned", to ? "1" : "0");
  };

  // How many changes of a test version have not been seen on this device: the number on the button that shows them.
  const [unseen, setUnseen] = React.useState(() => (NOTES ? fresh(NOTES.changes, seen()).length : 0));
  React.useEffect(() => onSeen(() => setUnseen(0)), []);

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
    const opened = new URLSearchParams(query);
    for (const own of ["phones", "turned", "bar"]) opened.delete(own);
    // The moment the page was opened at is as the address has it; another one keeps what that says besides its moment.
    const opens = at === first ? opened : addressOf({ name: "", query: at }, opened);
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

  const shown = PHONES.filter((p) => ids.includes(p.id));
  // One scale for all, so that their sizes can be compared.
  const wide = shown.reduce((sum, p) => sum + pageOn(p, turned).width + 2 * BEZEL, 0);
  const high = Math.max(0, ...shown.map((p) => pageOn(p, turned).height + 2 * BEZEL));
  const scale = Math.max(SMALLEST, Math.min(1, (room.width - ROOM * (shown.length + 1)) / wide, (room.height - NAME - 2 * ROOM) / high));

  return (
    <div className="tp">
      <header className="tp-head">
        <div className="tp-seg" role="group" aria-label="Screens">
          {PHONES.map(({ id, name }) => (
            <button key={id} type="button" aria-pressed={ids.includes(id)} onClick={() => toggle(id)}>
              {name}
            </button>
          ))}
          <button type="button" aria-pressed={!ids.length} onClick={() => show([])}>
            Computer
          </button>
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
            {first === AS_OPENED && <option value={AS_OPENED}>As it was opened</option>}
            {PICKS.map(({ group, picks }) => (
              <optgroup key={group} label={group}>
                {picks.map(({ name, query: says }) => (
                  <option key={says} value={says}>
                    {name}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
        {NOTES && (
          <button type="button" className="tp-new" onClick={showNotes}>
            What is new
            {unseen > 0 && <b>{unseen}</b>}
          </button>
        )}
      </header>
      <div className="tp-table" ref={table}>
        {!shown.length && frame("computer", "Computer")}
        {shown.length > 0 && (
          <div className="tp-phones" style={{ gap: ROOM, padding: ROOM }}>
            {shown.map((p) => {
              const { width, height, page } = pageOn(p, turned);
              const android = p.make === "android";
              const told = colours[p.id];
              return (
                <figure key={p.id} className={[android && "tp-android", turned && "tp-turned"].filter(Boolean).join(" ")} style={{ "--tp-top": `${p.top}px`, ...(told && { "--tp-bar": told.bar, "--tp-ink": told.ink }) } as React.CSSProperties}>
                  <div style={{ width: (width + 2 * BEZEL) * scale, height: (height + 2 * BEZEL) * scale }}>
                    <div className="tp-phone" style={{ padding: BEZEL, transform: `scale(${scale})` }}>
                      <div className="tp-screen" style={{ width, height }}>
                        <div className="tp-page" style={{ marginLeft: page.left }}>
                          <div className="tp-status" style={{ height: page.top }} aria-hidden>
                            <span>9:41</span>
                            <i className="tp-battery" />
                          </div>
                          {frame(p.id, p.name, { width: page.width, height: page.height })}
                          {android && (
                            <div className="tp-gestures" style={{ height: BARS.gestures }} aria-hidden>
                              <i />
                            </div>
                          )}
                        </div>
                        <i className={`tp-camera tp-${p.camera}`} aria-hidden />
                        {!android && <i className="tp-home" aria-hidden />}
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
