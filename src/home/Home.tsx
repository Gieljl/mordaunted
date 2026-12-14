import * as React from "react";
import "./home.css";
import { SCENARIOS, SIDES, Side, UnitKind, lookName, totalVp } from "../game/engine/data";
import { Glyph, MordauntedLogo } from "../game/Glyph";
import type { CardType } from "../game/engine/data";

const PLAY = `${import.meta.env.BASE_URL}play/`;

/** One card per role, shown for both factions. */
const ROLES: Array<{ type: CardType; look: UnitKind | "major"; does: string }> = [
  { type: "riflesA", look: "rifles", does: "Hold the line and raise your banner on objectives." },
  { type: "pathA", look: "pathfinder", does: "Scout ahead, open paths and spread Dread." },
  { type: "heavyA", look: "heavy", does: "Volleys that pin the enemy in place." },
  { type: "marksman", look: "marksman", does: "A lone hero who goes where no path leads." },
  { type: "major", look: "major", does: "Calls in reinforcements and rallies the host." },
];

function Faction({ side }: { side: Side }) {
  return (
    <section className="hm-faction" style={{ "--side": SIDES[side].color, "--light": SIDES[side].light } as React.CSSProperties}>
      <h3>{SIDES[side].full}</h3>
      <ul>
        {ROLES.map((r) => (
          <li key={r.type}>
            <span className="hm-chip">
              <Glyph type={r.type} side={side} size={26} />
            </span>
            <span>
              <b>{lookName(r.look, side)}</b>
              <small>{r.does}</small>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function Home() {
  return (
    <div className="hm">
      <header className="hm-hero">
        <MordauntedLogo size={120} />
        <h1>Mordaunted</h1>
        <p className="hm-tagline">Elves and Men against the armies of the Shadow</p>
        <p>
          A deck-building battle for two on a hex map. Bid for initiative, give your orders and hold the objectives. Your deck is
          both your orders and the strength of your host.
        </p>
        <div className="hm-actions">
          <a className="hm-btn hm-primary" href={PLAY}>
            Play now
          </a>
          <a className="hm-btn" href="#how">
            How it works
          </a>
        </div>
        <p className="hm-small">Free in your browser, on phone or desktop. Against the computer or pass and play. A tutorial teaches the rules step by step.</p>
      </header>

      <section id="how" className="hm-section">
        <h2>How a round works</h2>
        <ol className="hm-steps">
          <li>
            <b>Bid</b>
            <span>Both players draw 4 cards and secretly bid one. The higher initiative gives orders first.</span>
          </li>
          <li>
            <b>Orders</b>
            <span>Play your cards one by one: march, attack, scout new paths, call in reinforcements.</span>
          </li>
          <li>
            <b>Hold</b>
            <span>Control enough ★ objectives at the end of a round and the battle is yours.</span>
          </li>
        </ol>
      </section>

      <section className="hm-section">
        <h2>Two hosts, one set of rules</h2>
        <p className="hm-lead">Both sides play by exactly the same rules. Only their names and banners differ.</p>
        <div className="hm-factions">
          <Faction side={0} />
          <Faction side={1} />
        </div>
      </section>

      <section className="hm-section">
        <h2>Battlefields</h2>
        <div className="hm-maps">
          {SCENARIOS.map((s) => (
            <div key={s.id} className="hm-map">
              <b>{s.name}</b>
              <span>{s.blurb}</span>
              <small>
                Control {s.target} of {totalVp(s)} victory points to win.
              </small>
            </div>
          ))}
        </div>
      </section>

      <section className="hm-section hm-cta">
        <h2>Ready for battle?</h2>
        <a className="hm-btn hm-primary" href={PLAY}>
          Play Mordaunted
        </a>
      </section>

      <footer className="hm-footer">Mordaunted · made with care · no accounts, no ads, your games stay in your browser.</footer>
    </div>
  );
}
