// Code-built shapes for the Lens. Plain TypeScript with no Lens API, so every shape can be checked outside Lens Studio.
// Each vertex is position (3), normal (3), colour RGBA (4). Every triangle is turned so that its front faces its
// outward normal: back-face culling never hides a face, whatever order the points come in.
// Units are cm, y up. Points are in the local space of the object that shows the mesh.

import { V3, add, cross, distance, dot, length, normalize, scale, sub, v3 } from "../Core/Vec3";

export type RGBA = [number, number, number, number];
/** Colour for one vertex from its normal and position (for example a swim cap on a head). */
export type Paint = RGBA | ((n: V3, p: V3) => RGBA);

/** Numbers per vertex. */
export const STRIDE = 10;
/** Vertex layout for `new MeshBuilder(LAYOUT)`. */
export const LAYOUT = [
  { name: "position", components: 3 },
  { name: "normal", components: 3, normalized: true },
  { name: "color", components: 4 },
];

/** Vertices `from` up to but not including `to`. */
export interface Range {
  from: number;
  to: number;
}

export function hex(h: string, a = 1): RGBA {
  const n = parseInt(h.replace("#", ""), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255, a];
}
export const withAlpha = (c: RGBA, a: number): RGBA => [c[0], c[1], c[2], a];
export const shade = (c: RGBA, k: number): RGBA => [c[0] * k, c[1] * k, c[2] * k, c[3]];
export const mix = (a: RGBA, b: RGBA, t: number): RGBA => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
  a[3] + (b[3] - a[3]) * t,
];

/** A unit vector at right angles to n. */
export function perpendicular(n: V3): V3 {
  const a = Math.abs(n.y) < 0.9 ? v3(0, 1, 0) : v3(1, 0, 0);
  return normalize(cross(a, n));
}

/** Sun from above, slightly behind the watcher: for `geo.light`. */
export const SUN = { dir: normalize(v3(0.35, 1, 0.45)), ambient: 0.62 };

export class Geo {
  readonly data: number[] = [];
  readonly indices: number[] = [];
  /** When set, simple sun shading is baked into the colours: ambient + (1 - ambient) * max(0, n . dir). */
  light: { dir: V3; ambient: number } | null = null;

  get count(): number {
    return this.data.length / STRIDE;
  }

  clear(): void {
    this.data.length = 0;
    this.indices.length = 0;
  }

  vertex(p: V3, n: V3, paint: Paint): number {
    const c = typeof paint === "function" ? paint(n, p) : paint;
    let k = 1;
    if (this.light) k = this.light.ambient + (1 - this.light.ambient) * Math.max(0, dot(n, this.light.dir));
    this.data.push(p.x, p.y, p.z, n.x, n.y, n.z, c[0] * k, c[1] * k, c[2] * k, c[3]);
    return this.count - 1;
  }

  position(i: number): V3 {
    const o = i * STRIDE;
    return v3(this.data[o], this.data[o + 1], this.data[o + 2]);
  }

  normal(i: number): V3 {
    const o = i * STRIDE;
    return v3(this.data[o + 3], this.data[o + 4], this.data[o + 5]);
  }

  /** Triangle turned so its front faces `out` (by default the sum of its vertex normals). */
  tri(a: number, b: number, c: number, out?: V3): void {
    const pa = this.position(a);
    const n = cross(sub(this.position(b), pa), sub(this.position(c), pa));
    const o = out ?? add(add(this.normal(a), this.normal(b)), this.normal(c));
    if (dot(n, o) >= 0) this.indices.push(a, b, c);
    else this.indices.push(a, c, b);
  }

  /** Flat quad, corners in order round its edge, facing n. */
  quad(p0: V3, p1: V3, p2: V3, p3: V3, n: V3, paint: Paint): Range {
    const from = this.count;
    const a = this.vertex(p0, n, paint);
    const b = this.vertex(p1, n, paint);
    const c = this.vertex(p2, n, paint);
    const d = this.vertex(p3, n, paint);
    this.tri(a, b, c, n);
    this.tri(a, c, d, n);
    return { from, to: this.count };
  }

