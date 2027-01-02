// Over a test version (the trial version at /test/ on the site): a popup with the changes this device has not seen
// yet, as the page opens, and a notice once the site has a newer test version than the one on screen. On a computer
// they lie over the page with the phones, not in each phone.
import * as React from "react";
import { Sign } from "../src/game/Sign";
import { newerVersion } from "../src/game/versionCheck";
import "../src/fonts.css";
import "../src/style/tokens.css";
import "./notes.css";
import { type Change, type Notes, ago, fresh, markSeen, onAsked, parts, seen } from "./notes";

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

export function TestNotes({ notes }: { notes: Notes }) {
  // What the device had seen when the page opened: what is new stays new while the page is open.
  const [before] = React.useState(seen);
  const news = fresh(notes.changes, before);
  const known = notes.changes.filter((c) => !news.includes(c));
  // (`new` in the address shows it again on a phone, which has no bar with a button for it.)
  const [open, setOpen] = React.useState(() => news.length > 0 || new URLSearchParams(location.search).has("new"));
  const [now, setNow] = React.useState(Date.now);
  React.useEffect(
    () =>
      onAsked(() => {
        setNow(Date.now());
        setOpen(true);
      }),
    [],
  );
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

  const title = news.length ? "New in this test version" : "In this test version";
  return (
    <>
      <Newer />
      {open && (
        <div className="tn-dim" data-trial onClick={close}>
          <div className="tn" role="dialog" aria-label={title} onClick={(e) => e.stopPropagation()}>
            <header>
              <h2>{title}</h2>
              <button type="button" className="tn-close" onClick={close} aria-label="Close" title="Close">
                <Sign of="close" />
              </button>
            </header>
            <div className="tn-body">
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
          </div>
        </div>
      )}
    </>
  );
}
