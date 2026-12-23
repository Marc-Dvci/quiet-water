// Words in the world: a title, a line of detail and a small hint, light text with no panel, always facing the eye.
// Sizes are angles, so the words read the same wherever they stand; the block is kept wholly inside the view.

import { Words } from "../Core/Words";

/** Em height of a Text of size 48 at scale 1, cm (measured in a capture). */
export const EM48_CM = 1.1;
/** Em heights as angles, degrees. */
const TITLE_DEG = 1.45;
const DETAIL_DEG = 1.05;
const HINT_DEG = 0.82;
/** Widest line, degrees. */
const WRAP_DEG = 24;
/** Average glyph width as a share of the em (for the line count). */
const GLYPH = 0.43;

interface Line {
  text: Text;
  so: SceneObject;
  deg: number;
}

export interface Placement {
  /** Centre of the block, world. */
  centre: vec3;
  /** Half-width and half-height of the block, degrees from where the eye stands. */
  halfW: number;
  halfH: number;
}

export class WordsBlock {
  readonly root: SceneObject;
  private readonly lines: Line[];
  private shown = "";

  constructor(parent: SceneObject, name: string, order: number) {
    this.root = global.scene.createSceneObject(name);
    this.root.setParent(parent);
    const make = (n: string, deg: number, color: vec4): Line => {
      const so = global.scene.createSceneObject(n);
      so.setParent(this.root);
      const text = so.createComponent("Component.Text") as Text;
      text.size = 48;
      text.horizontalAlignment = HorizontalAlignment.Center;
      text.verticalAlignment = VerticalAlignment.Top;
      text.horizontalOverflow = HorizontalOverflow.Wrap;
      text.verticalOverflow = VerticalOverflow.Overflow;
      text.textFill.color = color;
      text.depthTest = false;
      text.renderOrder = order;
      text.dropshadowSettings.enabled = true;
      text.dropshadowSettings.fill.color = new vec4(0.02, 0.12, 0.16, 0.55);
      text.dropshadowSettings.offset = new vec2(0.06, -0.06);
      // A dark rim keeps the words readable over bright paving in the preview; the display shows dark as clear.
      text.outlineSettings.enabled = true;
      text.outlineSettings.fill.color = new vec4(0.02, 0.1, 0.14, 0.85);
      text.outlineSettings.size = 0.22;
      return { text, so, deg };
    };
    this.lines = [
      make("Title", TITLE_DEG, new vec4(1, 1, 1, 1)),
      make("Detail", DETAIL_DEG, new vec4(0.93, 0.98, 1, 1)),
      make("Hint", HINT_DEG, new vec4(0.82, 0.92, 0.95, 0.9)),
    ];
    this.root.enabled = false;
  }

  get title(): string {
    return this.lines[0].text.text;
  }

  hide(): void {
    if (this.root.enabled) this.root.enabled = false;
    this.shown = "";
  }

  /**
   * Shows the words at `anchor` (world), facing `eye`: the block's bottom edge sits on the anchor ("bottom", for words
   * above a thing) or its centre does ("centre", beside a thing). `place` moves the block into the view when it would
   * not fit there. Returns where the block ended up.
   */
  show(w: Words, anchor: vec3, eye: vec3, place: (p: vec3, halfW: number, halfH: number) => vec3, mode: "bottom" | "centre" = "bottom", headUp: vec3 = vec3.up()): Placement {
    const parts = [w.title, w.detail, w.hint];
    const key = parts.join("|");
    if (key !== this.shown) {
      this.shown = key;
      parts.forEach((s, k) => {
        this.lines[k].text.text = s;
        this.lines[k].so.enabled = s.length > 0;
      });
    }
    if (!this.root.enabled) this.root.enabled = true;

    // Block size in degrees, from the line counts.
    const wrapRad = (WRAP_DEG * Math.PI) / 180;
    let heightDeg = 0;
    let widthDeg = 0;
    const tops: number[] = [];
    parts.forEach((s, k) => {
      const deg = this.lines[k].deg;
      tops.push(heightDeg);
      if (!s) return;
      const lineDeg = s.length * GLYPH * deg;
      const count = Math.max(1, Math.ceil(lineDeg / WRAP_DEG));
      widthDeg = Math.max(widthDeg, Math.min(WRAP_DEG, lineDeg));
      heightDeg += count * deg * 1.25 + (k === 0 ? 0.35 * deg : 0.2 * deg);
    });
    const halfW = widthDeg / 2 + 0.6;
    const halfH = heightDeg / 2 + 0.4;

    // Keep the block wholly inside the view.
    let dist = anchor.distance(eye);
    const toward = eye.sub(anchor).normalize();
    const right0 = vec3.up().cross(toward).normalize();
    const up0 = toward.cross(right0).normalize();
    const lift = mode === "bottom" ? Math.tan(((heightDeg / 2 + 0.6) * Math.PI) / 180) * dist : 0;
    const centre0 = anchor.add(up0.uniformScale(lift));
    const centre = place(centre0, halfW, halfH);
    dist = centre.distance(eye);
    const face = eye.sub(centre).normalize();
    // Level with the display: the head's up, not the world's.
    const right = headUp.cross(face).normalize();
    const up = face.cross(right).normalize();
    const rot = quat.lookAt(face, up);
    const cmPerDeg = dist * Math.tan(Math.PI / 180);
    const top = centre.add(up.uniformScale((heightDeg / 2) * cmPerDeg));

    parts.forEach((s, k) => {
      const ln = this.lines[k];
      if (!s) return;
      const emCm = ln.deg * cmPerDeg;
      const k48 = emCm / EM48_CM;
      const t = ln.so.getTransform();
      t.setWorldPosition(top.add(up.uniformScale(-tops[k] * cmPerDeg)));
      t.setWorldRotation(rot);
      t.setWorldScale(new vec3(k48, k48, k48));
      const halfWidthLocal = (Math.tan(wrapRad / 2) * dist) / k48;
      ln.text.layoutRect = Rect.create(-halfWidthLocal, halfWidthLocal, -40, 0);
    });
    return { centre, halfW, halfH };
  }
}
