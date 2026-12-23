// The swimmers, drawn from a Core `Pose`. Each body is drawn twice from the same transforms: once faint and aqua, before
// the water, and once in full strength after it. The water's surface writes depth, so it cuts the second one off at the
// waterline: what is above the water is clear, what is under it is a tinted shape.

import { Pose } from "../Core/Swimmers";
import { V3, add, dot, length, normalize, scale, sub, v3 } from "../Core/Vec3";
import { Geo, RGBA, SUN, hex, withAlpha } from "./Geo";
import { makeBuilder } from "./GeoMesh";

export const CAPS: RGBA[] = ["#FF6F59", "#FFD23F", "#9BE564", "#5CC8FF", "#B28DFF", "#F4F6F8"].map((h) => hex(h));
/** Warm and a little dim, so the caps stay the brightest part. The face is a shade lighter than the limbs. */
export const SKIN: RGBA = hex("#D1C3B6");
const FACE: RGBA = hex("#E6DBD1");
const FEATURE: RGBA = hex("#26303A");
/** Bodies seen through the water. */
const UNDER: RGBA = hex("#C4F6FA");
const UNDER_TOP = 0.8;
const UNDER_FEET = 0.5;

const HEAD_R = 11;
const NECK = 17;
export const TORSO_LEN = 45;
export const LEGS_LEN = 60;
const SHOULDER = 17;
const HIP = 7;
const UPPER_ARM = 27;
const FOREARM = 29;
const UP = v3(0, 1, 0);
const TAU = Math.PI * 2;
/** A swimmer in trouble turns on the spot toward whoever could help, to within this many degrees, this fast. */
const FACING = 12;
const TURN_PER_S = 70;

/** Draw order: faint bodies, then the water (Session's main component uses 6 to 8), then what stands above it. */
export const ORDER_UNDER = 4;
export const ORDER_ABOVE = 12;

export const toVec = (p: V3): vec3 => new vec3(p.x, p.y, p.z);
const mixNum = (a: number, b: number, t: number): number => a + (b - a) * t;
const clamp01 = (x: number): number => Math.max(0, Math.min(1, x));

type PartName = "head" | "neck" | "torso" | "upper" | "fore" | "leg";

/** Meshes shared by every swimmer. */
export class FigureMeshes {
  readonly heads: RenderMesh[];
  /** The same heads with the mouth open, for a swimmer in trouble. */
  readonly gasping: RenderMesh[];
  readonly clear: Record<PartName, RenderMesh>;
  readonly faint: Record<PartName, RenderMesh>;

  constructor() {
    this.heads = CAPS.map((cap) => this.make((g) => head(g, FACE, cap, "smile")));
    this.gasping = CAPS.map((cap) => this.make((g) => head(g, FACE, cap, "open")));
    const build = (paint: (len: number, from: number) => RGBA | ((n: V3, p: V3) => RGBA), lit: boolean): Record<PartName, RenderMesh> => ({
      head: this.make((g) => head(g, paint(1, 0) as RGBA, null, null), lit),
      neck: this.make((g) => g.cylinder(v3(0, 0, 0), 5.2, 1, paint(1, 0) as RGBA, 14), lit),
      torso: this.make((g) => torso(g, paint(TORSO_LEN, 0)), lit),
      upper: this.make((g) => limb(g, [[0, -4.6], [2.8, -3.6], [4.3, -1], [4.3, 2.5], [3.5, 10], [3, UPPER_ARM - 2], [2.7, UPPER_ARM + 1.2], [0, UPPER_ARM + 2.9]], paint(1, 0) as RGBA), lit),
      fore: this.make((g) => {
        const c = paint(1, 0) as RGBA;
        limb(g, [[0, -2.9], [2.7, -1.4], [3.1, 2], [2.9, 7], [2, FOREARM - 9], [2, FOREARM - 6]], c);
        hand(g, c);
      }, lit),
      leg: this.make((g) => {
        limb(g, [[0, -4], [6, -2], [7.4, 3], [6.8, 14], [5.2, 28], [4.8, 36], [3.4, LEGS_LEN - 8], [3.4, LEGS_LEN - 5], [0, LEGS_LEN - 2]], paint(LEGS_LEN, TORSO_LEN));
        g.capsule(v3(0, -(LEGS_LEN - 4), 0), v3(0, -(LEGS_LEN - 3), -9), 3, paint(LEGS_LEN, TORSO_LEN), 3, 10);
      }, lit),
    });
    this.clear = build(() => SKIN, true);
    const whole = TORSO_LEN + LEGS_LEN;
    this.faint = build((len, from) => (len === 1 ? withAlpha(UNDER, UNDER_TOP) : (_n, p) => withAlpha(UNDER, mixNum(UNDER_TOP, UNDER_FEET, clamp01((from - p.y) / whole)))), true);
  }