  /** Flat convex polygon, points in order round it, facing n. */
  polygon(points: V3[], n: V3, paint: Paint): Range {
    const from = this.count;
    const ids = points.map((p) => this.vertex(p, n, paint));
    for (let k = 1; k + 1 < ids.length; k++) this.tri(ids[0], ids[k], ids[k + 1], n);
    return { from, to: this.count };
  }

  /** Box from its centre and three half-axis vectors at right angles. 24 vertices, one normal per face. */
  box(center: V3, ax: V3, ay: V3, az: V3, paint: Paint): Range {
    const from = this.count;
    const axes = [ax, ay, az];
    for (let k = 0; k < 3; k++) {
      const a = axes[k];
      const b = axes[(k + 1) % 3];
      const d = axes[(k + 2) % 3];
      for (const s of [1, -1]) {
        const f = add(center, scale(a, s));
        const n = normalize(scale(a, s));
        this.quad(add(f, add(b, d)), add(f, sub(b, d)), sub(f, add(b, d)), add(f, sub(d, b)), n, paint);
      }
    }
    return { from, to: this.count };
  }

  /** Axis-aligned box from its centre and half sizes. */
  aabb(center: V3, hx: number, hy: number, hz: number, paint: Paint): Range {
    return this.box(center, v3(hx, 0, 0), v3(0, hy, 0), v3(0, 0, hz), paint);
  }

  /** Flat strip `width` wide along a polyline, lying at right angles to `up` (lines on the water, trails). */
  ribbon(input: V3[], width: number, up: V3, paint: Paint, closed = false): Range {
    const from = this.count;
    const points: V3[] = [];
    for (const p of input) if (points.length === 0 || distance(points[points.length - 1], p) > 0.05) points.push(p);
    if (closed && points.length > 2 && distance(points[0], points[points.length - 1]) <= 0.05) points.pop();
    const m = points.length;
    if (m < 2) return { from, to: from };
    const nUp = normalize(up);
    const segs = closed ? m : m - 1;
    const sides: V3[] = [];
    for (let i = 0; i < segs; i++) sides.push(normalize(cross(sub(points[(i + 1) % m], points[i]), nUp)));
    const left: number[] = [];
    const right: number[] = [];
    for (let i = 0; i < m; i++) {
      const prev = i > 0 ? sides[i - 1] : closed ? sides[segs - 1] : null;
      const next = i < segs ? sides[i] : null;
      let s: V3;
      if (prev && next && length(add(prev, next)) > 1e-3) {
        const avg = normalize(add(prev, next));
        s = scale(avg, 1 / Math.max(0.35, dot(avg, next))); // mitred join, capped on sharp turns
      } else s = (next ?? prev) as V3;
      const off = scale(s, width / 2);
      left.push(this.vertex(add(points[i], off), nUp, paint));
      right.push(this.vertex(sub(points[i], off), nUp, paint));
    }
    for (let i = 0; i < segs; i++) {
      const j = (i + 1) % m;
      this.tri(left[i], right[i], right[j], nUp);
      this.tri(left[i], right[j], left[j], nUp);
    }
    return { from, to: this.count };
  }

  /** Flat ring from radius rIn to rOut round `center`, at right angles to `up` (reticle, rings, spot). */
  ring(center: V3, rIn: number, rOut: number, up: V3, paint: Paint, segments = 48): Range {
    const from = this.count;
    const nUp = normalize(up);
    const e1 = perpendicular(nUp);
    const e2 = cross(nUp, e1);
    const inner: number[] = [];
    const outer: number[] = [];
    for (let i = 0; i < segments; i++) {
      const t = (i / segments) * Math.PI * 2;
      const d = add(scale(e1, Math.cos(t)), scale(e2, Math.sin(t)));
      inner.push(this.vertex(add(center, scale(d, rIn)), nUp, paint));
      outer.push(this.vertex(add(center, scale(d, rOut)), nUp, paint));
    }
    for (let i = 0; i < segments; i++) {
      const j = (i + 1) % segments;
      this.tri(inner[i], outer[i], outer[j], nUp);
      this.tri(inner[i], outer[j], inner[j], nUp);
    }
    return { from, to: this.count };
  }

