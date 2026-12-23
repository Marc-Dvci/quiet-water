// Quiet Water: the one main component. It feeds the Core `Session` the head pose, pinches and button presses, and
// draws the view it returns. Every word on screen comes from that view.

import { Interactable } from "InteractionKit.lspkg/Components/Interaction/Interactable/Interactable";
import { seeded } from "../Core/Random";
import { ButtonId, Session, SessionView } from "../Core/Session";
import { Pose, Splash } from "../Core/Swimmers";
import { V3, add, facing, flat, normalize, scale, sub, v3 } from "../Core/Vec3";
import { DRILL, secs } from "../Core/Words";
import { Figure, FigureMeshes, toVec } from "./Figures";
import { Geo, RGBA, hex, ladder, poolBody, waterLines, waterSurface, withAlpha } from "./Geo";
import { makeBuilder, refill } from "./GeoMesh";
import { Box, Head, LIMIT_X, Seen, VIEW_HALF_H, VIEW_HALF_W, at, beyond, boxOf, copingEdge, overlap, see, tan } from "./Sight";
import { Content, Placement, WordsBlock } from "./Words3D";
import { Pinch } from "./Pinch";
import { ButtonColumn } from "./ButtonColumn";

const STAND_IN = [v3(-400, -183, -200), v3(400, -183, -200), v3(400, -183, -600), v3(-400, -183, -600)];
const STAND_IN_WATER_Y = -183;
const COPING_TOP = -171;
const COPING_WIDTH = 30;
/** The middle of the words stands this far above the far coping, cm. */
const WORDS_ABOVE = 60;
/** The water: a dim, see-through aqua, so the floor and the paving beyond read through it. */
const WATER = hex("#00404E", 0.5);
/** The rails of the ladder, for keeping words off them. */
const LADDER: V3[] = [303, 357].flatMap((x) => [-230, -97].flatMap((y) => [-637, -586].map((z) => v3(x, y, z))));
const MAX_STEP = 1 / 30;
/** The mark on a cell: lines this wide, this far inside the cell, cm. */
export const MARK_WIDTH = 1;
export const MARK_INSET = 5;
const WHITE = hex("#FFFFFF");
const AMBER = hex("#FFB547");
const UPV = v3(0, 1, 0);

const fromVec = (p: vec3): V3 => v3(p.x, p.y, p.z);

export interface HeadPose {
  eye: vec3;
  fwd: vec3;
  right: vec3;
  up: vec3;
}

/** One code-built mesh in the scene, rebuilt only when its key changes. */
export class Layer {
  readonly so: SceneObject;
  readonly rmv: RenderMeshVisual;
  readonly geo = new Geo();
  private readonly builder: MeshBuilder;
  private key = "\u0000";
  vertices = 0;

  constructor(parent: SceneObject, name: string, mat: Material, order: number) {
    this.so = global.scene.createSceneObject(name);
    this.so.setParent(parent);
    this.rmv = this.so.createComponent("Component.RenderMeshVisual") as RenderMeshVisual;
    this.builder = makeBuilder(this.geo);
    this.rmv.mesh = this.builder.getMesh();
    this.rmv.mainMaterial = mat;
    this.rmv.renderOrder = order;
    this.so.enabled = false;
  }

  set(key: string, build: (g: Geo) => void): void {
    if (!this.so.enabled) this.so.enabled = true;
    if (key === this.key) return;
    this.key = key;
    this.geo.clear();
    build(this.geo);
    this.vertices = this.geo.count;
    refill(this.builder, this.geo);
  }

  hide(): void {
    if (this.so.enabled) this.so.enabled = false;
  }

  get visible(): boolean {
    return this.so.enabled && this.vertices > 0;
  }
}

/** A fixed mesh moved by its transform. */
function fixed(parent: SceneObject, name: string, mat: Material, order: number, build: (g: Geo) => void): SceneObject {
  const g = new Geo();
  build(g);
  const so = global.scene.createSceneObject(name);
  so.setParent(parent);
  const r = so.createComponent("Component.RenderMeshVisual") as RenderMeshVisual;
  r.mesh = makeBuilder(g).getMesh();
  r.mainMaterial = mat;
  r.renderOrder = order;
  so.enabled = false;
  return so;
}

interface Drop {
  p: vec3;
  v: vec3;
  age: number;
  r: number;
}

/** What the Lens drew last frame, for the scenarios. */
export interface Drawn {
  swimmers: number;
  splashDrops: number;
  marks: number;
  rim: number;
  trail: number;
  ring: boolean;
  spot: boolean;
  arrow: boolean;
  reticle: boolean;
  corners: number;
  words: string;
  note: string;
  /** The big numbers of the results, each with its label. */
  stats: string[];
  buttons: string[];
}

