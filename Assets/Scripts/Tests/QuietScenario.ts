// 2. In practice, one swimmer goes quiet between 8 and 16 s in, at the place furthest from where the wearer faces:
// upright, no headway, no splash. The others keep splashing.

import { Scenario } from "Leaf.lspkg/Scenarios/scenario/Scenario";
import { expect } from "Leaf.lspkg/Utils/common/Expect";
import { frames, fresh, lookAt, offAxis, outline, pose, poses, press, vec, waitFor } from "./Drive";

function child(so: SceneObject, name: string): SceneObject {
  for (let i = 0; i < so.getChildrenCount(); i++) if (so.getChild(i).name === name) return so.getChild(i);
  throw new Error("no child " + name);
}

@component
export class QuietScenario extends Scenario {
  async run(): Promise<void> {
    const l = await fresh(21, 1);
    await outline(l);
    lookAt(l, new vec3(-250, -183, -400));
    await frames(2);
    await press(l, "Practise spotting");
    expect(l.view!.screen).toBe("drill");
    l.clockSpeed = 8;
    const drill = () => l.session!.drill!;
    await waitFor(() => drill().troubled !== null, 5, "a swimmer goes quiet");
    const q = drill().troubled as number;
    expect(drill().quietStart, "quiet between 8 and 16 s in").toBeWithinRange(8, 16);
    const others = poses(l).filter((p) => p.id !== q);
    const qa = offAxis(l, vec(pose(l, q).pos));
    for (const o of others) expect(qa >= offAxis(l, vec(o.pos)) - 3, "quiet swimmer furthest from where the head faces").toBe(true);

    const p0 = vec(pose(l, q).pos);
    const t0 = drill().elapsed;
    const log0 = l.splashLog.length;
    await waitFor(() => drill().elapsed - t0 >= 3, 3, "3 s of Lens time");
    const p1 = pose(l, q);
    expect(p1.mode).toBe("quiet");
    expect(p1.upright > 0.85, "upright").toBe(true);
    expect(p1.arms).toBe("press");
    expect(vec(p1.pos).distance(p0) < 2, "no headway").toBe(true);
    const after = l.splashLog.slice(log0);
    expect(after.filter((id) => id === q).length, "no splash from the quiet swimmer").toBe(0);
    expect(after.filter((id) => id !== q).length > 3, "the others keep splashing").toBe(true);

    // What is drawn: four figures; the quiet one upright with its head low at the water.
    expect(l.drawn.swimmers).toBe(4);
    const fig = l.figures[q].root;
    expect(fig.isEnabledInHierarchy, "quiet swimmer drawn").toBe(true);
    const torsoUp = child(fig, "Torso").getTransform().up;
    expect(torsoUp.y > 0.9, "torso drawn upright").toBe(true);
    expect(child(fig, "Head").getTransform().getWorldPosition().y, "head low at the water").toBeWithinRange(-200, -178);
    for (const o of others) {
      const t = child(l.figures[o.id].root, "Torso").getTransform().up;
      expect(l.figures[o.id].root.isEnabledInHierarchy, "swimmer " + o.id + " drawn").toBe(true);
      expect(o.mode).toBe("play");
      void t;
    }
    print("[Test] 2-goes-quiet: swimmer " + q + " at " + drill().quietStart.toFixed(1) + " s, " + after.length + " splashes from the others");
  }
}
