// Over a test version (the trial version at /test/ on the site): a popup with the changes this device has not seen
// yet, as the page opens, and a notice once the site has a newer test version than the one on screen. On a computer
// they lie over the page with the phones, not in each phone. At the foot of the popup the device can ask for a
// notification of a new test version (tellMe.ts).
//
// On a phone the test version is the game itself, on the whole screen, so the popup is its menu too: a tab at the edge
// of the screen opens it, and beside what is new it has the moments to open the game at (picks.ts), which a computer
// has in its bar (Phones.tsx).
import * as React from "react";
import { SCENARIOS } from "../src/game/engine/data";
import { Sign } from "../src/game/Sign";
import { newerVersion } from "../src/game/versionCheck";
import "../src/fonts.css";
import "../src/style/tokens.css";
import "./notes.css";
import { type Change, type Notes, ago, fresh, markSeen, onAsked, parts, seen } from "./notes";
import { PICKS, type Pick, addressOf, pickOf } from "./picks";
import { type Telling, stillTold, tellMe, tellMeNoMore, telling } from "./tellMe";

/** While the page is on screen, it looks this often whether the site has a newer test version. */
const LOOK_EVERY = 20_000;
/** A page that is only just open goes to the newer one by itself: nothing has been done in it yet. */
const JUST_OPENED = 5000;

const day = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });

/** Words with `code` in them, as a commit message has it. */
const worded = (text: string) => text.split("`").map((piece, i) => (i % 2 ? <code key={i}>{piece}</code> : piece));

function ChangeNote({ change, now }: { change: Change; now: number }) {
  const at = Date.parse(change.at);
  const since = ago(at, now);
  return (
    <article>
      <h3>{worded(change.title)}</h3>
      {!Number.isNaN(at) && (
        <p className="tn-when">
          {day.format(at)}
          {since && `, ${since}`}
        </p>
      )}
      {parts(change.text).map((part, i) =>
        "list" in part ? (
          <ul key={i}>
            {part.list.map((point, n) => (
              <li key={n}>{worded(point)}</li>
            ))}
          </ul>
        ) : (
          <p key={i}>{worded(part.text)}</p>
        ),
      )}
    </article>
  );
}

/** The address that loads this page again, past what the device has kept of it. */
function loadAgain() {
  const q = new URLSearchParams(location.search);
  q.set("fresh", String(Date.now()));
  location.replace(`${location.pathname}?${q}${location.hash}`);
}

/** Says when the site has a newer test version, with a button that loads it. */
function Newer() {
  const [found, setFound] = React.useState(false);
  React.useEffect(() => {
    const opened = Date.now();
    let gone = false;
    let last = -Infinity;
    const look = async () => {
      if (document.visibilityState === "hidden" || Date.now() - last < JUST_OPENED) return;
      last = Date.now();
      if (!(await newerVersion()) || gone) return;
      // (Not twice in a row: a site that gives now the one and then the other would have the page load for ever.)
      if (Date.now() - opened < JUST_OPENED && !new URLSearchParams(location.search).has("fresh")) loadAgain();
      else setFound(true);
    };
    void look();
    const timer = window.setInterval(look, LOOK_EVERY);
    document.addEventListener("visibilitychange", look);
    window.addEventListener("pageshow", look);
    return () => {
      gone = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", look);
      window.removeEventListener("pageshow", look);
    };
  }, []);
  if (!found) return null;
  return (
    <div className="tn-newer" role="alertdialog" aria-labelledby="tn-newer" data-trial>
      <p id="tn-newer">A newer test version is ready.</p>
      <button type="button" className="tn-load" onClick={loadAgain}>
        Load it
      </button>
      <button type="button" onClick={() => setFound(false)}>
        Later
      </button>
    </div>
  );
}

/** What the foot of the popup says of the notification, as it stands on this device. */
const TOLD: Record<Exclude<Telling, "none">, string> = {
  off: "Get a notification when there is a new test version.",
  on: "This device gets a notification when there is a new test version.",
  home: "On an iPhone, put this page on the Home Screen (Share, Add to Home Screen) to get a notification of a new test version.",
  blocked: "Notifications are blocked for this site: allow them in the settings of your browser to hear of a new test version.",
};

