// 4. Unfound for 20 s, the swimmer is ringed, an arrow points to them when out of view, and they are helped to the edge.

import { Scenario } from "Leaf.lspkg/Scenarios/scenario/Scenario";
import { expect } from "Leaf.lspkg/Utils/common/Expect";
import { expectInView, expectWords, frames, fresh, lookAt, offAxis, outline, pose, press, vec, waitFor } from "./Drive";

@component
export class RevealScenario extends Scenario {
  async run(): Promise<void> {
    const l = await fresh(41, 1);
    await outline(l);
    await press(l, "Practise spotting");
    l.clockSpeed = 10;
    const drill = () => l.session!.drill!;
    await waitFor(() => drill().troubled !== null, 4, "a swimmer goes quiet");
    const q = drill().troubled as number;
    // Look at the other end of the pool and never find them.
    lookAt(l, new vec3(pose(l, q).pos.x > 0 ? -330 : 330, -183, -400));
    await waitFor(() => drill().phase === "revealed", 4, "shown after 20 s");
    l.clockSpeed = 1;
    await frames(2);
    expect(drill().elapsed - drill().quietStart, "20 s unfound").toBeWithinRange(19.9, 21.5);
    expect(l.drawn.ring, "ring drawn").toBe(true);
    const sp = vec(pose(l, q).pos);
    const rp = l.ring.getTransform().getWorldPosition();
    expect(Math.hypot(rp.x - sp.x, rp.z - sp.z) < 5, "ring round that swimmer").toBe(true);
    expectWords(l, "Here");
    expect(offAxis(l, sp) > 16, "swimmer out of view").toBe(true);
    expect(l.drawn.arrow, "arrow drawn").toBe(true);
    const at = l.arrow.getTransform();
    const ap = at.getWorldPosition();
    expectInView(l, ap, "arrow");
    const a = l.viewAngles(ap);
    expect(Math.abs(a.ax) > 10 || Math.abs(a.ay) > 10, "arrow at the edge of the view").toBe(true);
    const hp = l.headPose();
    const d = sp.sub(hp.eye);
    const want = new vec2(d.dot(hp.right), d.dot(hp.up)).normalize();
    const got = new vec2(at.right.dot(hp.right), at.right.dot(hp.up)).normalize();
    expect(want.dot(got) > 0.9, "arrow points toward the swimmer").toBe(true);

    // Facing them, the arrow goes.
    lookAt(l, sp);
    await frames(3);
    expect(l.drawn.arrow, "no arrow once in view").toBe(false);
    expect(l.arrow.isEnabledInHierarchy).toBe(false);

    l.clockSpeed = 10;
    await waitFor(() => pose(l, q).mode === "resting", 4, "helped to the edge");
    const p = pose(l, q).pos;
    const toEdge = Math.min(Math.abs(p.x + 400), Math.abs(p.x - 400), Math.abs(p.z + 200), Math.abs(p.z + 600));
    expect(toEdge < 60, "resting at the edge").toBe(true);
    print("[Test] 4-reveal: ringed, arrow at " + a.ax.toFixed(1) + "," + a.ay.toFixed(1) + " deg, resting " + toEdge.toFixed(0) + " cm from the edge");
  }
}
