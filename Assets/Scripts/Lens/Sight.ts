// Where things sit in the wearer's view, and where words can go. The view is flat here: x to the right and y up, as
// tangents of the angle from its centre, so straight edges stay straight and a block of words is a plain rectangle.
// Plain TypeScript with no Lens API.

import { V3, add, dot, flat, normalize, scale, sub, v3 } from "../Core/Vec3";

const RAD = Math.PI / 180;
export const tan = (deg: number): number => Math.tan(deg * RAD);

/** The view of the display, near enough: 32 x 37 degrees. */
export const VIEW_HALF_W = 16;
export const VIEW_HALF_H = 18.5;
/** Words and buttons keep this far inside the edge of the view, degrees. */
const EDGE = 0.5;
export const LIMIT_X = tan(VIEW_HALF_W - EDGE);
export const LIMIT_Y = tan(VIEW_HALF_H - EDGE);

export interface Head {
  eye: V3;
  fwd: V3;
  right: V3;
  up: V3;
}

export interface Box {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

export interface Seen {
  x: number;
  y: number;
  /** Distance ahead, cm. Not in front when below NEAR. */
  z: number;
}
const NEAR = 5;

export function see(p: V3, h: Head): Seen {
  const dx = p.x - h.eye.x;
  const dy = p.y - h.eye.y;
  const dz = p.z - h.eye.z;
  const z = dx * h.fwd.x + dy * h.fwd.y + dz * h.fwd.z;
  const k = z > NEAR ? 1 / z : 0;
  return { x: (dx * h.right.x + dy * h.right.y + dz * h.right.z) * k, y: (dx * h.up.x + dy * h.up.y + dz * h.up.z) * k, z };
}

/** The point of the world seen at (x, y), `z` cm ahead. */
export const at = (h: Head, x: number, y: number, z: number): V3 => add(h.eye, scale(add(h.fwd, add(scale(h.right, x), scale(h.up, y))), z));

/** The rectangle round the points in the view, each with a radius in cm; null when none is in front. */
export function boxOf(points: V3[], h: Head, r = 0): Box | null {
  let b: Box | null = null;
  for (const p of points) {
    const s = see(p, h);
    if (s.z <= NEAR) continue;
    const m = r / s.z;
    if (!b) b = { x0: s.x - m, x1: s.x + m, y0: s.y - m, y1: s.y + m };
    else {
      b.x0 = Math.min(b.x0, s.x - m);
      b.x1 = Math.max(b.x1, s.x + m);
      b.y0 = Math.min(b.y0, s.y - m);
      b.y1 = Math.max(b.y1, s.y + m);
    }
  }
  return b;
}

export const overlap = (a: Box, b: Box, gap = 0): boolean => a.x0 < b.x1 + gap && b.x0 < a.x1 + gap && a.y0 < b.y1 + gap && b.y0 < a.y1 + gap;

/** Points along the outer edge of the coping, every 20 cm: words stand above all of them. */
export function copingEdge(corners: V3[], width: number, top: number): V3[] {
  const n = corners.length;
  const c = scale(corners.reduce((s, p) => add(s, p), v3(0, 0, 0)), 1 / n);
  const out = corners.map((p, k) => {
    const side = (a: V3, b: V3): V3 => {
      const d = sub(b, a);
      const m = normalize(v3(d.z, 0, -d.x));
      return dot(m, sub(a, c)) < 0 ? scale(m, -1) : m;
    };
    const n0 = side(corners[(k + n - 1) % n], p);
    const n1 = side(p, corners[(k + 1) % n]);
    const q = add(p, scale(add(n0, n1), width / (1 + dot(n0, n1))));
    return v3(q.x, top, q.z);
  });
  const pts: V3[] = [];
  out.forEach((a, k) => {
    const d = sub(out[(k + 1) % n], a);
    const steps = Math.max(1, Math.ceil(Math.hypot(d.x, d.z) / 20));
    for (let i = 0; i < steps; i++) pts.push(add(a, scale(d, i / steps)));
  });
  return pts;
}

/** The far side of the outline in line with `p` as seen from the eye: where that line leaves the edge points. */
export function beyond(eye: V3, p: V3, edge: V3[]): V3 {
  const dir = normalize(flat(sub(p, eye)));
  let best: V3 | null = null;
  let far = -1;
  for (let k = 0; k < edge.length; k++) {
    const a = sub(edge[k], eye);
    const b = sub(edge[(k + 1) % edge.length], eye);
    // Side of the line of sight each end lies on; the crossing is between them.
    const sa = a.x * dir.z - a.z * dir.x;
    const sb = b.x * dir.z - b.z * dir.x;
    if (sa === sb || sa * sb > 0) continue;
    const t = sa / (sa - sb);
    const q = add(a, scale(sub(b, a), t));
    const d = q.x * dir.x + q.z * dir.z;
    if (d > far) {
      far = d;
      best = add(eye, q);
    }
  }
  return best ?? v3(p.x + dir.x * 60, p.y, p.z + dir.z * 60);
}

export interface Spot2 {
  x: number;
  y: number;
}

/** Which side of the pool's edge a block stands on: above all of it, below all of it, or anywhere. */
export type Side = "beyond" | "before" | "anywhere";

/**
 * Where the centre of a block goes: as near `want` as it can, wholly inside the view, on its `side` of every point of
 * `edge` in its width ("anywhere": as high as it can) and off every box of `avoid`. Null when there is no such place.
 */
export function placeBlock(halfW: number, halfH: number, want: Spot2, side: Side, edge: Seen[], edgeGap: number, avoid: Box[], gap: number): Spot2 | null {
  const limX = LIMIT_X - halfW;
  const limY = LIMIT_Y - halfH;
  if (limX < 0 || limY < 0) return null;
  const clampX = (x: number): number => Math.max(-limX, Math.min(limX, x));
  const xs = [clampX(want.x), 0, -limX, limX];
  for (const b of avoid) xs.push(b.x0 - halfW - gap - 1e-4, b.x1 + halfW + gap + 1e-4);
  let best: Spot2 | null = null;
  let bestCost = Infinity;
  for (const x of xs) {
    if (Math.abs(x) > limX + 1e-9) continue;
    let lo = -limY;
    let hi = limY;
    if (side !== "anywhere") {
      for (const s of edge) {
        if (s.z <= NEAR || Math.abs(s.x - x) > halfW + 0.01) continue;
        if (side === "beyond") lo = Math.max(lo, s.y + edgeGap + halfH);
        else hi = Math.min(hi, s.y - edgeGap - halfH);
      }
    }
    if (lo > hi) continue;
    const goal = side === "beyond" ? want.y : hi;
    const ys = [Math.max(lo, Math.min(hi, goal))];
    for (const b of avoid) if (b.x0 < x + halfW + gap && b.x1 > x - halfW - gap) ys.push(b.y1 + halfH + gap + 1e-4, b.y0 - halfH - gap - 1e-4);
    for (const y of ys) {
      if (y < lo - 1e-9 || y > hi + 1e-9) continue;
      const cost = Math.abs(x - want.x) + 1.3 * Math.abs(y - goal);
      if (cost >= bestCost) continue;
      const box = { x0: x - halfW, x1: x + halfW, y0: y - halfH, y1: y + halfH };
      if (avoid.some((b) => overlap(box, b, gap))) continue;
      best = { x, y };
      bestCost = cost;
    }
  }
  return best;
}
