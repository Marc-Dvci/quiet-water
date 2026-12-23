// 5. After each round the trail of where the wearer faced is drawn on the water with one sentence about where they
// were looking; "Drowning is quiet" follows round 1; the three times follow round 3.

import { Scenario } from "Leaf.lspkg/Scenarios/scenario/Scenario";
import { expect } from "Leaf.lspkg/Utils/common/Expect";
import { QuietWaterLens } from "../Lens/QuietWaterLens";
import { bounds, expectButtons, expectWords, follow, frames, fresh, lookAt, outline, pinchNothing, pinchSwimmer, pose, press, vec, waitFor } from "./Drive";

const SENTENCE = /^(For \d+(\.\d)? s of it you were watching the splashing\.|You looked right at them for \d+(\.\d)? s\.|For \d+(\.\d)? s of it you were looking at other water\.)$/;

async function checkReplay(l: QuietWaterLens, round: number): Promise<string> {
  const drill = l.session!.drill!;
  await waitFor(() => drill.phase === "replay", 4, "replay after round " + round);
  await frames(2);
  expect(l.drawn.trail > 2, "trail drawn").toBe(true);
  expect(l.trail.visible).toBe(true);
  const b = bounds(l.trail);
  expect(b.min.y > -183.2 && b.max.y < -181, "trail on the water").toBe(true);
  expect(l.spot.isEnabledInHierarchy, "spot drawn").toBe(true);
  // Face the replay.
  lookAt(l, l.spot.getTransform().getWorldPosition());
  await frames(3);
  const w = l.view!.words!;
  expect(SENTENCE.test(w.detail), "one sentence about where they looked: " + w.detail).toBe(true);
  expect(w.hint).toBe("Pinch to go on");
  expectWords(l, w.title);
  const sp = l.spot.getTransform().getWorldPosition();
  const c = l.wordsPlace!.centre;
  expect(Math.hypot(c.x - sp.x, c.z - sp.z) < 200, "words beside the spot").toBe(true);
  return w.detail;
}

@component
export class ReplayScenario extends Scenario {
  async run(): Promise<void> {
    const l = await fresh(51, 1);
    await outline(l);
    await press(l, "Practise spotting");
    l.clockSpeed = 12;
    const drill = () => l.session!.drill!;

    // Round 1: keep watching swimmer 0 at play while someone else goes quiet.
    while (drill().troubled === null) await follow(l, 0, 0.2);
    const q1 = drill().troubled as number;
    expect(q1 !== 0, "watched swimmer stays at play").toBe(true);
    await follow(l, 0, 6);
    l.clockSpeed = 1;
    await pinchSwimmer(l, q1);
    expect(drill().phase).toBe("found");
    l.clockSpeed = 12;
    const d1 = await checkReplay(l, 1);
    expect(/watching the splashing/.test(d1), "round 1 names the splashing: " + d1).toBe(true);
    await pinchNothing(l);
    expect(drill().phase).toBe("lesson");
    expectWords(l, "Drowning is quiet");

    // Rounds 2 and 3.
    for (const round of [2, 3]) {
      await pinchNothing(l);
      expect(drill().roundNumber).toBe(round);
      await waitFor(() => drill().troubled !== null, 4, "quiet in round " + round);
      const q = drill().troubled as number;
      lookAt(l, vec(pose(l, q).pos));
      await frames(4);
      await pinchSwimmer(l, q);
      await checkReplay(l, round);
    }
    await pinchNothing(l);
    expect(drill().phase).toBe("results");
    const w = l.view!.words!;
    const times = w.detail.split(", ");
    expect(times.length, "three times: " + w.detail).toBe(3);
    for (const t of times) expect(/^\d+(\.\d)? s$/.test(t), "time " + t).toBe(true);
    expectWords(l, w.title);
    expectButtons(l, ["Practise again", "Start watch"]);
    print("[Test] 5-replay: '" + d1 + "' / lesson / " + w.title + ": " + w.detail);
  }
}
