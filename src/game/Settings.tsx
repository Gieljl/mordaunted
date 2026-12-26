// Settings (player view, music, sound effects) and the guide to every button
// on the battle screen. Both are reachable from the start screen and from a
// battle; the guide also appears in the rulebook.

import { Sign } from "../voorstel/Sign";
import * as React from "react";
import { ThemeChoice, setThemeChoice, useThemeChoice } from "./theme";
import { PileStyle, setPileStyle, usePileStyle } from "./pileStyle";
import { CampStyle, setCampStyle, useCampStyle } from "./campStyle";
import { setMapLook, useMapLook } from "./mapLook";
import { Compass, TokenArt } from "./MapView";
import { SIDES } from "./engine/data";
import { HISTORY_SHOWN } from "./news";
import { AnalyseIcon, CampMark, ChatIcon, FactionMark, LogIcon } from "./Glyph";
import { isStandalone } from "./device";
import { Old, useFresh } from "../voorstel/look";
import { playSfx, setSoundSettings, unlockAudio, useSoundSettings } from "./audio";

/** Advanced: short labels, details on demand. Beginner: every action and rule spelled out. */
export type View = "advanced" | "beginner";

/** An open book: the rulebook. */
export const BookIcon = ({ size = 20 }: { size?: number }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 6.5C9.5 4.8 6.5 4.5 3 5v13c3.5-.5 6.5-.2 9 1.5 2.5-1.7 5.5-2 9-1.5V5c-3.5-.5-6.5-.2-9 1.5zm0 0v13" />
  </svg>
);

/** A cog wheel: the settings. Eight even teeth around a hub. */
export const GearIcon = ({ size = 20 }: { size?: number }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
    <path d="M10 4.77 10.46 1.82A10.3 10.3 0 0 1 13.54 1.82L14 4.77A7.5 7.5 0 0 1 15.7 5.47L18.11 3.71A10.3 10.3 0 0 1 20.29 5.89L18.53 8.3A7.5 7.5 0 0 1 19.23 10L22.18 10.46A10.3 10.3 0 0 1 22.18 13.54L19.23 14A7.5 7.5 0 0 1 18.53 15.7L20.29 18.11A10.3 10.3 0 0 1 18.11 20.29L15.7 18.53A7.5 7.5 0 0 1 14 19.23L13.54 22.18A10.3 10.3 0 0 1 10.46 22.18L10 19.23A7.5 7.5 0 0 1 8.3 18.53L5.89 20.29A10.3 10.3 0 0 1 3.71 18.11L5.47 15.7A7.5 7.5 0 0 1 4.77 14L1.82 13.54A10.3 10.3 0 0 1 1.82 10.46L4.77 10A7.5 7.5 0 0 1 5.47 8.3L3.71 5.89A10.3 10.3 0 0 1 5.89 3.71L8.3 5.47A7.5 7.5 0 0 1 10 4.77Z" />
    <circle cx="12" cy="12" r="3.2" />
  </svg>
);

/** A speaker, crossed out when muted. */
const SpeakerIcon = ({ off }: { off?: boolean }) => (
  <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" />
    {off ? <path d="M16 9.5l5 5m0-5l-5 5" /> : <path d="M15.5 9a4.5 4.5 0 010 6M18 6.5a8 8 0 010 11" />}
  </svg>
);

export function OnOff({ label, on, set }: { label: string; on: boolean; set: (on: boolean) => void }) {
  return (
    <div className="md-seg md-seg-sm" role="group" aria-label={label}>
      <button aria-pressed={on} className={on ? "md-seg-on" : undefined} onClick={() => set(true)}>
        On
      </button>
      <button aria-pressed={!on} className={!on ? "md-seg-on" : undefined} onClick={() => set(false)}>
        Off
      </button>
    </div>
  );
}

function Volume({ label, value, disabled, set }: { label: string; value: number; disabled: boolean; set: (v: number) => void }) {
  return (
    <label className="md-volume">
      <SpeakerIcon off={disabled || value === 0} />
      <span className="md-sr">{label}</span>
      <input type="range" min={0} max={100} step={5} value={Math.round(value * 100)} disabled={disabled} onChange={(e) => set(Number(e.target.value) / 100)} />
    </label>
  );
}

