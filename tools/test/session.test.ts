import { describe, expect, it } from "vitest";
import { seeded } from "../../Assets/Scripts/Core/Random";
import { Session } from "../../Assets/Scripts/Core/Session";
import { HAND_OVER_AFTER_S, Watch } from "../../Assets/Scripts/Core/Watch";
import { V3, facing, v3 } from "../../Assets/Scripts/Core/Vec3";
import { CORNERS, EYE, EYE_BACK, SKY, aim, run, scan, testPool } from "./helpers";

const DT = 1 / 30;

function outlined(opts = {}): Session {
  const s = new Session(seeded(1), { waterY: -150, snap: CORNERS, ...opts });
  for (const c of CORNERS) {
    s.update(DT, EYE, aim(EYE, v3(c.x + 20, c.y, c.z - 25)));
    s.pinch();
  }
  return s;
}

describe("outlining the pool", () => {
  it("asks for each corner and places it where the head points, snapped to a known corner", () => {
    const s = new Session(seeded(1), { waterY: -150, snap: CORNERS });
    let v = s.update(DT, EYE, aim(EYE, v3(-430, -150, -230)));
    expect(v.screen).toBe("setup");
    expect(v.words?.title).toBe("Pinch each corner of the pool");
    expect(v.words?.detail).toBe("Corner 1 of 4. Stand where you will watch from.");
    expect(v.reticle?.x).toBeCloseTo(-450, 5);
    s.pinch();
    v = s.update(DT, EYE, aim(EYE, v3(0, -150, -400)));
    expect(v.corners).toHaveLength(1);
    expect(v.reticle?.z).toBeCloseTo(-400, 5);
    expect(v.words?.detail).toBe("Corner 2 of 4. Stand where you will watch from.");
  });

  it("ignores a pinch when the head points above the water", () => {
    const s = new Session(seeded(1));
    s.update(DT, EYE, SKY);
    s.pinch();
    expect(s.view().corners).toHaveLength(0);
    expect(s.view().reticle).toBeNull();
  });

  it("states the pool's size once outlined and offers practice, the watch, or a new outline", () => {
    const v = outlined().view();
    expect(v.screen).toBe("menu");
    expect(v.words?.title).toBe("Pool outlined: 9 × 4.5 m");
    expect(v.buttons.map((b) => b.label)).toEqual(["Practise spotting", "Start watch", "Outline again"]);
    expect(v.pool?.cells.length).toBe(162);
  });

  it("starts again after a bad outline, saying why", () => {
    const s = new Session(seeded(1), { waterY: -150 });
    for (const p of [v3(0, -150, -300), v3(60, -150, -300), v3(60, -150, -360), v3(0, -150, -360)]) {
      s.update(DT, EYE, aim(EYE, p));
      s.pinch();
    }
    const v = s.view();
    expect(v.screen).toBe("setup");
    expect(v.corners).toHaveLength(0);
    expect(v.words?.title).toBe("Two corners are too close");
    expect(v.words?.detail).toBe("Pinch the four corners again.");
  });

  it("outlines again on request", () => {
    const s = outlined();
    s.press("redo");
    expect(s.view().screen).toBe("setup");
    expect(s.view().corners).toHaveLength(0);
  });
});

describe("practice inside the session", () => {
  it("runs the rounds, picks swimmers and offers the watch at the end", () => {
    const s = outlined();
    s.press("practise");
    expect(s.view().screen).toBe("drill");
    for (let round = 0; round < 3; round++) {
      const d = s.drill!;
      while (d.troubled === null) s.update(DT, EYE, facing(0, -30));
      run(2, DT, () => s.update(DT, EYE, facing(0, -30)));
      s.pick(d.troubled as number);
      while (d.phase !== "replay") s.update(DT, EYE, facing(0, -30));
      s.pinch();
      if ((d.phase as string) === "lesson") s.pinch();
    }
    const v = s.view();
    expect(v.drill?.phase).toBe("results");
    expect(v.buttons.map((b) => b.id)).toEqual(["again", "watch"]);
    s.press("again");
    expect(s.drill?.roundNumber).toBe(1);
  });

  it("ignores buttons that are not on screen", () => {
    const s = outlined();
    s.press("end");
    expect(s.view().screen).toBe("menu");
    s.press("practise");
    s.press("watch");
    expect(s.view().screen).toBe("drill");
  });
});