@component
export class QuietWaterLens extends BaseScriptComponent {
  @input
  @hint("Draw the stand-in pool from the brief (waterY -183, snap to its corners, 4 swimmers on watch)")
  useStandInPool: boolean = true;

  @input
  @hint("Scene object that holds the stand-in pool")
  standInPool: SceneObject;

  @input opaque: Material;
  @input blend: Material;

  @input splashSmall: AudioTrackAsset[];
  @input splashBig: AudioTrackAsset[];
  @input waterLoop: AudioTrackAsset;

  @input
  @hint("Splashes and lapping water. Off for scenarios and captures")
  playSounds: boolean = false;

  @input
  @hint("Fixed random seed; 0 uses Math.random")
  seed: number = 0;

  @input
  @hint("1 normally; above 1 the session runs faster in steps of at most 1/30 s; 0 freezes everything")
  clockSpeed: number = 1;

  @input
  @hint("Use the head pose below instead of the camera (scenarios)")
  overrideHead: boolean = false;

  @input
  @hint("Eye position, cm")
  overrideEye: vec3 = new vec3(0, 0, 0);

  @input
  @hint("Yaw, degrees (0 faces -z, positive turns left)")
  overrideYaw: number = 0;

  @input
  @hint("Pitch, degrees (negative looks down)")
  overridePitch: number = 0;

  session: Session | null = null;
  view: SessionView | null = null;
  readonly drawn: Drawn = {
    swimmers: 0, splashDrops: 0, marks: 0, rim: 0, trail: 0, ring: false, spot: false, arrow: false,
    reticle: false, corners: 0, words: "", note: "", stats: [], buttons: [],
  };

  private camera: SceneObject | null = null;
  private root!: SceneObject;
  private waterY = STAND_IN_WATER_Y;
  private vt = 0;
  pinch!: Pinch;
  buttons!: ButtonColumn;
  /** Where the words and the note were drawn last frame. */
  wordsPlace: Placement | null = null;
  notePlace: Placement | null = null;
  private edge: V3[] = [];
  private edgeKey = "";
  /** Swimmer ids of every splash drawn since the last restart. */
  splashLog: number[] = [];

  private figureMeshes!: FigureMeshes;
  private faint!: Material;
  private solid!: Material;
  figures: Figure[] = [];
  targets: { so: SceneObject; interactable: Interactable }[] = [];
  private hovered = -1;

  private water: Layer | null = null;
  private lines: Layer | null = null;
  private linesAt = -1;
  private cornerLine!: Layer;
  marks!: Layer;
  rim!: Layer;
  trail!: Layer;
  private drops!: Layer;
  private dropList: Drop[] = [];
  reticle!: SceneObject;
  ring!: SceneObject;
  private ringFor = -1;
  private ringAt = 0;
  spot!: SceneObject;
  private hover!: SceneObject;
  arrow!: SceneObject;
  cornerPins: SceneObject[] = [];
  words!: WordsBlock;
  note!: WordsBlock;

  private emitters: AudioComponent[] = [];
  private nextEmitter = 0;
  private loop: AudioComponent | null = null;

  private groundTries = 0;
  private hitTest: HitTestSession | null = null;

  onAwake(): void {
    this.camera = this.findCamera();
    this.root = this.getSceneObject();
    this.createEvent("OnStartEvent").bind(() => this.onStart());
    this.createEvent("UpdateEvent").bind(() => {
      if (this.pinch) this.onUpdate();
    });
    this.createEvent("LateUpdateEvent").bind(() => {
      if (this.pinch) this.pinch.decide();
    });
  }

  private onStart(): void {
    // Solid things hide what is behind them.
    this.solid = this.opaque.clone();
    this.solid.mainPass.depthTest = true;
    this.solid.mainPass.depthWrite = true;
    this.figureMeshes = new FigureMeshes();
    this.buildScene();
    this.pinch = new Pinch(() => this.session?.pinch());
    this.buttons = new ButtonColumn(this.root, (id: ButtonId) => this.session?.press(id), () => this.pinch.consumed());
    if (this.useStandInPool) {
      this.buildStandIn();
      this.restart();
    } else {
      if (this.standInPool) this.standInPool.enabled = false;
      this.startGroundQuery();
    }
  }

  // ---------- Public, for the scenarios ----------

  /** A new session from the start (setup). Keeps the inputs as they are. */
  restart(): void {
    const rand = this.seed !== 0 ? seeded(this.seed) : Math.random;
    this.session = new Session(rand, {
      waterY: this.waterY,
      snap: this.useStandInPool ? STAND_IN : [],
      snapRadius: 60,
      swimmersOnWatch: this.useStandInPool ? 4 : 0,
    });
    this.dropList = [];
    this.splashLog = [];
    this.ringFor = -1;
    this.vt = 0;
    const pose = this.headPose();
    this.view = this.session.update(0, fromVec(pose.eye), fromVec(pose.fwd));
  }

