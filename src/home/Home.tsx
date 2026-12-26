import { Sign } from "../voorstel/Sign";
import * as React from "react";
import "./home.css";
import { MordauntedLogo } from "../game/Glyph";
import { SIDES, getScenario } from "../game/engine/data";
import { About } from "../game/About";
import { AddToHome } from "../game/AddToHome";
import { useFresh } from "../voorstel/look";
import { CardArt } from "../voorstel/CardArt";
import { isStandalone } from "../game/device";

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

const tutorialDone = () => stored("mordaunted:tutorial-done") === 1;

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
        <dialog ref={ref} className="hm-dialog" aria-labelledby="hm-install" onClose={() => setOpen(false)} onClick={(e) => e.target === e.currentTarget && ref.current?.close()}>
          <div className="hm-dialog-in">
            <header>
              <h2 id="hm-install">Add to Home Screen</h2>
              <button className="hm-close" onClick={() => ref.current?.close()} aria-label="Close" title="Close">
                <Sign of="close" />
              </button>
            </header>
            <AddToHome />
          </div>
        </dialog>
      )}
    </>
  );
}

/** The ways in: the camp, the tutorial beside it, and how to keep the game on the Home Screen. */
function Acts() {
  const camp = inCamp();
  const fresh = useFresh();
  const note = camp.waiting > 0 ? ` · ${camp.waiting} waiting` : camp.battle && !fresh ? " · battle in progress" : "";
  return (
    <div className="hm-acts">
      <a className="hm-btn" href={CAMP}>
        Enter the camp{note}
      </a>
      <a className="hm-btn hm-btn-alt" href={TUTORIAL}>
        {camp.tutorial ? "Continue the tutorial" : tutorialDone() ? "Play the tutorial again" : "Play the tutorial"}
      </a>
      {!isStandalone() && <InstallGuide />}
    </div>
  );
}

/** A way into the game, as a card of the hand on the table. */
function Way({ href, side, name, note, badge, children }: { href: string; side: string; name: string; note: string; badge?: number; children: React.ReactNode }) {
  return (
    <a className="hn-card" href={href} style={{ background: side }}>
      {children}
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

/** The start: the table with a battle on it, and the ways to play as the hand in front of you. */
function Table() {
  const camp = inCamp();
  const battle = goingOn();
  return (
    <div className="hn">
      <header className="hn-table">
        <div className="hn-title">
          <h1>Mordaunted</h1>
          <p>Elves and Men against the armies of the Shadow</p>
        </div>
        <img className="hn-board" src={`${import.meta.env.BASE_URL}battlefield.webp`} width={1480} height={1167} alt="The Battle for Bree in progress: the Shadow in red holds the walled town, the Alliance in blue waits in the woods below" />
        <nav className="hn-play" aria-label="Play">
          <div className="hn-hand">
            <Way href={`${CAMP}?tab=skirmish`} side={SIDES[0].color} name="Skirmish" note="Against the computer">
              <CardArt type="riflesA" side={0} noTag />
            </Way>
            <Way href={`${CAMP}?tab=online`} side={SIDES[1].color} name="Online" note="A friend, or anyone" badge={camp.waiting}>
              <CardArt type="riflesA" side={1} noTag />
            </Way>
            <Way href={TUTORIAL} side="#4b4843" name="Tutorial" note="Learn it in one battle">
              <CardArt type="pathA" side={0} noTag color="#4f4b45" />
            </Way>
          </div>
          {battle && (
            <a className="hn-continue" href={`${CAMP}?continue`}>
              <b>Continue</b> <span>{battle}</span>
            </a>
          )}
        </nav>
      </header>
      <div className="hm">
        <section className="hn-how" aria-label="How it plays">
          <div>
            <h2>Bid</h2>
            <p>Draw four cards and secretly bid one. The higher number moves first, but you cannot give orders with that card.</p>
          </div>
          <div>
            <h2>Give orders</h2>
            <p>Each other card moves, scouts or attacks with the unit that is printed on it.</p>
          </div>
          <div>
            <h2>Lose cards</h2>
            <p>A unit that is hit loses one of its cards for good. Hold enough banners and you win.</p>
          </div>
        </section>
        <section className="hm-about" aria-labelledby="hm-about">
          <h2 id="hm-about">About</h2>
          <About />
        </section>
        {!isStandalone() && (
          <p className="hn-install">
            <InstallGuide />
          </p>
        )}
      </div>
    </div>
  );
}

/** The homepage: only the introduction. Everything about playing is in the camp. */
export function Home() {
  if (useFresh()) return <Table />;
  return (
    <div className="hm">
      <header className="hm-hero">
        <div className="hm-hero-text">
          <h1>Mordaunted</h1>
          <p className="hm-tagline">Elves and Men against the armies of the Shadow</p>
          <p className="hm-intro">
            Two hosts meet in a narrow vale. Whoever holds the old crossroads when the horns fall silent wins the day. You
            command with a hand of cards, and every card lost in battle is a soldier you will not see again.
          </p>
          <Acts />
          <p className="hm-small">
            Plays in the browser, against the computer, a friend on the same screen, a friend online with an invite link, or anyone who is in the waiting room. New here? The
            tutorial is a short guided battle that teaches you the game. Your battles are saved in your own browser.
          </p>
        </div>
        <div className="hm-hero-crest" aria-hidden="true">
          <MordauntedLogo size={230} />
        </div>
      </header>

      <figure className="hm-field">
        <img src={`${import.meta.env.BASE_URL}battlefield.webp`} width={1480} height={1167} alt="The Battle for Bree in progress: the Shadow in red holds the walled town, the Alliance in blue waits in the woods below" />
        <figcaption>The Battle for Bree, round 4. The Shadow has reached the walls first.</figcaption>
      </figure>

      <section className="hm-about" aria-labelledby="hm-about">
        <h2 id="hm-about">About</h2>
        <About />
      </section>
    </div>
  );
}
