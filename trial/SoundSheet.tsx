// The sound sheet: every sound of the game under a button, as the style sheet has everything the screen is made of.
// An attack is heard here as in a battle: its dice, what leaves the attacker and what lands, at the moments the
// animation has them (voices.ts), in the world chosen. The names are read from sounds.ts itself, so a new sound shows
// by itself. See it with `yarn trial`, ?at=sounds.
//
// "As a phone makes it" lets hear what the small loudspeaker of a phone leaves of a sound: everything below 350 Hz
// goes, as in trial/loudness.mjs, which measures the same.
import * as React from "react";
import { mixer, soundSettings } from "../src/game/audio";
import type { AttackEvent } from "../src/game/attackAnim";
import { timeline } from "../src/game/battleSound";
import { type Side, type UnitId, kindOf } from "../src/game/engine/data";
import type { GameEvent } from "../src/game/engine/engine";
import { FLUNG, OFF_LENGTH, TIP } from "../src/game/offBoard";
import { Choice, OnOff, Setting } from "../src/game/Settings";
import { SFX, renderSfx } from "../src/game/sounds";
import { type Cue, attackCues, moveSound } from "../src/game/voices";
import { SIDES, WORLDS, type World, actName, cardDef, setWorld, useWorld } from "../src/game/world";
import "./styleSheet.css";

interface Rig {
  ctx: AudioContext;
  sfx: GainNode;
  whole: GainNode;
  small: GainNode;
}
let rig: Rig | null = null;

/** The sound of the sheet: the limiter of the game, and after it the whole sound or what a phone makes of it. */
function output(phone: boolean): Rig {
  if (!rig) {
    const ctx = new AudioContext();
    const sum = ctx.createGain();
    const { sfx } = mixer(ctx, sum);
    const [whole, small] = [ctx.createGain(), ctx.createGain()];
    // A small loudspeaker: fourth order (Butterworth) at 350 Hz.
    const [first, second] = [0.5412, 1.3066].map((q) => {
      const f = ctx.createBiquadFilter();
      f.type = "highpass";
      f.frequency.value = 350;
      f.Q.value = q;
      return f;
    });
    sum.connect(whole).connect(ctx.destination);
    sum.connect(first).connect(second).connect(small).connect(ctx.destination);
    rig = { ctx, sfx, whole, small };
  }
  rig.sfx.gain.value = soundSettings().sfxVolume;
  rig.whole.gain.value = phone ? 0 : 1;
  rig.small.gain.value = phone ? 1 : 0;
  void rig.ctx.resume();
  return rig;
}

let variant = 0;
function play(cues: Cue[], world: World, phone: boolean) {
  const { ctx, sfx } = output(phone);
  for (const [name, at, level = 1] of cues) {
    const g = ctx.createGain();
    g.gain.value = level;
    g.connect(sfx);
    renderSfx(ctx, g, name, ctx.currentTime + 0.03 + at, variant++, world);
  }
}

const WORLD_NAMES: Record<World, string> = { middleEarth: "Middle-earth", roman: "Roman", ww2: "1944" };
const RESULTS = [["miss", "Miss"], ["cover", "Cover"], ["hit", "Hit"], ["eliminated", "Off the board"]] as const;
type Result = (typeof RESULTS)[number][0];
const DICE = [["1", "1"], ["2", "2"], ["3", "3"], ["4", "4"]] as const;
/** One unit of each kind. */
const UNITS: UnitId[] = ["riflesA", "pathA", "heavyA", "marksman", "mortar", "giantLight", "giantHeavy1"];

const capture = { kind: "capture", side: 0, unit: "riflesA", to: 1 } as GameEvent;
const CALLS: [string, Cue[]][] = [
  ["A new round", [["round", 0]]],
  ["Fresh troops", [["reinforce", 0]]],
  ["A banner goes up", timeline([capture]).sounds],
  ["A unit is beaten", [["fall", 0]]],
  ["Your move", [["yourMove", 0]]],
  ["Victory", [["victory", 0]]],
  ["Defeat", [["defeat", 0]]],
];
const TABLE: [string, Cue[]][] = [
  ["A card dealt", [["deal", 0]]],
  ["A card turned", [["flip", 0]]],
  ["The deck shuffled", [["shuffle", 0]]],
  ["A card picked up", [["pick", 0]]],
  ["An order given", [["confirm", 0]]],
  ["A counter set down", [["tap", 0]]],
  ["A unit back on the board", [["land", 0]]],
  ["A unit flung off the board", [["tip", TIP], ["fling", FLUNG - 0.05], ["drop", OFF_LENGTH - 0.1]]],
];