  private make(fill: (g: Geo) => void, lit = true): RenderMesh {
    const g = new Geo();
    if (lit) g.light = { dir: SUN.dir, ambient: 0.76 };
    fill(g);
    return makeBuilder(g).getMesh();
  }
}

/** A tapered limb hanging from the origin down -y: `profile` is [radius, distance down]. */
function limb(g: Geo, profile: [number, number][], paint: RGBA | ((n: V3, p: V3) => RGBA)): void {
  g.lathe(v3(0, 0, 0), v3(0, -1, 0), profile, paint, 14);
}

/** An open hand at the end of the forearm, flat along z. */
function hand(g: Geo, paint: RGBA): void {
  const from = g.count;
  const mid = -(FOREARM - 0.5);
  g.sphere(v3(0, 0, 0), 1, paint, 8, 16);
  for (let i = from; i < g.count; i++) {
    const o = i * 10;
    g.data[o] *= 4.2;
    g.data[o + 1] = mid + 8 * g.data[o + 1];
    g.data[o + 2] *= 1.7;
  }
}

/** Rotation of a part that hangs down -y, so that it lies along `dir` with its flat side toward `palm`. */
function lie(dir: V3, palm: V3): quat {
  const d = normalize(dir);
  let z = sub(palm, scale(d, dot(palm, d)));
  if (length(z) < 1e-3) z = Math.abs(d.y) < 0.9 ? UP : v3(1, 0, 0);
  return quat.lookAt(toVec(normalize(z)), toVec(scale(d, -1)));
}

/** The head faces -z. The cap is a dome over the top two thirds, higher over the brow than at the nape. */
function head(g: Geo, skin: RGBA, cap: RGBA | null, mouth: "smile" | "open" | null): void {
  g.sphere(v3(0, 0, 0), HEAD_R, skin, 14, 22);
  if (cap) {
    const axis = normalize(v3(0, 0.9, 0.44));
    const from = Math.asin(0.1);
    const R = HEAD_R + 0.7;
    const profile: [number, number][] = [[HEAD_R * Math.cos(from) - 0.3, R * Math.sin(from)]];
    for (let k = 0; k <= 9; k++) {
      const a = mixNum(from, Math.PI / 2, k / 9);
      profile.push([k === 9 ? 0 : R * Math.cos(a), R * Math.sin(a)]);
    }
    g.lathe(v3(0, 0, 0), axis, profile, cap, 26);
  }
  if (!mouth) return;
  const on = (latDeg: number, lonDeg: number, r: number): void => {
    const la = (latDeg * Math.PI) / 180;
    const lo = (lonDeg * Math.PI) / 180;
    const n = v3(Math.sin(lo) * Math.cos(la), Math.sin(la), -Math.cos(lo) * Math.cos(la));
    g.disc(scale(n, HEAD_R + 0.12), r, n, FEATURE, 14);
  };
  on(1, -21, 1.7);
  on(1, 21, 1.7);
  if (mouth === "open") on(-34, 0, 2.5);
  else for (const lon of [-16, -12, -8, -4, 0, 4, 8, 12, 16]) on(-35 + 0.026 * lon * lon, lon, 0.62);
  g.sphere(v3(0, -2.4, -HEAD_R - 0.1), 1.6, skin, 6, 10);
}

/** Shoulders at the origin, hips `TORSO_LEN` down -y. Broad across x, flatter along z. */
function torso(g: Geo, paint: RGBA | ((n: V3, p: V3) => RGBA)): void {
  const from = g.count;
  g.lathe(
    v3(0, 0, 0),
    v3(0, -1, 0),
    [[0, -5.5], [5, -5], [8, -3.6], [11.5, -1], [13, 4], [12.8, 12], [10.6, 25], [11.2, 33], [12.2, 40], [10.5, 46], [6, 49], [0, 50]],
    paint,
    20,
  );
  // An ellipse across the body, rounder where the neck starts.
  for (let i = from; i < g.count; i++) {
    const o = i * 10;
    const k = clamp01((5 - g.data[o + 1]) / 5);
    g.data[o] *= mixNum(1, 1.42, k);
    g.data[o + 2] *= mixNum(1, 0.82, k);
  }
}

interface Pair {
  above: SceneObject | null;
  under: SceneObject;
}

function part(parent: SceneObject, name: string, mesh: RenderMesh, mat: Material, order: number): RenderMeshVisual {
  const so = global.scene.createSceneObject(name);
  so.setParent(parent);
  const r = so.createComponent("Component.RenderMeshVisual") as RenderMeshVisual;
  r.mesh = mesh;
  r.mainMaterial = mat;
  r.renderOrder = order;
  return r;
}

