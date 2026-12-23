// The tutorial coach: one step of the tutorial at a time, its words with the
// game's own icons in them (a pennant for victory points, a token's shield for
// armour, dice, action icons), and a picture of what is too small to point at
// on the map.

import * as React from "react";
import { ActionId, CardType, SIDES, Side, TERRAIN, UnitId, cardDef, getScenario } from "./engine/data";
import { GameEvent, GameState, attackOdds, unitOf, unitsAt } from "./engine/engine";
import { ActIcon, CampMark, CardIcon, DieIcon, FactionMark, Glyph, HexIcon, PathMark, PennantIcon } from "./Glyph";
import { DefenceSum, DieFaces } from "./Dice";
import { HexTile, TokenArt } from "./MapView";
import { DiceLesson, RollLesson } from "./Rulebook";
import { sideInk } from "./theme";
import { TutorialStep } from "./tutorial";

// ------------------------------------------------------------ icons in the text

interface Icon {
  node: React.ReactNode;
  /** What the icon says, for screen readers; empty when the words around it say it already. */
  label: string;
}

const box = (className: string, text: React.ReactNode) => <span className={className}>{text}</span>;
const chip = (n: string, icon: React.ReactNode) => (
  <span className="md-actchip">
    {n}
    {icon}
  </span>
);
const glyph = (type: string, side: Side) => (
  <span className="md-ico-glyph" style={{ color: sideInk(side) }}>
    <Glyph type={type as CardType} side={side} size={18} />
  </span>
);
/** A hill's white shield: its cover against an attacker on a hill, outlined like the shield on the tile. */
const whiteShield = (v: React.ReactNode) => (
  <svg className="md-whiteshield" viewBox="0 0 18 21" width="18" height="21" aria-hidden="true">
    <path d="M1 1H17V11.6L9 20L1 11.6Z" />
    <text x="9" y="12.6" textAnchor="middle">
      {v}
    </text>
  </svg>
);
const mark = (children: React.ReactNode) => (
  <svg viewBox="-10 -10 20 20" width="19" height="19" aria-hidden="true">
    {children}
  </svg>
);

/**
 * The icons a coach text can hold, written {name:value} (or {name}): the
 * shapes the map and the action panel use for the same things.
 */
export const COACH_ICONS: Record<string, (value: string) => Icon> = {
  /** Victory points: an unclaimed pennant with the number. */
  vp: (v) => ({ node: <PennantIcon value={Number(v)} size={20} />, label: `${v} victory points` }),
  /** A banner of the player's side, or of the enemy's. */
  ours: (v) => ({ node: <PennantIcon value={Number(v)} owner={0} size={20} />, label: `your banner, worth ${v}` }),
  theirs: (v) => ({ node: <PennantIcon value={Number(v)} owner={1} size={20} />, label: `an enemy banner, worth ${v}` }),
  /** A defence in the shapes of the attack panel: armour, cover, a hill's white shield, distance, the number needed. */
  armour: (v) => ({ node: box("md-shieldbox", v), label: `armour ${v}` }),
  cover: (v) => ({ node: box("md-shieldbox md-coverbox", v), label: `cover +${v}` }),
  white: (v) => ({ node: whiteShield(v), label: `cover +${v}, against an attacker on a hill` }),
  dist: (v) => ({ node: box("md-hexbox", v), label: `distance ${v}` }),
  need: (v) => ({ node: box("md-needbox", `${v}+`), label: `${v} or more needed` }),
  /** One die showing a face, plain or red (a hit). */
  die: (v) => ({ node: <i className="md-die">{v}</i>, label: `a die showing ${v}` }),
  hit: (v) => ({ node: <i className="md-die md-die-hit">{v}</i>, label: `a ${v}` }),
  /** Counts as the action buttons show them: dice rolled, cards, hexes. */
  dice: (v) => ({ node: chip(v, <DieIcon />), label: `${v} dice` }),
  cards: (v) => ({ node: chip(v, <CardIcon />), label: `${v} cards` }),
  hexes: (v) => ({ node: chip(v, <HexIcon />), label: `up to ${v} hexes` }),
  /** A card's initiative, as in its corner. */
  init: (v) => ({ node: box("md-initbox", v), label: `initiative ${v}` }),
  /** The initiative token in the colour of the side (0 or 1) that holds it. */
  lead: (v) => {
    const side = Number(v) as Side;
    return {
      node: (
        <span className="md-ico-lead" style={{ background: SIDES[side].color }}>
          <FactionMark side={side} size={13} />
        </span>
      ),
      label: `the initiative token, ${SIDES[side].name}`,
    };
  },
  /** A card's emblem, of the player's side or of the enemy's. */
  unit: (t) => ({ node: glyph(t, 0), label: "" }),
  foe: (t) => ({ node: glyph(t, 1), label: "" }),
  /** An action's icon, as on its button. */
  act: (a) => ({ node: <ActIcon act={a as ActionId} size={18} />, label: "" }),
  path: () => ({ node: mark(<PathMark x={0} y={0} side={0} title="Your path" scale={1.4} />), label: "" }),
  camp: () => ({ node: mark(<CampMark side={0} />), label: "" }),
  dread: () => ({ node: glyph("static", 0), label: "" }),
};

