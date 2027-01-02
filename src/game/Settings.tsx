// Settings (look, sound, online play) and the guide to every button on the
// battle screen. Both are reachable from the start screen and from a
// battle; the guide also appears in the rulebook.

import * as React from "react";
import { ThemeChoice, setThemeChoice, useThemeChoice } from "./theme";
import { PileStyle, setPileStyle, usePileStyle } from "./pileStyle";
import { CampStyle, setCampStyle, useCampStyle } from "./campStyle";
import { setMapLook, useMapLook } from "./mapLook";
import { TileSample } from "./MapView";
import { TILE_LOOKS, type TileLook, setTileLook, useTileLook } from "./tiles/look";
import { SIDES, type World, say, setWorld, useWorld } from "./world";
import { ActStamp } from "./ActIcon";
import { CampMark, FactionMark, MapMark } from "./Glyph";
import { setSoundSettings, unlockAudio, useSoundSettings } from "./audio";
import { playSfx } from "./playSfx";
import { SmallCard } from "./CardPicture";
import { isIos } from "./device";
import { DeckPile } from "./Piles";
import { Compass, Sign } from "./Sign";
import { EdgeCards } from "./Supply";

/** One of a few: the choice beside or under a setting's name. */
export function Choice<T extends string | boolean>({ label, options, value, set, small, uneven }: { label: string; options: readonly (readonly [T, React.ReactNode])[]; value: T; set: (value: T) => void; small?: boolean; /** Not all as wide: one name is much longer than the others. */ uneven?: boolean }) {
  return (
    <div className={`md-seg${small ? " md-seg-sm" : ""}${uneven ? " md-seg-uneven" : ""}`} role="group" aria-label={label}>
      {options.map(([v, name]) => (
        <button key={String(v)} aria-pressed={value === v} className={value === v ? "md-seg-on" : undefined} onClick={() => set(v)}>
          {name}
        </button>
      ))}
    </div>
  );
}

const ON_OFF = [[true, "On"], [false, "Off"]] as const;

export function OnOff({ label, on, set }: { label: string; on: boolean; set: (on: boolean) => void }) {
  return <Choice small label={label} options={ON_OFF} value={on} set={set} />;
}

/**
 * A row of the settings: its name on the left and the choice on the right. A choice out of three is `wide`: under the
 * name, over the full width. The note explains it in one sentence, and only where the name does not say enough.
 */
export function Setting({ name, wide, note, children }: { name: string; wide?: boolean; note?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className={wide ? "md-setting md-setting-wide" : "md-setting"}>
      <span className="md-setting-name">{name}</span>
      {children}
      {note && <p className="md-muted md-note">{note}</p>}
    </div>
  );
}

function Volume({ label, value, disabled, set }: { label: string; value: number; disabled: boolean; set: (v: number) => void }) {
  return (
    <label className="md-volume">
      <Sign of={disabled || value === 0 ? "soundOff" : "sound"} />
      <span className="md-sr">{label}</span>
      <input type="range" min={0} max={100} step={5} value={Math.round(value * 100)} disabled={disabled} onChange={(e) => set(Number(e.target.value) / 100)} />
    </label>
  );
}

const THEMES: [ThemeChoice, string][] = [
  ["light", "Light"],
  ["dark", "Dark"],
  ["device", "Device"],
];
const WORLDS: [World, string][] = [
  ["middleEarth", "Middle-earth"],
  ["roman", "Roman"],
  ["ww2", "1944"],
];
const COUNTERS = [[true, "Wooden"], [false, "Flat"]] as const;
const CAMPS = (
  [
    ["light", "Light"],
    ["solid", "Filled"],
    ["letter", "Letter"],
  ] as [CampStyle, string][]
).map(
  ([style, name]) =>
    [
      style,
      <span className="md-camp-choice">
        <MapMark reach={8}>
          <CampMark side={0} camp="A" style={style} />
        </MapMark>
        {name}
      </span>,
    ] as const,
);
/** Each hand the tiles are drawn in, with a tile of woods in it: trees seen from above, or standing. */
const TILES = (Object.keys(TILE_LOOKS) as TileLook[]).map(
  (look) =>
    [
      look,
      <span className="md-camp-choice">
        <TileSample look={look} terrain="woods" />
        {TILE_LOOKS[look]}
      </span>,
    ] as const,
);
const PILES: [PileStyle, string][] = [
  ["map", "Map"],
  ["hand", "Hand"],
  ["bar", "Bar"],
];

