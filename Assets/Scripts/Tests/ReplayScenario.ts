// 5. After each round the trail of where the wearer faced is drawn on the water with one sentence about where they
// were looking; "Drowning is quiet" follows round 1; the three times follow round 3.

import { Scenario } from "Leaf.lspkg/Scenarios/scenario/Scenario";
import { expect } from "Leaf.lspkg/Utils/common/Expect";
import { QuietWaterLens } from "../Lens/QuietWaterLens";
import { secs } from "../Core/Words";
import { POOL_MIDDLE, bounds, expectButtons, expectWords, follow, frames, fresh, lookAt, lookOver, outline, pinchNothing, pinchSwimmer, pose, press, sideways, vec, waitFor } from "./Drive";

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
  lookOver(l, l.spot.getTransform().getWorldPosition());
  await frames(3);
  const w = l.view!.words!;
  expect(SENTENCE.test(w.detail), "one sentence about where they looked: " + w.detail).toBe(true);
  expect(w.hint).toBe("Pinch to go on");
  expectWords(l, w.title);
  const sp = l.spot.getTransform().getWorldPosition();
  expect(sideways(l, l.wordsPlace!, sp) < 14, "words in line with the spot").toBe(true);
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
    // Three big numbers, each with its round under it, and no small line of times.
    lookAt(l, POOL_MIDDLE);
    await frames(3);
    const times = drill().times.map((t) => secs(t as number));
    expect(times.length, "three times").toBe(3);
    const drawn = l.words.lines();
    expect(drawn.some((x) => x.text === w.detail), "no small line of times").toBe(false);
    const title = drawn.find((x) => x.text === w.title)!;
    const up = l.headPose().up;
    const side = l.headPose().right;
    let last = -1e9;
    const values = drawn.filter((x) => /^\d+(\.\d)? s$/.test(x.text));
    expect(values.map((x) => x.text).join(", "), "the three times, in order").toBe(times.join(", "));
    values.forEach((v, k) => {
      const at = v.so.getTransform();
      expect(at.getWorldScale().x > 1.5 * title.so.getTransform().getWorldScale().x, "number " + (k + 1) + " large").toBe(true);
      const label = drawn.find((x) => x.text === "Round " + (k + 1))!;
      expect(!!label, "label of round " + (k + 1)).toBe(true);
      const d = label.so.getTransform().getWorldPosition().sub(at.getWorldPosition());
      expect(Math.abs(d.dot(side)) < 1 && d.dot(up) < 0, "label under number " + (k + 1)).toBe(true);
      const x = at.getWorldPosition().dot(side);
      expect(x > last, "numbers side by side").toBe(true);
      last = x;
    });
    expectWords(l, w.title);
    expectButtons(l, ["Practise again", "Start watch"]);
    print("[Test] 5-replay: '" + d1 + "' / lesson / " + w.title + ": " + l.drawn.stats.join(", "));
  }
}
