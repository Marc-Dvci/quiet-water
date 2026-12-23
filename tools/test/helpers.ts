import { Pool, outline } from "../../Assets/Scripts/Core/Pool";
import { V3, add, normalize, scale, sub, v3 } from "../../Assets/Scripts/Core/Vec3";

/** The test pool: 9 m by 4.5 m, water 150 cm below the eye, near side 150 cm in front of the watcher. */
export const CORNERS: V3[] = [v3(-450, -150, -200), v3(450, -150, -200), v3(450, -150, -650), v3(-450, -150, -650)];
export const EYE = v3(0, 0, -50);

export function testPool(): Pool {
  const r = outline(CORNERS);
  if (!r.pool) throw new Error(String(r.problem));
  return r.pool;
}

export const aim = (from: V3, to: V3): V3 => normalize(sub(to, from));

/** Straight up: no water in view. */
export const SKY = v3(0, 1, 0);

/** Runs `fn` every `dt` seconds for `seconds`. */
export function run(seconds: number, dt: number, fn: (t: number) => void): void {
  const n = Math.round(seconds / dt);
  for (let k = 1; k <= n; k++) fn(k * dt);
}

/** A watcher 2.5 m back from the near side. */
export const EYE_BACK = v3(0, 0, 50);

/**
 * A steady scan of the water: three rows, near to far, end to end, then back the same way.
 * Returns where the head faces at time t for a round trip of `period` seconds.
 */
export function scan(pool: Pool, eye: V3, t: number, period = 8): V3 {
  const rows = [pool.sizeV / 6, pool.sizeV / 2, (5 * pool.sizeV) / 6];
  const lo = 50;
  const hi = pool.sizeU - 50;
  const pts: { u: number; v: number }[] = [];
  rows.forEach((v, k) => {
    if (k % 2 === 0) pts.push({ u: lo, v }, { u: hi, v });
    else pts.push({ u: hi, v }, { u: lo, v });
  });
  const seg = pts.slice(1).map((p, k) => Math.hypot(p.u - pts[k].u, p.v - pts[k].v));
  const total = seg.reduce((s, x) => s + x, 0);
  const phase = (t % period) / period;
  let along = (phase < 0.5 ? phase * 2 : (1 - phase) * 2) * total;
  let k = 0;
  while (k < seg.length - 1 && along > seg[k]) {
    along -= seg[k];
    k++;
  }
  const f = Math.min(1, along / seg[k]);
  const u = pts[k].u + (pts[k + 1].u - pts[k].u) * f;
  const v = pts[k].v + (pts[k + 1].v - pts[k].v) * f;
  const target = add(pool.origin, add(scale(pool.u, u), scale(pool.v, v)));
  return aim(eye, v3(target.x, pool.y, target.z));
}