  /** A pinch that is not on a swimmer or a button, as a hand or a mouse click would make. */
  simulatePinch(): void {
    this.pinch.press();
  }

  headPose(): HeadPose {
    let eye: vec3;
    let fwd: vec3;
    if (this.overrideHead || !this.camera) {
      eye = this.overrideEye;
      fwd = toVec(facing(this.overrideYaw, this.overridePitch));
    } else {
      const t = this.camera.getTransform();
      eye = t.getWorldPosition();
      fwd = t.back;
    }
    fwd = fwd.normalize();
    const right = fwd.cross(vec3.up()).normalize();
    const up = right.cross(fwd).normalize();
    return { eye, fwd, right, up };
  }

  /** Where a point sits in the view: degrees right and up of its centre, and whether it is in front. */
  viewAngles(p: vec3, pose: HeadPose = this.headPose()): { ax: number; ay: number; front: boolean } {
    const d = p.sub(pose.eye);
    const z = d.dot(pose.fwd);
    const deg = 180 / Math.PI;
    return { ax: Math.atan2(d.dot(pose.right), z) * deg, ay: Math.atan2(d.dot(pose.up), z) * deg, front: z > 0 };
  }

  /** True when the point is in front and at least `margin` degrees inside the edge of the view. */
  inView(p: vec3, margin = 0, pose: HeadPose = this.headPose()): boolean {
    const a = this.viewAngles(p, pose);
    return a.front && Math.abs(a.ax) <= VIEW_HALF_W - margin && Math.abs(a.ay) <= VIEW_HALF_H - margin;
  }

  /** True when a placed block lies wholly inside the view. */
  fits(pl: Placement | null): boolean {
    if (!pl) return false;
    const w = tan(VIEW_HALF_W);
    const h = tan(VIEW_HALF_H);
    return pl.box.x0 >= -w && pl.box.x1 <= w && pl.box.y0 >= -h && pl.box.y1 <= h;
  }

  // ---------- Building ----------

  private findCamera(): SceneObject | null {
    for (let i = 0; i < global.scene.getRootObjectsCount(); i++) {
      const o = global.scene.getRootObject(i);
      if (o.getComponent("Component.Camera")) return o;
    }
    return null;
  }

  private buildScene(): void {
    const B = this.blend;
    // Setup aids stay visible even where the coping would hide the water's edge.
    const onTop = this.blend.clone();
    onTop.mainPass.depthTest = false;
    // Bodies under the water: see-through, each part hiding the ones behind it.
    this.faint = this.blend.clone();
    this.faint.mainPass.depthWrite = true;
    for (let id = 0; id < 4; id++) this.figure(id);
    this.cornerLine = new Layer(this.root, "Outline", onTop, 36);
    this.marks = new Layer(this.root, "Marks", B, 31);
    this.rim = new Layer(this.root, "Edge light", B, 32);
    this.trail = new Layer(this.root, "Trail", B, 33);
    this.drops = new Layer(this.root, "Splashes", B, 34);
    const up = UPV;
    this.reticle = fixed(this.root, "Reticle", onTop, 37, (g) => g.ring(v3(0, 0, 0), 13, 15, up, withAlpha(WHITE, 0.95)));
    this.ring = fixed(this.root, "Ring", B, 35, (g) => g.ring(v3(0, 0, 0), 42, 45, up, withAlpha(WHITE, 0.95), 64));
    this.spot = fixed(this.root, "Spot", B, 35, (g) => g.ring(v3(0, 0, 0), 27.5, 30, up, withAlpha(AMBER, 0.95), 56));
    this.hover = fixed(this.root, "Aim", B, 35, (g) => g.ring(v3(0, 0, 0), 33.5, 35, up, withAlpha(WHITE, 0.4), 48));
    this.arrow = fixed(this.root, "Arrow", B, 50, (g) => g.chevron(4, 0.9, withAlpha(AMBER, 1)));
    for (let k = 0; k < 4; k++) {
      this.cornerPins.push(
        fixed(this.root, "Corner " + (k + 1), this.solid, 12, (g) => {
          g.cylinder(v3(0, 0, 0), 2.4, 25, WHITE, 14);
          g.sphere(v3(0, 26, 0), 4.5, WHITE, 8, 12);
        }),
      );
    }
    this.words = new WordsBlock(this.root, "Words", 60);
    this.note = new WordsBlock(this.root, "Note", 60);
    if (this.playSounds) this.buildAudio();
  }

  private figure(id: number): Figure {
    while (this.figures.length <= id) {
      const k = this.figures.length;
      const f = new Figure(this.root, k, this.figureMeshes, this.solid, this.faint);
      f.root.enabled = false;
      this.figures.push(f);
      this.targets.push(this.makeTarget(k));
    }
    return this.figures[id];
  }

