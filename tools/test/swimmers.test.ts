import { describe, expect, it } from "vitest";
import { contains } from "../../Assets/Scripts/Core/Pool";
import { seeded } from "../../Assets/Scripts/Core/Random";
import { Pod } from "../../Assets/Scripts/Core/Swimmers";
import { distance, facing } from "../../Assets/Scripts/Core/Vec3";
import { EYE, aim, run, testPool } from "./helpers";

const DT = 1 / 30;

describe("swimmers at play", () => {
  it("start apart, move about, splash, and stay in the pool", () => {
    const pool = testPool();
    const pod = new Pod(pool, 4, seeded(7));
    const start = pod.poses().map((p) => p.pos);
    for (let a = 0; a < 4; a++) for (let b = a + 1; b < 4; b++) expect(distance(start[a], start[b])).toBeGreaterThan(100);
    let splashes = 0;
    run(30, DT, () => {
      splashes += pod.update(DT).length;
      for (const p of pod.poses()) expect(contains(pool, p.pos)).toBe(true);
    });
    const moved = pod.poses().map((p, k) => distance(p.pos, start[k]));
    expect(Math.min(...moved)).toBeGreaterThan(30);
    expect(splashes).toBeGreaterThan(4 * 15);
  });

  it("each wear their own cap colour", () => {
    const caps = new Pod(testPool(), 4, seeded(1)).poses().map((p) => p.cap);
    expect(new Set(caps).size).toBe(4);
  });
});

describe("a swimmer in trouble", () => {
  it("stays upright with the head low and back, makes no headway, no splash, no sound", () => {
    const pod = new Pod(testPool(), 4, seeded(3));
    run(5, DT, () => pod.update(DT));
    pod.quiet(2);
    const at = pod.position(2);
    let theirSplashes = 0;
    run(20, DT, () => {
      theirSplashes += pod.update(DT).filter((s) => s.id === 2).length;
    });
    const pose = pod.poses()[2];
    expect(pose.mode).toBe("quiet");
    expect(distance(pod.position(2), at)).toBeLessThan(1);
    expect(theirSplashes).toBe(0);
    expect(pose.upright).toBeGreaterThan(0.95);
    expect(pose.headUp).toBeLessThan(8);
    expect(pose.tiltDeg).toBeCloseTo(35, 5);
    expect(pose.arms).toBe("press");
  });

  it("is always helped to the edge, where they hold on", () => {
    const pool = testPool();
    const pod = new Pod(pool, 4, seeded(3));
    pod.quiet(1);
    run(3, DT, () => pod.update(DT));
    pod.help(1);
    expect(pod.mode(1)).toBe("helped");
    run(15, DT, () => pod.update(DT));
    const pose = pod.poses()[1];
    expect(pose.mode).toBe("resting");
    expect(pose.arms).toBe("hold");
    expect(contains(pool, pose.pos)).toBe(true);
    expect(contains(pool, pose.pos, 80)).toBe(false);
  });

  it("only a swimmer at play can go quiet, and help is given once", () => {
    const pod = new Pod(testPool(), 3, seeded(5));
    pod.help(0);
    pod.quiet(0);
    expect(pod.mode(0)).toBe("helped");
    pod.help(0);
    expect(pod.mode(0)).toBe("helped");
    pod.quiet(9);
    pod.help(9);
    expect(pod.count).toBe(3);
  });

  it("the Lens picks the swimmer furthest from where the wearer faces", () => {
    const pod = new Pod(testPool(), 4, seeded(11));
    const poses = pod.poses();
    const looking = aim(EYE, poses[0].pos);
    const pick = pod.furthestFromView(EYE, looking);
    expect(pick).not.toBe(0);
    const angle = (id: number) => {
      const d = aim(EYE, poses[id].pos);
      return Math.acos(Math.max(-1, Math.min(1, d.x * looking.x + d.y * looking.y + d.z * looking.z)));
    };
    for (const p of poses) expect(angle(pick)).toBeGreaterThanOrEqual(angle(p.id));
    pod.quiet(pick);
    expect(pod.furthestFromView(EYE, facing(0, -30))).not.toBe(pick);
  });
});
