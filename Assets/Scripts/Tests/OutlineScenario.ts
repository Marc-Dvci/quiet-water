// 1. Facing each corner of the pool and pinching outlines it; after the fourth the Lens says "Pool outlined: 8 × 4 m"
// and shows three buttons.

import { Scenario } from "Leaf.lspkg/Scenarios/scenario/Scenario";
import { expect } from "Leaf.lspkg/Utils/common/Expect";
import { CORNERS, POOL_MIDDLE, expectButtons, expectInView, expectWords, frames, fresh, lookAt, pinchNothing } from "./Drive";

@component
export class OutlineScenario extends Scenario {
  async run(): Promise<void> {
    const l = await fresh(11, 1);
    for (let k = 0; k < 4; k++) {
      const c = CORNERS[k];
      // Aim about 30 cm off the corner: the reticle snaps to it.
      lookAt(l, c.add(new vec3(c.x > 0 ? -20 : 20, 0, c.z < -300 ? 22 : -22)));
      await frames(2);
      expect(l.reticle.isEnabledInHierarchy, "reticle shown").toBe(true);
      const rp = l.reticle.getTransform().getWorldPosition();
      expect(rp.distance(c) < 3, "reticle snapped to corner " + (k + 1)).toBe(true);
      expectInView(l, rp, "reticle");
      expectWords(l, "Pinch each corner of the pool");
      await pinchNothing(l);
      if (k < 3) {
        expect(l.drawn.corners, "corner pins drawn").toBe(k + 1);
        const pin = l.cornerPins[k];
        expect(pin.isEnabledInHierarchy, "pin " + (k + 1) + " shown").toBe(true);
        expect(pin.getTransform().getWorldPosition().distance(c) < 3, "pin " + (k + 1) + " on the corner").toBe(true);
        expectInView(l, pin.getTransform().getWorldPosition().add(new vec3(0, 15, 0)), "pin " + (k + 1));
      }
    }
    // Right after the fourth pinch, still facing the fourth corner.
    expect(l.view!.screen).toBe("menu");
    expectWords(l, "Pool outlined: 8 × 4 m");
    expectButtons(l, ["Practise spotting", "Start watch", "Outline again"]);
    expect(l.reticle.isEnabledInHierarchy, "reticle gone").toBe(false);
    // Facing the middle of the pool, the words stand above it and everything stays in view.
    lookAt(l, POOL_MIDDLE);
    await frames(3);
    expectWords(l, "Pool outlined: 8 × 4 m");
    expectButtons(l, ["Practise spotting", "Start watch", "Outline again"]);
    print("[Test] 1-outline: " + l.words.title + " / " + l.drawn.buttons.join(", "));
  }
}
