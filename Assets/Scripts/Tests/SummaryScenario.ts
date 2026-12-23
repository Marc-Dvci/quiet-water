// 7. Ending the watch shows how long it lasted, the longest any water went unseen and where, and the map of gaps.

import { Scenario } from "Leaf.lspkg/Scenarios/scenario/Scenario";
import { expect } from "Leaf.lspkg/Utils/common/Expect";
import { POOL_MIDDLE, expectButtons, expectMarksPerCell, expectWords, frames, fresh, lookAt, outline, press, waitFor } from "./Drive";

@component
export class SummaryScenario extends Scenario {
  async run(): Promise<void> {
    const l = await fresh(71, 1);
    await outline(l);
    lookAt(l, new vec3(-300, -183, -400));
    await frames(2);
    await press(l, "Start watch");
    l.clockSpeed = 10;
    await waitFor(() => l.session!.watch!.elapsed >= 26, 4, "26 s on watch");
    l.clockSpeed = 1;
    lookAt(l, POOL_MIDDLE);
    await frames(2);
    await press(l, "End watch");
    expect(l.view!.screen).toBe("summary");
    const w = l.view!.words!;
    expect(/^Watched for \d+ s$/.test(w.title), "how long it lasted: " + w.title).toBe(true);
    expect(/^Longest any water went unseen: \d+ s, .+\.$/.test(w.detail), "longest gap and where: " + w.detail).toBe(true);
    const s = l.view!.summary!;
    expect(s.longest >= 20, "longest gap").toBe(true);
    expectWords(l, w.title);
    const n = s.gaps.filter((g) => g >= 10).length;
    expect(n > 0 && n < s.gaps.length, "some cells over 10 s, not all").toBe(true);
    expect(l.drawn.marks, "map of gaps: one mark per cell over 10 s").toBe(n);
    expect(l.marks.visible).toBe(true);
    expectMarksPerCell(l, l.view!.pool!, n);
    expectButtons(l, ["Start watch", "Practise spotting"]);
    print("[Test] 7-summary: " + w.title + " / " + w.detail + " / " + n + " cells mapped");
  }
}