  /** A pinch target about 70 cm wide round swimmer `id`. */
  private makeTarget(id: number): { so: SceneObject; interactable: Interactable } {
    const so = global.scene.createSceneObject("Swimmer " + id + " Target");
    so.setParent(this.root);
    const col = so.createComponent("Physics.ColliderComponent") as ColliderComponent;
    const shape = Shape.createSphereShape();
    shape.radius = 35;
    col.shape = shape;
    col.intangible = true;
    const it = so.createComponent(Interactable.getTypeName()) as Interactable;
    it.onTriggerEnd.add(() => {
      this.pinch.consumed();
      this.session?.pick(id);
    });
    it.onTriggerStart.add(() => this.pinch.consumed());
    it.onHoverEnter.add(() => (this.hovered = id));
    it.onHoverExit.add(() => {
      if (this.hovered === id) this.hovered = -1;
    });
    so.enabled = false;
    return { so, interactable: it };
  }

  private buildStandIn(): void {
    const parent = this.standInPool ?? this.root;
    parent.enabled = true;
    const y = STAND_IN_WATER_Y;
    const body = new Geo();
    body.light = { dir: normalize(v3(0.35, 1, 0.45)), ambient: 0.62 };
    poolBody(body, STAND_IN, y);
    ladder(body, v3(330, y, -600), v3(0, 0, 1), v3(1, 0, 0), y);
    // The paving round the pool hides what is under it: an invisible, depth-only plane at paving height outside the
    // coping, drawn first (the preview's own ground writes no depth).
    const mask = this.blend.clone();
    mask.mainPass.depthWrite = true;
    const ground = new Geo();
    const deck = -173;
    const ix0 = -431, ix1 = 431, iz0 = -631, iz1 = -169;
    const far = 6000;
    const clear: RGBA = [0, 0, 0, 0.004];
    const q = (x0: number, z0: number, x1: number, z1: number) =>
      ground.quad(v3(x0, deck, z0), v3(x1, deck, z0), v3(x1, deck, z1), v3(x0, deck, z1), UPV, clear);
    q(-far, -far, far, iz0);
    q(-far, iz1, far, far);
    q(-far, iz0, ix0, iz1);
    q(ix1, iz0, far, iz1);
    const gso = global.scene.createSceneObject("Paving mask");
    gso.setParent(parent);
    const gr = gso.createComponent("Component.RenderMeshVisual") as RenderMeshVisual;
    gr.mesh = makeBuilder(ground).getMesh();
    gr.mainMaterial = mask;
    gr.renderOrder = -10;

    const so = global.scene.createSceneObject("Pool body");
    so.setParent(parent);
    const r = so.createComponent("Component.RenderMeshVisual") as RenderMeshVisual;
    r.mesh = makeBuilder(body).getMesh();
    r.mainMaterial = this.solid;
    r.renderOrder = 0;
    // The surface writes depth: what is drawn after it shows only above the waterline.
    const surface = this.blend.clone();
    surface.mainPass.depthWrite = true;
    this.water = new Layer(parent, "Water", surface, 6);
    this.water.set("water", (g) => waterSurface(g, STAND_IN, y, WATER));
    this.lines = new Layer(parent, "Water lines", this.blend, 8);
    if (this.loop && this.waterLoop) {
      this.loop.getSceneObject().getTransform().setWorldPosition(new vec3(0, y + 5, -400));
      this.loop.audioTrack = this.waterLoop;
      this.loop.volume = 0.3;
      this.loop.play(-1);
    }
  }

  private buildAudio(): void {
    const spatial = (name: string): AudioComponent => {
      const so = global.scene.createSceneObject(name);
      so.setParent(this.root);
      const a = so.createComponent("Component.AudioComponent") as AudioComponent;
      a.spatialAudio.enabled = true;
      return a;
    };
    if (this.camera && !this.camera.getComponent("Component.AudioListenerComponent")) {
      this.camera.createComponent("Component.AudioListenerComponent");
    }
    for (let k = 0; k < 6; k++) this.emitters.push(spatial("Splash sound " + k));
    this.loop = spatial("Water sound");
  }

  // ---------- Glasses without the stand-in: find the ground ----------

  private startGroundQuery(): void {
    try {
      const wq = require("LensStudio:WorldQueryModule") as WorldQueryModule;
      const opts = HitTestSessionOptions.create();
      opts.filter = true;
      this.hitTest = wq.createHitTestSessionWithOptions(opts);
    } catch (e) {
      this.hitTest = null;
    }
  }