  /** Flat filled circle facing `up` (trail dots). */
  disc(center: V3, r: number, up: V3, paint: Paint, segments = 20): Range {
    const from = this.count;
    const nUp = normalize(up);
    const e1 = perpendicular(nUp);
    const e2 = cross(nUp, e1);
    const c = this.vertex(center, nUp, paint);
    const rim: number[] = [];
    for (let i = 0; i < segments; i++) {
      const t = (i / segments) * Math.PI * 2;
      rim.push(this.vertex(add(center, add(scale(e1, r * Math.cos(t)), scale(e2, r * Math.sin(t)))), nUp, paint));
    }
    for (let i = 0; i < segments; i++) this.tri(c, rim[i], rim[(i + 1) % segments], nUp);
    return { from, to: this.count };
  }

  /**
   * Surface of revolution round `axis` (unit) from `base`. `profile` is [radius, height] from bottom to top.
   * Ends with a radius above zero are closed with a flat cap.
   */
  lathe(base: V3, axis: V3, profile: [number, number][], paint: Paint, segments = 24): Range {
    const from = this.count;
    const P = profile.length;
    const ax = normalize(axis);
    const e1 = perpendicular(ax);
    const e2 = cross(ax, e1);
    const n2: [number, number][] = profile.map((_, j) => {
      const a = profile[Math.max(0, j - 1)];
      const b = profile[Math.min(P - 1, j + 1)];
      const dr = b[0] - a[0];
      const dh = b[1] - a[1];
      const l = Math.hypot(dr, dh) || 1;
      return [dh / l, -dr / l];
    });
    const grid: number[][] = [];
    for (let i = 0; i < segments; i++) {
      const t = (i / segments) * Math.PI * 2;
      const d = add(scale(e1, Math.cos(t)), scale(e2, Math.sin(t)));
      grid.push(
        profile.map(([r, h], j) =>
          this.vertex(add(base, add(scale(d, r), scale(ax, h))), normalize(add(scale(d, n2[j][0]), scale(ax, n2[j][1]))), paint),
        ),
      );
    }
    for (let i = 0; i < segments; i++) {
      const a = grid[i];
      const b = grid[(i + 1) % segments];
      for (let j = 0; j + 1 < P; j++) {
        this.tri(a[j], a[j + 1], b[j + 1]);
        this.tri(a[j], b[j + 1], b[j]);
      }
    }
    if (profile[0][0] > 1e-6) this.disc(add(base, scale(ax, profile[0][1])), profile[0][0], scale(ax, -1), paint, segments);
    if (profile[P - 1][0] > 1e-6) this.disc(add(base, scale(ax, profile[P - 1][1])), profile[P - 1][0], ax, paint, segments);
    return { from, to: this.count };
  }

  sphere(center: V3, r: number, paint: Paint, rings = 10, segments = 16): Range {
    const profile: [number, number][] = [];
    for (let k = 0; k <= rings; k++) {
      const a = -Math.PI / 2 + (Math.PI * k) / rings;
      profile.push([r * Math.cos(a), r * Math.sin(a)]);
    }
    profile[0][0] = 0;
    profile[rings][0] = 0;
    return this.lathe(center, v3(0, 1, 0), profile, paint, segments);
  }

  /** Capsule whose two end spheres (radius r) are centred on a and b. */
  capsule(a: V3, b: V3, r: number, paint: Paint, rings = 5, segments = 14): Range {
    const len = distance(a, b);
    const profile: [number, number][] = [];
    for (let k = 0; k <= rings; k++) {
      const t = -Math.PI / 2 + (Math.PI / 2) * (k / rings);
      profile.push([r * Math.cos(t), r * Math.sin(t)]);
    }
    for (let k = 0; k <= rings; k++) {
      const t = (Math.PI / 2) * (k / rings);
      profile.push([r * Math.cos(t), len + r * Math.sin(t)]);
    }
    profile[0][0] = 0;
    profile[profile.length - 1][0] = 0;
    const axis = len > 1e-6 ? normalize(sub(b, a)) : v3(0, 1, 0);
    return this.lathe(a, axis, profile, paint, segments);
  }

  /** Upright cylinder standing on `base` (corner markers, posts). */
  cylinder(base: V3, r: number, h: number, paint: Paint, segments = 16): Range {
    return this.lathe(base, v3(0, 1, 0), [[r, 0], [r, h]], paint, segments);
  }