type Part = string | { icon: string; value: string };

/** A coach text cut into words and icons. */
export function coachParts(text: string): Part[] {
  const parts: Part[] = [];
  let at = 0;
  for (const m of text.matchAll(/\{(\w+)(?::([^{}]*))?\}/g)) {
    if (m.index! > at) parts.push(text.slice(at, m.index));
    parts.push({ icon: m[1], value: m[2] ?? "" });
    at = m.index! + m[0].length;
  }
  if (at < text.length) parts.push(text.slice(at));
  return parts;
}

/** A coach text with its icons drawn. */
export function CoachText({ text }: { text: string }) {
  return (
    <>
      {coachParts(text).map((part, i) => {
        if (typeof part === "string") return <React.Fragment key={i}>{part}</React.Fragment>;
        const make = COACH_ICONS[part.icon];
        if (!make) return <React.Fragment key={i}>{part.value}</React.Fragment>;
        const { node, label } = make(part.value);
        return (
          <span key={i} className="md-ico" {...(label ? { role: "img", "aria-label": label, title: label } : { "aria-hidden": true })}>
            {node}
          </span>
        );
      })}
    </>
  );
}

// ------------------------------------------------------------ pictures

/** A token as on the map, `px` wide. */
const Token = ({ side, id, cards, px = 46 }: { side: Side; id: UnitId; cards: number; px?: number }) => (
  <svg viewBox="-24 -24 48 50" width={px} height={(px * 50) / 48} aria-hidden="true">
    <TokenArt side={side} id={id} cards={cards} />
  </svg>
);

const Item = ({ pic, children }: { pic: React.ReactNode; children: React.ReactNode }) => (
  <span className="md-fig-item">
    {pic}
    <span>{children}</span>
  </span>
);

/** A token and its parts: the unit, its company, its armour and a dot per card. */
function TokenParts() {
  // The token at 1.9 times its size on the map, the names of its parts to its right.
  const [cx, cy, k] = [50, 46, 1.9];
  const at = (x: number, y: number) => [cx + x * k, cy + y * k] as const;
  const labels: { text: string; y: number; to: readonly [number, number] }[] = [
    { text: `Unit: ${cardDef("riflesA", 0).name.replace(/ A$/, "")}`, y: 14, to: at(3, -7) },
    { text: "Company A", y: 38, to: at(-5, 7) },
    { text: "Armour", y: 62, to: at(5, 7) },
    { text: "A dot per card", y: 86, to: at(1.5, 13.8) },
  ];
  return (
    <svg viewBox="0 0 230 96" width="230" height="96" className="md-coach-token" role="img" aria-label="A token: its unit, its company letter, its armour in a shield, and one dot per card.">
      <g transform={`translate(${cx} ${cy}) scale(${k})`}>
        <TokenArt side={0} id="riflesA" cards={3} />
      </g>
      {labels.map((l) => (
        <g key={l.text}>
          <path d={`M126 ${l.y - 4}L${l.to[0]} ${l.to[1]}`} className="md-fig-line" />
          <circle cx={l.to[0]} cy={l.to[1]} r="1.6" className="md-fig-dot" />
          <text x="131" y={l.y} className="md-fig-label">
            {l.text}
          </text>
        </g>
      ))}
    </svg>
  );
}