  private queryGround(pose: HeadPose): void {
    this.groundTries++;
    if (!this.hitTest || this.groundTries > 300) {
      this.waterY = pose.eye.y - 160;
      this.restart();
      return;
    }
    const end = pose.eye.add(pose.fwd.uniformScale(1500));
    this.hitTest.hitTest(pose.eye, end, (hit: WorldQueryHitTestResult) => {
      if (this.session || !hit || hit.normal.y < 0.8) return;
      this.waterY = hit.position.y;
      this.restart();
    });
  }

  // ---------- Each frame ----------

  private onUpdate(): void {
    const pose = this.headPose();
    if (!this.session) {
      if (!this.useStandInPool) this.queryGround(pose);
      return;
    }
    const speed = Math.max(0, this.clockSpeed);
    const splashes: Splash[] = [];
    const real = Math.min(getDeltaTime(), 0.1);
    const eye = fromVec(pose.eye);
    const fwd = fromVec(pose.fwd);
    if (speed > 0) {
      const total = real * speed;
      const steps = Math.max(1, Math.ceil(total / MAX_STEP - 1e-6));
      for (let k = 0; k < steps; k++) {
        this.view = this.session.update(total / steps, eye, fwd);
        const v = this.view;
        for (const s of v.drill ? v.drill.splashes : v.splashes) splashes.push(s);
      }
      this.vt += total;
    } else {
      this.view = this.session.view();
    }
    this.pinch.poll();
    this.draw(this.view, pose, splashes, real * speed);
  }

