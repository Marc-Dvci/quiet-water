// The swimmers, drawn from a Core `Pose`: a head with a swim cap, a torso, legs and two arms. The meshes are built
// once; each frame only the parts' transforms move. Parts under the water are seen through the see-through water
// surface, which draws after them, so they read fainter and tinted aqua.

import { Pose } from "../Core/Swimmers";
import { V3, add, normalize, scale, v3 } from "../Core/Vec3";
import { Geo, RGBA, SUN, hex } from "./Geo";
import { makeBuilder } from "./GeoMesh";

export const CAPS: RGBA[] = ["#FF6F59", "#FFD23F", "#9BE564", "#5CC8FF", "#B28DFF", "#F4F6F8"].map((h) => hex(h));
export const SKIN: RGBA = hex("#E6ECEF");
/** The same tone seen through the water: fainter and aqua. */
const UNDER: RGBA = [0.62, 0.84, 0.88, 1];
const blendTo = (a: RGBA, b: RGBA, t: number): RGBA => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, 1];

const HEAD_R = 11;
const TORSO_LEN = 44;
const ARM_LEN = 54;
const LEGS_LEN = 66;
const UP = v3(0, 1, 0);

export const toVec = (p: V3): vec3 => new vec3(p.x, p.y, p.z);

function lit(): Geo {
  const g = new Geo();
  g.light = SUN;
  return g;
}

/** Meshes shared by every swimmer: one head per cap colour, a torso, an arm, the legs. */
export class FigureMeshes {
  readonly heads: RenderMesh[] = [];
  readonly torso: RenderMesh;
  readonly arm: RenderMesh;
  readonly legs: RenderMesh;

  constructor() {
    for (const cap of CAPS) {
      const g = lit();
      // Face toward -z. The cap covers the top and the back of the head.
      g.sphere(v3(0, 0, 0), HEAD_R, (n) => (n.y > 0.18 || (n.z > 0.3 && n.y > -0.4) ? cap : SKIN), 12, 18);
      this.heads.push(makeBuilder(g).getMesh());
    }
    const t = lit();
    // Shoulders in the light, the rest of the torso under the water.
    t.capsule(v3(0, 0, 0), v3(0, -TORSO_LEN, 0), 13, (_n, p) => blendTo(SKIN, UNDER, Math.max(0, Math.min(1, (-p.y - 4) / 18))), 5, 16);
    this.torso = makeBuilder(t).getMesh();
    const a = lit();
    a.capsule(v3(0, 0, 0), v3(0, -ARM_LEN, 0), 4.5, SKIN, 4, 12);
    this.arm = makeBuilder(a).getMesh();
    const l = lit();
    l.capsule(v3(0, 0, 0), v3(0, -LEGS_LEN, 0), 8, blendTo(SKIN, UNDER, 1), 4, 14);
    this.legs = makeBuilder(l).getMesh();
  }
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

/** One swimmer's scene objects. */
export class Figure {
  readonly root: SceneObject;
  private readonly head: RenderMeshVisual;
  private readonly torso: RenderMeshVisual;
  private readonly legs: RenderMeshVisual;
  private readonly arms: RenderMeshVisual[];
  private cap = -1;

  constructor(
    parent: SceneObject,
    readonly id: number,
    private readonly meshes: FigureMeshes,
    mat: Material,
    order: number,
  ) {
    this.root = global.scene.createSceneObject("Swimmer " + id);
    this.root.setParent(parent);
    this.head = part(this.root, "Head", meshes.heads[0], mat, order);
    this.torso = part(this.root, "Torso", meshes.torso, mat, order);
    this.legs = part(this.root, "Legs", meshes.legs, mat, order);
    this.arms = [part(this.root, "Right arm", meshes.arm, mat, order), part(this.root, "Left arm", meshes.arm, mat, order)];
  }

  /** Where the top of the head is, for notes and words above the swimmer. */
  headTop = v3(0, 0, 0);

  draw(p: Pose): void {
    if (p.cap !== this.cap) {
      this.cap = p.cap;
      this.head.mesh = this.meshes.heads[((p.cap % CAPS.length) + CAPS.length) % CAPS.length];
    }
    const yaw = (p.yawDeg * Math.PI) / 180;
    const F = v3(-Math.sin(yaw), 0, -Math.cos(yaw));
    const R = v3(Math.cos(yaw), 0, -Math.sin(yaw));
    const phi = ((10 + 80 * Math.max(0, Math.min(1, p.upright))) * Math.PI) / 180;
    // Body axis from the head to the feet, and the belly side.
    const b = add(scale(F, -Math.cos(phi)), scale(UP, -Math.sin(phi)));
    const nb = add(scale(F, Math.sin(phi)), scale(UP, -Math.cos(phi)));
    const h = scale(b, -1);

    const C = add(p.pos, v3(0, p.headUp - HEAD_R, 0));
    this.headTop = add(p.pos, v3(0, p.headUp, 0));
    const pitch = (-(1 - p.upright) * 55 + p.tiltDeg) * (Math.PI / 180);
    const ht = this.head.getTransform();
    ht.setWorldPosition(toVec(C));
    ht.setWorldRotation(quat.angleAxis(yaw, vec3.up()).multiply(quat.angleAxis(pitch, vec3.right())));

    const S = add(C, scale(b, 17));
    const bodyRot = quat.lookAt(toVec(scale(nb, -1)), toVec(h));
    const tt = this.torso.getTransform();
    tt.setWorldPosition(toVec(add(S, scale(b, 6))));
    tt.setWorldRotation(bodyRot);
    tt.setLocalScale(new vec3(1.3, 1, 0.8));
    const lt = this.legs.getTransform();
    lt.setWorldPosition(toVec(add(S, scale(b, 58))));
    lt.setWorldRotation(bodyRot);
    lt.setLocalScale(new vec3(1.6, 1, 0.9));

    const tau = Math.PI * 2;
    for (let k = 0; k < 2; k++) {
      const s = k === 0 ? 1 : -1;
      const shoulder = add(add(S, scale(b, 5)), scale(R, 17 * s));
      let dir: V3;
      let len = 1;
      if (p.arms === "stroke") {
        // Front crawl: reach, pull under the body, push back, then a low recovery out to the side.
        const a = tau * (p.armPhase + 0.5 * k);
        const sn = Math.sin(a);
        dir = add(add(scale(h, Math.cos(a)), scale(nb, sn > 0 ? sn : 0.35 * sn)), scale(R, (0.15 + (sn < 0 ? -0.4 * sn : 0)) * s));
      } else if (p.arms === "splash") {
        dir = add(add(scale(R, 0.75 * s), scale(F, 0.55)), scale(UP, 0.15 + 0.45 * Math.cos(tau * p.armPhase)));
      } else if (p.arms === "press") {
        dir = add(add(scale(R, 0.95 * s), scale(F, 0.15)), scale(UP, -(0.25 + 0.12 * Math.sin(tau * p.armPhase))));
      } else {
        dir = add(add(scale(R, 0.22 * s), scale(F, 0.97)), scale(UP, 0.12));
        len = 0.8;
      }
      const at = this.arms[k].getTransform();
      at.setWorldPosition(toVec(shoulder));
      at.setWorldRotation(quat.rotationFromTo(vec3.down(), toVec(normalize(dir))));
      at.setLocalScale(new vec3(1, len, 1));
    }
  }
}