const Part = ({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) => (
  <section>
    <h2>{title}</h2>
    {note && <p className="md-muted">{note}</p>}
    {children}
  </section>
);

export function SoundSheet() {
  const world = useWorld();
  const [phone, setPhone] = React.useState(false);
  const [result, setResult] = React.useState<Result>("hit");
  const [thrown, setThrown] = React.useState<(typeof DICE)[number][0]>("2");
  const dice = Number(thrown);
  const hear = (cues: Cue[]) => play(cues, world, phone);
  const Sound = ({ name, cues }: { name: string; cues: Cue[] }) => (
    <button className="md-btn" onClick={() => hear(cues)}>
      {name}
    </button>
  );
  /** An attack of this unit with the dice and the result chosen: the last die decides it. */
  const attack = (side: Side, unit: UnitId, how: Partial<AttackEvent>): Cue[] => {
    const rolls = Array.from({ length: dice }, (_, i) => (result !== "miss" && i === dice - 1 ? 9 : 2));
    return attackCues([{ side, unit, target: "riflesA", rolls, need: 7, suppress: false, blast: false, result, ...how }]);
  };
  const acts = (unit: UnitId): [act: "shoot" | "suppress" | "blast", how: Partial<AttackEvent>][] => {
    const kind = kindOf(unit);
    if (kind === "mortar") return [["blast", { blast: true }]];
    return kind === "heavy" || kind.startsWith("giant") ? [["shoot", {}], ["suppress", { suppress: true }]] : [["shoot", {}]];
  };
  return (
    <div className="md-root trial-sheet">
      <h1>Sound sheet</h1>
      <p className="md-muted">Every sound of the game. Tap one to hear it; a phone must not be set to silent.</p>

      <Part title="How to listen">
        <Setting name="World" wide>
          <Choice label="World" options={WORLDS.map((w) => [w, WORLD_NAMES[w]] as const)} value={world} set={setWorld} />
        </Setting>
        <Setting name="As a phone makes it" note="Without everything below 350 Hz, which the small loudspeaker of a phone leaves out.">
          <OnOff label="As a phone makes it" on={phone} set={setPhone} />
        </Setting>
      </Part>

      <Part title="An attack" note="As in a battle: the dice where they touch the table, what leaves the attacker, and what lands as the die that decides it lies still.">
        <Setting name="Dice" wide>
          <Choice small label="Dice" options={DICE} value={thrown} set={setThrown} />
        </Setting>
        <Setting name="What comes of it" wide>
          <Choice label="What comes of it" options={RESULTS} value={result} set={setResult} />
        </Setting>
        {([0, 1] as Side[]).map((side) => (
          <div key={side} className="trial-sounds">
            <h3>{SIDES[side].name}</h3>
            {UNITS.map((unit) => (
              <div key={unit} className="trial-row">
                {acts(unit).map(([act, how]) => (
                  <Sound key={act} name={`${cardDef(unit, side).name}: ${actName(unit, act, side)}`} cues={attack(side, unit, how)} />
                ))}
              </div>
            ))}
          </div>
        ))}
      </Part>

      <Part title="On the move">
        {([0, 1] as Side[]).map((side) => (
          <div key={side} className="trial-row">
            {UNITS.map((unit) => (
              <Sound key={unit} name={cardDef(unit, side).name} cues={[[moveSound(side, unit), 0]]} />
            ))}
          </div>
        ))}
      </Part>

      <Part title="Calls" note="Each world has its own.">
        <div className="trial-row">
          {CALLS.map(([name, cues]) => (
            <Sound key={name} name={name} cues={cues} />
          ))}
        </div>
      </Part>

      <Part title="Cards and counters">
        <div className="trial-row">
          {TABLE.map(([name, cues]) => (
            <Sound key={name} name={name} cues={cues} />
          ))}
        </div>
      </Part>

      <Part title="Every sound by its name" note="As sounds.ts has them.">
        <div className="trial-row">
          {SFX.map((name) => (
            <Sound key={name} name={name} cues={[[name, 0]]} />
          ))}
        </div>
      </Part>
    </div>
  );
}
