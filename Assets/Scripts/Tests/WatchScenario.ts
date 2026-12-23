// 6. On watch, water not faced for 10 s gets marked, the edge beside it lights up, and an arrow points to marked water
// out of view. Facing it clears the mark.

import { Scenario } from "Leaf.lspkg/Scenarios/scenario/Scenario";
import { expect } from "Leaf.lspkg/Utils/common/Expect";
import { bounds, expectInView, expectMarksPerCell, expectWords, frames, fresh, hatchCoverage, lookAt, outline, press, scanLeft, waitFor } from "./Drive";

@component
export class WatchScenario extends Scenario {
  async run(): Promise<void> {
    const l = await fresh(61, 1);
    await outline(l);
    const left = new vec3(-300, -183, -400);
    lookAt(l, left);
    await frames(2);
    await press(l, "Start watch");
    expect(l.view!.screen).toBe("watch");
    expectWords(l, "On watch");
    expect(l.drawn.swimmers, "stand-in swimmers at play").toBe(4);
    const watch = () => l.session!.watch!;
    const pool = l.view!.pool!;
    l.clockSpeed = 10;
    // The watcher scans the left half of the pool and never the right.
    await scanLeft(l, 7);
    expect(l.drawn.words, "then nothing at all").toBe("");
    expect(l.drawn.marks, "nothing marked before 10 s").toBe(0);

    await scanLeft(l, 6, () => l.drawn.marks > 0);
    expect(l.drawn.marks > 0, "marks on unwatched water").toBe(true);
    expect(watch().elapsed >= 10, "not before 10 s").toBe(true);
    const b = bounds(l.marks);
    expect(b.max.x > 100, "marks on the water not faced").toBe(true);
    expect(b.min.y > -183.2 && b.max.y < -181.5, "marks lie on the water").toBe(true);
    const cov = hatchCoverage(l.marks, pool.cellU * pool.cellV, l.drawn.marks);
    expect(cov < 0.1, "thin lines, never a solid fill (" + (cov * 100).toFixed(0) + "% covered)").toBe(true);
    expectMarksPerCell(l, pool, l.drawn.marks);

    await scanLeft(l, 3, () => l.drawn.rim > 0);
    expect(l.drawn.rim > 0, "edge light").toBe(true);
    const rb = bounds(l.rim);
    expect(rb.min.y > -171.5 && rb.max.y < -169.5, "edge light on the coping").toBe(true);
    expect(rb.max.x > 100, "edge beside the marked water").toBe(true);

    // Then looks away to the far left: the marked water is wholly out of view.
    await scanLeft(l, Math.max(0, 23 - watch().elapsed));
    lookAt(l, new vec3(-330, -183, -420));
    await waitFor(() => l.drawn.arrow, 2, "arrow to marked water out of view");
    const ap = l.arrow.getTransform().getWorldPosition();
    expectInView(l, ap, "arrow");
    const hp = l.headPose();
    expect(l.arrow.getTransform().right.dot(hp.right) > 0.5, "arrow points right, toward the marked water").toBe(true);

    // Face the marked water: the marks there clear.
    const before = l.drawn.marks;
    const right = new vec3(250, -183, -400);
    lookAt(l, right);
    const t = watch().elapsed;
    await waitFor(() => watch().elapsed - t >= 1.5, 2, "1.5 s facing it");
    const marks = l.view!.watch!.marks;
    expect(marks.length < before, "fewer marks (" + marks.length + " < " + before + ")").toBe(true);
    for (const m of marks) {
      const c = pool.cells[m.cell].center;
      const d = new vec3(c.x, c.y, c.z).sub(hp.eye).normalize();
      const fwd = right.sub(hp.eye).normalize();
      expect(Math.acos(d.dot(fwd)) * 57.3 > 11, "no mark left where the head faces").toBe(true);
    }
    print("[Test] 6-watch-marks: " + before + " cells marked, " + (cov * 100).toFixed(0) + "% hatch, rim, arrow; " + marks.length + " after facing");
  }
}
