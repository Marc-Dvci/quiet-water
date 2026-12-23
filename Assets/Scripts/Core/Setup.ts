// Outlining the pool: the wearer faces each corner in turn and pinches.

import { OutlineProblem, Pool, outline } from "./Pool";
import { V3 } from "./Vec3";
import { SETUP, Words, words } from "./Words";

export class Setup {
  readonly points: V3[] = [];
  problem: OutlineProblem | null = null;
  pool: Pool | null = null;

  /** Adds the corner at `p`. After the fourth, the outline is checked; a bad one starts again. */
  add(p: V3): void {
    if (this.pool) return;
    this.problem = null;
    this.points.push(p);
    if (this.points.length < 4) return;
    const r = outline(this.points);
    if (r.pool) this.pool = r.pool;
    else {
      this.problem = r.problem;
      this.points.length = 0;
    }
  }

  reset(): void {
    this.points.length = 0;
    this.problem = null;
    this.pool = null;
  }

  words(): Words {
    if (this.problem) return words(SETUP.problems[this.problem], SETUP.again, SETUP.hint);
    return words(SETUP.title, SETUP.corner(this.points.length + 1), SETUP.hint);
  }
}