/**
 * What hits do to a unit: a token with one card, a hit, the same token with
 * no card left, another hit, and the token gone from the map.
 */
function Casualties() {
  const xs = [36, 150, 264];
  const y = 34;
  const k = 1.15;
  const hit = (from: number, to: number) => (
    <g key={from}>
      <path d={`M${from} ${y}H${to}M${to - 6} ${y - 5}L${to} ${y}L${to - 6} ${y + 5}`} className="md-fig-hit" />
      <text x={(from + to) / 2} y={y - 9} textAnchor="middle" className="md-fig-label md-fig-hitlabel">
        hit
      </text>
    </g>
  );
  return (
    <svg viewBox="0 0 300 86" width="300" height="86" className="md-coach-token" role="img" aria-label="A token with one dot, one card. A hit: no dot, no card left. Another hit: the unit leaves the map.">
      {[1, 0].map((cards, i) => (
        <g key={cards} transform={`translate(${xs[i]} ${y}) scale(${k})`}>
          <TokenArt side={1} id="pathA" cards={cards} />
        </g>
      ))}
      <circle cx={xs[2]} cy={y} r={22 * k} className="md-fig-gone" />
      {hit(xs[0] + 34, xs[1] - 34)}
      {hit(xs[1] + 34, xs[2] - 34)}
      {["1 card", "no card left", "off the map"].map((t, i) => (
        <text key={t} x={xs[i]} y={80} textAnchor="middle" className="md-fig-label">
          {t}
        </text>
      ))}
    </svg>
  );
}

/** A hill tile, close up on its two shields. */
function HillTile() {
  return (
    <svg viewBox="-35 -18 70 58" width="105" height="87" aria-hidden="true" className="md-coach-tile">
      <HexTile terrain="ridge" x={0} y={0} />
    </svg>
  );
}

/** How the attack the step names adds up: armour + cover + distance, and the faces that hit. */
function AttackSum({ game, aim }: { game: GameState; aim: NonNullable<TutorialStep["aim"]> }) {
  const attacker = unitOf(game, 0, aim.unit);
  const target = unitsAt(game, aim.at(game)).find((u) => u.side === 1);
  if (attacker.hex < 0 || !target) return <DiceLesson />;
  const o = attackOdds(game, attacker, target, "shoot");
  const ground = o.hillToHill ? "hill to hill" : TERRAIN[getScenario(game.scenarioId).terrain[target.hex]!].name.toLowerCase();
  return (
    <div className="md-lesson">
      <DefenceSum armour={o.armor} cover={o.cover} dist={o.dist} terrain={ground} />
      <DieFaces need={o.need} />
    </div>
  );
}