  private draw(view: SessionView, pose: HeadPose, splashes: Splash[], dt: number): void {
    const pool = view.pool;
    const y = pool ? pool.y : this.waterY;
    const drill = view.drill;
    const watch = view.watch;
    const poses: Pose[] = drill ? drill.swimmers : view.swimmers;

    // Water lines drift slowly.
    if (this.lines && this.vt - this.linesAt > 0.1) {
      this.linesAt = this.vt;
      const t = this.vt;
      this.lines.set("l" + t.toFixed(2), (g) => waterLines(g, STAND_IN, STAND_IN_WATER_Y, t, v3(1, 0, 0)));
    }

    // Swimmers and their targets.
    const pickable = !!drill && drill.phase === "watching";
    for (let k = 0; k < Math.max(this.figures.length, poses.length); k++) {
      const p = poses.find((q) => q.id === k);
      if (p) this.figure(k);
      const f = this.figures[k];
      const tgt = this.targets[k];
      if (!p) {
        if (f.root.enabled) f.root.enabled = false;
        if (tgt.so.enabled) tgt.so.enabled = false;
        continue;
      }
      if (!f.root.enabled) f.root.enabled = true;
      f.draw(p, fromVec(pose.eye), dt);
      if (tgt.so.enabled !== pickable) tgt.so.enabled = pickable;
      tgt.so.getTransform().setWorldPosition(toVec(add(p.pos, v3(0, 8, 0))));
    }
    this.drawn.swimmers = poses.length;
    if (pickable && this.hovered >= 0 && poses.some((p) => p.id === this.hovered)) {
      const p = poses.find((q) => q.id === this.hovered) as Pose;
      this.hover.enabled = true;
      this.hover.getTransform().setWorldPosition(toVec(add(p.pos, v3(0, 1, 0))));
    } else this.hover.enabled = false;

    // Splashes: a burst of droplets and a sound where they happen.
    for (const s of splashes) this.splash(s);
    this.stepDrops(dt, y);

    // Setup: reticle, corner pins, the line between them.
    const ret = view.reticle;
    this.reticle.enabled = !!ret;
    this.drawn.reticle = !!ret;
    if (ret) this.reticle.getTransform().setWorldPosition(new vec3(ret.x, ret.y + 1, ret.z));
    const corners = view.screen === "setup" ? view.corners : [];
    this.cornerPins.forEach((so, k) => {
      const c = corners[k];
      so.enabled = !!c;
      if (c) so.getTransform().setWorldPosition(new vec3(c.x, c.y, c.z));
    });
    this.drawn.corners = corners.length;
    if (corners.length >= 2) {
      const key = corners.map((c) => c.x.toFixed(0) + "," + c.z.toFixed(0)).join(";");
      this.cornerLine.set(key, (g) => g.ribbon(corners.map((c) => v3(c.x, c.y + 1, c.z)), 2, UPV, withAlpha(WHITE, 0.95), corners.length === 4));
    } else this.cornerLine.hide();

    // Marks on unwatched water, or the map of gaps at the end of a watch.
    let cells: { cell: number; strength: number }[] = [];
    if (watch) cells = watch.marks.map((m) => ({ cell: m.cell, strength: m.strength }));
    else if (view.summary)
      cells = view.summary.gaps
        .map((gap, cell) => ({ cell, strength: gap >= 10 ? 0.25 + 0.75 * Math.min(1, (gap - 10) / 20) : 0 }))
        .filter((c) => c.strength > 0);
    if (pool && cells.length > 0) {
      const key = cells.map((c) => c.cell + ":" + Math.round(c.strength * 20)).join(",");
      const o = v3(pool.origin.x, pool.y + 1, pool.origin.z);
      this.marks.set(key, (g) => {
        for (const c of cells) {
          const cell = pool.cells[c.cell];
          if (!cell) continue;
          const u0 = cell.i * pool.cellU;
          const v0 = cell.j * pool.cellV;
          g.cellMark(o, pool.u, pool.v, UPV, u0, u0 + pool.cellU, v0, v0 + pool.cellV, MARK_INSET, MARK_WIDTH, withAlpha(AMBER, Math.round(c.strength * 20) / 20));
        }
      });
    } else this.marks.hide();
    this.drawn.marks = this.marks.visible ? cells.length : 0;

    // Edge light on the coping beside marked water.
    const rim = watch ? watch.rim : [];
    if (pool && rim.length > 0) {
      const key = rim.map((r) => [r.edge, Math.round(r.from * 50), Math.round(r.to * 50), Math.round(r.strength * 20)].join(":")).join(",");
      const top = this.useStandInPool ? COPING_TOP + 0.4 : pool.y + 1;
      this.rim.set(key, (g) => {
        for (const r of rim) {
          const e = pool.edges[r.edge];
          if (!e) continue;
          const a = add(e.a, scale(sub(e.b, e.a), r.from));
          const b = add(e.a, scale(sub(e.b, e.a), r.to));
          const mid = scale(add(a, b), 0.5);
          let out = normalize(flat(v3(-(e.b.z - e.a.z), 0, e.b.x - e.a.x)));
          if (out.x * (mid.x - pool.centre.x) + out.z * (mid.z - pool.centre.z) < 0) out = scale(out, -1);
          const pa = add(a, scale(out, 3));
          const pb = add(b, scale(out, 3));
          g.ribbon([v3(pa.x, top, pa.z), v3(pb.x, top, pb.z)], 6, UPV, withAlpha(AMBER, 0.9 * Math.round(r.strength * 20) / 20));
        }
      });
    } else this.rim.hide();
    this.drawn.rim = this.rim.visible ? rim.length : 0;

    // Practice: ring, trail, spot.
    const ringId = drill ? drill.ring : null;
    const ringPose = ringId !== null ? poses.find((p) => p.id === ringId) : undefined;
    if (ringPose) {
      if (this.ringFor !== ringId) {
        this.ringFor = ringId as number;
        this.ringAt = this.vt;
      }
      const grow = Math.min(1, (this.vt - this.ringAt) / 0.3);
      const s = 0.55 + 0.45 * (1 - (1 - grow) * (1 - grow));
      const t = this.ring.getTransform();
      this.ring.enabled = true;
      t.setWorldPosition(toVec(add(ringPose.pos, v3(0, 1, 0))));
      t.setLocalScale(new vec3(s, 1, s));
    } else {
      this.ring.enabled = false;
      if (!drill || drill.ring === null) this.ringFor = -1;
    }
    this.drawn.ring = this.ring.enabled;

    const trail = drill ? drill.trail : [];
    if (trail.length >= 2) {
      this.trail.set("t" + trail.length + ":" + trail[0].x.toFixed(1), (g) => {
        const pts = trail.map((p) => v3(p.x, y + 1, p.z));
        g.ribbon(pts, 2, UPV, withAlpha(WHITE, 0.9));
        for (let k = 0; k < pts.length; k += 10) g.disc(v3(pts[k].x, y + 1.1, pts[k].z), 3, UPV, withAlpha(WHITE, 0.95), 16);
      });
    } else this.trail.hide();
    this.drawn.trail = this.trail.visible ? trail.length : 0;

    const spot = drill ? drill.spot : null;
    this.spot.enabled = !!spot;
    if (spot) this.spot.getTransform().setWorldPosition(new vec3(spot.x, y + 1.2, spot.z));
    this.drawn.spot = !!spot;

    // The buttons, the arrow, then the words where there is room for them.
    const head: Head = { eye: fromVec(pose.eye), fwd: fromVec(pose.fwd), right: fromVec(pose.right), up: fromVec(pose.up) };
    this.buttons.show(view.buttons, head);
    this.drawn.buttons = view.buttons.map((b) => b.label);
    const pointer = watch ? watch.pointer : drill ? drill.pointer : null;
    const arrow = this.drawArrow(pointer, pose, head);
    this.drawWords(view, head, poses, arrow);
  }

