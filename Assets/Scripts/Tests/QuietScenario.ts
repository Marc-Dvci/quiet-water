// 2. In practice, one swimmer goes quiet between 8 and 16 s in, at the place furthest from where the wearer faces:
// upright, no headway, no splash. The others keep splashing.

import { Scenario } from "Leaf.lspkg/Scenarios/scenario/Scenario";
import { expect } from "Leaf.lspkg/Utils/common/Expect";
import { ORDER_UNDER } from "../Lens/Figures";
import { expectWords, frames, fresh, lookAt, offAxis, outline, pose, poses, press, vec, waitFor } from "./Drive";

/** The floor of the stand-in pool. */
const FLOOR_Y = -311;
const WATER_Y = -183;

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
    expectWords(l, "Practice, round 1 of 3");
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
    const head = child(fig, "Head").getTransform();
    expect(head.getWorldPosition().y - WATER_Y, "head low at the water").toBeWithinRange(-8, 8);
    expect(l.figures[q].headTop.y - WATER_Y < 20, "only head and shoulders above the water").toBe(true);
    // The face looks up, on the side of whoever watches.
    const face = head.back;
    const eye = l.headPose().eye;
    const toEye = new vec3(eye.x - p1.pos.x, 0, eye.z - p1.pos.z).normalize();
    expect(face.y > 0.6, "face points up (" + face.y.toFixed(2) + ")").toBe(true);
    expect(new vec3(face.x, 0, face.z).normalize().dot(toEye) > 0.9, "face toward the watcher").toBe(true);
    // Both arms out to the sides at the surface, never forward, seen as wide as they are.
    const right = new vec3(-head.right.x, 0, -head.right.z).normalize();
    const reach = ["Right", "Left"].map((s) => {
      const t = child(fig, s + " forearm").getTransform();
      const hand = t.getWorldPosition().sub(t.up.uniformScale(28)).sub(vec(p1.pos));
      expect(Math.abs(hand.y) < 14, s + " hand at the surface (" + hand.y.toFixed(0) + " cm)").toBe(true);
      const out = hand.dot(right);
      expect(Math.abs(out) > 55, s + " hand out to the side (" + out.toFixed(0) + " cm)").toBe(true);
      expect(Math.abs(hand.dot(right.cross(vec3.up()))) < 20, s + " hand not forward").toBe(true);
      return out;
    });
    expect(reach[0] * reach[1] < 0, "one arm to each side").toBe(true);
    // Every body stays off the floor, and what is under the water is drawn before it, faint.
    let lowest = 1e9;
    for (const p of poses(l)) {
      const root = l.figures[p.id].root;
      expect(root.isEnabledInHierarchy, "swimmer " + p.id + " drawn").toBe(true);
      if (p.id !== q) expect(p.mode).toBe("play");
      for (let i = 0; i < root.getChildrenCount(); i++) {
        const r = root.getChild(i).getComponent("Component.RenderMeshVisual") as RenderMeshVisual;
        const low = r.worldAabbMin().y;
        lowest = Math.min(lowest, low);
        expect(low > FLOOR_Y + 10, root.getChild(i).name + " of swimmer " + p.id + " above the pool floor (" + low.toFixed(0) + ")").toBe(true);
        if (/leg/.test(root.getChild(i).name)) expect(r.renderOrder, "legs drawn under the water").toBe(ORDER_UNDER);
      }
    }
    print("[Test] 2-goes-quiet: swimmer " + q + " at " + drill().quietStart.toFixed(1) + " s, " + after.length + " splashes from the others; lowest part " + (lowest - FLOOR_Y).toFixed(0) + " cm above the floor");
  }
}
