// Quiet Water: the one main component. It feeds the Core `Session` the head pose, pinches and button presses, and
// draws the view it returns. Every word on screen comes from that view.

import { Interactable } from "InteractionKit.lspkg/Components/Interaction/Interactable/Interactable";
import { seeded } from "../Core/Random";
import { ButtonId, Session, SessionView } from "../Core/Session";
import { Pose, Splash } from "../Core/Swimmers";
import { V3, add, facing, flat, normalize, scale, sub, v3 } from "../Core/Vec3";
import { Figure, FigureMeshes, toVec } from "./Figures";
import { Geo, RGBA, hex, ladder, poolBody, waterLines, waterSurface, withAlpha } from "./Geo";
import { makeBuilder, refill } from "./GeoMesh";
import { Placement, WordsBlock } from "./Words3D";
import { Pinch } from "./Pinch";
import { ButtonColumn } from "./ButtonColumn";

/** The view of the display, near enough: 32 x 37 degrees. */
export const VIEW_HALF_W = 16;
export const VIEW_HALF_H = 18.5;

const STAND_IN = [v3(-400, -183, -200), v3(400, -183, -200), v3(400, -183, -600), v3(-400, -183, -600)];
const STAND_IN_WATER_Y = -183;
const COPING_TOP = -171;
const MAX_STEP = 1 / 30;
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
    reticle: false, corners: 0, words: "", note: "", buttons: [],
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
  /** Swimmer ids of every splash drawn since the last restart. */
  splashLog: number[] = [];

  private figureMeshes!: FigureMeshes;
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

  /** The point moved the least needed so that a block `halfW` x `halfH` degrees round it fits in the view. */
  intoView(p: vec3, halfW: number, halfH: number, pose: HeadPose = this.headPose()): vec3 {
    const a = this.viewAngles(p, pose);
    const limW = Math.max(0, VIEW_HALF_W - halfW);
    const limH = Math.max(0, VIEW_HALF_H - halfH);
    let ax = a.front ? a.ax : a.ax >= 0 ? 90 : -90;
    let ay = a.front ? a.ay : 0;
    if (a.front && Math.abs(ax) <= limW && Math.abs(ay) <= limH) return p;
    ax = Math.max(-limW, Math.min(limW, ax));
    ay = Math.max(-limH, Math.min(limH, ay));
    const rad = Math.PI / 180;
    const dist = Math.max(40, p.distance(pose.eye));
    const dir = pose.fwd.add(pose.right.uniformScale(Math.tan(ax * rad))).add(pose.up.uniformScale(Math.tan(ay * rad))).normalize();
    return pose.eye.add(dir.uniformScale(dist));
  }

  /** True when a placed block lies wholly inside the view. */
  fits(pl: Placement | null, pose: HeadPose = this.headPose()): boolean {
    if (!pl) return false;
    const a = this.viewAngles(pl.centre, pose);
    return a.front && Math.abs(a.ax) + pl.halfW <= VIEW_HALF_W + 0.01 && Math.abs(a.ay) + pl.halfH <= VIEW_HALF_H + 0.01;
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
        fixed(this.root, "Corner " + (k + 1), this.opaque, 12, (g) => {
          g.cylinder(v3(0, 0, 0), 2.4, 25, WHITE, 14);
          g.sphere(v3(0, 26, 0), 4.5, WHITE, 8, 12);
        }),
      );
    }
    this.words = new WordsBlock(this.root, "Words", 60);
    this.note = new WordsBlock(this.root, "Note", 60);
    this.buildAudio();
  }

  private figure(id: number): Figure {
    while (this.figures.length <= id) {
      const k = this.figures.length;
      const f = new Figure(this.root, k, this.figureMeshes, this.opaque, 10);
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
    mask.mainPass.colorMask = new vec4b(false, false, false, false);
    const ground = new Geo();
    const deck = -173;
    const ix0 = -431, ix1 = 431, iz0 = -631, iz1 = -169;
    const far = 6000;
    const clear: RGBA = [0, 0, 0, 0];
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
    r.mainMaterial = this.opaque;
    r.renderOrder = 0;
    this.water = new Layer(parent, "Water", this.blend, 20);
    this.water.set("water", (g) => waterSurface(g, STAND_IN, y, hex("#8FE3EC", 0.5)));
    this.lines = new Layer(parent, "Water lines", this.blend, 21);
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
      f.draw(p);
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
          g.hatch(o, pool.u, pool.v, UPV, u0, u0 + pool.cellU, v0, v0 + pool.cellV, 16, 1.8, withAlpha(AMBER, 0.95 * Math.round(c.strength * 20) / 20));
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

    // Words, the note above a swimmer, the arrow, the buttons.
    this.drawWords(view, pose, poses);
    const pointer = watch ? watch.pointer : drill ? drill.pointer : null;
    this.drawArrow(pointer, pose);
    this.buttons.show(view.buttons, pose, this);
    this.drawn.buttons = view.buttons.map((b) => b.label);
  }

  private drawWords(view: SessionView, pose: HeadPose, poses: Pose[]): void {
    const w = view.words;
    const place = (p: vec3, hw: number, hh: number) => this.intoView(p, hw, hh, pose);
    const pool = view.pool;
    const drill = view.drill;
    const above = (p: V3, h: number) => toVec(add(p, v3(0, h, 0)));
    if (!w || (!w.title && !w.detail)) {
      this.words.hide();
      this.wordsPlace = null;
      this.drawn.words = "";
    } else {
      let anchor: vec3;
      if (view.screen === "setup") {
        const r = view.reticle;
        if (r) {
          const fh = normalize(flat(fromVec(pose.fwd)));
          anchor = toVec(add(add(r, scale(fh, 40)), v3(0, 25, 0)));
        } else anchor = pose.eye.add(pose.fwd.uniformScale(300));
      } else if (drill && (drill.phase === "found" || drill.phase === "revealed") && drill.ring !== null) {
        const f = this.figures[drill.ring];
        anchor = f ? above(f.headTop, 45) : above(pool ? pool.centre : fromVec(pose.eye), 60);
      } else if (drill && drill.phase === "replay" && drill.spot) {
        const right = normalize(flat(fromVec(pose.right)));
        anchor = toVec(add(add(drill.spot, scale(right, 90)), v3(0, 45, 0)));
      } else if (pool) anchor = above(pool.centre, 60);
      else anchor = pose.eye.add(pose.fwd.uniformScale(300));
      const beside = !!drill && drill.phase === "replay";
      this.wordsPlace = this.words.show(w, anchor, pose.eye, place, beside ? "centre" : "bottom", pose.up);
      this.drawn.words = [w.title, w.detail, w.hint].join(" | ");
    }
    const note = drill ? drill.note : null;
    const f = note ? this.figures[note.id] : null;
    if (note && f) {
      this.notePlace = this.note.show(note.words, above(f.headTop, 30), pose.eye, place, "bottom", pose.up);
      this.drawn.note = note.words.title;
    } else {
      this.note.hide();
      this.notePlace = null;
      this.drawn.note = "";
    }
  }

  private drawArrow(target: V3 | null, pose: HeadPose): void {
    this.drawn.arrow = !!target;
    if (!target) {
      this.arrow.enabled = false;
      return;
    }
    const d = toVec(target).sub(pose.eye);
    let x = d.dot(pose.right);
    let yv = d.dot(pose.up);
    if (Math.hypot(x, yv) < 1e-3) x = 1;
    const len = Math.hypot(x, yv);
    x /= len;
    yv /= len;
    const D = 80;
    const rad = Math.PI / 180;
    const hw = D * Math.tan((VIEW_HALF_W - 2.5) * rad);
    const hh = D * Math.tan((VIEW_HALF_H - 2.5) * rad);
    // On the rectangle just inside the edge, in the target's direction.
    const k = Math.min(hw / Math.max(1e-6, Math.abs(x)), hh / Math.max(1e-6, Math.abs(yv)));
    const p = pose.eye.add(pose.fwd.uniformScale(D)).add(pose.right.uniformScale(x * k)).add(pose.up.uniformScale(yv * k));
    const t = this.arrow.getTransform();
    this.arrow.enabled = true;
    t.setWorldPosition(p);
    const base = quat.lookAt(pose.fwd.uniformScale(-1), pose.up);
    t.setWorldRotation(base.multiply(quat.angleAxis(Math.atan2(yv, x), vec3.forward())));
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
