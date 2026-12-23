// The watch: the wearer looks after the real pool, and the Lens marks the water they have not looked at.
// Safe Kids Worldwide asks for one adult "Water Watcher" at a time, handing over in periods such as 15 minutes.

import { Coverage, CoverageOptions, Mark, RimMark } from "./Coverage";
import { Places } from "./Places";
import { Pool } from "./Pool";
import { V3 } from "./Vec3";
import { WATCH, Words, words } from "./Words";

export const START_WORDS_S = 6;
export const HAND_OVER_AFTER_S = 15 * 60;
export const HAND_OVER_WORDS_S = 12;

export interface WatchView {
  elapsed: number;
  marks: Mark[];
  rim: RimMark[];
  pointer: V3 | null;
  words: Words | null;
}

export interface WatchSummary {
  seconds: number;
  /** Longest wait of every cell, seconds, for the map shown at the end. */
  gaps: number[];
  longest: number;
  place: string;
  words: Words;
}

export class Watch {
  readonly coverage: Coverage;
  readonly places: Places;
  private eye: V3;
  private fwd: V3;

  constructor(
    readonly pool: Pool,
    watcherEye: V3,
    opts: Partial<CoverageOptions> = {},
  ) {
    this.coverage = new Coverage(pool, opts);
    this.places = new Places(pool, watcherEye);
    this.eye = watcherEye;
    this.fwd = { x: 0, y: 0, z: -1 };
  }

  get elapsed(): number {
    return this.coverage.t;
  }

  update(dt: number, eye: V3, fwd: V3): void {
    this.eye = eye;
    this.fwd = fwd;
    this.coverage.update(dt, eye, fwd);
  }

  view(): WatchView {
    const t = this.coverage.t;
    let w: Words | null = null;
    if (t < START_WORDS_S) w = words(WATCH.startTitle, WATCH.startDetail);
    const sinceHandOver = t - HAND_OVER_AFTER_S * Math.floor(t / HAND_OVER_AFTER_S);
    if (t >= HAND_OVER_AFTER_S && sinceHandOver < HAND_OVER_WORDS_S)
      w = words(WATCH.handOverTitle(Math.round((HAND_OVER_AFTER_S * Math.floor(t / HAND_OVER_AFTER_S)) / 60)), WATCH.handOverDetail);
    return {
      elapsed: t,
      marks: this.coverage.marks(),
      rim: this.coverage.rim(),
      pointer: this.coverage.pointer(this.eye, this.fwd),
      words: w,
    };
  }

  summary(): WatchSummary {
    const worst = this.coverage.worst(this.places);
    const seconds = this.coverage.t;
    const detail = worst.seconds >= 10 ? WATCH.summaryLongest(worst.seconds, worst.place) : WATCH.summaryNone;
    return {
      seconds,
      gaps: this.coverage.gaps(),
      longest: worst.seconds,
      place: worst.place,
      words: words(WATCH.summaryTitle(seconds), detail),
    };
  }
}
