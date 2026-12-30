// The battle as a 3D table, drawn with three.js: a printed board, the units as
// wooden counters, banners, camps and path marks as thinner pieces, and every
// attack in the air above it. The camera turns, tilts, slides and zooms.
//
// This file knows nothing of the game's rules or of React: TableMap.tsx tells
// it what lies where, with the pictures to print on it (as SVG).
//
// Map units throughout: x to the right, z down the map (the drawing's y), y up.

import {
  CanvasTexture,
  CircleGeometry,
  Color,
  CurvePath,
  CylinderGeometry,
  DirectionalLight,
  DodecahedronGeometry,
  DoubleSide,
  Euler,
  ExtrudeGeometry,
  FrontSide,
  Group,
  HemisphereLight,
  LineCurve3,
  Material,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  PCFShadowMap,
  PerspectiveCamera,
  Plane,
  PlaneGeometry,
  Quaternion,
  Raycaster,
  SRGBColorSpace,
  Scene as Scene3,
  Shape,
  ShapeGeometry,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  TorusGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
  WebGLRenderer,
  BoxGeometry,
  BufferGeometry,
} from "three";
import { ATTACK_END, DICE_ROLL, Frame, Pt, Scene, Weapon, attackFrame, boltPath, dropColour, ease, fiery, gentle, noise, targetSide, unitKey } from "./attackAnim";
import { TABLE_HIGHER, arrives, cardSpot, lostFrame } from "./lostCard";
import { offFrame, offWay } from "./offBoard";
import { Arrival, returnEnds, returnFrame, returnTime } from "./returnAnim";
import { FLIES, Raise, raiseEnds, raiseFrame, raiseTime } from "./bannerAnim";

/** Both sides of the card a unit loses. */
interface CardPrints {
  face: Print;
  back: Print;
}

/** A picture to print: SVG content, and the square (from -half to half) it fills. */
export interface Print {
  key: string;
  svg: string;
  half: number;
}

/** Anything that lies on the board. */
export interface Piece extends Pt {
  id: string;
  kind: "unit" | "flag" | "camp" | "path" | "aim";
  scale: number;
  /** Round, or square with cut corners (the Shadow's counters and target marker). */
  round: boolean;
  /** The colour of its sides. */
  edge: string;
  print: Print;
  /** A camp with a company letter on its corner. */
  letter?: boolean;
}

/** A banner being raised: where its place on the board is, the banner that comes down and the one that goes up. */
export interface Hoist extends Pt {
  raise: Raise;
  old: Piece;
  now: Piece;
}

/** How thick each kind of piece is: a counter as a poker chip, the smaller pieces thinner. */
const THICK: Record<Piece["kind"], number> = { unit: 4.5, flag: 2.4, camp: 2.4, path: 2.4, aim: 2.4 };
/** Pieces slide to their new place in this many ms. */
const SLIDE_MS = 450;
const START = { tilt: 38, turn: 0, zoom: 1, x: 0, z: 0 };
const TILT: [number, number] = [1, 78];
const ZOOM: [number, number] = [0.7, 5];
const within = (v: number, [a, b]: [number, number]) => Math.min(b, Math.max(a, v));
const rad = (deg: number) => (deg * Math.PI) / 180;

/** An outline through points, with y upwards. */
function outline(points: [number, number][]): Shape {
  return new Shape(points.map(([x, y]) => new Vector2(x, y)));
}
/** A square of half-size h with its corners cut by c. */
const cutSquare = (h: number, c: number) => outline([[-h + c, -h], [h - c, -h], [h, -h + c], [h, h - c], [h - c, h], [-h + c, h], [-h, h - c], [-h, -h + c]]);
const PENNANT = outline([[-6.5, 8], [6.5, 8], [6.5, -8.4], [0, -4.2], [-6.5, -8.4]]);

/** The whole of a card's picture, with its rim. */
const WHOLE: Pt[] = [{ x: -13, y: -17.5 }, { x: 13, y: -17.5 }, { x: 13, y: 17.5 }, { x: -13, y: 17.5 }];
/** A piece of a card, cut from its picture. */
function cardShape(poly: Pt[]): BufferGeometry {
  const g = new ShapeGeometry(outline(poly.map((p) => [p.x, -p.y])));
  const [pos, uv] = [g.getAttribute("position"), g.getAttribute("uv")];
  for (let i = 0; i < pos.count; i++) uv.setXY(i, (pos.getX(i) + 13) / 26, (pos.getY(i) + 17.5) / 35);
  return g;
}