  /** Round tube of radius r along a path (ladder rails), ends capped. */
  tube(path: V3[], r: number, paint: Paint, sides = 10, caps = true): Range {
    const from = this.count;
    const m = path.length;
    if (m < 2) return { from, to: from };
    const tangents = path.map((_, i) => normalize(sub(path[Math.min(m - 1, i + 1)], path[Math.max(0, i - 1)])));
    let nrm = perpendicular(tangents[0]);
    const rings: number[][] = [];
    for (let i = 0; i < m; i++) {
      const t = tangents[i];
      nrm = normalize(sub(nrm, scale(t, dot(nrm, t)))); // carried along the path without twisting
      const bin = cross(t, nrm);
      const ring: number[] = [];
      for (let k = 0; k < sides; k++) {
        const a = (k / sides) * Math.PI * 2;
        const d = add(scale(nrm, Math.cos(a)), scale(bin, Math.sin(a)));
        ring.push(this.vertex(add(path[i], scale(d, r)), d, paint));
      }
      rings.push(ring);
    }
    for (let i = 0; i + 1 < m; i++) {
      for (let k = 0; k < sides; k++) {
        const k2 = (k + 1) % sides;
        this.tri(rings[i][k], rings[i + 1][k], rings[i + 1][k2]);
        this.tri(rings[i][k], rings[i + 1][k2], rings[i][k2]);
      }
    }
    if (caps) {
      this.disc(path[0], r, scale(tangents[0], -1), paint, sides);
      this.disc(path[m - 1], r, tangents[m - 1], paint, sides);
    }
    return { from, to: this.count };
  }

  /**
   * The mark on one cell of a grid frame (`origin`, unit `u` and `v` as in Pool): three thin diagonal lines, wholly
   * `inset` inside [u0, u1] x [v0, v1], so neighbouring cells keep a gap and the water shows between the lines.
   */
  cellMark(origin: V3, u: V3, v: V3, up: V3, u0: number, u1: number, v0: number, v1: number, inset: number, width: number, paint: Paint): Range {
    const from = this.count;
    const at = (cu: number, cv: number): V3 => add(origin, add(scale(u, cu), scale(v, cv)));
    const o = width / 2 / Math.SQRT2;
    const a0 = u0 + inset;
    const a1 = u1 - inset;
    const b0 = v0 + inset;
    const b1 = v1 - inset;
    const mid = (a0 + a1 + b0 + b1) / 2;
    const step = ((a1 - a0 + b1 - b0) / 2) * 0.5;
    for (const k of [-1, 0, 1]) {
      const s = mid + k * step; // the line cu + cv = s
      const t0 = Math.max(a0, s - b1) + o;
      const t1 = Math.min(a1, s - b0) - o;
      if (t1 - t0 < width) continue;
      this.quad(at(t0 + o, s - t0 + o), at(t1 + o, s - t1 + o), at(t1 - o, s - t1 - o), at(t0 - o, s - t0 - o), up, paint);
    }
    return { from, to: this.count };
  }

  /** Arrow head ">" in the local XY plane, pointing +X and facing +Z, `size` tall. */
  chevron(size: number, thick: number, paint: Paint): Range {
    const h = size / 2;
    return this.ribbon([v3(-h * 0.6, h, 0), v3(h * 0.4, 0, 0), v3(-h * 0.6, -h, 0)], thick, v3(0, 0, 1), paint);
  }
}

// ---------- The stand-in pool ----------

export interface PoolStyle {
  /** Height of the paving. */
  deckY: number;
  /** Coping top above the paving, its thickness and its width. */
  copingRaise: number;
  copingThick: number;
  copingWidth: number;
  /** From the coping top down to the floor. */
  depth: number;
  tile: number;
  /** The darker tile line: how far under the water it starts, and its height. */
  bandTop: number;
  bandHeight: number;
  coping: RGBA;
  tileA: RGBA;
  tileB: RGBA;
  band: RGBA;
  floor: RGBA;
}

export const POOL_STYLE: PoolStyle = {
  deckY: -173,
  copingRaise: 2,
  copingThick: 5,
  copingWidth: 30,
  depth: 140,
  tile: 25,
  bandTop: 3,
  bandHeight: 12,
  coping: hex("#DADFE3"),
  tileA: hex("#BFE8F3"),
  tileB: hex("#AEDFEE"),
  band: hex("#2F78A8"),
  floor: hex("#9ED8E8"),
};