/** The foot of the popup: a notification of a new test version on this device, on or off. Nothing where it cannot be. */
function TellMe() {
  const [state, setState] = React.useState<Telling>("none");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  React.useEffect(() => {
    let gone = false;
    // How it stands here first; then the server hears of a device that is told again, which can turn out to be off.
    void telling()
      .then((found) => (gone || setState(found), found === "on" ? stillTold() : found))
      .then((found) => gone || setState(found));
    return () => {
      gone = true;
    };
  }, []);
  if (state === "none") return null;
  const turn = async (on: boolean) => {
    setBusy(true);
    setError(null);
    try {
      await (on ? tellMe() : tellMeNoMore());
    } catch (e) {
      setError(e instanceof Error ? e.message : "That did not work: try again.");
    }
    setState(await telling());
    setBusy(false);
  };
  return (
    <footer className="tn-tell">
      <p>{TOLD[state]}</p>
      {(state === "off" || state === "on") && (
        <button type="button" disabled={busy} onClick={() => void turn(state === "off")}>
          {state === "off" ? "Turn on" : "Turn off"}
        </button>
      )}
      {error && (
        <p className="tn-failed" role="alert">
          {error}
        </p>
      )}
    </footer>
  );
}

/** What the address of this page says, without what only loads it again or shows the popup. */
function address(): URLSearchParams {
  const now = new URLSearchParams(location.search);
  for (const key of ["fresh", "new"]) now.delete(key);
  return now;
}

/**
 * The moments to open the game at, in the menu of a phone: a tap on one loads the page at it. A battlefield and a side
 * go with it; a moment that no battle gets to with them opens on its own (main.tsx).
 */
