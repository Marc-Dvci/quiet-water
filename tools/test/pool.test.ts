import { describe, expect, it } from "vitest";
import { CELL_CM, contains, nearestEdgePoint, outline, sizeWords, toGrid, toWorld } from "../../Assets/Scripts/Core/Pool";
import { v3 } from "../../Assets/Scripts/Core/Vec3";
import { CORNERS, testPool } from "./helpers";

describe("outline", () => {
  it("accepts four corners pinched in any order", () => {
    const a = outline(CORNERS);
    const b = outline([CORNERS[2], CORNERS[0], CORNERS[3], CORNERS[1]]);
    expect(a.ok && b.ok).toBe(true);
    expect(a.problem).toBeNull();
    const pa = a.pool!;
    const pb = b.pool!;
    expect(pa.areaM2).toBeCloseTo(40.5, 5);
    expect(pb.areaM2).toBeCloseTo(40.5, 5);
    expect(pa.corners.map((c) => [c.x, c.z]).sort()).toEqual(pb.corners.map((c) => [c.x, c.z]).sort());
  });

  it("cuts the water into cells about 50 cm across that cover it exactly", () => {
    const pool = testPool();
    expect(pool.cells.length).toBe(18 * 9);
    expect(pool.cellU).toBeCloseTo(CELL_CM, 5);
    expect(pool.cellV).toBeCloseTo(CELL_CM, 5);
    expect(pool.sizeU).toBeCloseTo(900, 5);
    expect(pool.sizeV).toBeCloseTo(450, 5);
    for (const c of pool.cells) expect(contains(pool, c.center)).toBe(true);
  });

  it("puts the water at the corners' average height", () => {
    const r = outline([v3(0, -140, 0), v3(400, -160, 0), v3(400, -150, 300), v3(0, -150, 300)]);
    const pool = r.pool!;
    expect(pool.y).toBeCloseTo(-150, 5);
    expect(pool.corners.every((c) => c.y === pool.y)).toBe(true);
  });

  it("follows a pool that is not a rectangle", () => {
    const r = outline([v3(0, 0, 0), v3(800, 0, 0), v3(700, 0, 400), v3(100, 0, 400)]);
    const pool = r.pool!;
    const full = Math.round(pool.sizeU / pool.cellU) * Math.round(pool.sizeV / pool.cellV);
    expect(pool.cells.length).toBeLessThan(full);
    expect(pool.cells.length).toBeGreaterThan(full * 0.8);
  });

  it("refuses outlines that cannot be a pool", () => {
    expect(outline(CORNERS.slice(0, 3))).toEqual({ ok: false, pool: null, problem: "count" });
    expect(outline([v3(0, 0, 0), v3(100, 0, 0), v3(100, 0, 300), v3(0, 0, 300)])).toEqual({ ok: false, pool: null, problem: "short-side" });
    expect(outline([v3(0, 0, 0), v3(600, 0, 0), v3(300, 0, 150), v3(300, 0, 600)])).toEqual({ ok: false, pool: null, problem: "not-convex" });
    expect(outline([v3(0, 0, 0), v3(160, 0, 0), v3(160, 0, 160), v3(0, 0, 160)])).toEqual({ ok: false, pool: null, problem: "small" });
    expect(outline([v3(0, 0, 0), v3(6000, 0, 0), v3(6000, 0, 3000), v3(0, 0, 3000)])).toEqual({ ok: false, pool: null, problem: "large" });
  });
});

describe("pool helpers", () => {
  it("converts between the grid and the world", () => {
    const pool = testPool();
    const p = toWorld(pool, 120, 80);
    const g = toGrid(pool, p);
    expect(g.u).toBeCloseTo(120, 5);
    expect(g.v).toBeCloseTo(80, 5);
  });

  it("knows what is over the water, with a margin", () => {
    const pool = testPool();
    expect(contains(pool, v3(0, -150, -400))).toBe(true);
    expect(contains(pool, v3(0, -150, -100))).toBe(false);
    expect(contains(pool, v3(430, -150, -400), 50)).toBe(false);
  });

  it("finds the nearest point of the edge", () => {
    const pool = testPool();
    const e = nearestEdgePoint(pool, v3(0, -150, -230));
    expect(e.distance).toBeCloseTo(30, 5);
    expect(e.point.z).toBeCloseTo(-200, 5);
    expect(e.point.x).toBeCloseTo(0, 5);
  });

  it("states its size in metres", () => {
    expect(sizeWords(testPool())).toBe("9 × 4.5 m");
  });
});
