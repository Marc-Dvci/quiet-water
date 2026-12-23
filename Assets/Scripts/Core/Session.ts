// The whole Lens in plain code: outline the pool, practise spotting a swimmer in trouble, keep watch.
// The Lens feeds it the head pose, pinches and button presses, and draws what `view()` returns.

import { Drill, DrillOptions, DrillView } from "./Drill";
import { hitWater } from "./Gaze";
import { Pool, sizeWords } from "./Pool";
import { Rand } from "./Random";
import { Setup } from "./Setup";
import { Pod, Pose, Splash } from "./Swimmers";
import { V3, distance } from "./Vec3";
import { Watch, WatchSummary, WatchView } from "./Watch";
import { BUTTONS, MENU, Words, words } from "./Words";

export type Screen = "setup" | "menu" | "drill" | "watch" | "summary";
export type ButtonId = "practise" | "watch" | "redo" | "again" | "end";

export interface Button {
  id: ButtonId;
  label: string;
}

export interface SessionOptions {
  /** Height of the water, cm. The corners are found where the head's ray meets it. */
  waterY: number;
  /** Known corners to snap to (the preview's stand-in pool); empty on the glasses. */
  snap: V3[];
  snapRadius: number;
  /** Swimmers at play during a watch, standing in for real ones in the preview; 0 on the glasses. */
  swimmersOnWatch: number;
  drill: Partial<DrillOptions>;
}

export interface SessionView {
  screen: Screen;
  words: Words | null;
  buttons: Button[];
  /** Where a corner would go on the next pinch (setup only). */
  reticle: V3 | null;
  corners: V3[];
  pool: Pool | null;
  drill: DrillView | null;
  watch: WatchView | null;
  summary: WatchSummary | null;
  /** Swimmers at play during a watch (preview stand-ins). */
  swimmers: Pose[];
  splashes: Splash[];
}

const DEFAULTS: SessionOptions = { waterY: -150, snap: [], snapRadius: 60, swimmersOnWatch: 0, drill: {} };

export class Session {
  screen: Screen = "setup";
  readonly setup = new Setup();
  drill: Drill | null = null;
  watch: Watch | null = null;
  private summary: WatchSummary | null = null;
  private onWatch: Pod | null = null;
  private splashes: Splash[] = [];
  private readonly opts: SessionOptions;
  private eye: V3 = { x: 0, y: 0, z: 0 };
  private fwd: V3 = { x: 0, y: 0, z: -1 };

  constructor(
    private readonly rand: Rand,
    opts: Partial<SessionOptions> = {},
  ) {
    this.opts = { ...DEFAULTS, ...opts };
  }

  get pool(): Pool | null {
    return this.setup.pool;
  }

  /** Where a corner would go now: the head's ray on the water, snapped to a known corner when close. */
  reticle(): V3 | null {
    const hit = hitWater(this.eye, this.fwd, this.opts.waterY);
    if (!hit) return null;
    let best: V3 | null = null;
    for (const c of this.opts.snap) {
      const at = { x: c.x, y: this.opts.waterY, z: c.z };
      if (distance(at, hit) <= this.opts.snapRadius && (!best || distance(at, hit) < distance(best, hit))) best = at;
    }
    return best ?? hit;
  }

  update(dt: number, eye: V3, fwd: V3): SessionView {
    this.eye = eye;
    this.fwd = fwd;
    this.splashes = [];
    if (this.screen === "drill" && this.drill) this.drill.update(dt, eye, fwd);
    if (this.screen === "watch" && this.watch) this.watch.update(dt, eye, fwd);
    if (this.onWatch && (this.screen === "watch" || this.screen === "summary")) this.splashes = this.onWatch.update(dt);
    return this.view();
  }

  /** A pinch on nothing in particular. */
  pinch(): void {
    if (this.screen === "setup") {
      const at = this.reticle();
      if (!at) return;
      this.setup.add(at);
      if (this.setup.pool) this.screen = "menu";
    } else if (this.screen === "drill" && this.drill) {
      this.drill.next();
    }
  }

  /** A pinch on swimmer `id`. */
  pick(id: number): void {
    if (this.screen === "drill" && this.drill) this.drill.pick(id);
  }

  press(id: ButtonId): void {
    if (!this.buttons().some((b) => b.id === id)) return;
    const pool = this.setup.pool;
    if (id === "redo") {
      this.setup.reset();
      this.screen = "setup";
    } else if ((id === "practise" || id === "again") && pool) {
      this.drill = new Drill(pool, this.rand, this.opts.drill);
      this.screen = "drill";
    } else if (id === "watch" && pool) {
      this.watch = new Watch(pool, this.eye);
      this.summary = null;
      this.onWatch = this.opts.swimmersOnWatch > 0 ? new Pod(pool, this.opts.swimmersOnWatch, this.rand) : null;
      this.screen = "watch";
    } else if (id === "end" && this.watch) {
      this.summary = this.watch.summary();
      this.screen = "summary";
    }
  }

  buttons(): Button[] {
    const b = (id: ButtonId): Button => ({ id, label: BUTTONS[id] });
    if (this.screen === "menu") return [b("practise"), b("watch"), b("redo")];
    if (this.screen === "drill" && this.drill?.phase === "results") return [b("again"), b("watch")];
    if (this.screen === "watch") return [b("end")];
    if (this.screen === "summary") return [b("watch"), b("practise")];
    return [];
  }

  view(): SessionView {
    const pool = this.setup.pool;
    let w: Words | null = null;
    const drill = this.screen === "drill" && this.drill ? this.drill.view() : null;
    const watch = this.screen === "watch" && this.watch ? this.watch.view() : null;
    if (this.screen === "setup") w = this.setup.words();
    else if (this.screen === "menu" && pool) w = words(MENU.title(sizeWords(pool)), MENU.detail);
    else if (drill) w = drill.words;
    else if (watch) w = watch.words;
    else if (this.screen === "summary" && this.summary) w = this.summary.words;
    const onWatch = this.onWatch && (this.screen === "watch" || this.screen === "summary");
    return {
      screen: this.screen,
      words: w,
      buttons: this.buttons(),
      reticle: this.screen === "setup" ? this.reticle() : null,
      corners: pool ? pool.corners : [...this.setup.points],
      pool,
      drill,
      watch,
      summary: this.screen === "summary" ? this.summary : null,
      swimmers: onWatch && this.onWatch ? this.onWatch.poses() : [],
      splashes: onWatch ? this.splashes : [],
    };
  }
}
