// A pinch on nothing in particular: the rising edge of a pinch on either hand, or a mouse click in the preview,
// that is not aimed at a swimmer or a button. Decided at the end of the frame, after Interaction Kit has run.

import { InteractionManager } from "InteractionKit.lspkg/Core/InteractionManager/InteractionManager";
import { InteractorInputType, InteractorTriggerType } from "InteractionKit.lspkg/Core/Interactor/Interactor";
import { HandInputData } from "InteractionKit.lspkg/Providers/HandInputData/HandInputData";

export class Pinch {
  private was = false;
  private pending = false;
  private onTarget = false;
  private consumedAt = -10;
  /** Pinches on nothing so far (for the scenarios). */
  count = 0;

  constructor(private readonly onPinch: () => void) {}

  /** A pinch that is on nothing by definition (scenarios). */
  press(): void {
    this.pending = true;
    this.onTarget = false;
    this.consumedAt = -10;
  }

  /** A swimmer or a button took this pinch. */
  consumed(): void {
    this.consumedAt = getTime();
  }

  poll(): void {
    let down = false;
    let aimed = false;
    try {
      const hands = HandInputData.getInstance();
      for (const side of ["left", "right"] as const) {
        const h = hands.getHand(side);
        if (h && h.isTracked() && h.isPinching()) down = true;
      }
      const im = InteractionManager.getInstance();
      const list = im.getInteractorsByType(InteractorInputType.BothHands).concat(im.getInteractorsByType(InteractorInputType.Mouse));
      for (const it of list) {
        if (!it || !it.isActive()) continue;
        const trig = it.currentTrigger !== InteractorTriggerType.None;
        if (trig && it.inputType === InteractorInputType.Mouse) down = true;
        if ((trig || down) && it.currentInteractable) aimed = true;
      }
    } catch (e) {
      // Interaction Kit not ready yet.
    }
    if (down && !this.was) {
      this.pending = true;
      this.onTarget = aimed;
    }
    this.was = down;
  }

  decide(): void {
    if (!this.pending) return;
    this.pending = false;
    if (this.onTarget || getTime() - this.consumedAt < 0.25) return;
    this.count++;
    this.onPinch();
  }
}
