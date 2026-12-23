// The pool: four corners pinched at the water's edge become a flat outline cut into cells about 50 cm across.

import { UP, V3, add, cross, distance, dot, normalize, scale, sub, v3 } from "./Vec3";

export interface Cell {
  index: number;
  i: number;
  j: number;
  center: V3;
}

export interface Edge {
  a: V3;
  b: V3;
  length: number;
}

export interface Pool {
  /** Corners in order round the pool, all at water height. */
  corners: V3[];
  edges: Edge[];
  /** Height of the water, cm. */
  y: number;
  centre: V3;
  /** Area in square metres. */
  areaM2: number;
  /** Grid frame: `origin` is one corner of the rectangle round the pool, `u` runs along its longest side. */
  origin: V3;
  u: V3;
  v: V3;
  sizeU: number;
  sizeV: number;
  /** Size of one cell along u and along v, cm. */
  cellU: number;
  cellV: number;
  cells: Cell[];
}

export type OutlineProblem = "count" | "short-side" | "not-convex" | "small" | "large";
export interface OutlineResult {
  ok: boolean;
  pool: Pool | null;
  problem: OutlineProblem | null;
}

const refuse = (problem: OutlineProblem): OutlineResult => ({ ok: false, pool: null, problem });

export const MIN_SIDE_CM = 150;
export const MIN_AREA_M2 = 3;
export const MAX_AREA_M2 = 1250;
export const CELL_CM = 50;

/** Signed area of the outline seen from above (x, z), in cm². */
function signedArea(p: V3[]): number {
  let s = 0;
  for (let k = 0; k < p.length; k++) {
    const a = p[k];
    const b = p[(k + 1) % p.length];
    s += a.x * b.z - b.x * a.z;
  }
  return s / 2;
}

/** Turn at corner b going a -> b -> c, seen from above. */
const turn = (a: V3, b: V3, c: V3): number => (b.x - a.x) * (c.z - b.z) - (b.z - a.z) * (c.x - b.x);

export function outline(points: V3[], cellSize = CELL_CM): OutlineResult {
  if (points.length !== 4) return refuse("count");
  const y = points.reduce((s, p) => s + p.y, 0) / 4;
  const flatPts = points.map((p) => v3(p.x, y, p.z));
  const c0 = flatPts.reduce((s, p) => add(s, p), v3(0, 0, 0));
  const centre = scale(c0, 1 / 4);
  const corners = [...flatPts].sort(
    (a, b) => Math.atan2(a.z - centre.z, a.x - centre.x) - Math.atan2(b.z - centre.z, b.x - centre.x),
  );

  const edges: Edge[] = corners.map((a, k) => {
    const b = corners[(k + 1) % 4];
    return { a, b, length: distance(a, b) };
  });
  if (edges.some((e) => e.length < MIN_SIDE_CM)) return refuse("short-side");

  const turns = corners.map((b, k) => turn(corners[(k + 3) % 4], b, corners[(k + 1) % 4]));
  const positive = turns.every((t) => t > 1e-6);
  const negative = turns.every((t) => t < -1e-6);
  if (!positive && !negative) return refuse("not-convex");

  const areaM2 = Math.abs(signedArea(corners)) / 10000;
  if (areaM2 < MIN_AREA_M2) return refuse("small");
  if (areaM2 > MAX_AREA_M2) return refuse("large");

  // Grid frame along the longest side.
  let longest = 0;
  edges.forEach((e, k) => {
    if (e.length > edges[longest].length) longest = k;
  });
  const u = normalize(sub(edges[longest].b, edges[longest].a));
  let v = normalize(cross(u, UP));
  const base = edges[longest].a;
  const others = corners.map((p) => dot(sub(p, base), v));
  if (others.reduce((s, x) => s + x, 0) < 0) v = scale(v, -1);
  const us = corners.map((p) => dot(sub(p, base), u));
  const vs = corners.map((p) => dot(sub(p, base), v));
  const minU = Math.min(...us);
  const minV = Math.min(...vs);
  const sizeU = Math.max(...us) - minU;
  const sizeV = Math.max(...vs) - minV;
  const origin = add(base, add(scale(u, minU), scale(v, minV)));

  const nu = Math.max(1, Math.round(sizeU / cellSize));
  const nv = Math.max(1, Math.round(sizeV / cellSize));
  const cellU = sizeU / nu;
  const cellV = sizeV / nv;
  const pool: Pool = { corners, edges, y, centre, areaM2, origin, u, v, sizeU, sizeV, cellU, cellV, cells: [] };
  for (let i = 0; i < nu; i++) {
    for (let j = 0; j < nv; j++) {
      const center = toWorld(pool, (i + 0.5) * cellU, (j + 0.5) * cellV);
      if (contains(pool, center)) pool.cells.push({ index: pool.cells.length, i, j, center });
    }
  }
  return { ok: true, pool, problem: null };
}

/** World point for grid coordinates (cm along u and v from the origin). */
export function toWorld(pool: Pool, cu: number, cv: number): V3 {
  return add(pool.origin, add(scale(pool.u, cu), scale(pool.v, cv)));
}

/** Grid coordinates of a world point. */
export function toGrid(pool: Pool, p: V3): { u: number; v: number } {
  const d = sub(p, pool.origin);
  return { u: dot(d, pool.u), v: dot(d, pool.v) };
}

/** True when the point lies over the water (height ignored). */
export function contains(pool: Pool, p: V3, margin = 0): boolean {
  const c = pool.corners;
  const sign = Math.sign(turn(c[3], c[0], c[1]));
  for (let k = 0; k < 4; k++) {
    const a = c[k];
    const b = c[(k + 1) % 4];
    const side = ((b.x - a.x) * (p.z - a.z) - (b.z - a.z) * (p.x - a.x)) * sign;
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    if (side / len < margin - 1e-6) return false;
  }
  return true;
}

export interface EdgePoint {
  edge: number;
  /** 0 at the edge's first corner, 1 at its second. */
  t: number;
  point: V3;
  distance: number;
}

export function nearestEdgePoint(pool: Pool, p: V3): EdgePoint {
  let best: EdgePoint | null = null;
  pool.edges.forEach((e, k) => {
    const d = sub(e.b, e.a);
    const t = Math.max(0, Math.min(1, dot(sub(p, e.a), d) / dot(d, d)));
    const point = add(e.a, scale(d, t));
    const dist = Math.hypot(p.x - point.x, p.z - point.z);
    if (!best || dist < best.distance) best = { edge: k, t, point, distance: dist };
  });
  return best as unknown as EdgePoint;
}

/** Size for the words: "9 × 4.5 m", the two sides of the rectangle round the pool. */
export function sizeWords(pool: Pool): string {
  const m = (cm: number) => {
    const r = Math.round(cm / 50) / 2;
    return Number.isInteger(r) ? String(r) : r.toFixed(1);
  };
  return `${m(pool.sizeU)} × ${m(pool.sizeV)} m`;
}