/** The settings: player view, music and sound effects. */
export function SettingsPanel({
  view,
  setView,
  onGuide,
  onNews,
  onAbout,
  onInstall,
  held,
  rules,
  online,
}: {
  view: View;
  setView: (v: View) => void;
  onGuide?: () => void;
  /** Shows the latest release notes. */
  onNews?: () => void;
  /** Where the game comes from, and whose it is not. */
  onAbout?: () => void;
  /** How to put the game on the Home Screen. */
  onInstall?: () => void;
  held?: boolean;
  /** The control rule of the battle in progress: shown, and changed where the battle allows. */
  rules?: React.ReactNode;
  /** Online play on this device: name, notifications, links and backup. */
  online?: React.ReactNode;
}) {
  const fresh = useFresh();
  const s = useSoundSettings();
  const theme = useThemeChoice();
  const campLook = useCampStyle();
  const camps: [CampStyle, string][] = [
    ["light", "Light"],
    ["solid", "Filled"],
    ["letter", "Letter"],
  ];
  const piles = usePileStyle();
  const pilePlaces: [PileStyle, string][] = [
    ["hand", "Hand"],
    ["map", "Map"],
    ["bar", "Bar"],
  ];
  const map = useMapLook();
  const themes: [ThemeChoice, string][] = [
    ["light", "Light"],
    ["dark", "Dark"],
    ["device", "Device"],
  ];
  return (
    <div className="md-settings">
      <section>
        <h3>Player view</h3>
        <div className="md-seg" role="group" aria-label="Player view">
          <button aria-pressed={view === "beginner"} className={view === "beginner" ? "md-seg-on" : undefined} onClick={() => setView("beginner")}>
            Beginner
          </button>
          <button aria-pressed={view === "advanced"} className={view === "advanced" ? "md-seg-on" : undefined} onClick={() => setView("advanced")}>
            Advanced
          </button>
        </div>
        <Old><p className="md-muted md-note">
          {view === "beginner"
            ? "Beginner: cards list their actions, every action explains itself, and the map buttons carry their names."
            : "Advanced: short labels and more room for the map. The i button on a card explains it in full."}
        </p></Old>
        {held && view === "beginner" && (
          <p className="md-muted md-note">On this small screen the tutorial uses the advanced view, to leave room for the map. Your choice returns when the tutorial ends.</p>
        )}
      </section>
      <section>
        <h3>Appearance</h3>
        <div className="md-seg" role="group" aria-label="Appearance">
          {themes.map(([t, label]) => (
            <button key={t} aria-pressed={theme === t} className={theme === t ? "md-seg-on" : undefined} onClick={() => setThemeChoice(t)}>
              {label}
            </button>
          ))}
        </div>
        <Old><p className="md-muted md-note">
          {theme === "device" ? "Light or dark, as your device is set." : theme === "dark" ? "Dark: easy on the eyes at night." : "Light: the parchment page."}
        </p></Old>
      </section>
      <section>
        <h3>Battle map</h3>
        <div className="md-seg" role="group" aria-label="Unit counters">
          {([[true, "Wooden"], [false, "Flat"]] as const).map(([raised, label]) => (
            <button key={label} aria-pressed={map.raised === raised} className={map.raised === raised ? "md-seg-on" : undefined} onClick={() => setMapLook({ raised })}>
              {label}
            </button>
          ))}
        </div>
        <Old><p className="md-muted md-note md-counter-note">
          <svg viewBox="-22 -22 90 46" width="82" height="42" aria-hidden="true">
            <TokenArt side={0} id="riflesA" cards={3} />
            <g transform="translate(46 0)">
              <TokenArt side={1} id="riflesA" cards={3} />
            </g>
          </svg>
          {map.raised ? "Wooden: every unit is a counter as thick as a poker chip." : "Flat: printed counters, as on paper."}
        </p></Old>
        <div className="md-setting-row">
          <span>Animations</span>
          <OnOff label="Animations" on={map.attacks} set={(attacks) => setMapLook({ attacks })} />
        </div>
        <Old><p className="md-muted md-note">The 3D button on the map lays the battle out on a table that you can turn and tilt.</p></Old>
      </section>
      <section>
        <h3>Camp marks</h3>
        <div className="md-seg" role="group" aria-label="Camp marks">
          {camps.map(([c, label]) => (
            <button key={c} aria-pressed={campLook === c} className={campLook === c ? "md-seg-on md-camp-choice" : "md-camp-choice"} onClick={() => setCampStyle(c)}>
              <svg viewBox="-8 -8 16 16" width="20" height="20" aria-hidden="true">
                <CampMark side={0} camp="A" style={c} />
              </svg>
              {label}
            </button>
          ))}
        </div>
        <Old><p className="md-muted md-note">
          {campLook === "solid"
            ? "Filled: the camp in its side's colour, easy to spot."
            : campLook === "letter"
              ? "Letter: the company's letter in its colour, without the tent."
              : "Light: a small parchment square with the tent and the company's letter."}{" "}
          Where reinforced units return to the board.
        </p></Old>
      </section>
      <section>
        <h3>Draw and discard pile</h3>
        <div className="md-seg" role="group" aria-label="Draw and discard pile">
          {pilePlaces.map(([p, label]) => (
            <button key={p} aria-pressed={piles === p} className={piles === p ? "md-seg-on" : undefined} onClick={() => setPileStyle(p)}>
              {label}
            </button>
          ))}
        </div>
        <Old><p className="md-muted md-note">
          {piles === "map"
            ? "Map: in its lower left corner, so the hand keeps the full width."
            : piles === "bar"
              ? "Bar: above the hand, with signs of what you discarded. The map gets a little lower."
              : "Hand: one above the other, left of your cards."}{" "}
          Tap the discard pile to look through it.
        </p></Old>
      </section>
      <section>
        <h3>Sound</h3>
        <div className="md-setting-row">
          <span>Battle music</span>
          <OnOff
            label="Battle music"
            on={s.music}
            set={(music) => {
              unlockAudio();
              setSoundSettings({ music });
            }}
          />
        </div>
        <Volume label="Music volume" value={s.musicVolume} disabled={!s.music} set={(musicVolume) => setSoundSettings({ musicVolume })} />
        <div className="md-setting-row">
          <span>Sound effects</span>
          <OnOff
            label="Sound effects"
            on={s.sfx}
            set={(sfx) => {
              unlockAudio();
              setSoundSettings({ sfx });
              if (sfx) playSfx("deal");
            }}
          />
        </div>
        <Volume
          label="Effects volume"
          value={s.sfxVolume}
          disabled={!s.sfx}
          set={(sfxVolume) => {
            setSoundSettings({ sfxVolume });
            playSfx("tap");
          }}
        />
        <Old><p className="md-muted md-note">The music plays during a battle. Your phone's silent switch and volume buttons work as usual.</p></Old>
      </section>
      {rules}
      {onInstall && (
        <section>
          <h3>Home Screen app</h3>
          {isStandalone() ? (
            <p className="md-muted">You are playing in the app: full screen, without the browser's bars.</p>
          ) : (
            <>
              <p className="md-muted">Put Mordaunted on your phone's Home Screen: it opens full screen and can notify you when it is your move.</p>
              <button className="md-btn" onClick={onInstall}>
                Add to Home Screen
              </button>
            </>
          )}
        </section>
      )}
      {online}
      {fresh ? (
        <div className="vs-more">
          {onGuide && <button className="md-btn" onClick={onGuide}>Button guide</button>}
        </div>
      ) : (
        <>
      {onGuide && (
        <section>
          <h3>Buttons</h3>
          <p className="md-muted">What every button on the battle screen does.</p>
          <button className="md-btn" onClick={onGuide}>
            Show the button guide
          </button>
        </section>
      )}
      {onNews && (
        <section>
          <h3>What's new</h3>
          <p className="md-muted">The last {HISTORY_SHOWN} updates: new battlefields, rules and features.</p>
          <button className="md-btn" onClick={onNews}>
            Show what's new
          </button>
        </section>
      )}
      {onAbout && (
        <section>
          <h3>About</h3>
          <p className="md-muted">Where Mordaunted comes from: a fan game, inspired by Undaunted and The Lord of the Rings.</p>
          <button className="md-btn" onClick={onAbout}>
            About Mordaunted
          </button>
        </section>
      )}
        </>
      )}
    </div>
  );
}