export class Table {
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene3();
  private readonly camera = new PerspectiveCamera(30, 1, 10, 9000);
  private readonly sun = new DirectionalLight("#fff0cf", 2);
  private readonly view = { ...START };
  private readonly size = { w: 1, h: 1 };
  private readonly prints = new Map<string, CanvasTexture>();
  private readonly stuff = new Map<string, MeshStandardMaterial>();
  private readonly shapes = new Map<string, BufferGeometry>();
  private readonly pieces = new Map<string, { group: Group; look: string; at: Pt; from: Pt; since: number }>();
  /** What an attack puts in the air: made anew for every frame of it. */
  private readonly air = new Group();
  private board: Mesh<PlaneGeometry, MeshStandardMaterial> | null = null;
  private marks: Mesh<PlaneGeometry, MeshBasicMaterial> | null = null;
  private fight: { scene: Scene; cards: (CardPrints | null)[] } | null = null;
  private back: Arrival[] = [];
  /** The banners being raised, with what stands on the table for each. */
  private hoists: { raise: Raise; at: Pt; old: Group; now: Group; pole: Group }[] = [];
  private frame = 0;
  private glide: { from: typeof START; to: typeof START; since: number; ms: number } | null = null;
  /** Where the camera was before the board made room, to go back to; null once the player moves it. */
  private rest: typeof START | null = null;
  private gone = false;