  /** Points along the outer edge of the coping. Before a real pool is outlined, just the aim on the ground. */
  private copingPoints(view: SessionView): V3[] {
    const corners = this.useStandInPool ? STAND_IN : view.pool ? view.pool.corners : null;
    if (!corners) return view.reticle ? [view.reticle] : [];
    const key = corners.map((c) => c.x.toFixed(0) + "," + c.z.toFixed(0)).join(";");
    if (key !== this.edgeKey) {
      this.edgeKey = key;
      this.edge = copingEdge(corners, this.useStandInPool ? COPING_WIDTH : 0, this.useStandInPool ? COPING_TOP : corners[0].y + 5);
    }
    return this.edge;
  }

  /** What the words keep off: swimmers, ring, spot, trail, ladder, setup aids, the arrow and the buttons. */
  private taken(view: SessionView, head: Head, poses: Pose[], arrow: Box | null): Box[] {
    const out: Box[] = [];
    const keep = (b: Box | null): void => {
      if (b) out.push(b);
    };
    keep(this.buttons.box(head));
    keep(arrow);
    if (this.useStandInPool) keep(boxOf(LADDER, head));
    const side = normalize(flat(head.right));
    const round = (c: V3, r: number): V3[] => {
      const pts: V3[] = [];
      for (let k = 0; k < 12; k++) pts.push(add(c, v3(r * Math.cos((k * Math.PI) / 6), 0, r * Math.sin((k * Math.PI) / 6))));
      return pts;
    };
    // The room a swimmer takes with arms at full reach, so the words don't move with every stroke.
    for (const p of poses) keep(boxOf([-45, 45].flatMap((s) => [-15, 40].map((h) => add(add(p.pos, scale(side, s)), v3(0, h, 0)))), head));
    if (this.ring.enabled) keep(boxOf(round(fromVec(this.ring.getTransform().getWorldPosition()), 46), head));
    if (view.drill && view.drill.spot) keep(boxOf(round(view.drill.spot, 31), head));
    if (view.drill) for (let k = 0; k < view.drill.trail.length; k += 4) keep(boxOf([view.drill.trail[k]], head, 5));
    if (view.reticle) keep(boxOf(round(view.reticle, 16), head));
    if (view.screen === "setup") for (const c of view.corners) keep(boxOf([c, add(c, v3(0, 30, 0))], head, 6));
    return out;
  }

  private drawWords(view: SessionView, head: Head, poses: Pose[], arrow: Box | null): void {
    const w = view.words;
    const drill = view.drill;
    const note = drill ? drill.note : null;
    const shown = !!w && !!(w.title || w.detail);
    const edge = this.copingPoints(view);
    const seen: Seen[] = shown || note ? edge.map((p) => see(p, head)) : [];
    const avoid = shown || note ? this.taken(view, head, poses, arrow) : [];
    const top = edge.length > 0 ? edge[0].y : head.eye.y - 160;
    // Over the paving beyond the far side, in line with what the words are about.
    const put = (block: WordsBlock, c: Content, about: V3): Placement => {
      const far = edge.length > 2 ? beyond(head.eye, about, edge) : about;
      const s = see(v3(far.x, top + WORDS_ABOVE, far.z), head);
      const ahead = s.z > 100;
      const d = sub(far, head.eye);
      const turn = d.x * head.right.x + d.y * head.right.y + d.z * head.right.z >= 0 ? 1 : -1;
      return block.show(c, ahead ? { x: s.x, y: s.y } : { x: turn * LIMIT_X, y: 0 }, ahead ? s.z : 600, head, seen, avoid);
    };
    if (!w || !shown) {
      this.words.hide();
      this.wordsPlace = null;
      this.drawn.words = "";
      this.drawn.stats = [];
    } else {
      const ringed = drill && drill.ring !== null ? poses.find((p) => p.id === drill.ring) : undefined;
      let about = view.pool ? view.pool.centre : add(head.eye, scale(head.fwd, 400));
      if (view.screen === "setup") about = view.reticle ?? about;
      else if (drill && drill.phase === "replay" && drill.spot) about = drill.spot;
      else if (drill && (drill.phase === "found" || drill.phase === "revealed") && ringed) about = ringed.pos;
      const results = !!drill && drill.phase === "results";
      const stats = drill && results ? drill.times.map((x, k) => ({ value: x === null ? DRILL.notFound : secs(x), label: DRILL.roundLabel(k + 1) })) : [];
      this.wordsPlace = put(this.words, { title: w.title, detail: results ? "" : w.detail, hint: w.hint, stats }, about);
      this.drawn.words = [w.title, results ? "" : w.detail, w.hint].join(" | ");
      this.drawn.stats = stats.map((s) => s.value + " " + s.label);
    }
    const by = note ? poses.find((p) => p.id === note.id) : undefined;
    if (note && by) {
      if (this.wordsPlace) avoid.push(this.wordsPlace.box);
      this.notePlace = put(this.note, { ...note.words, stats: [] }, by.pos);
      this.drawn.note = note.words.title;
    } else {
      this.note.hide();
      this.notePlace = null;
      this.drawn.note = "";
    }
  }