describe("the watch", () => {
  it("marks water after 10 s unseen, points to it, and sums up the watch", () => {
    const s = outlined({ swimmersOnWatch: 4 });
    s.update(DT, EYE_BACK, facing(0, -20));
    s.press("watch");
    let v = s.update(DT, EYE_BACK, facing(0, -20));
    expect(v.screen).toBe("watch");
    expect(v.words?.title).toBe("On watch");
    expect(v.words?.detail).toBe("Water you haven't looked at for 10 s gets marked.");
    expect(v.buttons.map((b) => b.label)).toEqual(["End watch"]);
    expect(v.swimmers).toHaveLength(4);
    run(20, DT, () => (v = s.update(DT, EYE_BACK, SKY)));
    expect(v.words).toBeNull();
    expect(v.watch?.marks.length).toBe(162);
    expect(v.watch?.rim.length).toBe(1);
    expect(v.watch?.pointer).not.toBeNull();
    run(8, DT, (t) => (v = s.update(DT, EYE_BACK, scan(testPool(), EYE_BACK, t))));
    expect(v.watch?.marks.length).toBe(0);
    s.press("end");
    v = s.view();
    expect(v.screen).toBe("summary");
    expect(v.words?.title).toBe("Watched for 28 s");
    expect(v.words?.detail).toMatch(/^Longest any water went unseen: 2\d s, .+\.$/);
    const watched = Number(/(\d+) s$/.exec(v.words?.title ?? "")?.[1]);
    const longest = Number(/unseen: (\d+) s/.exec(v.words?.detail ?? "")?.[1]);
    expect(longest).toBeLessThanOrEqual(watched);
    expect(v.summary?.gaps).toHaveLength(162);
    expect(v.buttons.map((b) => b.id)).toEqual(["watch", "practise"]);
  });

  it("says no water went 10 s unseen when it is true", () => {
    const s = outlined();
    s.update(DT, EYE_BACK, facing(0, -20));
    s.press("watch");
    run(60, DT, (t) => s.update(DT, EYE_BACK, scan(testPool(), EYE_BACK, t)));
    s.press("end");
    expect(s.view().words?.detail).toBe("No water went 10 s unseen.");
    expect(s.view().words?.title).toBe("Watched for 1 min");
  });

  it("asks for a hand-over every 15 minutes", () => {
    const w = new Watch(testPool(), EYE_BACK);
    const step = (sec: number) => {
      const n = Math.round(sec / 0.5);
      for (let k = 0; k < n; k++) w.update(0.5, EYE_BACK, SKY);
    };
    step(HAND_OVER_AFTER_S - 1);
    expect(w.view().words).toBeNull();
    step(2);
    expect(w.view().words?.title).toBe("15 minutes on watch");
    expect(w.view().words?.detail).toBe("Hand over to the next watcher.");
    step(15);
    expect(w.view().words).toBeNull();
    step(HAND_OVER_AFTER_S - 15);
    expect(w.view().words?.title).toBe("30 minutes on watch");
  });

  it("has no swimmers on the glasses, where real ones swim", () => {
    const s = outlined();
    s.press("watch");
    const v = s.update(DT, EYE_BACK, SKY);
    expect(v.swimmers).toHaveLength(0);
    expect(v.splashes).toHaveLength(0);
  });
});

describe("pointing at nothing", () => {
  it("drops corners when no water is under the head", () => {
    const s = new Session(seeded(1), { waterY: 50 });
    const below: V3 = facing(0, -60);
    s.update(DT, EYE, below);
    expect(s.view().reticle).toBeNull();
  });
});