export function Figure({ step, game, attack }: { step: TutorialStep; game: GameState; attack: Extract<GameEvent, { kind: "attack" }> | null }) {
  switch (step.figure) {
    case "sides":
      return (
        <div className="md-coach-fig">
          <Item pic={<Token side={0} id="riflesA" cards={1} />}>
            <b style={{ color: sideInk(0) }}>{SIDES[0].name}</b>: you
          </Item>
          <Item pic={<Token side={1} id="riflesA" cards={1} />}>
            <b style={{ color: sideInk(1) }}>{SIDES[1].name}</b>
          </Item>
        </div>
      );
    case "banners":
      return (
        <div className="md-coach-fig">
          <Item pic={<PennantIcon value={2} owner={0} size={30} />}>yours</Item>
          <Item pic={<PennantIcon value={2} owner={1} size={30} />}>theirs</Item>
          <Item pic={<PennantIcon value={2} size={30} />}>nobody's yet</Item>
        </div>
      );
    case "token":
      return (
        <div className="md-coach-fig">
          <TokenParts />
        </div>
      );
    case "path":
      return (
        <div className="md-coach-fig">
          {([0, 1] as Side[]).map((side) => (
            <Item key={side} pic={<svg viewBox="-9 -9 18 18" width="32" height="32" aria-hidden="true"><PathMark x={0} y={0} side={side} title={`${SIDES[side].name} path`} scale={1.4} /></svg>}>
              {side === 0 ? "your path" : "the enemy's path"}
            </Item>
          ))}
        </div>
      );
    case "camp":
      return (
        <div className="md-coach-fig">
          {([0, 1] as Side[]).map((side) => (
            <Item key={side} pic={<svg viewBox="-10 -10 20 20" width="34" height="34" aria-hidden="true"><CampMark side={side} /></svg>}>
              {side === 0 ? "your camp" : "the enemy's camp"}
            </Item>
          ))}
        </div>
      );
    case "hill":
      return (
        <div className="md-coach-fig">
          <HillTile />
          <span className="md-fig-lines">
            <span>
              <span className="md-ico">{box("md-shieldbox md-coverbox", TERRAIN.ridge.cover)}</span> attacked from lower ground
            </span>
            <span>
              <span className="md-ico">{whiteShield(TERRAIN.ridge.hill)}</span> attacked from a hill
            </span>
          </span>
        </div>
      );
    case "casualty":
      return (
        <div className="md-coach-fig">
          <Casualties />
        </div>
      );
    case "attack":
      return step.aim ? <AttackSum game={game} aim={step.aim} /> : <DiceLesson />;
    case "roll":
      return attack ? <RollLesson rolls={attack.rolls} need={attack.need} result={attack.result} /> : null;
    default:
      return null;
  }
}

// ------------------------------------------------------------ the coach

/** The tutorial coach: one step of explanation at a time. */
export function Coach({
  step,
  index,
  total,
  game,
  compact,
  attack,
  stuck,
  onNext,
  onSkip,
  onEnd,
  onFinish,
}: {
  step: TutorialStep;
  index: number;
  total: number;
  game: GameState;
  compact?: boolean;
  /** The player's latest attack, for the step that goes over its dice. */
  attack: Extract<GameEvent, { kind: "attack" }> | null;
  /** The order the step asks for cannot be given now: the player may go on without it. */
  stuck?: boolean;
  onNext: () => void;
  onSkip: () => void;
  onEnd: () => void;
  onFinish: () => void;
}) {
  const waits = !!(step.expect || step.when);
  const last = index === total - 1;
  const figure = step.figure ? <Figure step={step} game={game} attack={attack} /> : null;
  return (
    <section className={compact ? "md-coach md-coach-compact" : figure ? "md-coach md-coach-figure" : "md-coach"} aria-live="polite" aria-label="Tutorial">
      <header>
        <span className="md-muted">
          Tutorial · step {index + 1} of {total}
        </span>
        <button className="md-link" onClick={onEnd}>
          End tutorial
        </button>
      </header>
      <h3>{step.title}</h3>
      <div className="md-coach-body">
        <p>
          <CoachText text={step.text} />
        </p>
        {figure}
      </div>
      <div className="md-row">
        {waits && stuck ? (
          <>
            <em className="md-muted">The battle went another way: this cannot be done now.</em>
            <button className="md-btn md-primary" onClick={onSkip}>
              Next
            </button>
          </>
        ) : waits ? (
          <em className="md-muted">{step.expect ? "Do this to continue." : "Wait for it…"}</em>
        ) : (
          <button className="md-btn md-primary" onClick={last ? onFinish : onNext}>
            {last ? "Finish tutorial" : "Next"}
          </button>
        )}
      </div>
    </section>
  );
}
