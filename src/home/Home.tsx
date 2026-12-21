import "./home.css";
import { MordauntedLogo } from "../game/Glyph";
import { About } from "../game/About";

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

/** The two ways in: the camp, and the tutorial beside it. */
function Acts() {
  const camp = inCamp();
  const note = camp.waiting > 0 ? ` · ${camp.waiting} waiting` : camp.battle ? " · battle in progress" : "";
  return (
    <div className="hm-acts">
      <a className="hm-btn" href={CAMP}>
        Enter the camp{note}
      </a>
      <a className="hm-btn hm-btn-alt" href={TUTORIAL}>
        {camp.tutorial ? "Continue the tutorial" : tutorialDone() ? "Play the tutorial again" : "Play the tutorial"}
      </a>
    </div>
  );
}

/** The homepage: only the introduction. Everything about playing is in the camp. */
export function Home() {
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
            Plays in the browser, against the computer, a friend on the same screen or a friend online with an invite link. New here? The
            tutorial is a short guided battle that teaches you the game. Your battles are saved in your own browser.
          </p>
        </div>
        <div className="hm-hero-crest" aria-hidden="true">
          <MordauntedLogo size={230} />
        </div>
      </header>

      <section className="hm-about" aria-labelledby="hm-about">
        <h2 id="hm-about">About</h2>
        <About />
      </section>
    </div>
  );
}