const centroid = (pts: V3[]): V3 => scale(pts.reduce((s, p) => add(s, p), v3(0, 0, 0)), 1 / pts.length);

/** Horizontal unit normal of edge a -> b pointing away from `centre`. */
function outwardNormal(a: V3, b: V3, centre: V3): V3 {
  const d = sub(b, a);
  let n = normalize(v3(d.z, 0, -d.x));
  if (dot(n, sub(a, centre)) < 0) n = scale(n, -1);
  return n;
}

/** True when p (height ignored) lies inside the convex outline by at least `inset` cm. */
export function insideConvex(corners: V3[], p: V3, inset = 0): boolean {
  const c = centroid(corners);
  for (let k = 0; k < corners.length; k++) {
    const a = corners[k];
    const n = outwardNormal(a, corners[(k + 1) % corners.length], c);
    if (dot(v3(p.x - a.x, 0, p.z - a.z), n) > -inset) return false;
  }
  return true;
}

/** Inner walls (tiled, darker tile line under the water), floor and coping of a pool cut into the paving.
 * `corners`: the water's edge in order round the pool (convex), at any height. Opaque: show with VertexColorOpaque. */
export function poolBody(g: Geo, corners: V3[], waterY: number, s: PoolStyle = POOL_STYLE): void {
  const top = s.deckY + s.copingRaise;
  const wallTop = top - s.copingThick;
  const floorY = top - s.depth;
  const c = centroid(corners);
  const ring = corners.map((p) => v3(p.x, 0, p.z));
  const n = ring.length;
  const up = v3(0, 1, 0);

  // Row heights down the wall: above the water, the dark line, then whole tiles to the floor.
  const bandStart = waterY - s.bandTop;
  const bandEnd = bandStart - s.bandHeight;
  const ys = [wallTop, bandStart, bandEnd];
  while (ys[ys.length - 1] - s.tile > floorY + 2) ys.push(ys[ys.length - 1] - s.tile);
  ys.push(floorY);

  for (let k = 0; k < n; k++) {
    const a = ring[k];
    const b = ring[(k + 1) % n];
    const inward = scale(outwardNormal(a, b, c), -1);
    const cols = Math.max(1, Math.round(distance(a, b) / s.tile));
    for (let r = 0; r + 1 < ys.length; r++) {
      const yHi = ys[r];
      const yLo = ys[r + 1];
      const deep = 1 - 0.22 * ((wallTop - (yHi + yLo) / 2) / s.depth);
      for (let q = 0; q < cols; q++) {
        const p0 = add(a, scale(sub(b, a), q / cols));
        const p1 = add(a, scale(sub(b, a), (q + 1) / cols));
        const col = r === 1 ? s.band : (q + r) % 2 === 0 ? s.tileA : s.tileB;
        g.quad(v3(p0.x, yHi, p0.z), v3(p1.x, yHi, p1.z), v3(p1.x, yLo, p1.z), v3(p0.x, yLo, p0.z), inward, shade(col, deep));
      }
    }
  }
  g.polygon(ring.map((p) => v3(p.x, floorY, p.z)), up, shade(s.floor, 0.78));

  // Coping: mitred frame round the water, a little proud of the paving.
  const normals = ring.map((a, k) => outwardNormal(a, ring[(k + 1) % n], c));
  const outer = ring.map((p, k) => {
    const n0 = normals[(k + n - 1) % n];
    const n1 = normals[k];
    return add(p, scale(add(n0, n1), s.copingWidth / (1 + dot(n0, n1))));
  });
  for (let k = 0; k < n; k++) {
    const j = (k + 1) % n;
    const ik = ring[k];
    const ij = ring[j];
    const ok = outer[k];
    const oj = outer[j];
    g.quad(v3(ik.x, top, ik.z), v3(ij.x, top, ij.z), v3(oj.x, top, oj.z), v3(ok.x, top, ok.z), up, s.coping);
    g.quad(v3(ok.x, top, ok.z), v3(oj.x, top, oj.z), v3(oj.x, s.deckY - 1, oj.z), v3(ok.x, s.deckY - 1, ok.z), normals[k], s.coping);
    g.quad(v3(ik.x, top, ik.z), v3(ij.x, top, ij.z), v3(ij.x, wallTop, ij.z), v3(ik.x, wallTop, ik.z), scale(normals[k], -1), s.coping);
  }
}

