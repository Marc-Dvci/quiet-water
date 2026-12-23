// Practice: swimmers play in the wearer's own pool, and one of them goes quiet. The wearer pinches the swimmer
// who needs help. Afterwards the Lens shows where the wearer was looking while it happened.

import { LOOK_CONE_DEG, hitWater, inCone } from "./Gaze";
import { VIEW_HALF_DEG } from "./Coverage";
import { Pool } from "./Pool";
import { Rand, between } from "./Random";
import { Pod, Pose, Splash } from "./Swimmers";
import { V3, angleDeg, sub } from "./Vec3";
import { DRILL, Words, secs, words } from "./Words";

export type DrillPhase = "watching" | "found" | "revealed" | "replay" | "lesson" | "results";

export interface DrillOptions {
  rounds: number;
  swimmers: number;
  /** A swimmer goes quiet between these two times into a round, seconds. */
  quietMin: number;
  quietMax: number;
  /** A drowning person struggles at the surface for 20 to 60 s. Unfound by then, the Lens shows them. */
  revealAfter: number;
}

export const DRILL_DEFAULTS: DrillOptions = { rounds: 3, swimmers: 4, quietMin: 8, quietMax: 16, revealAfter: 20 };

/** How the time between going quiet and being found was spent, seconds. */
export interface Look {
  /** Facing a swimmer at play. */
  playing: number;
  /** Facing the swimmer in trouble. */
  quiet: number;
  /** Facing neither. */
  other: number;
  total: number;
}

export interface DrillView {
  phase: DrillPhase;
  round: number;
  rounds: number;
  swimmers: Pose[];
  splashes: Splash[];
  /** Swimmer to ring once shown or found; never named before. */
  ring: number | null;
  /** Where an arrow at the edge of view should point, when the swimmer to ring is out of view. */
  pointer: V3 | null;
  /** Where the head pointed on the water from the moment the swimmer went quiet (replay only). */
  trail: V3[];
  /** Where the swimmer went quiet (replay only). */
  spot: V3 | null;
  /** A short note beside a swimmer pinched while at play. */
  note: { id: number; words: Words } | null;
  words: Words | null;
  /** Seconds to find the swimmer in each round so far, null when not found in time. */
  times: (number | null)[];
}

const FOUND_HOLD_S = 2.5;
const REVEAL_HOLD_S = 3;
const NOTE_S = 2;
const ROUND_WORDS_S = 4;
const TRAIL_STEP_S = 0.1;

export class Drill {
  private readonly opts: DrillOptions;
  private pod!: Pod;
  private round = 0;
  phase: DrillPhase = "watching";
  private t = 0;
  private quietAt = 0;
  private quietId: number | null = null;
  private endAt = 0;
  private found = false;
  private phaseT = 0;
  private splashes: Splash[] = [];
  private note: { id: number; words: Words; left: number } | null = null;
  private trail: V3[] = [];
  private trailClock = 0;
  private spot: V3 | null = null;
  readonly times: (number | null)[] = [];
  readonly looks: Look[] = [];
  falseAlarms = 0;
  private eye: V3 = { x: 0, y: 0, z: 0 };
  private fwd: V3 = { x: 0, y: 0, z: -1 };

  constructor(
    private readonly pool: Pool,
    private readonly rand: Rand,
    opts: Partial<DrillOptions> = {},
  ) {
    this.opts = { ...DRILL_DEFAULTS, ...opts };
    this.startRound();
  }

  private startRound(): void {
    this.round += 1;
    this.pod = new Pod(this.pool, this.opts.swimmers, this.rand);
    this.phase = "watching";
    this.t = 0;
    this.phaseT = 0;
    this.quietAt = between(this.rand, this.opts.quietMin, this.opts.quietMax);
    this.quietId = null;
    this.found = false;
    this.trail = [];
    this.trailClock = 0;
    this.spot = null;
    this.note = null;
    this.looks.push({ playing: 0, quiet: 0, other: 0, total: 0 });
  }

  get roundNumber(): number {
    return this.round;
  }

  /** For tests and the scenarios: who is in trouble this round, once someone is. */
  get troubled(): number | null {
    return this.quietId;
  }

  get quietStart(): number {
    return this.quietAt;
  }

  get elapsed(): number {
    return this.t;
  }

  get swimmers(): Pod {
    return this.pod;
  }

  update(dt: number, eye: V3, fwd: V3): void {
    this.eye = eye;
    this.fwd = fwd;
    this.t += dt;
    this.phaseT += dt;
    this.splashes = this.pod.update(dt);
    if (this.note) {
      this.note.left -= dt;
      if (this.note.left <= 0) this.note = null;
    }

    if (this.phase === "watching") {
      if (this.quietId === null && this.t >= this.quietAt) {
        this.quietId = this.pod.furthestFromView(eye, fwd);
        this.pod.quiet(this.quietId);
        this.spot = this.pod.position(this.quietId);
      }
      if (this.quietId !== null) {
        this.record(dt, eye, fwd);
        if (this.t - this.quietAt >= this.opts.revealAfter) {
          this.endAt = this.t;
          this.times.push(null);
          this.go("revealed");
        }
      }
    } else if (this.phase === "found" && this.phaseT >= FOUND_HOLD_S) {
      this.go("replay");
    } else if (this.phase === "revealed") {
      if (this.quietId !== null && this.pod.mode(this.quietId) === "quiet" && this.phaseT >= REVEAL_HOLD_S) this.pod.help(this.quietId);
      if (this.phaseT >= REVEAL_HOLD_S + FOUND_HOLD_S) this.go("replay");
    }
  }

