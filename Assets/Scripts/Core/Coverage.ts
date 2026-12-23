// The map of water the watcher has not looked at. Each cell keeps the last time it sat inside the cone round
// the head's direction. Water left for 10 seconds is marked, and the mark grows until it is looked at again.
// It never says the water is safe: it only says where nobody has looked.

import { LOOK_CONE_DEG, MAX_TURN_DEG_PER_S, inCone, turnRate } from "./Gaze";
import { Places } from "./Places";
import { Pool } from "./Pool";
import { V3, add, angleDeg, dot, scale, sub, v3 } from "./Vec3";

/** Water not looked at for this long is marked, seconds. The lifeguards' rule is to scan the whole zone every 10 s. */
export const UNWATCHED_AFTER_S = 10;
/** A mark reaches full strength after this long, seconds. */
export const FULL_MARK_AFTER_S = 20;
/** An arrow points to marked water out of view once it has waited this long, seconds. */
export const POINT_AFTER_S = 12;
/** Half the view of the display, near enough, degrees. */
export const VIEW_HALF_DEG = 15;

export interface CoverageOptions {
  coneDeg: number;
  maxTurnDegPerS: number;
}

export interface Mark {
  cell: number;
  /** Seconds since this water was looked at. */
  age: number;
  /** 0.25 when the mark appears, 1 at full strength. */
  strength: number;
}

export interface Region {
  cells: number[];
  centre: V3;
  /** The longest wait of any cell in it, seconds. */
  age: number;
  strength: number;
  areaM2: number;
}

export interface RimMark {
  edge: number;
  /** Stretch of the edge to light, 0 to 1 from its first corner. */
  from: number;
  to: number;
  strength: number;
}

export function markStrength(age: number): number {
  if (age < UNWATCHED_AFTER_S) return 0;
  const k = Math.min(1, (age - UNWATCHED_AFTER_S) / (FULL_MARK_AFTER_S - UNWATCHED_AFTER_S));
  return 0.25 + 0.75 * k;
}

export class Coverage {
  private readonly seen: number[];
  private readonly longest: number[];
  private readonly byGrid = new Map<string, number>();
  private prevFwd: V3 | null = null;
  private readonly opts: CoverageOptions;
  /** Seconds since the watch began. */
  t = 0;
  /** Seconds during which some water was marked. */
  markedTime = 0;

  constructor(
    readonly pool: Pool,
    opts: Partial<CoverageOptions> = {},
  ) {
    this.opts = { coneDeg: LOOK_CONE_DEG, maxTurnDegPerS: MAX_TURN_DEG_PER_S, ...opts };
    this.seen = pool.cells.map(() => 0);
    this.longest = pool.cells.map(() => 0);
    pool.cells.forEach((c) => this.byGrid.set(`${c.i},${c.j}`, c.index));
  }

  /** One frame: the time step, where the eye is and where the head faces. */
  update(dt: number, eye: V3, fwd: V3): void {
    const before = this.marks().length > 0;
    this.t += dt;
    if (before) this.markedTime += dt;
    const rate = this.prevFwd ? turnRate(this.prevFwd, fwd, dt) : 0;
    this.prevFwd = fwd;
    if (rate > this.opts.maxTurnDegPerS) return;
    for (const c of this.pool.cells) {
      if (inCone(eye, fwd, c.center, this.opts.coneDeg)) {
        this.longest[c.index] = Math.max(this.longest[c.index], this.t - this.seen[c.index]);
        this.seen[c.index] = this.t;
      }
    }
  }

  age(cell: number): number {
    return this.t - this.seen[cell];
  }

  /** The longest this water has gone without a look, the current wait included. */
  longestGap(cell: number): number {
    return Math.max(this.longest[cell], this.age(cell));
  }

  marks(): Mark[] {
    const out: Mark[] = [];
    for (let k = 0; k < this.seen.length; k++) {
      const age = this.age(k);
      if (age >= UNWATCHED_AFTER_S) out.push({ cell: k, age, strength: markStrength(age) });
    }
    return out;
  }

