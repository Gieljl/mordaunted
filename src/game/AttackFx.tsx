// An attack played out on the flat map: what flies, what it does to the unit
// it hits, and the map waiting for the dice before it shows the outcome.

import * as React from "react";
import { Side, UnitId } from "./engine/data";
import type { GameState } from "./engine/engine";
import { ATTACK_END, DICE_ROLL, Fight, Frame, Pt, Scene, Weapon, attackFrame, boltPath, dropColour, ease, fiery, fightBetween, isBig, noise, targetSide, unitKey } from "./attackAnim";
import { PrintedCard } from "./CardPicture";
import { CardPart, LostFrame, cardSpot, lostFrame } from "./lostCard";
import { Off, holdFor, offFrame, offWay } from "./offBoard";

const INK = "#241a10";

export const reduceMotion = () => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/**
 * The position the map shows, and the attack being played out on it. After an
 * attack the map keeps showing the position before it until the dice lie
 * still: otherwise the map gives their outcome away. `last` is the latest attack
 * also where nothing is played out, because the device asks for no movement.
 *
 * In Analyse `previous` is the position before the one shown (null for the
 * first): there every attack plays out that comes on screen, also after a step
 * back or a jump. `animated`: the player has the animations on; without them a
 * unit is off the board as soon as the dice lie still.
 */
export function usePlayback(state: GameState, previous?: GameState | null, animated = true): { shown: GameState; fight: Fight | null; last: Fight | null } {
  // Worked out while rendering, so the outcome never shows for even one frame.
  const seen = React.useRef<{ state: GameState; analyse: boolean; fight: Fight | null; last: Fight | null }>({ state, analyse: false, fight: null, last: null });
  const analyse = previous !== undefined;
  if (seen.current.state !== state || seen.current.analyse !== analyse) {
    const was = seen.current;
    // The same position once more (an online battle asks for it regularly) lets the attack play on.
    const turned = was.analyse !== analyse;
    const same = !turned && was.state.eventCount === state.eventCount && was.state.scenarioId === state.scenarioId;
    // Back from Analyse to the battle itself: nothing new happened there.
    const before = analyse ? previous : turned ? null : was.state;
    const last = same ? was.last : before && fightBetween(before, state, performance.now());
    seen.current = { state, analyse, fight: same ? was.fight : reduceMotion() ? null : last, last };
  }
  const { fight, last } = seen.current;
  const [step, setStep] = React.useState({ id: 0, landed: false, over: false });
  const at = fight && step.id === fight.id ? step : { landed: false, over: false };
  React.useEffect(() => {
    if (!fight) return;
    const left = (s: number) => Math.max(0, s * 1000 - (performance.now() - fight.start));
    const land = window.setTimeout(() => setStep({ id: fight.id, landed: true, over: false }), left(animated ? holdFor(fight) : DICE_ROLL));
    const end = window.setTimeout(() => setStep({ id: fight.id, landed: true, over: true }), left(ATTACK_END));
    return () => {
      window.clearTimeout(land);
      window.clearTimeout(end);
    };
  }, [fight, animated]);
  return { shown: fight && !at.landed ? fight.before : state, fight: at.over ? null : fight, last };
}

