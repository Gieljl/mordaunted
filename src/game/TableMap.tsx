/** @jsxImportSource ./words */
// The battle map as a 3D table (table3d.ts). The board, the counters and the
// marks are the same drawings as on the flat map: they are drawn out of sight
// and printed on the pieces, so both maps always show the same.

import * as React from "react";
import { CAMP_STYLES, useCampStyle } from "./campStyle";
import { Side } from "./engine/data";
import { strength } from "./engine/engine";
import { SIDES } from "./world";
import { AimMark, CampMark, PathMark } from "./Glyph";
import { LostCard, LostCardBack, reduceMotion } from "./AttackFx";
import { ATTACK_END, targetSide, unitKey } from "./attackAnim";
import { TABLE_HIGHER } from "./lostCard";
import { PENNANT_Y } from "./hexLayout";
import { Board, Highlights, MapScene, Pennant, Route, TokenFace, Trail, CARD_ROOM, CLASH_MS, campMarks, coveredTop, isImmune, hexAt, hexCenter, mapSize, messageTop, openHeight, useSettle } from "./MapView";
import { Piece, Print, Table } from "./table3d";
import { isDark, useThemeChoice } from "./theme";
import { Sign } from "./Sign";
import { BigHex } from "./BigHex";
import { HitFx } from "./HitFx";

/** What a stylesheet can say about a drawing: written into the drawing itself, as a picture takes no stylesheet along. */
const STYLED = ["fill", "fill-opacity", "stroke", "stroke-opacity", "stroke-width", "stroke-dasharray", "stroke-linecap", "stroke-linejoin", "opacity", "display", "font-family", "font-size", "font-weight", "font-style", "letter-spacing"];

/** The drawing inside `el` as SVG text that stands on its own. */
function drawing(el: Element): string {
  const copy = el.cloneNode(true) as Element;
  const styled = [...el.querySelectorAll("[class]")];
  copy.querySelectorAll("[class]").forEach((c, i) => {
    const css = getComputedStyle(styled[i]);
    c.setAttribute("style", STYLED.map((p) => `${p}:${css.getPropertyValue(p)}`).join(";"));
    c.removeAttribute("class");
  });
  copy.querySelectorAll("title").forEach((t) => t.remove());
  const text = new XMLSerializer();
  return [...copy.childNodes].map((n) => text.serializeToString(n)).join("");
}

/** A piece on the table, with the drawing to print on it. */
interface Laid extends Omit<Piece, "print"> {
  art: string;
  half: number;
  node: React.ReactNode;
}

/** The banner on an objective, or the bare pennant. */
const flagOf = (hex: number, value: number, owner: Side | undefined, at: { x: number; y: number }): Laid => ({ id: `flag-${hex}`, kind: "flag", ...at, scale: 1, round: false, edge: owner === undefined ? "#5b4a31" : SIDES[owner].dark, art: `flag-${value}-${owner}`, half: 10, node: <Pennant x={0} y={-PENNANT_Y} value={value} owner={owner} /> });

/** Everything that lies on the board, but for the banners being raised. */
function piecesOf({ state, scenario: sc, layouts, byHex, aims, immune, raises }: MapScene, camp: (typeof CAMP_STYLES)[number]): Laid[] {
  const out: Laid[] = [];
  const camps = campMarks(sc, !!state.reinforcements, state.camps);
  for (const [hex, l] of layouts) {
    const c = hexCenter(sc, hex);
    const at = (spot: { x: number; y: number }) => ({ x: c.x + spot.x, y: c.y + spot.y });
    const value = sc.objectives[hex];
    if (value !== undefined && !raises.some((r) => r.hex === hex)) out.push(flagOf(hex, value, state.flags[hex] as Side | undefined, at({ x: 0, y: PENNANT_Y })));
    (camps.get(hex) ?? []).forEach(({ side, key }, i) => {
      const spot = l.camps[i];
      if (!spot) return;
      const letter = camp !== "letter" && !!key && key !== "hero" && key !== "siege" && key !== "giants";
      out.push({ id: `camp-${hex}-${i}`, kind: "camp", ...at(spot), scale: 0.8 * spot.s, round: false, edge: camp === "solid" ? SIDES[side].dark : SIDES[side].color, letter, art: `camp-${side}-${key}-${camp}`, half: 10, node: <CampMark side={side} camp={key} /> });
    });
    ([0, 1] as Side[])
      .filter((side) => state.paths[side].includes(hex))
      .forEach((side, i) => {
        const spot = l.paths[i];
        out.push({ id: `path-${side}-${hex}`, kind: "path", ...at(spot), scale: 0.8 * spot.s, round: true, edge: SIDES[side].color, art: `path-${side}`, half: 10, node: <PathMark x={0} y={0} side={side} title="" scale={1.25} /> });
      });
    ([0, 1] as Side[])
      .filter((side) => aims[side] === hex)
      .forEach((side, i) => {
        const spot = l.aims[i];
        if (spot) out.push({ id: `aim-${side}`, kind: "aim", ...at(spot), scale: 0.9 * spot.s, round: side === 0, edge: SIDES[side].color, art: `aim-${side}`, half: 10, node: <AimMark side={side} /> });
      });
    (byHex.get(hex) ?? []).forEach((u, i) => {
      const spot = l.units[i];
      const cards = strength(state, u.side, u.id);
      const grey = u.takingCover || !!u.routed;
      out.push({
        id: unitKey(u.side, u.id),
        kind: "unit",
        ...at(spot),
        scale: spot.s,
        round: u.side === 0,
        edge: grey ? "#a39d92" : SIDES[u.side].color,
        art: `unit-${u.side}-${u.id}-${cards}-${u.takingCover}-${!!u.routed}-${isImmune(u, immune)}`,
        half: 20,
        node: <TokenFace side={u.side} id={u.id} cards={cards} takingCover={u.takingCover} routed={!!u.routed} immune={isImmune(u, immune)} />,
      });
    });
  }
  return out;
}

