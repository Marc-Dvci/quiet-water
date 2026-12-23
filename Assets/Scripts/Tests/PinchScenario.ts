// 3. A pinch on the quiet swimmer says how long it took and helps them to the edge; a pinch on a swimmer at play
// says "Playing" and the round goes on.

import { Scenario } from "Leaf.lspkg/Scenarios/scenario/Scenario";
import { expect } from "Leaf.lspkg/Utils/common/Expect";
import { expectClear, expectWords, frames, fresh, lookAt, lookOver, outline, pinchSwimmer, pose, press, sideways, vec, waitFor } from "./Drive";

@component
export class PinchScenario extends Scenario {
  async run(): Promise<void> {
    const l = await fresh(31, 1);
    await outline(l);
    await press(l, "Practise spotting");
    l.clockSpeed = 6;
    const drill = () => l.session!.drill!;
    await waitFor(() => drill().elapsed > 2, 3, "2 s into the round");
    const pinchesBefore = l.pinch.count;

    // A swimmer at play.
    lookAt(l, vec(pose(l, 0).pos));
    await frames(2);
    await pinchSwimmer(l, 0);
    l.clockSpeed = 0;
    await frames(2);
    expect(drill().phase, "the round goes on").toBe("watching");
    expect(l.drawn.note, "note drawn").toBe("Playing");
    expect(l.note.root.isEnabledInHierarchy).toBe(true);
    expect(l.fits(l.notePlace), "note wholly in view").toBe(true);
    // Looking steeply down, the far coping can be out of view: the note stays in view and off everything. With the
    // paving beyond the pool in view, that is where it stands.
    expectClear(l, l.notePlace!, "note", true);
    lookOver(l, vec(pose(l, 0).pos));
    await frames(2);
    expect(l.fits(l.notePlace), "note wholly in view").toBe(true);
    expectClear(l, l.notePlace!, "note");
    expect(sideways(l, l.notePlace!, pose(l, 0).pos) < 12, "note in line with that swimmer").toBe(true);
    l.clockSpeed = 6;

    // The quiet swimmer.
    await waitFor(() => drill().troubled !== null, 5, "a swimmer goes quiet");
    const q = drill().troubled as number;
    lookOver(l, vec(pose(l, q).pos));
    await frames(2);
    l.clockSpeed = 1;
    await pinchSwimmer(l, q);
    expect(drill().phase).toBe("found");
    expect(/^Found after \d+(\.\d)? s$/.test(l.words.title), "says how long it took: " + l.words.title).toBe(true);
    expectWords(l, null);
    expect(sideways(l, l.wordsPlace!, pose(l, q).pos) < 14, "words in line with that swimmer").toBe(true);
    expect(l.drawn.ring, "ring drawn").toBe(true);
    const rp = l.ring.getTransform().getWorldPosition();
    expect(Math.hypot(rp.x - pose(l, q).pos.x, rp.z - pose(l, q).pos.z) < 5, "ring round that swimmer").toBe(true);
    expect(pose(l, q).mode).toBe("helped");
    l.clockSpeed = 6;
    await waitFor(() => pose(l, q).mode === "resting", 4, "helped to the edge");
    const p = pose(l, q).pos;
    const toEdge = Math.min(Math.abs(p.x + 400), Math.abs(p.x - 400), Math.abs(p.z + 200), Math.abs(p.z + 600));
    expect(toEdge < 60, "resting at the edge (" + toEdge.toFixed(0) + " cm)").toBe(true);
    expect(pose(l, q).arms).toBe("hold");
    expect(l.pinch.count, "pinches on swimmers did not also count as a pinch on nothing").toBe(pinchesBefore);
    print("[Test] 3-pinch: Playing, then " + l.view!.words!.title + "; resting " + toEdge.toFixed(0) + " cm from the edge");
  }
}