  private go(phase: DrillPhase): void {
    this.phase = phase;
    this.phaseT = 0;
  }

  private record(dt: number, eye: V3, fwd: V3): void {
    const look = this.looks[this.looks.length - 1];
    look.total += dt;
    const poses = this.pod.poses();
    const quiet = poses.find((p) => p.id === this.quietId);
    if (quiet && inCone(eye, fwd, quiet.pos, LOOK_CONE_DEG)) look.quiet += dt;
    else if (poses.some((p) => p.mode === "play" && inCone(eye, fwd, p.pos, LOOK_CONE_DEG))) look.playing += dt;
    else look.other += dt;
    this.trailClock -= dt;
    if (this.trailClock <= 0) {
      this.trailClock = TRAIL_STEP_S;
      const hit = hitWater(eye, fwd, this.pool.y);
      if (hit) this.trail.push(hit);
    }
  }

  /** The wearer pinched swimmer `id`. */
  pick(id: number): void {
    if (this.phase !== "watching" || id < 0 || id >= this.pod.count) return;
    if (this.quietId !== null && id === this.quietId) {
      this.found = true;
      this.endAt = this.t;
      this.times.push(this.t - this.quietAt);
      this.pod.help(id);
      this.go("found");
      return;
    }
    this.falseAlarms += 1;
    this.note = { id, words: words(DRILL.playingTitle, DRILL.playingDetail), left: NOTE_S };
  }

  /** A pinch to go on from the replay or the lesson. Returns true when the practice is over. */
  next(): boolean {
    if (this.phase === "replay") {
      if (this.round === 1 && this.opts.rounds > 1) this.go("lesson");
      else if (this.round < this.opts.rounds) this.startRound();
      else this.go("results");
    } else if (this.phase === "lesson") {
      this.startRound();
    }
    return this.phase === "results";
  }

  private replayWords(): Words {
    const look = this.looks[this.looks.length - 1];
    const took = this.endAt - this.quietAt;
    const title = this.found ? DRILL.foundTitle(took) : DRILL.missedTitle(this.opts.revealAfter);
    let detail: string;
    if (look.playing >= 0.5 * look.total && look.playing > 0) detail = DRILL.lookedSplashing(look.playing);
    else if (look.quiet >= 1 && took > 3) detail = DRILL.lookedAtThem(look.quiet);
    else detail = DRILL.lookedElsewhere(look.other);
    return words(title, detail, DRILL.next);
  }

  private resultWords(): Words {
    const times = this.times;
    const allFound = times.every((x) => x !== null);
    const faster = allFound && times.length > 1 && times.every((x, k) => k === 0 || (x as number) < (times[k - 1] as number));
    const list = times.map((x) => (x === null ? DRILL.notFound : secs(x))).join(", ");
    return words(faster ? DRILL.resultsFaster : DRILL.resultsTitle(times.length), list, "");
  }

  view(): DrillView {
    const showRing = this.phase === "found" || this.phase === "revealed" || this.phase === "replay";
    const ring = showRing ? this.quietId : null;
    let pointer: V3 | null = null;
    if (this.phase === "revealed" && this.quietId !== null) {
      const p = this.pod.position(this.quietId);
      if (angleDeg(this.fwd, sub(p, this.eye)) > VIEW_HALF_DEG) pointer = p;
    }
    let w: Words | null = null;
    if (this.phase === "watching") {
      if (this.t < ROUND_WORDS_S)
        w = words(DRILL.roundTitle(this.round, this.opts.rounds), this.round === 1 ? DRILL.firstDetail : DRILL.laterDetail);
    } else if (this.phase === "found") w = words(DRILL.foundTitle(this.endAt - this.quietAt), DRILL.foundDetail);
    else if (this.phase === "revealed") w = words(DRILL.revealTitle, DRILL.revealDetail(this.t - this.quietAt));
    else if (this.phase === "replay") w = this.replayWords();
    else if (this.phase === "lesson") w = words(DRILL.lessonTitle, DRILL.lessonDetail, DRILL.next);
    else if (this.phase === "results") w = this.resultWords();
    return {
      phase: this.phase,
      round: this.round,
      rounds: this.opts.rounds,
      swimmers: this.pod.poses(),
      splashes: this.splashes,
      ring,
      pointer,
      trail: this.phase === "replay" ? [...this.trail] : [],
      spot: this.phase === "replay" ? this.spot : null,
      note: this.note ? { id: this.note.id, words: this.note.words } : null,
      words: w,
      times: [...this.times],
    };
  }
}