/** One row of the button guide: the button as it looks, and what it does. */
function Row({ icon, name, children }: { icon: React.ReactNode; name: string; children: React.ReactNode }) {
  return (
    <li>
      <span className="md-guide-icon" aria-hidden="true">
        {icon}
      </span>
      <span>
        <b>{name}</b> {children}
      </span>
    </li>
  );
}

/** Every button and readout on the battle screen, top to bottom. */
export function ButtonGuide() {
  const fresh = useFresh();
  return (
    <ul className="md-guide">
      <Row icon={<span className="md-guide-plate"><Sign of="menu" size={17} /></span>} name="Menu.">
        Rulebook, Settings, feedback; apart at the bottom, ending this battle (online: resigning) and the way out: back to camp, where your battles are and a new one begins.
      </Row>
      <Row
        icon={
          <span className="md-guide-score">
            <FactionMark side={0} size={14} /> 6<small>/10</small>
          </span>
        }
        name="Victory points and goal."
      >
        The value of the objectives each side controls, in its colour: {SIDES[0].name} left, {SIDES[1].name} right. Beside it the goal: reach it and you win at once. A side that wins by holding out shows an hourglass with the rounds it has left. Tap a score for a short explanation.
      </Row>
      <Row
        icon={
          <span className="md-guide-init" style={{ background: SIDES[0].color }}>
            <FactionMark side={0} size={16} />
          </span>
        }
        name="Initiative."
      >
        In the colour of the side that holds it: that side goes first when the bids are equal. Tap it for a short explanation.
      </Row>
      <Row icon={<span className="md-guide-plate"><BookIcon size={17} /></span>} name="Rulebook.">
        All the rules. During a battle it opens with this battlefield: its goal, banners, rounds and control rule.
      </Row>
      <Row icon={<span className="md-guide-plate">1 Bid</span>} name="The message bar.">
        The round, which part of it it is, and what to do now. On a battlefield with a last round: Round 3 of 15, in red for the last three. Above the map, every move and every dice roll is shown as it happens.
      </Row>
      <Row icon={<span className="md-guide-plate md-guide-red"><FactionMark side={0} size={17} /></span>} name="Forces.">
        Every unit's cards: in play, in your reserve and lost. Units that are off the board are marked. On a wide screen Forces, the log and the chat have a column of their own beside the map.
      </Row>
      {!fresh && <Row icon={<span className="md-guide-plate"><AnalyseIcon size={17} /></span>} name="Analyse.">
        Step back through every action of the battle; the live battle waits until you return.
      </Row>}
      <Row icon={<span className="md-guide-plate"><LogIcon size={17} /></span>} name="Log.">
        {fresh ? "Everything that happened, round by round. Tap an order to see it again on the map; the live battle waits until you return." : "Everything that happened, newest first."}
      </Row>
      <Row icon={<span className="md-guide-plate"><ChatIcon size={17} /></span>} name="Chat.">
        Online only: talk to your opponent. A dot means a new message.
      </Row>
      <Row icon={<span className="md-guide-plate md-guide-pile">7</span>} name="Draw and discard pile.">
        How many cards each holds. Tap the discard pile to see its cards, and those you played this round. Settings has other places for the piles.
      </Row>
      <Row icon={<span className="md-guide-plate"><Sign of="swords" size={18} /></span>} name="Battles.">
        Online only: back to camp, to your other battles; the number says how many wait for your move.
      </Row>
      <Row icon={<span className="md-guide-plate"><Sign of="plus" size={14} /> <Sign of="minus" size={14} /></span>} name="Zoom.">
        With a mouse: zoom in and out; <Sign of="whole" size={14} /> shows the whole map again (on a touch screen only <Sign of="whole" size={14} />: pinch and drag the map). The mouse wheel zooms too.
      </Row>
      <Row icon={<span className="md-guide-plate">3D</span>} name="3D table.">
        Lays the battle out on a table, and 2D brings the flat map back. With a mouse: drag to slide the board, drag with the right button to turn and tilt it. On a touch screen one finger turns and tilts, two fingers slide and zoom. Not during the tutorial.
      </Row>
      <Row icon={<span className="md-guide-plate"><Compass turned={false} /></span>} name="Compass.">
        Turns the map round; the red needle points north. Each battle begins with your own side at the bottom, except where the sides face each other from west and east. Not during the tutorial.
      </Row>
      <Row icon={<span className="md-guide-plate md-guide-hex" />} name="A hex.">
        Tap a hex to see its terrain, its objective and the units on it. Tap a unit there for its card.
      </Row>
      <Row icon={<span className="md-guide-card">7</span>} name="Your hand.">
        Tap a card to see what it can do, then pick an action. The number in the corner is its initiative. The i button on a chosen card explains it in full.
      </Row>
      <Row icon={<span className="md-guide-plate">Esc</span>} name="Keyboard.">
        Esc closes what lies on top, or goes back a step. 1 to 9 pick a card of your hand, Enter carries out the order or the bid, F opens Forces, L the log, ? the rulebook.
      </Row>
    </ul>
  );
}
