import { describe, expect, it } from "vitest";
import { Coverage, FULL_MARK_AFTER_S, UNWATCHED_AFTER_S, markStrength } from "../../Assets/Scripts/Core/Coverage";
import { hitWater, inCone, turnRate } from "../../Assets/Scripts/Core/Gaze";
import { Places } from "../../Assets/Scripts/Core/Places";
import { angleDeg, facing, sub, v3 } from "../../Assets/Scripts/Core/Vec3";
import { EYE, EYE_BACK, SKY, aim, run, scan, testPool } from "./helpers";

const DT = 1 / 30;

describe("gaze", () => {
  it("meets the water only when the head points down at it", () => {
    expect(hitWater(EYE, SKY, -150)).toBeNull();
    expect(hitWater(EYE, facing(0, 0), -150)).toBeNull();
    const hit = hitWater(EYE, aim(EYE, v3(0, -150, -400)), -150);
    expect(hit?.z).toBeCloseTo(-400, 5);
    expect(hitWater(v3(0, -200, 0), facing(0, -30), -150)).toBeNull();
    expect(hitWater(EYE, facing(0, -0.5), -150)).toBeNull();
  });

  it("counts a cone of 12 degrees round the head's direction", () => {
    const fwd = facing(0, -20);
    expect(inCone(EYE, fwd, v3(0, -150, -50 - 150 / Math.tan((20 * Math.PI) / 180)))).toBe(true);
    expect(inCone(EYE, facing(30, -20), v3(0, -150, -400))).toBe(false);
  });

  it("measures how fast the head turns", () => {
    expect(turnRate(facing(0, 0), facing(10, 0), 0.1)).toBeCloseTo(100, 3);
    expect(turnRate(facing(0, 0), facing(10, 0), 0)).toBe(0);
  });
});

