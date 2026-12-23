// Names a part of the pool the way the watcher sees it from where they stood: "far left corner", "middle".

import { Pool } from "./Pool";
import { V3, cross, dot, flat, normalize, sub, UP } from "./Vec3";

const ROWS = ["near", "middle", "far"] as const;
const COLS = ["left", "centre", "right"] as const;

const NAMES: Record<string, string> = {
  "near left": "near left corner",
  "near centre": "near side",
  "near right": "near right corner",
  "middle left": "left end",
  "middle centre": "middle",
  "middle right": "right end",
  "far left": "far left corner",
  "far centre": "far side",
  "far right": "far right corner",
};

export class Places {
  private readonly ahead: V3;
  private readonly right: V3;
  private readonly lo: [number, number];
  private readonly hi: [number, number];

  constructor(
    pool: Pool,
    private readonly watcher: V3,
  ) {
    let ahead = normalize(flat(sub(pool.centre, watcher)));
    if (ahead.x === 0 && ahead.z === 0) ahead = pool.v;
    this.ahead = ahead;
    this.right = normalize(cross(ahead, UP));
    const a = pool.corners.map((c) => dot(sub(c, watcher), this.ahead));
    const r = pool.corners.map((c) => dot(sub(c, watcher), this.right));
    this.lo = [Math.min(...a), Math.min(...r)];
    this.hi = [Math.max(...a), Math.max(...r)];
  }

  /** Row and column in thirds, 0 to 2. */
  third(p: V3): { row: number; col: number } {
    const a = dot(sub(p, this.watcher), this.ahead);
    const r = dot(sub(p, this.watcher), this.right);
    const f = (x: number, lo: number, hi: number) => Math.max(0, Math.min(2, Math.floor(((x - lo) / Math.max(1, hi - lo)) * 3)));
    return { row: f(a, this.lo[0], this.hi[0]), col: f(r, this.lo[1], this.hi[1]) };
  }

  name(p: V3): string {
    const { row, col } = this.third(p);
    return NAMES[`${ROWS[row]} ${COLS[col]}`];
  }
}