  /** Cells of `set` grouped into patches that touch side by side, largest first. */
  private patches(set: Set<number>): number[][] {
    const done = new Set<number>();
    const out: number[][] = [];
    for (const start of set) {
      if (done.has(start)) continue;
      const cells: number[] = [];
      const stack = [start];
      done.add(start);
      while (stack.length) {
        const k = stack.pop() as number;
        cells.push(k);
        const { i, j } = this.pool.cells[k];
        for (const [di, dj] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ]) {
          const n = this.byGrid.get(`${i + di},${j + dj}`);
          if (n !== undefined && set.has(n) && !done.has(n)) {
            done.add(n);
            stack.push(n);
          }
        }
      }
      out.push(cells.sort((a, b) => a - b));
    }
    return out.sort((a, b) => b.length - a.length || a[0] - b[0]);
  }

  private middle(cells: number[]): V3 {
    const sum = cells.reduce((s, k) => add(s, this.pool.cells[k].center), v3(0, 0, 0));
    return scale(sum, 1 / cells.length);
  }

  /** Marked water grouped into connected patches, largest first. */
  regions(): Region[] {
    const marked = new Set(this.marks().map((m) => m.cell));
    return this.patches(marked)
      .map((cells) => {
        const age = Math.max(...cells.map((k) => this.age(k)));
        return {
          cells,
          centre: this.middle(cells),
          age,
          strength: markStrength(age),
          areaM2: (cells.length * this.pool.cellU * this.pool.cellV) / 10000,
        };
      })
      .sort((a, b) => b.cells.length - a.cells.length || b.age - a.age);
  }

  /** For each marked patch, the stretch of the nearest pool edge to light beside it. */
  rim(): RimMark[] {
    return this.regions().map((r) => {
      let best = 0;
      let bestDist = Infinity;
      this.pool.edges.forEach((e, k) => {
        const d = sub(e.b, e.a);
        const t = Math.max(0, Math.min(1, dot(sub(r.centre, e.a), d) / dot(d, d)));
        const p = add(e.a, scale(d, t));
        const dist = Math.hypot(r.centre.x - p.x, r.centre.z - p.z);
        if (dist < bestDist) {
          bestDist = dist;
          best = k;
        }
      });
      const e = this.pool.edges[best];
      const d = sub(e.b, e.a);
      const ts = r.cells.map((k) => dot(sub(this.pool.cells[k].center, e.a), d) / dot(d, d));
      const half = Math.max(this.pool.cellU, this.pool.cellV) / 2 / e.length;
      return {
        edge: best,
        from: Math.max(0, Math.min(...ts) - half),
        to: Math.min(1, Math.max(...ts) + half),
        strength: r.strength,
      };
    });
  }

  /** Where an arrow at the edge of view should point: the largest marked patch, when none of it is in view. */
  pointer(eye: V3, fwd: V3): V3 | null {
    const r = this.regions().find((g) => g.age >= POINT_AFTER_S);
    if (!r) return null;
    const inView = r.cells.some((k) => angleDeg(fwd, sub(this.pool.cells[k].center, eye)) <= VIEW_HALF_DEG);
    return inView ? null : r.centre;
  }

  /** The water that waited longest over the whole watch: the longest gap, and where it was. Cells within a
   * second of the longest count together; when they form separate patches, the largest one is named. */
  worst(places?: Places): { seconds: number; centre: V3; place: string } {
    const gaps = this.gaps();
    const seconds = Math.max(...gaps);
    const tied = new Set(this.pool.cells.filter((c) => gaps[c.index] >= seconds - 1).map((c) => c.index));
    const centre = this.middle(this.patches(tied)[0]);
    return { seconds, centre, place: places ? places.name(centre) : "" };
  }

  /** Longest wait of every cell, for the map shown at the end of a watch. */
  gaps(): number[] {
    return this.seen.map((_, k) => this.longestGap(k));
  }
}