/** Middle joint of a two-part limb from `a` to `b`, bent toward `pole`; returns the end it can reach too. */
function bend(a: V3, b: V3, l1: number, l2: number, pole: V3): { mid: V3; end: V3 } {
  const d0 = sub(b, a);
  const dir = normalize(d0);
  const d = Math.max(Math.abs(l1 - l2) + 1, Math.min(l1 + l2 - 0.5, length(d0)));
  const along = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  const off = Math.sqrt(Math.max(0, l1 * l1 - along * along));
  const side = normalize(sub(pole, scale(dir, dot(pole, dir))));
  return { mid: add(a, add(scale(dir, along), scale(side, off))), end: add(a, scale(dir, d)) };
}

/** One swimmer's scene objects. */
export class Figure {
  readonly root: SceneObject;
  private readonly headAbove: RenderMeshVisual;
  private readonly parts: Record<string, Pair> = {};
  private look = "";
  private hands: V3[] | null = null;
  private arms = "";
  /** How far the figure has turned away from the pose's own heading, degrees. */
  private turned = 0;
  /** Where the top of the head is. */
  headTop = v3(0, 0, 0);
  /** Middles of the parts above or near the surface, for keeping words off the swimmer. */
  readonly body: V3[] = [];

  constructor(
    parent: SceneObject,
    readonly id: number,
    private readonly meshes: FigureMeshes,
    clear: Material,
    faint: Material,
  ) {
    this.root = global.scene.createSceneObject("Swimmer " + id);
    this.root.setParent(parent);
    const pair = (name: string, p: PartName, above: boolean): Pair => {
      const under = part(this.root, name + " under", meshes.faint[p], faint, ORDER_UNDER).getSceneObject();
      const top = above ? part(this.root, name, meshes.clear[p], clear, ORDER_ABOVE).getSceneObject() : null;
      const both = { above: top, under };
      this.parts[name] = both;
      return both;
    };
    for (const s of ["Left leg", "Right leg"]) pair(s, "leg", false);
    pair("Torso", "torso", true);
    pair("Neck", "neck", true);
    for (const s of ["Right", "Left"]) {
      pair(s + " upper arm", "upper", true);
      pair(s + " forearm", "fore", true);
    }
    this.headAbove = (pair("Head", "head", true).above as SceneObject).getComponent("Component.RenderMeshVisual") as RenderMeshVisual;
  }

  private put(name: string, at: V3, rot: quat, size?: vec3): void {
    const p = this.parts[name];
    for (const so of [p.above, p.under]) {
      if (!so) continue;
      const t = so.getTransform();
      t.setWorldPosition(toVec(at));
      t.setWorldRotation(rot);
      if (size) t.setLocalScale(size);
    }
  }

  /** The way the figure faces. In trouble it turns slowly toward the watcher, so its face and both arms can be seen. */
  private heading(p: Pose, eye: V3, dt: number): number {
    const wrap = (a: number): number => ((((a + 180) % 360) + 360) % 360) - 180;
    let goal = 0;
    let rate = 220;
    if (this.arms === "") this.turned = 0;
    if (p.arms === "press") {
      // Measured from the turn so far, so a small step of the watcher never sends the swimmer the long way round.
      const off = this.turned + wrap((Math.atan2(p.pos.x - eye.x, p.pos.z - eye.z) * 180) / Math.PI - p.yawDeg - this.turned);
      goal = Math.sign(off) * Math.max(0, Math.abs(off) - FACING);
      rate = TURN_PER_S;
    }
    this.turned += Math.max(-rate * dt, Math.min(rate * dt, goal - this.turned));
    return p.yawDeg + this.turned;
  }

