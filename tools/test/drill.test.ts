import { describe, expect, it } from "vitest";
import { Drill } from "../../Assets/Scripts/Core/Drill";
import { seeded } from "../../Assets/Scripts/Core/Random";
import { V3, facing } from "../../Assets/Scripts/Core/Vec3";
import { EYE, SKY, aim, testPool } from "./helpers";

const DT = 1 / 30;

/** Runs the drill with the head following `look` until `stop` says so or `limit` seconds pass. */
function play(d: Drill, look: () => V3, stop: () => boolean, limit = 60): void {
  let t = 0;
  while (!stop() && t < limit) {
    d.update(DT, EYE, look());
    t += DT;
  }
}

/** Faces the playing swimmer nearest the middle of the view, as someone drawn to the splashing would. */
const watchPlayers = (d: Drill) => () => {
  const players = d.view().swimmers.filter((p) => p.mode === "play");
  return aim(EYE, players[0]?.pos ?? { x: 0, y: -150, z: -400 });
};

describe("practice round", () => {
  it("names no one before a swimmer goes quiet, and shows the round's words first", () => {
    const d = new Drill(testPool(), seeded(1));
    d.update(DT, EYE, facing(0, -30));
    const v = d.view();
    expect(v.words?.title).toBe("Practice, round 1 of 3");
    expect(v.words?.detail).toBe("Pinch anyone who needs help.");
    play(d, () => facing(0, -30), () => d.elapsed >= d.quietStart - 0.1);
    expect(d.troubled).toBeNull();
    expect(d.view().ring).toBeNull();
    expect(d.view().words).toBeNull();
    expect(d.quietStart).toBeGreaterThanOrEqual(8);
    expect(d.quietStart).toBeLessThanOrEqual(16);
  });

  it("puts the trouble where the wearer is not looking", () => {
    const d = new Drill(testPool(), seeded(2));
    const look = watchPlayers(d);
    let facingAtStart: V3 | null = null;
    play(d, () => {
      const f = look();
      if (d.elapsed < d.quietStart) facingAtStart = f;
      return f;
    }, () => d.troubled !== null);
    const id = d.troubled as number;
    const poses = d.view().swimmers;
    const angle = (p: V3) => {
      const a = aim(EYE, p);
      const f = facingAtStart as unknown as V3;
      return Math.acos(Math.max(-1, Math.min(1, a.x * f.x + a.y * f.y + a.z * f.z)));
    };
    for (const p of poses) expect(angle(poses[id].pos)).toBeGreaterThanOrEqual(angle(p.pos) - 0.05);
  });

  it("finds the swimmer on a pinch, times it from the moment they went quiet, and helps them", () => {
    const d = new Drill(testPool(), seeded(3));
    play(d, () => facing(0, -30), () => d.troubled !== null);
    play(d, () => facing(0, -30), () => false, 3);
    const id = d.troubled as number;
    d.pick(id);
    const v = d.view();
    expect(v.phase).toBe("found");
    expect(v.ring).toBe(id);
    expect(d.times[0]).toBeGreaterThan(2.9);
    expect(d.times[0]).toBeLessThan(3.2);
    expect(v.words?.title).toMatch(/^Found after 3\.[01] s$/);
    expect(v.swimmers[id].mode).toBe("helped");
  });

  it("answers a pinch on a swimmer at play without ending the round", () => {
    const d = new Drill(testPool(), seeded(4));
    play(d, () => facing(0, -30), () => d.troubled !== null);
    const other = (d.troubled as number) === 0 ? 1 : 0;
    d.pick(other);
    const v = d.view();
    expect(v.phase).toBe("watching");
    expect(v.note?.id).toBe(other);
    expect(v.note?.words.title).toBe("Playing");
    expect(d.falseAlarms).toBe(1);
    play(d, () => facing(0, -30), () => false, 2.5);
    expect(d.view().note).toBeNull();
  });

  it("shows the swimmer after 20 seconds unfound, points to them out of view, then helps them", () => {
    const d = new Drill(testPool(), seeded(5));
    play(d, () => SKY, () => d.troubled !== null);
    play(d, () => SKY, () => d.phase !== "watching");
    const v = d.view();
    expect(v.phase).toBe("revealed");
    expect(v.ring).toBe(d.troubled);
    expect(v.pointer).not.toBeNull();
    expect(v.words?.title).toBe("Here");
    expect(v.words?.detail).toBe("Quiet for 20 s. No splash, no shout.");
    expect(d.times).toEqual([null]);
    play(d, () => SKY, () => d.phase === "replay");
    expect(d.view().swimmers[d.troubled as number].mode).not.toBe("quiet");
    expect(d.view().words?.title).toBe("Not found in 20 s");
  });

  it("does not point when the swimmer shown is in view", () => {
    const d = new Drill(testPool(), seeded(5));
    play(d, () => SKY, () => d.troubled !== null);
    const id = d.troubled as number;
    play(d, () => aim(EYE, d.swimmers.position(id)), () => d.phase !== "watching");
    expect(d.view().pointer).toBeNull();
  });

  it("replays where the wearer looked, and says they were watching the splashing", () => {
    const d = new Drill(testPool(), seeded(6));
    const look = watchPlayers(d);
    play(d, look, () => d.troubled !== null);
    play(d, look, () => false, 6);
    d.pick(d.troubled as number);
    play(d, look, () => d.phase === "replay");
    const v = d.view();
    expect(v.trail.length).toBeGreaterThan(40);
    expect(v.spot).not.toBeNull();
    expect(d.looks[0].playing).toBeGreaterThan(3);
    expect(v.words?.detail).toMatch(/^For \d\.\d s of it you were watching the splashing\.$/);
    expect(v.words?.hint).toBe("Pinch to go on");
  });

  it("says when the wearer looked right at the swimmer and still took time", () => {
    const d = new Drill(testPool(), seeded(8));
    play(d, () => SKY, () => d.troubled !== null);
    const id = d.troubled as number;
    play(d, () => aim(EYE, d.swimmers.position(id)), () => false, 5);
    d.pick(id);
    play(d, () => SKY, () => d.phase === "replay");
    expect(d.view().words?.detail).toMatch(/^You looked right at them for \d\.\d s\.$/);
  });

  it("says when the wearer was looking at other water", () => {
    const d = new Drill(testPool(), seeded(9));
    play(d, () => SKY, () => d.troubled !== null);
    play(d, () => SKY, () => false, 4);
    d.pick(d.troubled as number);
    play(d, () => SKY, () => d.phase === "replay");
    expect(d.view().words?.detail).toMatch(/^For \d\.\d s of it you were looking at other water\.$/);
  });
});

