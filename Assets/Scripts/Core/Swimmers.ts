// The practice swimmers. Swimmers at play move about and splash. A swimmer in trouble does what drowning
// really looks like: upright, head low and tilted back, arms pressing down at the sides, no headway, no splash,
// no sound. Every swimmer who gets into trouble is helped to the edge.

import { Rand, between } from "./Random";
import { Pool, contains, nearestEdgePoint, toGrid, toWorld } from "./Pool";
import { V3, angleDeg, sub } from "./Vec3";

export type Mode = "play" | "quiet" | "helped" | "resting";
export type Arms = "stroke" | "splash" | "press" | "hold";

export interface Pose {
  id: number;
  /** Where the swimmer is, at water height. */
  pos: V3;
  /** Direction the swimmer faces, as a yaw in degrees (0 faces -z, as the camera does). */
  yawDeg: number;
  mode: Mode;
  /** 0 lying flat to swim, 1 upright in the water. */
  upright: number;
  /** Height of the top of the head above the water, cm. */
  headUp: number;
  /** Head tilted back, degrees. */
  tiltDeg: number;
  arms: Arms;
  /** Where the arms are in their cycle, 0 to 1. */
  armPhase: number;
  /** Swim cap colour, an index the Lens maps to a colour. */
  cap: number;
}

export interface Splash {
  id: number;
  pos: V3;
  /** 0.4 for a stroke, 1 for play splashing. */
  size: number;
}

interface Swimmer {
  id: number;
  u: number;
  v: number;
  heading: number;
  mode: Mode;
  activity: "swim" | "splash";
  target: { u: number; v: number };
  activityLeft: number;
  nextSplash: number;
  phase: number;
  modeT: number;
  upright: number;
  headUp: number;
  rest: { u: number; v: number; heading: number } | null;
  cap: number;
}

export const SWIM_SPEED = 35;
export const HELP_SPEED = 60;
const EDGE_MARGIN = 70;
const SPACING = 150;

export class Pod {
  private readonly list: Swimmer[] = [];
  private events: Splash[] = [];

  constructor(
    private readonly pool: Pool,
    count: number,
    private readonly rand: Rand,
  ) {
    for (let id = 0; id < count; id++) {
      const at = this.freePoint(SPACING + 30);
      this.list.push({
        id,
        u: at.u,
        v: at.v,
        heading: between(rand, -Math.PI, Math.PI),
        mode: "play",
        activity: "swim",
        target: this.freePoint(SPACING),
        activityLeft: 0,
        nextSplash: between(rand, 0.2, 1.2),
        phase: rand(),
        modeT: 0,
        upright: 0.2,
        headUp: 14,
        rest: null,
        cap: id % 6,
      });
    }
  }

  get count(): number {
    return this.list.length;
  }

  /** A point over the water, away from the edge and from every other swimmer. */
  private freePoint(spacing: number): { u: number; v: number } {
    let best = { u: this.pool.sizeU / 2, v: this.pool.sizeV / 2 };
    let bestGap = -1;
    for (let k = 0; k < 40; k++) {
      const u = between(this.rand, EDGE_MARGIN, Math.max(EDGE_MARGIN, this.pool.sizeU - EDGE_MARGIN));
      const v = between(this.rand, EDGE_MARGIN, Math.max(EDGE_MARGIN, this.pool.sizeV - EDGE_MARGIN));
      if (!contains(this.pool, toWorld(this.pool, u, v), EDGE_MARGIN * 0.8)) continue;
      const gap = Math.min(
        Infinity,
        ...this.list.flatMap((s) => [Math.hypot(s.u - u, s.v - v), s.activity === "swim" ? Math.hypot(s.target.u - u, s.target.v - v) : Infinity]),
      );
      if (gap >= spacing) return { u, v };
      if (gap > bestGap) {
        bestGap = gap;
        best = { u, v };
      }
    }
    return best;
  }

  update(dt: number): Splash[] {
    this.events = [];
    for (const s of this.list) this.step(s, dt);
    return this.events;
  }

  private approach(cur: number, goal: number, rate: number, dt: number): number {
    return goal + (cur - goal) * Math.exp(-rate * dt);
  }

  private turnTo(s: Swimmer, goalHeading: number, dt: number, degPerS: number): number {
    let d = goalHeading - s.heading;
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    const max = ((degPerS * Math.PI) / 180) * dt;
    s.heading += Math.max(-max, Math.min(max, d));
    return Math.abs(d);
  }