/** Seconds since the scene's attack began, again on every frame while it lasts. */
export function useClock(scene: Scene | null): number {
  const [, tick] = React.useReducer((n: number) => n + 1, 0);
  const start = scene?.fight.start;
  React.useEffect(() => {
    if (start === undefined) return;
    let frame = 0;
    const step = () => {
      tick();
      frame = performance.now() - start < ATTACK_END * 1000 ? requestAnimationFrame(step) : 0;
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [start]);
  return start === undefined ? 0 : Math.min(ATTACK_END, (performance.now() - start) / 1000);
}

/** Which event of the scene hits this unit; -1 for none. */
const hitOn = (scene: Scene | null, side: Side, id: UnitId) => scene?.fight.events.findIndex((e) => e.target === id && targetSide(e) === side) ?? -1;
/** Whether this unit goes off the board in the scene: it is drawn over the others then. */
export const goesOff = (scene: Scene | null, side: Side, id: UnitId) => scene?.fight.events[hitOn(scene, side, id)]?.result === "eliminated";

/** A unit's own part in the attack: it lunges, or is knocked back. */
export function UnitMotion({ scene, side, id, children }: { scene: Scene | null; side: Side; id: UnitId; children: React.ReactNode }) {
  const events = scene?.fight.events ?? [];
  const hit = hitOn(scene, side, id);
  const attacks = events.length > 0 && events[0].unit === id && events[0].side === side;
  const mine = hit >= 0 || attacks ? scene : null;
  const t = useClock(mine);
  if (!mine) return <g>{children}</g>;
  const f = attackFrame(events[Math.max(0, hit)], t, mine.A, mine.T[Math.max(0, hit)]);
  const own = attacks ? f.attacker : { dx: 0, dy: 0 };
  const { dx, dy } = hit >= 0 ? f.target : { dx: 0, dy: 0 };
  return <g transform={`translate(${(own.dx + dx).toFixed(2)} ${(own.dy + dy).toFixed(2)})`}>{children}</g>;
}

/**
 * A unit that goes off the board, drawn where it is at that moment. `turned` draws its counter turned over so far
 * (degrees) to that side; until the attack lands it lies there as ever (children).
 */
export function OffMotion({ scene, side, id, turned, children }: { scene: Scene; side: Side; id: UnitId; turned: (lean: number, way: number) => React.ReactNode; children: React.ReactNode }) {
  const t = useClock(scene) - DICE_ROLL;
  if (t < 0) return <>{children}</>;
  const i = hitOn(scene, side, id);
  const off = offWay(scene, i);
  const f = offFrame(off, t, scene.S[i]);
  // Higher is nearer to the eye, so larger.
  const size = f.size * Math.max(0.2, 1 + f.h / 240);
  return (
    <g className="md-flung" transform={`translate(${(scene.T[i].x + f.x).toFixed(2)} ${(scene.T[i].y + f.y - f.h * RISES).toFixed(2)}) scale(${size.toFixed(3)})`} opacity={f.opacity < 1 ? f.opacity : undefined}>
      {turned(f.lean, off.way)}
    </g>
  );
}
/** The flat map looks down at a slant: so much of a height shows, up the map. */
export const RISES = 0.62;

/** The shadow and the dust of a unit that goes off the board, on the ground. */
function OffGround({ off, t, T, W, scale }: { off: Off; t: number; T: Pt; W: number; scale: number }) {
  const f = offFrame(off, t, scale);
  const x = T.x + f.x;
  return (
    <>
      {t > 0 && x > 0 && x < W && <ellipse cx={x + 2} cy={T.y + f.y + 8 * f.size} rx={19 * f.size * Math.max(0.35, Math.abs(Math.cos((f.lean * Math.PI) / 180)))} ry={12 * f.size} fill="#1a1008" fillOpacity={0.36 * (1 - f.h / 190)} />}
      {f.dust > 0 && f.dust < 1 && <Puff q={f.dust} at={T} />}
    </>
  );
}

const WEAPON: Record<Weapon, React.ReactNode> = {
  spear: (
    <>
      <path d="M-19 0H12" stroke={INK} strokeWidth="3" />
      <path d="M-19 0H12" stroke="#a8743a" strokeWidth="1.6" />
      <path d="M20 0L11 -3V3Z" fill="#d5dde2" stroke={INK} strokeWidth="0.8" />
    </>
  ),
  arrow: (
    <>
      <path d="M-9 0H7" stroke={INK} strokeWidth="2.2" />
      <path d="M-9 0H7" stroke="#f1e6c6" strokeWidth="1" />
      <path d="M11 0L6 -2.4V2.4Z" fill="#d5dde2" stroke={INK} strokeWidth="0.6" />
      <path d="M-11 -2.4L-6 0L-11 2.4" stroke="#fff" strokeWidth="1.2" fill="none" />
    </>
  ),
  bolt: (
    <>
      <path d="M-6 0H6" stroke={INK} strokeWidth="3.2" />
      <path d="M-6 0H6" stroke="#8a5b38" strokeWidth="1.6" />
      <path d="M11 0L5 -3V3Z" fill="#8b8f93" stroke={INK} strokeWidth="0.7" />
    </>
  ),
  axe: (
    <>
      <path d="M-9 0H8" stroke={INK} strokeWidth="3.4" />
      <path d="M-9 0H8" stroke="#8a6236" strokeWidth="1.8" />
      <path d="M3 -1L2 -9Q9 -10 12 -3L9 -1Z" fill="#a3a8ab" stroke={INK} strokeWidth="0.8" />
    </>
  ),
  stone: (
    <>
      <circle r="7" fill="#8d9298" stroke={INK} />
      <path d="M-4 -3L0 -1L-2 3M3 -4L4 0" stroke="#5a6066" fill="none" />
    </>
  ),
  fire: (
    <>
      <path d="M8 0Q8 8 0 8Q-10 7 -24 0Q-10 -7 0 -8Q8 -8 8 0Z" fill="#f0681e" stroke="#5c1711" strokeWidth="0.8" />
      <path d="M6 0Q5 5 0 5Q-7 4 -14 0Q-7 -4 0 -5Q5 -5 6 0Z" fill="#ffd23e" />
    </>
  ),
  bullet: (
    <>
      <path d="M-18 0H3" stroke="#ffd23e" strokeOpacity="0.55" strokeWidth="2" strokeLinecap="round" />
      <path d="M7 0Q5 -2 1 -2H-3V2H1Q5 2 7 0Z" fill="#c98f3c" stroke={INK} strokeWidth="0.7" />
    </>
  ),
  shell: (
    <>
      <path d="M-6 -3L-12 -5V5L-6 3Z" fill="#4a4f45" stroke={INK} strokeWidth="0.8" />
      <path d="M11 0Q6 -5 -1 -5Q-6 -4 -8 0Q-6 4 -1 5Q6 5 11 0Z" fill="#6b7261" stroke={INK} />
      <path d="M2 -4.700V4.700" stroke="#d9a93a" strokeWidth="1.600" />
    </>
  ),
};

/** The card a unit loses, face up and on its face, as the cards in the hand. */
export const LostCard = React.memo(function LostCard({ side, id }: { side: Side; id: UnitId }) {
  return <PrintedCard type={id} side={side} />;
});
export const LostCardBack = ({ side }: { side: Side }) => <PrintedCard side={side} />;

const points = (poly: Pt[]) => poly.map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(" ");

/** The lost card, or a piece of it. */
function Part({ part: p, T, side, id }: { part: CardPart; T: Pt; side: Side; id: UnitId }) {
  const clip = `md-lost-${React.useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  return (
    <g transform={`translate(${(T.x + p.x).toFixed(1)} ${(T.y + p.y - p.h).toFixed(1)}) rotate(${p.turn.toFixed(1)}) scale(${(p.size * Math.max(0.03, Math.abs(p.face))).toFixed(3)} ${p.size.toFixed(3)})`} opacity={p.opacity}>
      {p.poly && (
        <clipPath id={clip}>
          <polygon points={points(p.poly)} />
        </clipPath>
      )}
      {p.edges.map((e, i) => e.under && <polygon key={i} points={points(e.poly)} fill={e.fill} fillOpacity={e.opacity} />)}
      <g clipPath={p.poly ? `url(#${clip})` : undefined}>{p.face < 0 ? <LostCardBack side={side} /> : <LostCard side={side} id={id} />}</g>
      {p.edges.map((e, i) => !e.under && <polygon key={i} points={points(e.poly)} fill={e.fill} fillOpacity={e.opacity} />)}
    </g>
  );
}

function Lost({ f, T, side, id }: { f: LostFrame; T: Pt; side: Side; id: UnitId }) {
  return (
    <>
      {f.shadow && <ellipse cx={T.x + f.shadow.x} cy={T.y + f.shadow.y} rx={f.shadow.r} ry={f.shadow.r * 1.3} fill="#1a1008" fillOpacity={f.shadow.opacity} />}
      {f.parts.map((p, i) => (
        <Part key={i} part={p} T={T} side={side} id={id} />
      ))}
      {f.sparks.map((s, i) => (
        <circle key={`s${i}`} cx={T.x + s.x} cy={T.y + s.y - s.h} r={s.r} fill={s.fill} fillOpacity={s.opacity} />
      ))}
    </>
  );
}

/** A ring of dust, from 0 to 1. */
function Puff({ q, at, fire }: { q: number; at: Pt; fire?: boolean }) {
  return (
    <>
      {Array.from({ length: 9 }, (_, i) => {
        const a = (i / 9) * 2 * Math.PI;
        const r = 8 + ease(q) * 24;
        return <circle key={i} cx={at.x + Math.cos(a) * r} cy={at.y + 10 + Math.sin(a) * r * 0.55} r={3 + noise(i) * 5} fill={fire && i % 2 ? "#f0681e" : "#e6d6ad"} fillOpacity={0.85 * (1 - q)} />;
      })}
    </>
  );
}

/** Shadows, dust and stains, under the units. */
function Under({ f, T, fire, blood }: { f: Frame; T: Pt; fire: boolean; blood: string }) {
  return (
    <>
      {f.stains.map((s, i) => (
        <ellipse key={`s${i}`} cx={s.x} cy={s.y} rx={s.r} ry={s.r * 0.62} fill={blood} fillOpacity="0.85" />
      ))}
      {f.shots.map((s, i) => {
        const big = isBig(s.weapon);
        return s.h > 3 ? <ellipse key={`h${i}`} cx={s.x} cy={s.y + 8} rx={big ? 8 : 5} ry={big ? 4 : 1.8} fill="#1a1008" fillOpacity="0.3" /> : null;
      })}
      {f.dust > 0 && f.dust < 1 && <Puff q={f.dust} at={T} fire={fire} />}
    </>
  );
}

/** What flies, the hero's magic, and the lost card, over the units. */
function Over({ f, A, T, dark, missed, blood, side, id }: { f: Frame; A: Pt; T: Pt; dark: boolean; missed: boolean; blood: string; side: Side; id: UnitId }) {
  const bolt = f.bolt ? `M${boltPath({ x: A.x, y: A.y - 8 }, { x: T.x + (missed ? 20 : 0), y: T.y + (missed ? 10 : -6) }, f.bolt).map((p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join("L")}` : null;
  return (
    <>
      {f.shots.map((s, i) => {
        const big = isBig(s.weapon);
        const angle = s.spin ?? (Math.atan2(s.vy - s.vh, s.vx) * 180) / Math.PI;
        return (
          <g key={`w${i}`} transform={`translate(${s.x.toFixed(1)} ${(s.y - s.h + 6).toFixed(1)}) rotate(${angle.toFixed(1)}) scale(${big ? (1 + s.h / 170).toFixed(2) : 1})`} opacity={s.opacity}>
            {WEAPON[s.weapon]}
          </g>
        );
      })}
      {f.glow > 0 && <circle cx={A.x} cy={A.y - 8} r={5 + f.glow * 12} fill={dark ? "#5b2a86" : "#bfe8ff"} fillOpacity={0.55 * f.glow} />}
      {f.rings.map((r, i) => (
        <ellipse key={`r${i}`} cx={r.x} cy={r.y} rx={r.r} ry={r.r * 0.7} fill="#5b2a86" fillOpacity={r.opacity * 0.16} stroke="#4a1f70" strokeWidth="2.6" strokeOpacity={r.opacity} />
      ))}
      {bolt && (
        <g fill="none" strokeLinejoin="round">
          <path d={bolt} stroke="#4d8fe0" strokeWidth="8" strokeOpacity="0.45" />
          <path d={bolt} stroke="#fff" strokeWidth="3" />
        </g>
      )}
      {f.target.flash > 0 && <circle cx={T.x} cy={T.y} r="21" fill="#fff" fillOpacity={0.75 * f.target.flash} />}
      {f.drops.map((d, i) => (
        <circle key={`b${i}`} cx={d.x} cy={d.y - d.h} r={d.r} fill={blood} stroke="#fff" strokeOpacity="0.35" strokeWidth="0.4" />
      ))}
      {f.shield > 0 && (
        <g transform={`translate(${T.x} ${T.y - 20 - (1 - ease(f.shield)) * 22}) scale(1.5)`} opacity={f.shield}>
          <path d="M-6 -6Q-2 -6.4 0 -8Q2 -6.4 6 -6V0C6 4 3 6 0 7.4C-3 6 -6 4 -6 0Z" fill="#f1e6c6" stroke={INK} />
          <path d="M0 -4.6V4M-3.4 -1.6H3.4" stroke="#6e5a3c" strokeWidth="1.5" />
        </g>
      )}
    </>
  );
}

/** Everything of the attack but the units themselves; once under the units and once over them. */
export function AttackFx({ scene, part }: { scene: Scene; part: "under" | "over" }) {
  const t = useClock(scene);
  const { fight, A } = scene;
  return (
    <g pointerEvents="none" className="md-attack">
      {fight.events.map((e, i) => {
        const T = scene.T[i];
        const f = attackFrame(e, t, A, T);
        // A Blast throws one stone, however many units it falls on.
        if (i > 0) f.shots = [];
        const side = targetSide(e);
        const blood = dropColour(side, e.target);
        const key = unitKey(side, e.target);
        return part === "under" ? (
          <React.Fragment key={key}>
            <Under f={f} T={T} fire={fiery(e)} blood={blood} />
            {e.result === "eliminated" && <OffGround off={offWay(scene, i)} t={t - DICE_ROLL} T={T} W={scene.W} scale={scene.S[i]} />}
          </React.Fragment>
        ) : (
          <Over key={key} f={f} A={A} T={T} dark={e.side === 1} missed={e.result === "miss"} blood={blood} side={side} id={e.target} />
        );
      })}
      {part === "over" &&
        fight.events.map((e, i) => {
          if (e.result !== "hit") return null;
          const { x, way } = cardSpot(scene, i);
          return <Lost key={i} f={lostFrame(e, t - DICE_ROLL, way, !!scene.lay?.[i])} T={{ x: scene.T[i].x + x, y: scene.T[i].y }} side={targetSide(e)} id={e.target} />;
        })}
    </g>
  );
}