describe("three rounds", () => {
  function finishRound(d: Drill, after: number): void {
    play(d, () => facing(0, -30), () => d.troubled !== null);
    play(d, () => facing(0, -30), () => false, after);
    d.pick(d.troubled as number);
    play(d, () => facing(0, -30), () => d.phase === "replay");
  }

  it("teaches what drowning looks like after the first round, then ends with every time", () => {
    const d = new Drill(testPool(), seeded(10));
    finishRound(d, 6);
    d.next();
    expect(d.view().phase).toBe("lesson");
    expect(d.view().words?.title).toBe("Drowning is quiet");
    expect(d.view().words?.detail).toBe("Upright, head back, mouth at the water. They can't wave or call out.");
    d.next();
    expect(d.roundNumber).toBe(2);
    d.update(DT, EYE, facing(0, -30));
    expect(d.view().words?.detail).toBe("Look for the quiet one.");
    finishRound(d, 3);
    d.next();
    expect(d.roundNumber).toBe(3);
    finishRound(d, 1.5);
    expect(d.next()).toBe(true);
    const v = d.view();
    expect(v.phase).toBe("results");
    expect(v.words?.title).toBe("Faster every round");
    expect(v.words?.detail).toMatch(/^6\.\d s, 3\.\d s, 1\.\d s$/);
  });

  it("only says faster when every round was faster", () => {
    const d = new Drill(testPool(), seeded(12));
    finishRound(d, 2);
    d.next();
    d.next();
    finishRound(d, 4);
    d.next();
    play(d, () => SKY, () => d.phase === "replay");
    d.next();
    const v = d.view();
    expect(v.words?.title).toBe("3 rounds");
    expect(v.words?.detail).toMatch(/^2\.\d s, 4\.\d s, not found$/);
  });

  it("ignores pinches on swimmers outside a round and unknown swimmers", () => {
    const d = new Drill(testPool(), seeded(13));
    d.pick(42);
    d.pick(-1);
    expect(d.falseAlarms).toBe(0);
    finishRound(d, 2);
    d.pick(0);
    expect(d.falseAlarms).toBe(0);
    expect(d.next()).toBe(false);
  });

  it("can run a single round", () => {
    const d = new Drill(testPool(), seeded(14), { rounds: 1 });
    finishRound(d, 2);
    expect(d.next()).toBe(true);
  });
});