  private step(s: Swimmer, dt: number): void {
    s.modeT += dt;
    if (s.mode === "play") {
      s.activityLeft -= dt;
      s.nextSplash -= dt;
      if (s.activity === "swim") {
        const du = s.target.u - s.u;
        const dv = s.target.v - s.v;
        const dist = Math.hypot(du, dv);
        const off = this.turnTo(s, Math.atan2(dv, du), dt, 100);
        const speed = SWIM_SPEED * Math.max(0.2, Math.cos(Math.min(off, Math.PI / 2)));
        const stepLen = Math.min(dist, speed * dt);
        s.u += Math.cos(s.heading) * stepLen;
        s.v += Math.sin(s.heading) * stepLen;
        s.phase = (s.phase + 0.9 * dt) % 1;
        s.upright = this.approach(s.upright, 0.2, 3, dt);
        s.headUp = this.approach(s.headUp, 14, 3, dt);
        if (s.nextSplash <= 0) {
          this.events.push({ id: s.id, pos: this.world(s), size: 0.4 });
          s.nextSplash = between(this.rand, 0.6, 1.4);
        }
        if (dist < 30) {
          if (this.rand() < 0.35) {
            s.activity = "splash";
            s.activityLeft = between(this.rand, 2, 4);
          } else {
            s.target = this.freePoint(SPACING);
          }
        }
      } else {
        s.phase = (s.phase + 2 * dt) % 1;
        s.upright = this.approach(s.upright, 0.9, 3, dt);
        s.headUp = this.approach(s.headUp, 30, 3, dt);
        if (s.nextSplash <= 0) {
          this.events.push({ id: s.id, pos: this.world(s), size: 1 });
          s.nextSplash = between(this.rand, 0.3, 0.6);
        }
        if (s.activityLeft <= 0) {
          s.activity = "swim";
          s.target = this.freePoint(SPACING);
        }
      }
    } else if (s.mode === "quiet") {
      s.phase = (s.phase + 0.8 * dt) % 1;
      s.upright = this.approach(s.upright, 1, 2.5, dt);
      s.headUp = this.approach(s.headUp, 4, 2, dt);
    } else if (s.mode === "helped" && s.rest) {
      const du = s.rest.u - s.u;
      const dv = s.rest.v - s.v;
      const dist = Math.hypot(du, dv);
      this.turnTo(s, Math.atan2(dv, du), dt, 180);
      const stepLen = Math.min(dist, HELP_SPEED * dt);
      s.u += (du / Math.max(dist, 1e-6)) * stepLen;
      s.v += (dv / Math.max(dist, 1e-6)) * stepLen;
      s.phase = (s.phase + 1 * dt) % 1;
      s.upright = this.approach(s.upright, 0.5, 3, dt);
      s.headUp = this.approach(s.headUp, 18, 3, dt);
      if (dist < 5) {
        s.mode = "resting";
        s.modeT = 0;
      }
    } else if (s.mode === "resting") {
      if (s.rest) this.turnTo(s, s.rest.heading, dt, 180);
      s.upright = this.approach(s.upright, 1, 3, dt);
      s.headUp = this.approach(s.headUp, 32, 3, dt);
    }
  }

  private world(s: Swimmer): V3 {
    return toWorld(this.pool, s.u, s.v);
  }

  /** Swimmer `id` gets into trouble. */
  quiet(id: number): void {
    const s = this.list[id];
    if (!s || s.mode !== "play") return;
    s.mode = "quiet";
    s.modeT = 0;
  }

  /** Swimmer `id` is helped to the nearest edge, where they hold on. */
  help(id: number): void {
    const s = this.list[id];
    if (!s || (s.mode !== "quiet" && s.mode !== "play")) return;
    const here = this.world(s);
    const edge = nearestEdgePoint(this.pool, here);
    const inward = sub(here, edge.point);
    const len = Math.hypot(inward.x, inward.z) || 1;
    const restWorld = { x: edge.point.x + (inward.x / len) * 45, y: here.y, z: edge.point.z + (inward.z / len) * 45 };
    const g = toGrid(this.pool, restWorld);
    const toEdge = toGrid(this.pool, edge.point);
    s.rest = { u: g.u, v: g.v, heading: Math.atan2(toEdge.v - g.v, toEdge.u - g.u) };
    s.mode = "helped";
    s.modeT = 0;
  }

  mode(id: number): Mode {
    return this.list[id].mode;
  }

  position(id: number): V3 {
    return this.world(this.list[id]);
  }

  /** The playing swimmer furthest from where the head is facing. */
  furthestFromView(eye: V3, fwd: V3): number {
    let best = -1;
    let bestAngle = -1;
    for (const s of this.list) {
      if (s.mode !== "play") continue;
      const a = angleDeg(fwd, sub(this.world(s), eye));
      if (a > bestAngle) {
        bestAngle = a;
        best = s.id;
      }
    }
    return best;
  }

  poses(): Pose[] {
    return this.list.map((s) => {
      const p = this.world(s);
      const dir = {
        x: this.pool.u.x * Math.cos(s.heading) + this.pool.v.x * Math.sin(s.heading),
        z: this.pool.u.z * Math.cos(s.heading) + this.pool.v.z * Math.sin(s.heading),
      };
      const yawDeg = (Math.atan2(-dir.x, -dir.z) * 180) / Math.PI;
      const quiet = s.mode === "quiet";
      const bob = quiet ? 3 * Math.sin(2 * Math.PI * s.phase) : 0;
      return {
        id: s.id,
        pos: p,
        yawDeg,
        mode: s.mode,
        upright: s.upright,
        headUp: s.headUp + bob,
        tiltDeg: quiet ? 35 * Math.min(1, s.modeT) : 0,
        arms: quiet ? "press" : s.mode === "resting" ? "hold" : s.mode === "play" && s.activity === "splash" ? "splash" : "stroke",
        armPhase: s.phase,
        cap: s.cap,
      };
    });
  }
}