/** Settings → Look: how the game and the battle look. */
function LookSettings() {
  const world = useWorld();
  const theme = useThemeChoice();
  const map = useMapLook();
  const tiles = useTileLook();
  const camps = useCampStyle();
  const piles = usePileStyle();
  return (
    <>
      <Setting name="Theme" wide note="Each has its own names, pictures and battle music, with the same rules.">
        <Choice uneven label="Theme" options={WORLDS} value={world} set={setWorld} />
      </Setting>
      <Setting name="Appearance" wide>
        <Choice label="Appearance" options={THEMES} value={theme} set={setThemeChoice} />
      </Setting>
      <Setting name="Tiles" wide>
        <Choice uneven label="Tiles" options={TILES} value={tiles} set={setTileLook} />
      </Setting>
      <Setting name="Unit counters">
        <Choice small label="Unit counters" options={COUNTERS} value={map.raised} set={(raised) => setMapLook({ raised })} />
      </Setting>
      <Setting name={say("Zoom on a hex")} wide note={say("A tap on a hex with units shows them large: the whole map zooms in, or the hex alone comes out of it.")}>
        <Choice label={say("Zoom on a hex")} options={[[true, "Whole map"], [false, say("Hex only")]] as const} value={map.near} set={(near) => setMapLook({ near })} />
      </Setting>
      <Setting name="Animations">
        <OnOff label="Animations" on={map.attacks} set={(attacks) => setMapLook({ attacks })} />
      </Setting>
      <Setting name={say("Camp marks")} wide>
        <Choice label={say("Camp marks")} options={CAMPS} value={camps} set={setCampStyle} />
      </Setting>
      <Setting name="Draw and discard pile" wide>
        <Choice label="Draw and discard pile" options={PILES} value={piles} set={setPileStyle} />
      </Setting>
    </>
  );
}

/** An iPhone plays the sound of a web page only while it is not set to silent: a player who hears nothing reads why here. */
const SILENT = "An iPhone or iPad that is set to silent makes no sound in the game either.";

/** Settings → Sound: music and sound effects, each with its volume. */
function SoundSettingsTab() {
  const s = useSoundSettings();
  return (
    <>
      <Setting name="Battle music">
        <OnOff
          label="Battle music"
          on={s.music}
          set={(music) => {
            unlockAudio();
            setSoundSettings({ music });
          }}
        />
        <Volume label="Music volume" value={s.musicVolume} disabled={!s.music} set={(musicVolume) => setSoundSettings({ musicVolume })} />
      </Setting>
      <Setting name="Sound effects" note={isIos() ? SILENT : undefined}>
        <OnOff
          label="Sound effects"
          on={s.sfx}
          set={(sfx) => {
            unlockAudio();
            setSoundSettings({ sfx });
            if (sfx) playSfx("deal");
          }}
        />
        <Volume
          label="Effects volume"
          value={s.sfxVolume}
          disabled={!s.sfx}
          set={(sfxVolume) => {
            setSoundSettings({ sfxVolume });
            playSfx("tap");
          }}
        />
      </Setting>
    </>
  );
}

