import * as React from "react";
import "../fonts.css";
import "../style/tokens.css";
import "./home.css";
import { GlyphShape } from "../game/Glyph";
import { CardType, Side } from "../game/engine/data";
import { SIDES, getScenario, inWorld } from "../game/world";
import { About } from "../game/About";
import { AddToHome } from "../game/AddToHome";
import { InBrief } from "../game/InBrief";
import { isStandalone } from "../game/device";
import { useThemeChoice } from "../game/theme";
import { onlineAvailable } from "../game/online";
import { Sign } from "../game/Sign";
import { type ActiveLines, askActive } from "./active";

/** The camp: the game's own start, where every battle begins and every battle leads back to. */
const CAMP = `${import.meta.env.BASE_URL}play/`;
/** Opens the game straight in the tutorial (or an unfinished one where it was left). */
const TUTORIAL = `${CAMP}?tutorial`;

/** Read from the game's own storage (the same site); never throws, a private window may have none. */
function stored(key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null");
  } catch {
    return null;
  }
}

/** What waits in the camp: the battle saved on this device (or the tutorial), and the online battles that wait for a move. */
function inCamp(): { tutorial: boolean; battle: boolean; waiting: number } {
  const saved = stored("mordaunted:v1") as { game?: { phase?: string }; tutorial?: unknown } | null;
  const going = !!saved?.game && saved.game.phase !== "over";
  const online = stored("mordaunted:online");
  const waiting = Array.isArray(online) ? online.filter((g: { myMove?: boolean; gone?: boolean }) => g?.myMove && !g.gone).length : 0;
  return { tutorial: going && !!saved?.tutorial, battle: going && !saved?.tutorial, waiting };
}

/** The button that shows how to put the game on the Home Screen, and the dialog it opens. */
function InstallGuide() {
  const ref = React.useRef<HTMLDialogElement>(null);
  const [open, setOpen] = React.useState(false);
  React.useEffect(() => {
    if (open) ref.current?.showModal();
  }, [open]);
  return (
    <>
      <button className="hm-btn hm-btn-alt" onClick={() => setOpen(true)}>
        Add to Home Screen
      </button>
      {open && (
        // A click on the dialog itself, not on what is in it, is a click beside it.
        <dialog ref={ref} className="hm-dialog md-modal md-modal-wide" aria-labelledby="hm-install" onClose={() => setOpen(false)} onClick={(e) => e.target === e.currentTarget && ref.current?.close()}>
          <header>
            <h2 id="hm-install">Add to Home Screen</h2>
            <button className="hm-close" onClick={() => ref.current?.close()} aria-label="Close" title="Close">
              <Sign of="close" />
            </button>
          </header>
          <div className="md-modal-body">
            <AddToHome />
          </div>
        </dialog>
      )}
    </>
  );
}

/** A way into the game, as a card of the hand on the table. */
function Way({ href, color, emblem: [type, side], name, note, badge }: { href: string; color: string; emblem: [CardType, Side]; name: string; note: string; badge?: number }) {
  return (
    <a className="hn-card" href={href} style={{ background: color }}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <GlyphShape type={type} side={side} noTag />
      </svg>
      {!!badge && <span className="hn-badge">{badge}</span>}
      <span className="hn-label">
        <b>{name}</b>
        <span>{note}</span>
      </span>
    </a>
  );
}

/** The battle saved on this device, in a few words. */
function goingOn(): string | null {
  const saved = stored("mordaunted:v1") as { game?: { phase?: string; round?: number; scenarioId?: string }; tutorial?: unknown } | null;
  if (!saved?.game || saved.game.phase === "over") return null;
  if (saved.tutorial) return "The tutorial";
  try {
    return `${getScenario(saved.game.scenarioId!).name.split(" – ")[0]}, round ${saved.game.round}`;
  } catch {
    return "Your battle";
  }
}

/** The way to an opponent, with how many play. The room for that is kept, so that nothing moves when the server answers. */
function FindPlayers() {
  const [active, setActive] = React.useState<ActiveLines | null>(null);
  React.useEffect(() => void askActive().then(setActive), []);
  return (
    <>
      <a className="hn-continue" href={`${CAMP}?find`}>
        <b>Find players</b> <span>{active?.now}</span>
      </a>
      <p className="hn-active">{active?.week}</p>
    </>
  );
}

/** The homepage: the table with a battle on it, and the ways to play as the hand in front of you. */
export function Home() {
  useThemeChoice();
  const camp = inCamp();
  const battle = goingOn();
  return (
    <div className="hn">
      <header className="hn-table">
        <div className="hn-title">
          <h1>Mordaunted</h1>
          <p>{inWorld({ middleEarth: "Elves and Men against the armies of the Shadow", roman: "The Batavi against the legions of Rome", ww2: "Two platoons in the hedgerows of 1944" })}</p>
        </div>
        <img className="hn-board" src={`${import.meta.env.BASE_URL}battlefield.webp`} width={1325} height={1101} alt="The Battle for Bree in progress: the Shadow in red holds the walled town, the Alliance in blue waits in the woods below" />
        <nav className="hn-play" aria-label="Play">
          <div className="hn-hand">
            <Way href={`${CAMP}?tab=skirmish`} color={SIDES[0].color} emblem={["riflesA", 0]} name="Skirmish" note="Against the computer" />
            <Way href={`${CAMP}?tab=online`} color={SIDES[1].color} emblem={["riflesA", 1]} name="Online" note="A friend, or anyone" badge={camp.waiting} />
            <Way href={TUTORIAL} color="var(--grey-dark)" emblem={["pathA", 0]} name="Tutorial" note="Learn it in one battle" />
          </div>
          {battle && (
            <a className="hn-continue" href={`${CAMP}?continue`}>
              <b>Continue</b> <span>{battle}</span>
            </a>
          )}
          {onlineAvailable && <FindPlayers />}
        </nav>
      </header>
      <div className="hm">
        <section className="hn-how" aria-label="How it plays">
          <InBrief />
        </section>
        <section className="hm-about" aria-labelledby="hm-about">
          <h2 id="hm-about">About</h2>
          <About />
        </section>
        {!isStandalone() && (
          <div className="hn-install">
            <InstallGuide />
          </div>
        )}
      </div>
    </div>
  );
}