  /** The arrow just inside the edge of the view, pointing to `target`; above the buttons when they are in the way. */
  private drawArrow(target: V3 | null, pose: HeadPose, head: Head): Box | null {
    this.drawn.arrow = !!target;
    if (!target) {
      this.arrow.enabled = false;
      return null;
    }
    const d = toVec(target).sub(pose.eye);
    let x = d.dot(pose.right);
    let yv = d.dot(pose.up);
    if (Math.hypot(x, yv) < 1e-3) x = 1;
    const len = Math.hypot(x, yv);
    x /= len;
    yv /= len;
    const D = 80;
    const hw = tan(VIEW_HALF_W - 2.5);
    const hh = tan(VIEW_HALF_H - 2.5);
    // On the rectangle just inside the edge, in the target's direction.
    const k = Math.min(hw / Math.max(1e-6, Math.abs(x)), hh / Math.max(1e-6, Math.abs(yv)));
    const r = tan(2.2);
    const px = x * k;
    let py = yv * k;
    const taken = this.buttons.box(head);
    if (taken && overlap({ x0: px - r, x1: px + r, y0: py - r, y1: py + r }, taken)) py = taken.y1 + r + tan(0.6);
    const t = this.arrow.getTransform();
    this.arrow.enabled = true;
    t.setWorldPosition(toVec(at(head, px, py, D)));
    const base = quat.lookAt(pose.fwd.uniformScale(-1), pose.up);
    t.setWorldRotation(base.multiply(quat.angleAxis(Math.atan2(yv, x), vec3.forward())));
    return { x0: px - r, x1: px + r, y0: py - r, y1: py + r };
  }

  private splash(s: Splash): void {
    const big = s.size >= 0.7;
    this.splashLog.push(s.id);
    const n = big ? 14 : 7;
    const at = toVec(s.pos);
    for (let k = 0; k < n; k++) {
      const a = Math.random() * Math.PI * 2;
      const h = (big ? 50 : 30) + Math.random() * (big ? 90 : 50);
      const up = (big ? 170 : 120) + Math.random() * (big ? 120 : 70);
      this.dropList.push({
        p: at.add(new vec3(Math.cos(a) * 9, 6 + Math.random() * 6, Math.sin(a) * 9)),
        v: new vec3(Math.cos(a) * h, up, Math.sin(a) * h),
        age: 0,
        r: big ? 1.7 : 1.2,
      });
    }
    if (this.dropList.length > 400) this.dropList.splice(0, this.dropList.length - 400);
    const speed = this.clockSpeed;
    const list = big ? this.splashBig : this.splashSmall;
    if (speed > 0 && speed <= 2 && list && list.length > 0 && this.emitters.length > 0) {
      const em = this.emitters[this.nextEmitter];
      this.nextEmitter = (this.nextEmitter + 1) % this.emitters.length;
      em.getSceneObject().getTransform().setWorldPosition(at);
      em.audioTrack = list[Math.floor(Math.random() * list.length)];
      em.volume = big ? 0.8 : 0.5;
      em.play(1);
    }
  }

  private stepDrops(dt: number, waterY: number): void {
    if (dt > 0) {
      for (const d of this.dropList) {
        d.age += dt;
        d.v = d.v.add(new vec3(0, -980 * dt, 0));
        d.p = d.p.add(d.v.uniformScale(dt));
      }
      this.dropList = this.dropList.filter((d) => d.age < 0.6 && d.p.y > waterY - 2);
    }
    this.drawn.splashDrops = this.dropList.length;
    if (this.dropList.length === 0) {
      this.drops.hide();
      return;
    }
    this.drops.set("d" + this.vt.toFixed(4) + ":" + this.dropList.length, (g) => {
      for (const d of this.dropList) {
        const c: RGBA = withAlpha(WHITE, 0.9 * (1 - d.age / 0.6));
        const r = d.r;
        const p = fromVec(d.p);
        const pts = [v3(r, 0, 0), v3(-r, 0, 0), v3(0, r * 1.3, 0), v3(0, -r * 1.3, 0), v3(0, 0, r), v3(0, 0, -r)].map((q) => add(p, q));
        const faces = [[0, 2, 4], [4, 2, 1], [1, 2, 5], [5, 2, 0], [4, 3, 0], [1, 3, 4], [5, 3, 1], [0, 3, 5]];
        for (const f of faces) {
          const n = normalize(add(add(sub(pts[f[0]], p), sub(pts[f[1]], p)), sub(pts[f[2]], p)));
          const a = g.vertex(pts[f[0]], n, c);
          const b = g.vertex(pts[f[1]], n, c);
          const e = g.vertex(pts[f[2]], n, c);
          g.tri(a, b, e, n);
        }
      }
    });
  }
}