/** The settings, a tab for each kind. */
export function SettingsPanel({
  onGuide,
  rules,
  online,
}: {
  onGuide?: () => void;
  /** During a battle, its control rule: shown, and changed where the battle allows. It gets a tab of its own. */
  rules?: React.ReactNode;
  /** Online play on this device: name, notifications and online status. */
  online?: React.ReactNode;
}) {
  const tabs = [
    { id: "look", name: "Look", panel: <LookSettings /> },
    { id: "sound", name: "Sound", panel: <SoundSettingsTab /> },
    ...(online ? [{ id: "online", name: "Online", panel: online }] : []),
    ...(rules ? [{ id: "battle", name: "Battle", panel: <Setting name="Control rule" wide>{rules}</Setting> }] : []),
  ];
  const [tab, setTab] = React.useState("look");
  return (
    <div className="md-settings">
      <div className="md-tabs md-set-tabs" role="tablist" aria-label="Settings">
        {tabs.map((t) => (
          <button key={t.id} role="tab" id={`md-set-${t.id}`} aria-selected={tab === t.id} aria-controls={`md-set-panel-${t.id}`} className={tab === t.id ? "md-tab md-tab-on" : "md-tab"} onClick={() => setTab(t.id)}>
            <b>{t.name}</b>
          </button>
        ))}
      </div>
      {/* All of them in one place, the others unseen: the popup keeps its height from tab to tab (on a low screen it does not: settings.css). */}
      <div className="md-set-panels">
        {tabs.map((t) => (
          <div key={t.id} role="tabpanel" id={`md-set-panel-${t.id}`} aria-labelledby={`md-set-${t.id}`} className={tab === t.id ? undefined : "md-set-off"}>
            {t.panel}
          </div>
        ))}
      </div>
      {onGuide && (
        <div className="md-more-acts">
          <button className="md-btn" onClick={onGuide}>
            Button guide
          </button>
        </div>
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

/** Every button and readout on the battle screen, top to bottom, each in one sentence: the rulebook has the rest. */
export function ButtonGuide() {
  return (
    <ul className="md-guide">
      <Row icon={<span className="md-guide-plate"><Sign of="menu" /></span>} name="Menu.">
        Settings, ending the battle and the way to camp; a number counts battles that wait.
      </Row>
      <Row
        icon={
          <span className="md-guide-score">
            <FactionMark side={0} size={14} /> 6<small>/10</small>
          </span>
        }
        name="Victory points and goal."
      >
        What each side has and needs to win, and the round.
      </Row>
      <Row
        icon={
          <span className="md-guide-init" style={{ background: SIDES[0].color }}>
            <FactionMark side={0} size={16} />
          </span>
        }
        name="Initiative."
      >
        With equal bids the side with this seal goes first.
      </Row>
      <Row icon={<span className="md-guide-plate"><Sign of="book" /></span>} name="Rulebook.">
        All the rules, opened at this battlefield.
      </Row>
      <Row icon={<ActStamp act="orders" side={0} size={30} />} name="The status bar.">
        What each side does, and online its time; tap the outcome for the end screen.
      </Row>
      <Row icon={<span className="md-guide-pile"><DeckPile count={7} side={0} whole /></span>} name="Draw and discard pile.">
        Tap your discard pile for its cards.
      </Row>
      <Row icon={<SmallCard type="pathA" side={0} width={36} />} name="Played.">
        This turn's cards; tap yours or the enemy's.
      </Row>
      <Row icon={<span className="md-guide-plate"><Sign of="undo" /></span>} name="Undo.">
        Takes back your last order, until dice roll, a card is drawn or your turn ends.
      </Row>
      <Row icon={<span className="md-guide-edge"><EdgeCards where="right" side={0} /></span>} name={say("Reserves.")}>
        {say("Beside the board: tap the cards at an edge, or swipe.")}
      </Row>
      <Row icon={<span className="md-guide-plate"><Sign of="helm" /></span>} name="Forces.">
        {say("Every unit's cards: in play, in reserve and lost.")}
      </Row>
      <Row icon={<span className="md-guide-plate"><Sign of="history" /></span>} name="History.">
        Every order, one by one; tap your hand to leave.
      </Row>
      <Row icon={<span className="md-guide-plate"><Sign of="timeline" /></span>} name="Timeline.">
        The whole battle: tap a place to go there.
      </Row>
      <Row icon={<span className="md-guide-plate"><Sign of="log" /></span>} name="Log.">
        Every order in words: tap one to see it.
      </Row>
      <Row icon={<span className="md-guide-plate"><Sign of="chat" /></span>} name="Chat.">
        Online: a dot means a new message.
      </Row>
      <Row icon={<span className="md-guide-plate"><Sign of="plus" size={16} /> <Sign of="minus" size={16} /></span>} name="Zoom.">
        In, out or the <Sign of="whole" size={16} /> whole map; you can pinch too.
      </Row>
      <Row icon={<span className="md-guide-plate"><Sign of="table" /></span>} name="3D table.">
        Turn it with one finger or the right mouse button.
      </Row>
      <Row icon={<span className="md-guide-plate"><Compass size={20} /></span>} name="Compass.">
        Turns the map; its arrow points north.
      </Row>
      <Row icon={<span className="md-guide-plate md-guide-hex" />} name={say("A hex.")}>
        Tap it to see its ground and units large.
      </Row>
      <Row icon={<SmallCard type="riflesA" side={0} width={36} />} name="Your hand.">
        Tap a card, or swipe it up, to see what it can do.
      </Row>
      <Row icon={<span className="md-guide-plate">Esc</span>} name="Keyboard.">
        Esc goes back, 1 to 9 pick a card, Enter confirms, U takes back, F opens Forces, L History, ? the rulebook; arrows step through History.
      </Row>
    </ul>
  );
}