function Moments({ at, onPick }: { at: URLSearchParams; onPick: () => void }) {
  const [map, setMap] = React.useState(() => address().get("map") ?? "");
  const [side, setSide] = React.useState(() => (address().get("side") === "1" ? "1" : ""));
  const here = pickOf(at);
  const open = (pick: Pick) => {
    onPick();
    location.assign(`${location.pathname}?${addressOf(pick, address(), { map, side })}`);
  };
  return (
    <div className="tn-body tn-moments">
      <div className="tn-with">
        <label>
          Battlefield
          <select value={map} onChange={(e) => setMap(e.target.value)}>
            <option value="">Its own</option>
            {SCENARIOS.map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Side
          <select value={side} onChange={(e) => setSide(e.target.value)}>
            <option value="">The Alliance</option>
            <option value="1">The Shadow</option>
          </select>
        </label>
      </div>
      {PICKS.map(({ group, note, picks }) => (
        <section key={group}>
          <h3>{group}</h3>
          {note && <p>{note}</p>}
          <ul>
            {picks.map((pick) => (
              <li key={pick.query}>
                <button type="button" aria-current={pick === here || undefined} onClick={() => open(pick)}>
                  {pick.name}
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

/** Under this name the device keeps where the tab lies along its edge of the screen, as a part of that edge. */
const TAB_AT = "trial:tab";
/** A finger that moves this far drags the tab; less is a tap. */
const DRAGGED = 8;
/** A phone on its side, as the game has it (landscape.css): its left edge is the column with the hand. */
const ON_ITS_SIDE = "(orientation: landscape) and (max-height: 520px)";
/**
 * Where the tab begins: on a phone held upright at the left edge, under the battlefield and over the hand; on its side
 * at the top edge, over the table beside the piles. Nothing is tapped there.
 */
const BEGINS = { upright: 0.68, turned: 0.58 };

function keptTab(): typeof BEGINS {
  try {
    const { upright, turned } = JSON.parse(localStorage.getItem(TAB_AT) ?? "{}") as Partial<typeof BEGINS>;
    const part = (kept: unknown, begins: number) => (typeof kept === "number" && kept > 0 && kept < 1 ? kept : begins);
    return { upright: part(upright, BEGINS.upright), turned: part(turned, BEGINS.turned) };
  } catch {
    return BEGINS;
  }
}

/**
 * The tab of the menu, at the edge of the screen of a phone. It is small, and a finger drags it along its edge, out of
 * the way of what is tried: it stays where it is left.
 */
function Tab({ onOpen }: { onOpen: () => void }) {
  const [turned, setTurned] = React.useState(() => window.matchMedia(ON_ITS_SIDE).matches);
  React.useEffect(() => {
    const side = window.matchMedia(ON_ITS_SIDE);
    const hear = () => setTurned(side.matches);
    side.addEventListener("change", hear);
    return () => side.removeEventListener("change", hear);
  }, []);
  const [at, setAt] = React.useState(keptTab);
  const drag = React.useRef<{ from: number; moved: boolean } | null>(null);
  const along = (e: React.PointerEvent) => (turned ? e.clientX : e.clientY);
  const part = turned ? at.turned : at.upright;
  return (
    <button
      type="button"
      className={turned ? "tn-tab tn-tab-turned" : "tn-tab"}
      data-trial
      style={turned ? { left: `${part * 100}%` } : { top: `${part * 100}%` }}
      onPointerDown={(e) => {
        drag.current = { from: along(e), moved: false };
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (!drag.current || (!drag.current.moved && Math.abs(along(e) - drag.current.from) < DRAGGED)) return;
        drag.current.moved = true;
        const to = Math.min(0.9, Math.max(0.1, along(e) / (turned ? innerWidth : innerHeight)));
        setAt((was) => (turned ? { ...was, turned: to } : { ...was, upright: to }));
      }}
      onPointerUp={() => {
        if (!drag.current?.moved) return;
        try {
          localStorage.setItem(TAB_AT, JSON.stringify(at));
        } catch {
          /* no storage: it lies there until the page is loaded again */
        }
      }}
      onClick={() => {
        // (The tap that ends a drag opens nothing.)
        if (!drag.current?.moved) onOpen();
        drag.current = null;
      }}
      aria-label="The menu of the test version"
    >
      Test
    </button>
  );
}

/**
 * @param notes what is new in this test version
 * @param menu on a phone: the popup is the menu of the test version too, with a tab at the edge of the screen that
 *   opens it, and the moments to open the game at
 * @param at what the page was opened with: the moment it is at
 */
export function TestNotes({ notes, menu = false, at = new URLSearchParams() }: { notes: Notes; menu?: boolean; at?: URLSearchParams }) {
  // What the device had seen when the page opened: what is new stays new while the page is open.
  const [before] = React.useState(seen);
  const news = fresh(notes.changes, before);
  const known = notes.changes.filter((c) => !news.includes(c));
  // (`new` in the address shows it again on a phone, which has no bar with a button for it.)
  const [open, setOpen] = React.useState(() => news.length > 0 || new URLSearchParams(location.search).has("new"));
  /** The page of the menu that is open: what is new, or the moments. */
  const [page, setPage] = React.useState<"new" | "moments">("new");
  const [now, setNow] = React.useState(Date.now);
  const show = React.useCallback((which: "new" | "moments") => {
    setNow(Date.now());
    setPage(which);
    setOpen(true);
  }, []);
  React.useEffect(() => onAsked(() => show("new")), [show]);
  const close = React.useCallback(() => {
    setOpen(false);
    markSeen(notes.changes);
  }, [notes]);
  React.useEffect(() => {
    if (!open) return;
    // Before the game under it hears the key: Escape closes this, and nothing of the game.
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      close();
    };
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  }, [open, close]);

  const moments = menu && page === "moments";
  const title = moments ? "Open the game at" : news.length ? "New in this test version" : "In this test version";
  return (
    <>
      <Newer />
      {menu && !open && <Tab onOpen={() => show("moments")} />}
      {open && (
        <div className="tn-dim" data-trial onClick={close}>
          <div className="tn" role="dialog" aria-label={title} onClick={(e) => e.stopPropagation()}>
            <header>
              <h2>{title}</h2>
              <button type="button" className="tn-close" onClick={close} aria-label="Close" title="Close">
                <Sign of="close" />
              </button>
            </header>
            {menu && (
              <div className="tn-tabs" role="tablist">
                <button type="button" role="tab" aria-selected={!moments} onClick={() => setPage("new")}>
                  What is new
                </button>
                <button type="button" role="tab" aria-selected={moments} onClick={() => setPage("moments")}>
                  Moments
                </button>
              </div>
            )}
            {moments && <Moments at={at} onPick={() => markSeen(notes.changes)} />}
            <div className="tn-body" hidden={moments}>
              {!notes.changes.length && <p>Nothing that the game does not have: this is the game as it is, in its trial version.</p>}
              {news.map((change) => (
                <ChangeNote key={change.id} change={change} now={now} />
              ))}
              {known.length > 0 && <p className="tn-known">{news.length ? "Seen before, and not in the game yet" : "Not in the game yet"}</p>}
              {known.map((change) => (
                <ChangeNote key={change.id} change={change} now={now} />
              ))}
              <p className="tn-version">Built from {notes.commit}</p>
            </div>
            <TellMe />
          </div>
        </div>
      )}
    </>
  );
}
