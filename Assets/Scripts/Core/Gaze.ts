// Where the wearer is facing. Lenses get no eye position, so the head's direction stands in for the eyes,
// with a cone round it for the eyes' own movement.

import { V3, add, angleDeg, scale, sub } from "./Vec3";

/** Half-angle of the cone round the head's direction that counts as looked at, degrees. */
export const LOOK_CONE_DEG = 12;
/** A head turning faster than this sees nothing clearly, degrees per second. */
export const MAX_TURN_DEG_PER_S = 120;
/** Hits further than this are ignored, cm. */
export const MAX_REACH_CM = 5000;

/** Where the head's ray meets the water, or null when it points above the water or past `MAX_REACH_CM`. */
export function hitWater(eye: V3, fwd: V3, waterY: number): V3 | null {
  if (fwd.y > -1e-6) return null;
  const t = (waterY - eye.y) / fwd.y;
  if (t <= 0) return null;
  const p = add(eye, scale(fwd, t));
  if (Math.hypot(p.x - eye.x, p.z - eye.z) > MAX_REACH_CM) return null;
  return p;
}

/** True when the point sits inside the cone round the head's direction. */
export function inCone(eye: V3, fwd: V3, p: V3, coneDeg = LOOK_CONE_DEG): boolean {
  return angleDeg(fwd, sub(p, eye)) <= coneDeg;
}

/** How fast the head turned between two frames, degrees per second. */
export function turnRate(before: V3, now: V3, dt: number): number {
  if (dt <= 0) return 0;
  return angleDeg(before, now) / dt;
}