  /** `onView` hears whether the camera is where it started, `onDraw` that the table was drawn again. */
  constructor(
    canvas: HTMLCanvasElement,
    private readonly W: number,
    private readonly H: number,
    private readonly onView: (atStart: boolean) => void,
    private readonly onDraw: () => void = () => {},
  ) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setClearColor(0, 0);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.scene.add(new HemisphereLight("#fff3da", "#6b5236", 1.25), this.sun, this.air);
    this.sun.position.set(-190, 330, 120);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0003;
    this.sun.shadow.normalBias = 0.4;
    const r = Math.max(W, H) * 0.66;
    Object.assign(this.sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 10, far: 1200 });
  }

  // ---------- pictures

  /** The texture of a picture, drawn once; it appears as soon as the browser has drawn it. */
  private texture(key: string, svg: string, box: string, w: number, h: number): CanvasTexture {
    const known = this.prints.get(key);
    if (known) return known;
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = 8;
    this.prints.set(key, texture);
    const image = new Image();
    image.onload = () => {
      if (this.gone) return;
      canvas.getContext("2d")?.drawImage(image, 0, 0, w, h);
      texture.userData.drawn = true;
      texture.needsUpdate = true;
      this.redraw();
    };
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}" width="${w}" height="${h}">${svg}</svg>`)}`;
    return texture;
  }
  private printed = ({ key, svg, half }: Print) => this.texture(key, svg, `${-half} ${-half} ${2 * half} ${2 * half}`, 256, 256);

  /** A sheet as large as the map, lying at height y. */
  private sheet<M extends MeshStandardMaterial | MeshBasicMaterial>(material: M, y: number, order: number): Mesh<PlaneGeometry, M> {
    const mesh = new Mesh(new PlaneGeometry(this.W, this.H).rotateX(-Math.PI / 2), material);
    mesh.position.y = y;
    // The sheets see through in places: draw them first, the lowest before the other.
    mesh.renderOrder = order;
    this.scene.add(mesh);
    return mesh;
  }
  private mapPicture(key: string, svg: string, largest: number) {
    const k = largest / Math.max(this.W, this.H);
    return this.texture(key, svg, `0 0 ${this.W} ${this.H}`, Math.round(this.W * k), Math.round(this.H * k));
  }

  /** The printed board: the ground with all that is drawn on it. */
  setBoard(key: string, svg: string) {
    this.board ??= this.sheet(new MeshStandardMaterial({ transparent: true, roughness: 0.9 }), 0, -2);
    this.board.receiveShadow = true;
    this.board.material.map = this.mapPicture(key, svg, 2048);
    this.board.material.needsUpdate = true;
    this.redraw();
  }

  /** What changes with every choice and is not a thing on the table: the hexes to tap, the route, the last move. */
  setMarks(svg: string) {
    this.marks ??= this.sheet(new MeshBasicMaterial({ transparent: true, depthWrite: false }), 0.3, -1);
    const old = this.marks.material.map;
    this.marks.visible = svg !== "";
    this.marks.material.map = null;
    if (old) this.forget(old as CanvasTexture);
    if (svg) this.marks.material.map = this.mapPicture("marks", svg, 1400);
    this.marks.material.needsUpdate = true;
    this.redraw();
  }
  private forget(texture: CanvasTexture) {
    for (const [key, t] of this.prints) if (t === texture) this.prints.delete(key);
    texture.dispose();
  }

  // ---------- things

  private material(colour: string) {
    let m = this.stuff.get(colour);
    // The lit side casts the shadow: by default the underside does, and that lies on the board, so a flat piece would cast next to none.
    if (!m) this.stuff.set(colour, (m = new MeshStandardMaterial({ color: new Color(colour), roughness: 0.8, shadowSide: FrontSide })));
    return m;
  }
  private shape(key: string, make: () => BufferGeometry) {
    let g = this.shapes.get(key);
    if (!g) this.shapes.set(key, (g = make()));
    return g;
  }
  private solid(key: string, make: () => BufferGeometry, colour: string | Material, x = 0, y = 0, z = 0) {
    const mesh = new Mesh(this.shape(key, make), typeof colour === "string" ? this.material(colour) : colour);
    mesh.position.set(x, y, z);
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  }

  private build(p: Piece): Group {
    const g = new Group();
    const h = THICK[p.kind];
    const disc = (r: number, x = 0, z = 0) => this.solid(`disc${r}-${h}`, () => new CylinderGeometry(r, r, h, 40), p.edge, x, h / 2, z);
    const slab = (key: string, shape: () => Shape) => this.solid(`${key}-${h}`, () => new ExtrudeGeometry(shape(), { depth: h, bevelEnabled: false }).rotateX(-Math.PI / 2), p.edge);
    if (p.kind === "flag") g.add(slab("flag", () => PENNANT));
    else if (p.kind === "camp") g.add(slab("camp", () => cutSquare(7, 1)));
    else if (p.round) g.add(disc(p.kind === "unit" ? 19.9 : p.kind === "aim" ? 9.4 : 7.3));
    else g.add(slab(p.kind, () => (p.kind === "unit" ? cutSquare(18.9, 5.4) : cutSquare(9, 1.4))));
    if (p.letter) g.add(disc(3.7, 5.6, 5.6));
    const face = new Mesh(
      this.shape(`face${p.print.half}`, () => new PlaneGeometry(2 * p.print.half, 2 * p.print.half).rotateX(-Math.PI / 2)),
      new MeshStandardMaterial({ map: this.printed(p.print), transparent: true, depthWrite: false, roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -2 }),
    );
    face.position.y = h + 0.15;
    face.receiveShadow = true;
    g.add(face);
    // A piece is as thick as its kind, however small a crowded hex makes it.
    g.scale.set(p.scale, Math.max(0.7, p.scale), p.scale);
    g.userData.scale = g.scale.clone();
    g.rotation.order = "YXZ";
    return g;
  }
  private drop(id: string) {
    const known = this.pieces.get(id);
    if (!known) return;
    this.scene.remove(known.group);
    const face = known.group.children[known.group.children.length - 1] as Mesh;
    (face.material as Material).dispose();
    this.pieces.delete(id);
  }

  /** Lay out all pieces: the ones that moved slide to their place. */
  setPieces(all: Piece[]) {
    const now = performance.now();
    const ids = new Set(all.map((p) => p.id));
    for (const id of [...this.pieces.keys()]) if (!ids.has(id)) this.drop(id);
    for (const p of all) {
      const look = `${p.print.key} ${p.edge} ${p.scale} ${p.round} ${p.letter}`;
      const known = this.pieces.get(p.id);
      const at = { x: p.x, y: p.y };
      if (known?.look === look) {
        if (known.at.x !== at.x || known.at.y !== at.y) Object.assign(known, { from: this.placeOf(known, now), at, since: now });
        continue;
      }
      const from = known ? this.placeOf(known, now) : at;
      this.drop(p.id);
      const group = this.build(p);
      this.scene.add(group);
      this.pieces.set(p.id, { group, look, at, from, since: now });
    }
    this.redraw();
  }
  private placeOf({ at, from, since }: { at: Pt; from: Pt; since: number }, now: number): Pt {
    const q = ease(within((now - since) / SLIDE_MS, [0, 1]));
    return { x: from.x + (at.x - from.x) * q, y: from.y + (at.y - from.y) * q };
  }

  // ---------- attacks

  /** Play an attack out (null: none). `cards`: the card each target loses, if it does. */
  play(scene: Scene | null, cards: (CardPrints | null)[] = []) {
    if (scene?.fight.id === this.fight?.scene.fight.id) return;
    this.fight = scene && { scene, cards };
    // The card's picture is ready by the time it flies.
    for (const c of cards) if (c) [c.face, c.back].forEach(this.cardPicture);
    this.clearAir();
    this.redraw();
  }
  /** Units on their way back to the board. */
  bring(back: Arrival[]) {
    if (!back.length && !this.back.length) return;
    this.back = back;
    this.redraw();
  }
  private drawReturns() {
    for (const r of this.back) {
      const t = returnTime(r);
      const { h, tilt, dust } = returnFrame(t);
      const g = this.pieces.get(unitKey(r.side, r.id))?.group;
      if (g) {
        // Not before its face is printed: it would fall blank.
        const face = g.children[g.children.length - 1] as Mesh<BufferGeometry, MeshStandardMaterial>;
        g.visible = t >= 0 && !!face.material.map?.userData.drawn;
        g.position.y += h;
        g.rotation.z = -rad(tilt);
      }
      if (dust <= 0 || dust >= 1) continue;
      for (let k = 0; k < 11; k++) {
        const a = (k / 11) * 2 * Math.PI;
        const far = 17 * r.scale + ease(dust) * 19;
        const m = this.glassy("ball", this.ball, "#e6d6ad", 0.85 * (1 - dust));
        m.position.set(r.at.x + Math.cos(a) * far - this.W / 2, 4, r.at.y + Math.sin(a) * far - this.H / 2);
        m.scale.setScalar(3 + noise(k) * 4);
      }
    }
  }
  /** Banners being raised: their pole, the old one and the new one stand on the table until they are up. */
  hoist(all: Hoist[]) {
    if (all.map((h) => h.raise.start).join() === this.hoists.map((h) => h.raise.start).join()) return;
    for (const h of this.hoists) {
      for (const g of [h.old, h.now]) ((g.children[1] as Mesh).material as Material).dispose();
      this.scene.remove(h.old, h.now, h.pole);
    }
    this.hoists = all.map(({ raise, old, now, x, y }) => {
      const pole = new Group();
      pole.add(this.solid("pole", () => new CylinderGeometry(1.1, 1.1, 1, 10).translate(0, 0.5, 0), "#8a5b38"), this.solid("knob", () => new SphereGeometry(2.6, 16, 12), "#e0b64c"));
      const group = this.build(now);
      // Upright it catches less light than lying down: its colours stay as they are.
      const { material } = group.children[1] as Mesh<BufferGeometry, MeshStandardMaterial>;
      material.emissiveMap = material.map;
      material.emissive.set("#ffffff");
      material.emissiveIntensity = 0;
      // The bar it hangs from.
      group.add(this.solid("bar", () => new CylinderGeometry(0.7, 0.7, 16, 8).rotateZ(Math.PI / 2), "#e0b64c", 0, 0.6, -8));
      const h = { raise, at: { x: x - this.W / 2, y: y - this.H / 2 }, old: this.build(old), now: group, pole };
      this.scene.add(h.old, h.now, h.pole);
      return h;
    });
    this.redraw();
  }
  private drawHoists() {
    const turn = rad(this.view.turn);
    // Upright, leaning back so far that the player always sees its face.
    const upright = rad(Math.min(90, this.view.tilt + 22));
    for (const { raise, at, old, now, pole } of this.hoists) {
      const f = raiseFrame(raiseTime(raise));
      old.position.set(at.x, 0, at.y);
      old.rotation.set(0, turn, 0);
      old.scale.setScalar(Math.max(0.01, 1 - f.old));
      old.visible = f.old < 1;
      const high = 58 * f.pole;
      // The pole stands behind its banner.
      const [bx, bz] = [at.x - Math.sin(turn) * 4 * (1 - f.home), at.y - Math.cos(turn) * 4 * (1 - f.home)];
      pole.position.set(bx, 0, bz);
      pole.visible = f.pole > 0.02;
      pole.children[0].scale.set(1, Math.max(0.01, high), 1);
      pole.children[1].position.y = high;
      now.visible = f.shows > 0;
      now.position.set(at.x, (58 - 8 * FLIES) * f.up, at.y);
      now.rotation.set(upright * Math.min(1, f.up * 2.5), turn + 0.12 * f.wave * Math.sin(f.phase * 0.7) * (1 - f.home), 0);
      now.scale.setScalar(f.size);
      now.children[2].visible = f.home < 0.9;
      (now.children[1] as Mesh<BufferGeometry, MeshStandardMaterial>).material.emissiveIntensity = 0.5 * Math.min(1, f.up * 2.5);
    }
  }
  private cardPicture = (c: Print) => this.texture(c.key, c.svg, "-13 -17.5 26 35", 416, 560);

  private clearAir() {
    this.air.traverse((o) => {
      const m = o as Mesh;
      // Shared shapes and materials stay; what was made for one frame goes.
      if (m.userData.own) (m.geometry as BufferGeometry | undefined)?.dispose();
      if (m.userData.own || m.userData.ownMaterial) (m.material as Material | undefined)?.dispose();
    });
    this.air.clear();
  }
  private glassy(key: string, make: () => BufferGeometry, colour: string, opacity: number, own = false) {
    const mesh = new Mesh(own ? make() : this.shape(key, make), new MeshBasicMaterial({ color: colour, transparent: true, opacity, depthWrite: false, side: DoubleSide }));
    mesh.userData[own ? "own" : "ownMaterial"] = true;
    this.air.add(mesh);
    return mesh;
  }
  private weapon(kind: Weapon): Object3D {
    const g = new Group();
    const rod = (r: number, l: number, colour: string) => g.add(this.solid(`rod${r}-${l}`, () => new CylinderGeometry(r, r, l, 6), colour));
    const tip = (r: number, l: number, y: number, colour: string) => g.add(this.solid(`tip${r}-${l}`, () => new CylinderGeometry(0, r, l, 4), colour, 0, y));
    if (kind === "spear") (rod(0.9, 38, "#8a6236"), tip(2.6, 8, 22, "#d5dde2"));
    if (kind === "arrow") (rod(0.6, 20, "#f1e6c6"), tip(1.7, 5, 12, "#d5dde2"));
    if (kind === "bolt") (rod(0.9, 14, "#8a5b38"), tip(2, 5, 9, "#8b8f93"));
    if (kind === "axe") {
      rod(1, 20, "#8a6236");
      g.add(this.solid("blade", () => new BoxGeometry(9, 8, 1.4), "#a3a8ab", 5, 8));
    }
    if (kind === "bullet") (rod(1.1, 6, "#c98f3c"), tip(1.1, 4, 5, "#c98f3c"));
    if (kind === "shell") (rod(3.4, 11, "#6b7261"), tip(3.4, 7, 9, "#6b7261"), tip(4.6, 6, -6, "#4a4f45"));
    if (kind === "stone") g.add(this.solid("stone", () => new DodecahedronGeometry(6.5), "#8d9298"));
    if (kind === "fire") {
      let m = this.stuff.get("fire");
      if (!m) this.stuff.set("fire", (m = new MeshStandardMaterial({ color: "#ff9a2e", emissive: "#ff5a00", emissiveIntensity: 1 })));
      g.add(this.solid("fire", () => new SphereGeometry(7, 14, 10), m));
    }
    return g;
  }
  private ball = () => new SphereGeometry(1, 14, 10);

  /** Puts everything of the attack in the air at time t, and moves the units that take part. */
  private drawFight(t: number) {
    this.clearAir();
    const { scene, cards } = this.fight!;
    const { A, fight } = scene;
    const at = (x: number, y: number, h: number) => new Vector3(x - this.W / 2, h, y - this.H / 2);
    const move = (key: string, dx: number, dy: number) => {
      const g = this.pieces.get(key)?.group;
      g?.position.add(new Vector3(dx, 0, dy));
      return g;
    };
    fight.events.forEach((e, i) => {
      const T = scene.T[i];
      const side = targetSide(e);
      const f = attackFrame(e, t, A, T);
      if (i === 0) {
        move(unitKey(e.side, e.unit), f.attacker.dx, f.attacker.dy);
        for (const s of f.shots) {
          if (s.opacity < 0.3) continue;
          const m = this.weapon(s.weapon);
          m.position.copy(at(s.x, s.y, s.h + 4));
          if (s.spin !== null) m.rotation.z = -rad(s.spin);
          else m.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), new Vector3(s.vx, s.vh, s.vy).normalize());
          this.air.add(m);
        }
      }
      const unit = move(unitKey(side, e.target), f.target.dx, f.target.dy);
      const land = t - DICE_ROLL;
      if (unit && e.result === "eliminated" && land >= 0) {
        const off = offWay(scene, i);
        const o = offFrame(off, land, scene.S[i]);
        unit.position.add(new Vector3(o.x, o.h * TABLE_HIGHER, o.y));
        // It turns over towards the edge of the board, however the camera stands.
        unit.quaternion.premultiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), -rad(off.way * o.lean)));
        unit.scale.multiplyScalar(o.size / scene.S[i]);
        // It cannot fade: it falls away.
        unit.visible = o.opacity > 0.1;
        if (o.dust > 0 && o.dust < 1) this.puff(o.dust, T, at);
      }
      this.drawMagic(f, A, T, e.side === 1, e.result === "miss", at);
      const red = dropColour(side, e.target);
      for (const d of f.drops) {
        const m = this.solid("ball", this.ball, red);
        m.position.copy(at(d.x, d.y, d.h));
        m.scale.setScalar(d.r * 1.1);
        this.air.add(m);
      }
      f.stains.forEach((s, k) => {
        const m = this.solid("stain", () => new CircleGeometry(1, 14).rotateX(-Math.PI / 2), red);
        m.castShadow = false;
        m.position.copy(at(s.x, s.y, 0.4 + k * 0.02));
        m.scale.set(s.r, 1, s.r);
        this.air.add(m);
      });
      if (f.dust > 0 && f.dust < 1) this.puff(f.dust, T, at, fiery(e));
      if (f.target.flash > 0) {
        const m = this.glassy("ball", this.ball, "#ffffff", 0.45 * f.target.flash);
        m.position.copy(at(T.x, T.y, 6));
        m.scale.setScalar(20);
      }
      const card = cards[i];
      if (card) this.drawLost(card, i, t - DICE_ROLL);
      if (f.shield > 0) this.drawShield(f.shield, T, at);
    });
  }
  /** A ring of dust, from 0 to 1. */
  private puff(q: number, T: Pt, at: (x: number, y: number, h: number) => Vector3, fire = false) {
    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * 2 * Math.PI;
      const r = 10 + ease(q) * 26;
      const m = this.glassy("ball", this.ball, fire && k % 2 ? "#f0681e" : "#e6d6ad", 0.85 * (1 - q));
      m.position.copy(at(T.x + Math.cos(a) * r, T.y + Math.sin(a) * r, 6));
      m.scale.setScalar(3 + noise(k) * 5);
    }
  }
  private drawMagic(f: Frame, A: Pt, T: Pt, dark: boolean, missed: boolean, at: (x: number, y: number, h: number) => Vector3) {
    if (f.glow > 0) {
      const m = this.glassy("ball", this.ball, dark ? "#7a3fb0" : "#bfe8ff", 0.5 * f.glow);
      m.position.copy(at(A.x, A.y, 14));
      m.scale.setScalar(5 + f.glow * 10);
    }
    for (const r of f.rings) this.glassy("", () => new TorusGeometry(r.r, 1.6, 6, 28).rotateX(Math.PI / 2), "#6b2fa0", r.opacity, true).position.copy(at(r.x, r.y, 16));
    if (!f.bolt) return;
    const way = new CurvePath<Vector3>();
    const pts = boltPath(A, { x: T.x + (missed ? 22 : 0), y: T.y }, f.bolt).map((p, i, all) => at(p.x, p.y, 22 - (missed ? 20 : 14) * (i / (all.length - 1)) + (i % 2 ? 6 * noise(i + f.bolt) : 0)));
    for (let i = 1; i < pts.length; i++) way.add(new LineCurve3(pts[i - 1], pts[i]));
    for (const [r, colour, opacity] of [[4, "#4d8fe0", 0.45], [1.4, "#ffffff", 1]] as const) this.glassy("", () => new TubeGeometry(way, 42, r, 5), colour, opacity, true);
  }
  /** A picture hanging in the air: it faces the camera, so it can be read from every side. */
  private hang(map: CanvasTexture, opacity: number, turn: number, w: number, h: number, where: Vector3) {
    const s = new Sprite(new SpriteMaterial({ map, transparent: true, opacity, depthTest: false, rotation: -rad(turn) }));
    s.userData.ownMaterial = true;
    s.scale.set(w, h, 1);
    s.position.copy(where);
    s.renderOrder = 6;
    this.air.add(s);
  }
  /** Where the lost card of event i goes, and from there a place to the right, down and above it, as the player sees the table, however it is turned. */
  private lostPlace(scene: Scene, i: number) {
    const { A, T } = scene;
    const a = rad(this.view.turn);
    const [cos, sin] = [Math.cos(a), Math.sin(a)];
    const seen = (p: Pt): Pt => ({ x: p.x * cos - p.y * sin, y: p.x * sin + p.y * cos });
    const spot = cardSpot({ ...scene, A: seen(A), T: T.map(seen), W: Infinity }, i);
    return { way: spot.way, place: (x: number, y: number, h: number) => new Vector3(T[i].x + (x + spot.x) * cos + y * sin - this.W / 2, h, T[i].y - (x + spot.x) * sin + y * cos - this.H / 2) };
  }
  /** Where the unit of event i of the attack stands on the canvas (CSS px), or where its card arrives; and how large one unit of the map is there. */
  hitSpot(scene: Scene, i: number, of: "unit" | "card"): Pt & { k: number } {
    this.aim();
    const T = scene.T[i];
    const p = of === "unit" ? new Vector3(T.x - this.W / 2, 12, T.y - this.H / 2) : this.lostPlace(scene, i).place(0, 0, 8 + arrives(scene.fight.events[i]).h * TABLE_HIGHER);
    const beside = p.clone().add(new Vector3(10, 0, 0).applyQuaternion(this.camera.quaternion));
    const [here, there] = [this.onCanvas(p), this.onCanvas(beside)];
    return { ...here, k: Math.hypot(there.x - here.x, there.y - here.y) / 10 };
  }
  /** The lost card, in its pieces. */
  private drawLost(card: CardPrints, i: number, t: number) {
    const { scene } = this.fight!;
    const e = scene.fight.events[i];
    const a = rad(this.view.turn);
    const { way, place } = this.lostPlace(scene, i);
    const f = lostFrame(e, t, way, !!scene.lay?.[i]);
    if (f.shadow) this.glassy("spot", () => new CircleGeometry(1, 24).rotateX(-Math.PI / 2), "#1a1008", f.shadow.opacity).position.copy(place(f.shadow.x, f.shadow.y, 5.2));
    if (f.shadow) this.air.children[this.air.children.length - 1].scale.setScalar(f.shadow.r);
    f.parts.forEach((p, k) => {
      const where = place(p.x, p.y, 8 + p.h * TABLE_HIGHER);
      const tilt = p.flat ? new Quaternion().setFromEuler(new Euler(-Math.PI / 2, a, 0, "YXZ")) : this.camera.quaternion.clone();
      tilt.multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), -rad(p.turn)));
      const layer = (poly: Pt[], material: MeshBasicMaterial, order: number) => {
        const m = new Mesh(cardShape(poly), material);
        m.userData.own = true;
        m.position.copy(where);
        m.quaternion.copy(tilt);
        m.scale.set(p.size * Math.max(0.03, Math.abs(p.face)), p.size, 1);
        m.renderOrder = order;
        this.air.add(m);
      };
      const look = { transparent: true, depthTest: false, depthWrite: false, side: DoubleSide };
      layer(p.poly ?? WHOLE, new MeshBasicMaterial({ ...look, map: this.cardPicture(p.face < 0 ? card.back : card.face), opacity: p.opacity }), 6 + k * 0.1);
      p.edges.forEach((d, j) => layer(d.poly, new MeshBasicMaterial({ ...look, color: d.fill, opacity: d.opacity * p.opacity }), (d.under ? 5.9 : 6.001) + k * 0.1 + j * 0.001));
    });
    for (const s of f.sparks) {
      const m = this.glassy("ball", this.ball, s.fill, s.opacity);
      m.position.copy(place(s.x, s.y, 8 + s.h * TABLE_HIGHER));
      m.scale.setScalar(s.r);
      m.renderOrder = 7;
    }
  }
  private drawShield(v: number, T: Pt, at: (x: number, y: number, h: number) => Vector3) {
    const art = `<path d="M-6 -6Q-2 -6.4 0 -8Q2 -6.4 6 -6V0C6 4 3 6 0 7.4C-3 6 -6 4 -6 0Z" fill="#f1e6c6" stroke="#241a10"/><path d="M0 -4.6V4M-3.4 -1.6H3.4" stroke="#6e5a3c" stroke-width="1.5"/>`;
    const fade = this.fightTime() > 1.8 ? Math.max(0, (ATTACK_END - this.fightTime()) / (ATTACK_END - 1.8)) : 1;
    this.hang(this.printed({ key: "shield", svg: art, half: 9 }), v * fade, 0, 27, 27, at(T.x, T.y, 24 + (1 - ease(v)) * 22));
  }
  private fightTime = () => (this.fight ? (performance.now() - this.fight.scene.fight.start) / 1000 : Infinity);

  // ---------- drawing

  private redraw() {
    if (!this.frame && !this.gone) this.frame = requestAnimationFrame(this.draw);
  }
  private draw = () => {
    this.frame = 0;
    const now = performance.now();
    if (this.glide) {
      const { from, to, since, ms } = this.glide;
      const q = gentle(within((now - since) / ms, [0, 1]));
      Object.assign(this.view, { x: from.x + (to.x - from.x) * q, z: from.z + (to.z - from.z) * q, zoom: from.zoom + (to.zoom - from.zoom) * q });
      if (q >= 1) this.glide = null;
      if (q >= 1 && to === this.rest) this.settled();
    }
    this.aim();
    // Pieces turn with the camera, so they can be read from every side.
    let moving = false;
    for (const p of this.pieces.values()) {
      const at = this.placeOf(p, now);
      moving ||= now - p.since < SLIDE_MS;
      p.group.position.set(at.x - this.W / 2, 0, at.y - this.H / 2);
      p.group.rotation.set(0, rad(this.view.turn), 0);
      p.group.scale.copy(p.group.userData.scale);
      p.group.visible = true;
    }
    const t = this.fightTime();
    if (this.fight && t < ATTACK_END) this.drawFight(t);
    else if (this.air.children.length) this.clearAir();
    const returning = this.back.some((r) => returnEnds(r) > now);
    if (returning) {
      if (!this.fight || t >= ATTACK_END) this.clearAir();
      this.drawReturns();
    }
    const raising = this.hoists.some((h) => raiseEnds(h.raise) > now);
    this.drawHoists();
    this.renderer.render(this.scene, this.camera);
    this.onDraw();
    if (moving || returning || raising || this.glide || t < ATTACK_END + 0.1) this.redraw();
  };

  // ---------- the camera

  resize(w: number, h: number) {
    if (w < 1 || h < 1) return;
    Object.assign(this.size, { w, h });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.redraw();
  }
  private aim() {
    const v = this.view;
    const [el, az] = [rad(v.tilt), rad(v.turn)];
    // The board's width and depth as seen from this side.
    const side = Math.abs(Math.sin(az));
    const w = this.W + (this.H - this.W) * side;
    const h = this.H + (this.W - this.H) * side;
    // Far enough back that the whole board fits, whatever the shape of the window; zoom brings it closer.
    const dist = Math.max((2.02 * w) / this.camera.aspect, 2.12 * h * Math.max(0.72, Math.cos(el))) / v.zoom;
    // Seen at a slant the near edge looks larger: look a little towards it.
    const near = (0.085 * h * Math.sin(el)) / v.zoom;
    const [x, z] = [v.x + Math.sin(az) * near, v.z + Math.cos(az) * near];
    this.camera.position.set(x + Math.sin(az) * Math.sin(el) * dist, Math.cos(el) * dist, z + Math.cos(az) * Math.sin(el) * dist);
    this.camera.up.set(-Math.sin(az), 0.001, -Math.cos(az));
    this.camera.lookAt(x, 0, z);
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
  }
  private settled() {
    this.rest = null;
    this.changed();
  }
  private changed() {
    const v = this.view;
    v.x = within(v.x, [-this.W / 2, this.W / 2]);
    v.z = within(v.z, [-this.H / 2, this.H / 2]);
    this.onView((Object.keys(START) as (keyof typeof START)[]).every((k) => Math.abs(v[k] - START[k]) < 0.01));
    this.redraw();
  }
  /** Turn and tilt by a drag of dx, dy pixels. */
  turn(dx: number, dy: number) {
    this.glide = this.rest = null;
    this.view.turn -= (dx / this.size.w) * 180;
    this.view.tilt = within(this.view.tilt - (dy / this.size.h) * 90, TILT);
    this.changed();
  }
  /** Slide the board along with a drag from one point of the window to another. */
  slide(from: Pt, to: Pt) {
    const [a, b] = [this.ground(from), this.ground(to)];
    if (!a || !b) return;
    this.glide = this.rest = null;
    // Near the horizon a pixel is a long way: never more than a tenth of the board at once.
    const most = Math.max(this.W, this.H) / 10;
    this.view.x += within(a.x - b.x, [-most, most]);
    this.view.z += within(a.y - b.y, [-most, most]);
    this.changed();
  }
  zoom(factor: number) {
    this.glide = this.rest = null;
    this.view.zoom = within(this.view.zoom * factor, ZOOM);
    this.changed();
  }
  reset() {
    this.glide = this.rest = null;
    Object.assign(this.view, START);
    this.changed();
  }

  /** The point of the map under a point of the window, on the board's surface; null above the horizon. */
  private ground(p: Pt): Pt | null {
    this.aim();
    const hit = this.ray(p).ray.intersectPlane(new Plane(new Vector3(0, 1, 0), 0), new Vector3());
    return hit && { x: hit.x + this.W / 2, y: hit.z + this.H / 2 };
  }
  /** Where a point of the map, on the board's surface, comes in the window. */
  spot(p: Pt): Pt {
    this.aim();
    return this.onCanvas(new Vector3(p.x - this.W / 2, 0, p.y - this.H / 2));
  }
  private onCanvas(p: Vector3): Pt {
    const v = p.clone().project(this.camera);
    return { x: ((v.x + 1) / 2) * this.size.w, y: ((1 - v.y) / 2) * this.size.h };
  }
  private ray(p: Pt) {
    const r = new Raycaster();
    r.setFromCamera(new Vector2((p.x / this.size.w) * 2 - 1, 1 - (p.y / this.size.h) * 2), this.camera);
    return r;
  }
  /** What a tap points at: the place of the piece under it, or else the point of the map. */
  pick(p: Pt): Pt | null {
    const ground = this.ground(p);
    const hit = this.ray(p).intersectObjects([...this.pieces.values()].map((q) => q.group), true)[0];
    if (hit) for (const q of this.pieces.values()) if (q.group.children.includes(hit.object)) return q.at;
    return ground;
  }

  /**
   * Slide the board so that these points (h: height above the map) lie in the open part of the window: between
   * `top` and `open` pixels from its top. With `zoom` it also moves back, where they do not fit at this zoom.
   * `settles`: it can go back to where it was (settle).
   */
  reveal(points: (Pt & { h?: number })[], open: number, { top = 0, ms = 320, zoom = false, settles = false } = {}) {
    const EDGE = 8;
    const low = Math.min(open, this.size.h) - EDGE;
    const high = Math.min(top + EDGE, low - 60);
    const from = { ...this.view };
    /** Where the points come on screen, as a box. */
    const box = () => {
      this.aim();
      const seen = points.map((p) => {
        const v = new Vector3(p.x - this.W / 2, p.h ?? 0, p.y - this.H / 2).project(this.camera);
        return { x: ((v.x + 1) / 2) * this.size.w, y: ((1 - v.y) / 2) * this.size.h };
      });
      const [xs, ys] = [seen.map((p) => p.x), seen.map((p) => p.y)];
      return { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
    };
    const shift = (lo: number, hi: number, a: number, b: number) => (hi - lo > b - a ? (a + b) / 2 - (lo + hi) / 2 : lo < a ? a - lo : hi > b ? b - hi : 0);
    // In perspective a step changes the sizes a little: a few rounds come close enough.
    for (let round = 0; round < 4; round++) {
      let b = box();
      const room = Math.min((this.size.w - 2 * EDGE) / (b.right - b.left), (low - high) / (b.bottom - b.top));
      if (zoom && room < 1) {
        this.view.zoom = within(this.view.zoom * room * 0.98, ZOOM);
        b = box();
      }
      const [dx, dy] = [shift(b.left, b.right, EDGE, this.size.w - EDGE), shift(b.top, b.bottom, high, low)];
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) break;
      const mid = { x: (b.left + b.right) / 2, y: (b.top + b.bottom) / 2 };
      const [p, q] = [this.ground(mid), this.ground({ x: mid.x + dx, y: mid.y + dy })];
      if (!p || !q) break;
      this.view.x = within(this.view.x + p.x - q.x, [-this.W / 2, this.W / 2]);
      this.view.z = within(this.view.z + p.y - q.y, [-this.H / 2, this.H / 2]);
    }
    const to = { ...this.view };
    Object.assign(this.view, from);
    this.glide = null;
    if (Math.hypot(to.x - from.x, to.z - from.z) < 0.5 && to.zoom === from.zoom) return;
    if (settles) this.rest ??= from;
    // Without movement on the device, it is there at once.
    if (ms) this.glide = { from, to, since: performance.now(), ms };
    else Object.assign(this.view, to);
    this.onView(false);
    this.redraw();
  }

  /** Back to where the board lay before it made room. */
  settle(ms: number) {
    if (!this.rest) return;
    if (ms) this.glide = { from: { ...this.view }, to: this.rest, since: performance.now(), ms };
    else {
      Object.assign(this.view, this.rest);
      this.settled();
    }
    this.redraw();
  }

  dispose() {
    this.gone = true;
    cancelAnimationFrame(this.frame);
    this.clearAir();
    this.hoist([]);
    for (const id of [...this.pieces.keys()]) this.drop(id);
    for (const m of [this.board, this.marks]) (m?.geometry.dispose(), m?.material.dispose());
    for (const t of this.prints.values()) t.dispose();
    for (const m of this.stuff.values()) m.dispose();
    for (const g of this.shapes.values()) g.dispose();
    this.sun.shadow.map?.dispose();
    this.renderer.dispose();
  }
}