  /** Draws the pose, seen from `eye`, `dt` seconds of Lens time after the last one. */
  draw(p: Pose, eye: V3, dt: number): void {
    const look = p.cap + (p.arms === "press" ? " open" : " smile");
    if (look !== this.look) {
      this.look = look;
      this.headAbove.mesh = (p.arms === "press" ? this.meshes.gasping : this.meshes.heads)[((p.cap % CAPS.length) + CAPS.length) % CAPS.length];
    }
    const water = p.pos.y;
    const yaw = (this.heading(p, eye, dt) * Math.PI) / 180;
    const F = v3(-Math.sin(yaw), 0, -Math.cos(yaw));
    const R = v3(Math.cos(yaw), 0, -Math.sin(yaw));
    // 0 lying at the surface, 1 upright; 0 to 1 as the head tips back.
    const t = clamp01((p.upright - 0.2) / 0.65);
    const back = clamp01(p.tiltDeg / 35);
    const phi = ((7 + 83 * t) * Math.PI) / 180;
    // Body axis from the head to the feet, and the belly side.
    const b = add(scale(F, -Math.cos(phi)), scale(UP, -Math.sin(phi)));
    const nb = add(scale(F, Math.sin(phi)), scale(UP, -Math.cos(phi)));

    // Tipped back, the crown goes under and the face comes up: the middle of the head sits at the surface, sunk
    // between shoulders that are just at the waterline.
    const headY = p.headUp - HEAD_R + 10 * back;
    const S = add(p.pos, scale(b, NECK * (1 - t)));
    S.y = water + mixNum(mixNum(-7, 2, t), 0.5 * headY, back);
    const C = add(add(p.pos, scale(F, -5 * back)), v3(0, headY, 0));
    this.headTop = add(C, v3(0, HEAD_R, 0));
    const pitch = (-(1 - t) * 52 + p.tiltDeg * 1.4) * (Math.PI / 180);
    this.put("Head", C, quat.angleAxis(yaw, vec3.up()).multiply(quat.angleAxis(pitch, vec3.right())));

    const bodyRot = quat.lookAt(toVec(scale(nb, -1)), toVec(scale(b, -1)));
    this.put("Torso", S, bodyRot);
    const throat = sub(C, S);
    this.put("Neck", S, quat.rotationFromTo(vec3.up(), toVec(normalize(throat))), new vec3(1, Math.max(1, length(throat)), 1));
    const beat = TAU * p.armPhase;
    const kick = p.arms === "stroke" ? 13 * Math.sin(3 * beat) : p.arms === "splash" ? 16 * Math.sin(beat) : p.arms === "press" ? 5 * Math.sin(beat) : 0;
    for (const s of [1, -1]) {
      const hip = add(add(S, scale(b, TORSO_LEN - 3)), scale(R, HIP * s));
      this.put(s > 0 ? "Right leg" : "Left leg", hip, bodyRot.multiply(quat.angleAxis(((kick * s) * Math.PI) / 180, vec3.right())));
    }

    // Hands first, then the elbow between shoulder and hand.
    const fresh = !this.hands || this.arms === "";
    this.arms = p.arms;
    this.body.length = 0;
    this.body.push(C, S);
    const hands: V3[] = [];
    for (let k = 0; k < 2; k++) {
      const s = k === 0 ? 1 : -1;
      const J = add(S, scale(R, SHOULDER * s));
      let H: V3;
      let pole: V3;
      if (p.arms === "press") {
        // Out to the sides at the surface, pressing down and coming up again. Never a wave, never forward.
        H = add(add(J, scale(R, 52 * s)), scale(F, 12));
        H.y = water + 2 + 6 * Math.cos(beat);
        pole = add(scale(UP, 0.35), scale(F, -0.8));
      } else if (p.arms === "splash") {
        // Both hands come up and slap the water in front.
        H = add(add(S, scale(R, 30 * s)), scale(F, 34));
        H.y = water + 1 + 27 * Math.pow(0.5 + 0.5 * Math.cos(beat), 1.3);
        pole = add(scale(R, s), scale(UP, -0.35));
      } else if (p.arms === "hold") {
        H = add(add(S, scale(R, 15 * s)), scale(F, 51));
        H.y = water + 14;
        pole = add(scale(R, s), scale(UP, -0.8));
      } else {
        // Front crawl: reach, pull under the body, then out of the water and over, elbow high.
        const a = beat + Math.PI * k;
        const c = Math.cos(a);
        const n = Math.sin(a);
        H = add(add(J, scale(F, 47 * c)), scale(R, s * (2 + (n < 0 ? -14 * n : 0))));
        H.y = water + (n > 0 ? -4 - 32 * n : -4 - 30 * n);
        pole = add(scale(UP, 0.7 - 0.7 * n), scale(R, 0.7 * s));
      }
      // A change of stroke eases over a few frames.
      const rel = sub(H, J);
      const prev = this.hands ? this.hands[k] : rel;
      const eased = fresh ? rel : add(prev, scale(sub(rel, prev), 0.4));
      hands.push(eased);
      const arm = bend(J, add(J, eased), UPPER_ARM, FOREARM, pole);
      const name = s > 0 ? "Right" : "Left";
      const palm = add(UP, scale(F, 0.35));
      this.put(name + " upper arm", J, lie(sub(arm.mid, J), palm));
      this.put(name + " forearm", arm.mid, lie(sub(arm.end, arm.mid), palm));
      this.body.push(arm.mid, arm.end);
    }
    this.hands = hands;
  }
}