export function TableMap(props: MapScene & { onFail: () => void }) {
  const { scenario: sc, targets, targetKind, chosenHex, route, focusHex, inspectHex, scene, arrivals, raises, trail, onFail } = props;
  const { W, H } = mapSize(sc);
  const camp = useCampStyle();
  useThemeChoice();
  const dark = isDark();
  const boxRef = React.useRef<HTMLDivElement>(null);
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const artRef = React.useRef<SVGSVGElement>(null);
  const table = React.useRef<Table | null>(null);
  /** The drawings as they were printed, by the art they are of. */
  const drawn = React.useRef(new Map<string, string>());
  /** The marks as last printed. */
  const marks = React.useRef<string | null>(null);
  const [atStart, setAtStart] = React.useState(true);
  /** The hex that is lifted out of the map: its layer lies on that hex, wherever the camera shows it. */
  const { crowd } = props;
  const liftRef = React.useRef<HTMLDivElement>(null);
  const liftAt = React.useRef<{ x: number; y: number } | null>(null);
  liftAt.current = crowd ? hexCenter(sc, crowd.hex) : null;
  const liftSpot = React.useCallback(() => {
    const [t, c] = [table.current, liftAt.current];
    if (!t || !c) return null;
    const [p, edge] = [t.spot(c), t.spot({ x: c.x, y: c.y + 40 })];
    return { ...p, r: Math.hypot(edge.x - p.x, edge.y - p.y) };
  }, []);
  const placeLift = React.useCallback(() => {
    const p = liftSpot();
    if (!p || !liftRef.current) return;
    liftRef.current.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px)`;
    liftRef.current.style.setProperty("--r", p.r.toFixed(1));
  }, [liftSpot]);
  React.useLayoutEffect(placeLift);
  const tap = React.useRef(props.onHexTap);
  tap.current = props.onHexTap;

  // The table itself, for as long as this battlefield is on screen.
  React.useLayoutEffect(() => {
    const canvas = canvasRef.current!;
    try {
      table.current = new Table(canvas, W, H, setAtStart, placeLift);
    } catch {
      // No WebGL on this device: back to the flat map.
      onFail();
      return;
    }
    marks.current = null;
    // Another battlefield, or the same one in another world, with other emblems.
    drawn.current.clear();
    const size = () => table.current?.resize(canvas.clientWidth, canvas.clientHeight);
    size();
    const ro = new ResizeObserver(size);
    ro.observe(canvas);
    canvas.addEventListener("webglcontextlost", onFail);
    return () => {
      canvas.removeEventListener("webglcontextlost", onFail);
      ro.disconnect();
      table.current?.dispose();
      table.current = null;
    };
  }, [W, H, sc, onFail, placeLift]);

  const pieces = piecesOf(props, camp);
  const events = scene?.fight.events ?? [];
  // One drawing for all pieces that look the same.
  const hoists = raises.map((raise) => {
    const c = hexCenter(sc, raise.hex);
    const at = { x: c.x, y: c.y + PENNANT_Y };
    const [old, now] = [raise.from, raise.to].map((owner) => flagOf(raise.hex, sc.objectives[raise.hex], owner, at));
    return { raise, ...at, old, now };
  });
  const arts = new Map([...pieces, ...hoists.flatMap((h) => [h.old, h.now])].map((p) => [p.art, p.node]));
  const cardArt = (i: number) => (events[i].result === "hit" ? `card-${targetSide(events[i])}-${events[i].target}` : null);
  const backArt = (i: number) => `cardback-${targetSide(events[i])}`;
  events.forEach((e, i) => {
    const art = cardArt(i);
    if (!art) return;
    arts.set(art, <LostCard side={targetSide(e)} id={e.target} />);
    arts.set(backArt(i), <LostCardBack side={targetSide(e)} />);
  });

  // The drawings are on the page: print the new ones, and lay everything where it goes.
  const get = (art: string) => artRef.current!.querySelector(`[data-art="${art}"]`)!;
  const print = (art: string, half: number): Print => {
    let svg = drawn.current.get(art);
    if (svg === undefined) drawn.current.set(art, (svg = drawing(get(art))));
    return { key: art, svg, half };
  };
  React.useLayoutEffect(() => {
    table.current?.setBoard(`board-${dark}`, drawing(get("board")));
  }, [W, H, sc, dark, onFail]);
  React.useLayoutEffect(() => {
    const t = table.current;
    if (!t) return;
    const piece = ({ art, half, node: _, ...p }: Laid): Piece => ({ ...p, print: print(art, half) });
    t.setPieces(pieces.map(piece));
    t.hoist(hoists.map((h) => ({ ...h, old: piece(h.old), now: piece(h.now) })));
    const svg = drawing(get("marks"));
    // Empty groups draw nothing.
    const some = /<(polygon|polyline|circle|path)/.test(svg) ? svg : "";
    if (some !== marks.current) t.setMarks((marks.current = some));
    t.play(scene, events.map((_, i) => (cardArt(i) ? { face: print(cardArt(i)!, 0), back: print(backArt(i), 0) } : null)));
    t.bring(arrivals);
  });

  // A card picked, or hexes to tap: they come into the open part of the window, above the panels.
  const show = React.useRef<number[]>([]);
  show.current = targets.length ? targets : props.picks?.length ? props.picks : props.followFocus && focusHex !== null && focusHex >= 0 ? [focusHex] : [];
  const showKey = show.current.join(",");
  React.useEffect(() => {
    if (!showKey) return;
    // Two frames on, so that a panel opening at the same moment is measured.
    let second = 0;
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => boxRef.current && table.current?.reveal(show.current.flatMap((hex) => around(hexCenter(sc, hex))), openHeight(boxRef.current), { ms: reduceMotion() ? 0 : 320, settles: props.settles }));
    });
    return () => {
      cancelAnimationFrame(first);
      cancelAnimationFrame(second);
    };
  }, [showKey, sc]);

  // An attack: attacker and target come out from under the message with the dice, with room for the card that flies off.
  const { clash } = props;
  React.useEffect(() => {
    if (!clash || performance.now() - clash.start > ATTACK_END * 1000) return;
    let second = 0;
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => {
        const el = boxRef.current;
        if (!el || down.current.size) return;
        const [a, b] = [hexCenter(sc, clash.from), hexCenter(sc, clash.to)];
        table.current?.reveal([...around(a), ...around(b), { x: b.x - clash.reach, y: b.y }, { x: b.x + clash.reach, y: b.y }, { ...b, h: CARD_ROOM * TABLE_HIGHER + 10 }], Math.min(openHeight(el), messageTop(el)), { top: coveredTop(el), ms: reduceMotion() ? 0 : CLASH_MS, zoom: true, settles: props.settles });
      });
    });
    return () => {
      cancelAnimationFrame(first);
      cancelAnimationFrame(second);
    };
    // Only a new attack moves the table.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clash?.id]);

  useSettle(props, () => !down.current.size && table.current?.settle(reduceMotion() ? 0 : 320));

  // Mouse: the left button slides the board, the right one turns and tilts it, the wheel zooms.
  // Touch: one finger turns and tilts, two fingers slide and zoom. A press that hardly moves is a tap on a hex.
  const down = React.useRef(new Map<number, { x: number; y: number }>());
  const travel = React.useRef(0);
  const inBox = (e: { clientX: number; clientY: number }) => {
    const r = canvasRef.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const onDown = (e: React.PointerEvent) => {
    if (!down.current.size) travel.current = 0;
    else travel.current = Infinity;
    down.current.set(e.pointerId, inBox(e));
    try {
      canvasRef.current!.setPointerCapture(e.pointerId);
    } catch {
      /* the pointer is already gone */
    }
  };
  const onMove = (e: React.PointerEvent) => {
    const was = down.current.get(e.pointerId);
    const t = table.current;
    if (!was || !t) return;
    const now = inBox(e);
    travel.current += Math.abs(now.x - was.x) + Math.abs(now.y - was.y);
    if (travel.current <= 8) return;
    down.current.set(e.pointerId, now);
    if (down.current.size === 2) {
      const other = [...down.current].find(([id]) => id !== e.pointerId)![1];
      const mid = (p: { x: number; y: number }) => ({ x: (p.x + other.x) / 2, y: (p.y + other.y) / 2 });
      const [before, after] = [Math.hypot(was.x - other.x, was.y - other.y), Math.hypot(now.x - other.x, now.y - other.y)];
      if (before > 0) t.zoom(after / before);
      t.slide(mid(was), mid(now));
    } else if (e.pointerType === "touch" || e.buttons & 2) t.turn(now.x - was.x, now.y - was.y);
    else t.slide(was, now);
  };
  const onUp = (e: React.PointerEvent) => {
    if (!down.current.delete(e.pointerId) || e.type !== "pointerup" || e.button !== 0 || travel.current > 8) return;
    const at = table.current?.pick(inBox(e));
    tap.current(at ? hexAt(sc, at.x, at.y) : null);
  };
  React.useEffect(() => {
    const el = canvasRef.current!;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const px = e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? el.clientHeight : 1);
      table.current?.zoom(within(Math.exp(-px * (e.ctrlKey ? 0.01 : 0.0018)), 0.5, 2));
    };
    // Fingers on the table must not scroll or zoom the page.
    const still = (e: Event) => e.preventDefault();
    el.addEventListener("wheel", onWheel, { passive: false });
    for (const n of ["touchmove", "gesturestart", "gesturechange"]) el.addEventListener(n, still, { passive: false });
    return () => {
      el.removeEventListener("wheel", onWheel);
      for (const n of ["touchmove", "gesturestart", "gesturechange"]) el.removeEventListener(n, still);
    };
  }, []);

  return (
    <div className="md-map md-table" ref={boxRef}>
      {scene && <HitFx scene={scene} box={boxRef} where={(i, of) => table.current?.hitSpot(scene, i, of) ?? null} />}
      <canvas
        ref={canvasRef}
        role="img"
        aria-label="Battlefield on a 3D table"
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onContextMenu={(e) => e.preventDefault()}
      />
      <svg className="md-table-art" ref={artRef} aria-hidden="true">
        <g data-art="board">
          <Board sc={sc} />
        </g>
        <g data-art="marks">
          <Highlights sc={sc} targets={crowd ? targets.filter((h) => h !== crowd.hex) : targets} picks={props.picks} targetKind={targetKind} focusHex={focusHex} inspectHex={crowd ? null : inspectHex} chosenHex={crowd ? null : chosenHex} route={route} />
          {route && route.length > 1 && <Route sc={sc} route={route} part="line" />}
          {trail && <Trail sc={sc} line={trail} />}
          {route && route.length > 1 && <Route sc={sc} route={route} part="marks" />}
        </g>
        {[...arts].map(([art, node]) => (
          <g key={art} data-art={art}>
            {node}
          </g>
        ))}
      </svg>
      {crowd && <BigHex ref={liftRef} crowd={crowd} map={props} where={liftSpot} dragged={() => travel.current > 8} />}
      <div className="md-zoom">
        {props.toggle}
        <button className="md-zoom-step" onClick={() => table.current?.zoom(1.4)} aria-label="Zoom in" title="Zoom in"><Sign of="plus" /></button>
        <button className="md-zoom-step" onClick={() => table.current?.zoom(1 / 1.4)} aria-label="Zoom out" title="Zoom out"><Sign of="minus" /></button>
        <button onClick={() => table.current?.reset()} aria-label="Show whole map" title="Show the whole map, from where you started" disabled={atStart}>
          <Sign of="whole" />
        </button>
      </div>
    </div>
  );
}

/** The outer points of a hex. */
const around = ({ x, y }: { x: number; y: number }) => [{ x: x - 35, y }, { x: x + 35, y }, { x, y: y - 40 }, { x, y: y + 40 }];
const within = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