/** The water surface: a flat see-through polygon. Show with VertexColorBlend, drawn after everything under it,
 * so whatever is under the water (walls, the lower parts of swimmers) shows through tinted and fainter. */
export function waterSurface(g: Geo, corners: V3[], waterY: number, paint: Paint = hex("#8FE3EC", 0.45)): Range {
  return g.polygon(corners.map((p) => v3(p.x, waterY, p.z)), v3(0, 1, 0), paint);
}

/** Slow glints drifting across the water at time t (seconds): a few thin, gently wavy lines that fade in and out along
 * their length, so they never read as edges. Rebuild a few times a second. */
export function waterLines(g: Geo, corners: V3[], waterY: number, t: number, along: V3, lines = 5, width = 1.3, paint: RGBA = hex("#E8FBFF", 0.3)): void {
  const dir = normalize(v3(along.x, 0, along.z));
  const across = v3(-dir.z, 0, dir.x);
  const c = centroid(corners);
  const us = corners.map((p) => dot(sub(p, c), dir));
  const vs = corners.map((p) => dot(sub(p, c), across));
  const uMin = Math.min(...us);
  const uMax = Math.max(...us);
  const vMin = Math.min(...vs);
  const span = Math.max(...vs) - vMin;
  const up = v3(0, 1, 0);
  for (let i = 0; i < lines; i++) {
    const f = (i / lines + 0.07 * Math.sin(i * 5.1) + t * 0.01 + 1) % 1; // about 4 cm a second across a 4 m pool
    const strong = paint[3] * Math.sin(Math.PI * f) * (0.75 + 0.25 * Math.sin(i * 2.3));
    const glint = (p: V3): number => {
      const u = dot(sub(p, c), dir);
      const k = 0.5 + 0.5 * Math.sin(u * 0.011 + i * 2.4 + t * 0.12);
      return strong * k * k;
    };
    const colour = (_n: V3, p: V3): RGBA => withAlpha(paint, glint(p));
    let run: V3[] = [];
    const flush = (): void => {
      if (run.length > 1) g.ribbon(run, width, up, colour);
      run = [];
    };
    for (let u = uMin; u <= uMax; u += 12) {
      const wave = 5 * Math.sin(u * 0.035 + i * 1.7 + t * 0.5) + 2.2 * Math.sin(u * 0.083 - i * 2.9 + t * 0.8);
      const p = add(c, add(scale(dir, u), scale(across, vMin + f * span + wave)));
      const q = v3(p.x, waterY + 0.3, p.z);
      if (insideConvex(corners, q, 6)) run.push(q);
      else flush();
    }
    flush();
  }
}

/** A steel ladder hanging on the wall: `edge` is the point on the water's edge it is centred on, `inward` the
 * horizontal direction into the pool, `along` the direction along that wall. Two curved rails, three steps. */
export function ladder(g: Geo, edge: V3, inward: V3, along: V3, waterY: number, deckY = POOL_STYLE.deckY, paint: RGBA = hex("#C9D1D6")): void {
  const at = (side: number, inCm: number, y: number): V3 => {
    const p = add(edge, add(scale(along, side), scale(inward, inCm)));
    return v3(p.x, y, p.z);
  };
  const R = 23.5;
  const topY = deckY + 70;
  for (const side of [-25, 25]) {
    const path: V3[] = [at(side, -35, deckY - 2), at(side, -35, topY - 20)];
    for (let k = 1; k <= 10; k++) {
      const th = Math.PI - (Math.PI * k) / 10;
      path.push(at(side, -11.5 + R * Math.cos(th), topY + R * Math.sin(th) - 20));
    }
    path.push(at(side, 12, waterY - 112), at(side, 4, waterY - 124));
    g.tube(path, 2, paint, 10);
  }
  for (const depthCm of [22, 52, 82]) {
    const y = waterY - depthCm;
    g.box(at(0, 12, y), scale(along, 24), v3(0, 1.2, 0), scale(inward, 4.5), paint);
  }
}
