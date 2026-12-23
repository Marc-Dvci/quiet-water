// UI Kit buttons for `view.buttons`, in order, in a short column at arm's reach: 50 cm ahead, 25 cm to the right and
// 35 cm below eye level, placed where the head faces when the buttons change, and moved back only if they leave the view.

import { Button as UIButton } from "UIKit.lspkg/Scripts/Components/Button/Button";
import { ElementContent } from "UIKit.lspkg/Scripts/Components/Content/ElementContent";
import { Button, ButtonId } from "../Core/Session";

const ORDER: ButtonId[] = ["practise", "watch", "redo", "again", "end"];
/** "Start watch" and "Practise spotting" stand out; "Outline again" and "End watch" are quieter. */
const STYLE: Record<ButtonId, string> = { practise: "Primary", watch: "Primary", again: "Secondary", redo: "Ghost", end: "Ghost" };
export const BUTTON_W = 11;
export const BUTTON_H = 3.4;
const GAP = 1.2;

interface Placer {
  intoView(p: vec3, halfW: number, halfH: number, pose: { eye: vec3; fwd: vec3; right: vec3; up: vec3 }): vec3;
}

export class ButtonColumn {
  readonly root: SceneObject;
  readonly items = new Map<ButtonId, { so: SceneObject; button: UIButton; label: ElementContent }>();
  private key = "";
  private centre: vec3 | null = null;

  constructor(parent: SceneObject, onPress: (id: ButtonId) => void, onTouch: () => void) {
    this.root = global.scene.createSceneObject("Buttons");
    this.root.setParent(parent);
    for (const id of ORDER) {
      const so = global.scene.createSceneObject("Button " + id);
      so.setParent(this.root);
      const button = so.createComponent(UIButton.getTypeName()) as UIButton;
      (button as any).setVariant({ theme: "System 3.0", shape: "Rectangle", style: STYLE[id] });
      button.size = new vec3(BUTTON_W, BUTTON_H, 1);
      button.onTriggerDown.add(() => onTouch());
      button.onTriggerUp.add(() => {
        onTouch();
        onPress(id);
      });
      button.initialize();
      const label = so.createComponent(ElementContent.getTypeName()) as ElementContent;
      label.textSize = 52;
      label.text = "";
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

  show(list: Button[], pose: { eye: vec3; fwd: vec3; right: vec3; up: vec3 }, placer: Placer): void {
    const key = list.map((b) => b.id).join(",");
    if (key !== this.key) {
      this.key = key;
      this.centre = null;
      for (const [id, it] of this.items) {
        const b = list.find((x) => x.id === id);
        it.so.enabled = !!b;
        if (b && it.label.text !== b.label) it.label.text = b.label;
      }
    }
    if (list.length === 0) return;
    const step = BUTTON_H + GAP;
    const colH = list.length * step;
    if (!this.centre) {
      let fh = new vec3(pose.fwd.x, 0, pose.fwd.z);
      fh = fh.length > 1e-3 ? fh.normalize() : pose.fwd;
      const right = fh.cross(vec3.up()).normalize();
      this.centre = pose.eye.add(fh.uniformScale(50)).add(right.uniformScale(25)).add(new vec3(0, -35, 0));
    }
    const dist = this.centre.distance(pose.eye);
    const deg = 180 / Math.PI;
    const halfW = Math.atan(BUTTON_W / 2 / dist) * deg + 1;
    const halfH = Math.atan(colH / 2 / dist) * deg + 1;
    this.centre = placer.intoView(this.centre, halfW, halfH, pose);
    const face = pose.eye.sub(this.centre).normalize();
    const right = pose.up.cross(face).normalize();
    const up = face.cross(right).normalize();
    const rot = quat.lookAt(face, up);
    list.forEach((b, k) => {
      const it = this.items.get(b.id);
      if (!it) return;
      const t = it.so.getTransform();
      t.setWorldPosition(this.centre!.add(up.uniformScale(((list.length - 1) / 2 - k) * step)));
      t.setWorldRotation(rot);
    });
  }
}
