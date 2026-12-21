import "./home.css";
import { SCENARIOS, SIDES, Side, UnitKind, lookName, missionText } from "../game/engine/data";
import type { CardType } from "../game/engine/data";
import { Glyph, MordauntedLogo } from "../game/Glyph";
import { About } from "../game/About";

const PLAY = `${import.meta.env.BASE_URL}play/`;
/** Opens the game straight in the tutorial (or an unfinished one where it was left). */
const TUTORIAL = `${PLAY}?tutorial`;

/** Straight into the battle saved on this device. */
const CONTINUE = `${PLAY}?continue`;

/**
 * The battle in progress on this device, read from the game's own storage (the same site): a returning player
 * gets "Continue your battle" first. Online battles live on the server: for them the start screen lists them.
 */
function battleInProgress(): { tutorial: boolean } | null {
  try {
    const saved = JSON.parse(localStorage.getItem("mordaunted:v1") ?? "null");
    if (!saved?.game || saved.game.phase === "over") return null;
    return { tutorial: !!saved.tutorial };
  } catch {
    return null;
  }
}
const tutorialDone = () => {
  try {
    return localStorage.getItem("mordaunted:tutorial-done") === "1";
  } catch {
    return false;
  }
};

/** The two calls to arms: carry on with the battle in progress, or take the field; the tutorial beside them. */
function Acts() {
  const going = battleInProgress();
  const done = tutorialDone();
  return (
    <div className="hm-acts">
      {going && (
        <a className="hm-btn" href={going.tutorial ? TUTORIAL : CONTINUE}>
          {going.tutorial ? "Continue the tutorial" : "Continue your battle"}
        </a>
      )}
      <a className={going ? "hm-btn hm-btn-alt" : "hm-btn"} href={PLAY}>
        Take the field
      </a>
      {!going?.tutorial && (done ? (
        <a className="hm-link" href={TUTORIAL}>
          Play the tutorial again
        </a>
      ) : (
        <a className="hm-btn hm-btn-alt" href={TUTORIAL}>
          Play the tutorial
        </a>
      ))}
    </div>
  );
}

/** The muster roll: one row per role, both hosts side by side. */
const ROLL: Array<{ type: CardType; look: UnitKind | "major" | "captain" | "adjutant"; role: string }> = [
  { type: "riflesA", look: "rifles", role: "Foot" },
  { type: "pathA", look: "pathfinder", role: "Scouts" },
  { type: "heavyA", look: "heavy", role: "Bows" },
  { type: "marksman", look: "marksman", role: "Hero" },
  { type: "mortar", look: "mortar", role: "Siege" },
  { type: "major", look: "major", role: "Ruler" },
  { type: "captain", look: "captain", role: "Captain" },
  { type: "adjutantA", look: "adjutant", role: "Orders" },
];

const Name = ({ side, type, look }: { side: Side; type: CardType; look: Parameters<typeof lookName>[0] }) => (
  <td>
    <span className="hm-cell">
      <span className="hm-chip" style={{ background: SIDES[side].color }}>
        <Glyph type={type} side={side} size={22} />
      </span>
      {lookName(look, side)}
    </span>
  </td>
);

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
            Plays in the browser. Against the computer, a friend on the same screen or a friend online with an invite link. New here? The
            tutorial is a short guided battle that teaches you the game.
          </p>
        </div>
        <div className="hm-hero-crest" aria-hidden="true">
          <MordauntedLogo size={230} />
        </div>
      </header>

      <section className="hm-rules">
        <h2>The rules, briefly</h2>
        <p>
          <span className="hm-num">i.</span> Each round both commanders draw four cards and lay one face down. The higher
          initiative moves first.
        </p>
        <p>
          <span className="hm-num">ii.</span> Then the orders, one card at a time: march, loose arrows, send scouts to open
          new paths, call up the reserves.
        </p>
        <p>
          <span className="hm-num">iii.</span> Your banners on the objectives are your score. Raise enough of them and
          the vale is yours at once.
        </p>
        <p className="hm-learn">
          <a href={TUTORIAL}>Learn it by playing: start the tutorial →</a>
        </p>
      </section>

      <section className="hm-roll">
        <h2>Muster roll</h2>
        <p className="hm-note">Both hosts fight by the same rules. Only the names and the banners change.</p>
        <table>
          <thead>
            <tr>
              <th />
              <th style={{ color: SIDES[0].color }}>{SIDES[0].full}</th>
              <th style={{ color: SIDES[1].color }}>{SIDES[1].full}</th>
            </tr>
          </thead>
          <tbody>
            {ROLL.map((r) => (
              <tr key={r.type}>
                <th scope="row">{r.role}</th>
                <Name side={0} type={r.type} look={r.look} />
                <Name side={1} type={r.type} look={r.look} />
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="hm-fields">
        <h2>Fields of battle</h2>
        {SCENARIOS.map((s) => (
          <p key={s.id}>
            <b>{s.name}.</b> {s.blurb} {missionText(s)}
          </p>
        ))}
      </section>

      <footer className="hm-footer">
        <Acts />
        <p>Your battles are saved in your own browser.</p>
        <section className="hm-about" aria-labelledby="hm-about">
          <h2 id="hm-about">About</h2>
          <About />
        </section>
      </footer>
    </div>
  );
}
