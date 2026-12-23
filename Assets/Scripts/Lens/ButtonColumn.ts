// UI Kit buttons for `view.buttons`, in order, in a short column at arm's reach, at the lower right of the view. The
// column stays where it is in the world, so it can be faced and pressed, and comes back to the lower right when it
// leaves the view or drifts to its middle.

import { Button as UIButton } from "UIKit.lspkg/Scripts/Components/Button/Button";
import { ElementContent } from "UIKit.lspkg/Scripts/Components/Content/ElementContent";
import { RoundedRectangleVisual } from "UIKit.lspkg/Scripts/Visuals/RoundedRectangle/RoundedRectangleVisual";
import { Button, ButtonId } from "../Core/Session";
import { V3, v3 } from "../Core/Vec3";
import { Box, Head, LIMIT_X, LIMIT_Y, at, see } from "./Sight";

const ORDER: ButtonId[] = ["practise", "watch", "redo", "again", "end"];
/** Filled buttons are what to do next; the others are an outline with a full-strength label. */
export const FILLED: Record<ButtonId, boolean> = { practise: true, watch: true, again: true, redo: false, end: false };
export const BUTTON_W = 12.6;
export const BUTTON_H = 3.7;
const GAP = 1.1;
/** Distance ahead of the eye, cm. */
const REACH = 62;

const FILL = new vec4(0.93, 0.98, 1, 1);
const FILL_AIMED = new vec4(1, 0.8, 0.42, 1);
const FILL_PRESSED = new vec4(1, 0.71, 0.28, 1);
const INK = new vec4(0.01, 0.1, 0.14, 1);
const WHITE = new vec4(1, 1, 1, 1);
const CLEAR = new vec4(0.01, 0.06, 0.08, 0.55);
const CLEAR_AIMED = new vec4(0.1, 0.4, 0.48, 0.8);

function look(filled: boolean): any {
  const state = (base: vec4, border: vec4) => ({
    baseType: "Color",
    baseColor: base,
    hasBorder: true,
    borderType: "Color",
    borderColor: border,
    borderSize: filled ? 0.12 : 0.2,
    shouldScale: false,
    shouldPosition: false,
    localScale: new vec3(1, 1, 1),
    localPosition: new vec3(0, 0, 0),
  });
  const rest = filled ? state(FILL, WHITE) : state(CLEAR, WHITE);
  const aimed = filled ? state(FILL_AIMED, WHITE) : state(CLEAR_AIMED, FILL_AIMED);
  const pressed = filled ? state(FILL_PRESSED, WHITE) : state(CLEAR_AIMED, FILL_PRESSED);
  return { default: rest, hovered: aimed, triggered: pressed, toggledDefault: rest, toggledHovered: aimed, toggledTriggered: pressed, inactive: rest };
}

export class ButtonColumn {
  readonly root: SceneObject;
  readonly items = new Map<ButtonId, { so: SceneObject; button: UIButton; label: ElementContent }>();
  private key = "";
  private centre: V3 | null = null;
  private count = 0;

  constructor(parent: SceneObject, onPress: (id: ButtonId) => void, onTouch: () => void) {
    this.root = global.scene.createSceneObject("Buttons");
    this.root.setParent(parent);
    for (const id of ORDER) {
      const so = global.scene.createSceneObject("Button " + id);
      so.setParent(this.root);
      const button = so.createComponent(UIButton.getTypeName()) as UIButton;
      button.setVariant({ theme: "System 3.0", shape: "Rectangle", style: FILLED[id] ? "Primary" : "Secondary" });
      button.size = new vec3(BUTTON_W, BUTTON_H, 1);
      button.cornerRadius = 0.9;
      button.visual = new RoundedRectangleVisual({ sceneObject: so, style: look(FILLED[id]), transparent: !FILLED[id] });
      button.onTriggerDown.add(() => onTouch());
      button.onTriggerUp.add(() => {
        onTouch();
        onPress(id);
      });
      button.initialize();
      const label = so.createComponent(ElementContent.getTypeName()) as ElementContent;
      label.textSize = 58;
      label.text = "";
      label.textColorOverride = FILLED[id] ? INK : WHITE;
      label.useTextColorOverride = true;
      so.enabled = false;
      this.items.set(id, { so, button, label });
    }
  }

  /** World centre of each shown button, in order (for the scenarios). */
  positions(): vec3[] {
    const out: vec3[] = [];
    for (const id of ORDER) {
      const it = this.items.get(id);
      if (it && it.so.enabled) out.push(it.so.getTransform().getWorldPosition());
    }
    return out;
  }

  /** Where the column is in the view, or null when no button is shown. */
  box(head: Head): Box | null {
    if (!this.centre || this.count === 0) return null;
    const s = see(this.centre, head);
    if (s.z <= 5) return null;
    const { hw, hh } = this.half(s.z);
    return { x0: s.x - hw, x1: s.x + hw, y0: s.y - hh, y1: s.y + hh };
  }

  private half(z: number): { hw: number; hh: number } {
    return { hw: BUTTON_W / 2 / z, hh: (this.count * (BUTTON_H + GAP) - GAP) / 2 / z };
  }

  show(list: Button[], head: Head): void {
    const key = list.map((b) => b.id).join(",");
    if (key !== this.key) {
      this.key = key;
      this.count = list.length;
      this.centre = null;
      for (const [id, it] of this.items) {
        const b = list.find((x) => x.id === id);
        it.so.enabled = !!b;
        if (b && it.label.text !== b.label) it.label.text = b.label;
      }
    }
    if (list.length === 0) return;
    for (const b of list) {
      const text = this.items.get(b.id)?.label.textComponent;
      if (text && text.weight !== 700) text.weight = 700;
    }
    const b = this.box(head);
    const lost = !b || b.x1 > LIMIT_X + 1e-3 || b.y0 < -LIMIT_Y - 1e-3 || b.x0 + b.x1 < -0.06 || b.y0 + b.y1 > 0.06;
    if (lost) {
      const { hw, hh } = this.half(REACH);
      this.centre = at(head, LIMIT_X - hw, -LIMIT_Y + hh, REACH);
    }
    const c = this.centre as V3;
    const rot = quat.lookAt(new vec3(-head.fwd.x, -head.fwd.y, -head.fwd.z), new vec3(head.up.x, head.up.y, head.up.z));
    const step = BUTTON_H + GAP;
    list.forEach((x, k) => {
      const it = this.items.get(x.id);
      if (!it) return;
      const up = ((list.length - 1) / 2 - k) * step;
      const p = v3(c.x + head.up.x * up, c.y + head.up.y * up, c.z + head.up.z * up);
      const t = it.so.getTransform();
      t.setWorldPosition(new vec3(p.x, p.y, p.z));
      t.setWorldRotation(rot);
    });
  }
}