describe("marks on unwatched water", () => {
  it("marks nothing for the first 10 seconds", () => {
    const cov = new Coverage(testPool());
    run(UNWATCHED_AFTER_S - 0.1, DT, () => cov.update(DT, EYE, SKY));
    expect(cov.marks()).toHaveLength(0);
  });

  it("marks all the water after 10 seconds of looking away", () => {
    const pool = testPool();
    const cov = new Coverage(pool);
    run(UNWATCHED_AFTER_S + 0.1, DT, () => cov.update(DT, EYE, SKY));
    expect(cov.marks()).toHaveLength(pool.cells.length);
    expect(cov.regions()).toHaveLength(1);
  });

  it("clears the water the head faces, and only that", () => {
    const pool = testPool();
    const cov = new Coverage(pool);
    const target = v3(-300, -150, -400);
    run(12, DT, () => cov.update(DT, EYE, aim(EYE, target)));
    const marked = new Set(cov.marks().map((m) => m.cell));
    for (const c of pool.cells) {
      const looked = angleDeg(aim(EYE, target), sub(c.center, EYE)) <= 12;
      expect(marked.has(c.index)).toBe(!looked);
    }
    expect(marked.size).toBeGreaterThan(0);
    expect(marked.size).toBeLessThan(pool.cells.length);
  });

  it("grows a mark from a quarter to full strength between 10 and 20 seconds", () => {
    expect(markStrength(9.9)).toBe(0);
    expect(markStrength(UNWATCHED_AFTER_S)).toBeCloseTo(0.25, 5);
    expect(markStrength(15)).toBeCloseTo(0.625, 5);
    expect(markStrength(FULL_MARK_AFTER_S)).toBeCloseTo(1, 5);
    expect(markStrength(60)).toBe(1);
  });

  it("keeps a pool clear for someone who scans it every 8 seconds", () => {
    const pool = testPool();
    const cov = new Coverage(pool);
    let fastest = 0;
    let before = scan(pool, EYE_BACK, 0);
    run(90, DT, (t) => {
      const fwd = scan(pool, EYE_BACK, t);
      fastest = Math.max(fastest, turnRate(before, fwd, DT));
      before = fwd;
      cov.update(DT, EYE_BACK, fwd);
    });
    expect(fastest).toBeLessThan(120);
    expect(cov.marks()).toHaveLength(0);
    expect(cov.markedTime).toBe(0);
    expect(cov.worst().seconds).toBeLessThan(UNWATCHED_AFTER_S);
  });

  it("marks the far water for someone who only watches the near water", () => {
    const pool = testPool();
    const cov = new Coverage(pool);
    run(30, DT, (t) => cov.update(DT, EYE, facing(30 * Math.sin(t), -45)));
    const marked = new Set(cov.marks().map((m) => m.cell));
    const far = pool.cells.filter((c) => c.center.z < -550);
    expect(far.length).toBeGreaterThan(0);
    expect(far.every((c) => marked.has(c.index))).toBe(true);
    expect(cov.markedTime).toBeGreaterThan(15);
    expect(cov.worst(new Places(pool, EYE)).seconds).toBeCloseTo(30, 0);
  });

  it("does not count water the head whips past", () => {
    const pool = testPool();
    const cov = new Coverage(pool);
    // A head spinning at 200 degrees a second.
    run(11, DT, (t) => cov.update(DT, EYE, facing(200 * t, -30)));
    expect(cov.marks()).toHaveLength(pool.cells.length);
  });

  it("lights the stretch of edge beside each marked patch", () => {
    const pool = testPool();
    const cov = new Coverage(pool);
    // Watch all but the left end (x below -250).
    run(15, DT, (t) => cov.update(DT, EYE, facing(-15 + 45 * Math.sin(t * 1.5), t % 2 < 1 ? -22 : -42)));
    const regions = cov.regions();
    const rim = cov.rim();
    expect(rim).toHaveLength(regions.length);
    for (const m of rim) {
      expect(m.from).toBeGreaterThanOrEqual(0);
      expect(m.to).toBeLessThanOrEqual(1);
      expect(m.to).toBeGreaterThan(m.from);
      expect(m.strength).toBeGreaterThan(0);
    }
  });

  it("points an arrow at marked water out of view, and not at water in view", () => {
    const pool = testPool();
    const cov = new Coverage(pool);
    run(13, DT, () => cov.update(DT, EYE, SKY));
    expect(cov.pointer(EYE, SKY)).not.toBeNull();
    expect(cov.pointer(EYE, aim(EYE, v3(0, -150, -400)))).toBeNull();
  });

  it("waits 12 seconds before pointing", () => {
    const cov = new Coverage(testPool());
    run(11, DT, () => cov.update(DT, EYE, SKY));
    expect(cov.marks().length).toBeGreaterThan(0);
    expect(cov.pointer(EYE, SKY)).toBeNull();
  });

  it("remembers the longest gap after the water is looked at again", () => {
    const pool = testPool();
    const cov = new Coverage(pool);
    run(25, DT, () => cov.update(DT, EYE_BACK, SKY));
    run(8, DT, (t) => cov.update(DT, EYE_BACK, scan(pool, EYE_BACK, t)));
    expect(cov.marks()).toHaveLength(0);
    const worst = cov.worst(new Places(pool, EYE_BACK));
    expect(worst.seconds).toBeGreaterThan(25);
    expect(worst.place).not.toBe("");
    expect(cov.gaps().every((g) => g >= 25)).toBe(true);
  });

  it("splits separate patches", () => {
    const pool = testPool();
    const cov = new Coverage(pool, { coneDeg: 12 });
    // Watch the middle only: both ends go unseen.
    run(12, DT, (t) => cov.update(DT, EYE, facing(10 * Math.sin(t * 2), t % 1 < 0.5 ? -20 : -45)));
    const regions = cov.regions();
    expect(regions.length).toBeGreaterThanOrEqual(2);
    const xs = regions.map((r) => r.centre.x);
    expect(Math.min(...xs)).toBeLessThan(0);
    expect(Math.max(...xs)).toBeGreaterThan(0);
  });
});

describe("the longest gap", () => {
  it("names the largest unseen patch, not the middle of two", () => {
    const pool = testPool();
    const cov = new Coverage(pool, { coneDeg: 12 });
    // Facing from 35 degrees right to 15 degrees left: both ends go unseen, and the left one is larger.
    run(30, DT, (t) => cov.update(DT, EYE, facing(-10 + 25 * Math.sin(t * 2), t % 1 < 0.5 ? -20 : -45)));
    const places = new Places(pool, EYE);
    const worst = cov.worst(places);
    expect(worst.seconds).toBeCloseTo(30, 0);
    expect(worst.place).not.toBe("middle");
    expect(worst.place).toMatch(/left/);
    expect(worst.centre.x).toBeLessThan(-200);
  });
});

describe("places", () => {
  it("names the parts of the pool from where the watcher stood", () => {
    const places = new Places(testPool(), EYE);
    expect(places.name(v3(-400, -150, -620))).toBe("far left corner");
    expect(places.name(v3(400, -150, -620))).toBe("far right corner");
    expect(places.name(v3(0, -150, -420))).toBe("middle");
    expect(places.name(v3(0, -150, -210))).toBe("near side");
    expect(places.name(v3(-400, -150, -420))).toBe("left end");
  });
});
