// Words in the world: a title, a line of detail, a small hint, and the big numbers of the results. White text with no
// panel, standing over the paving beyond the pool and level with the display. Sizes are angles, so the words read the
// same wherever they stand. Lines are broken here, by the measured width of the text, so none leaves the view.

import { V3 } from "../Core/Vec3";
import { Box, Head, LIMIT_X, Seen, Side, Spot2, at, placeBlock, tan } from "./Sight";

/** Em height of a Text of size 48 at scale 1, cm. */
const EM48_CM = 48 / 43.886;
/** Em heights as angles, degrees. */
export const TITLE_DEG = 1.9;
export const DETAIL_DEG = 1.85;
export const HINT_DEG = 1.25;
export const NUMBER_DEG = 3.5;
export const LABEL_DEG = 1.45;
const BOLD = 700;
const MEDIUM = 500;
/** Widest line, first choice and narrower second choice, degrees each side of the middle. */
const WRAP_HALF_DEG = [13.9, 10];
/** Sizes to try, largest first: words shrink a little before they stand on the water. */
const FIT = [1, 0.92, 0.85, 0.78, 0.72];

const PURE_WHITE = new vec4(1, 1, 1, 1);
const QUIETER = new vec4(0.86, 0.93, 0.95, 1);

export interface Stat {
  value: string;
  label: string;
}

export interface Content {
  title: string;
  detail: string;
  hint: string;
  stats: Stat[];
}

/** Where a block ended up in the view. */
export interface Placement {
  box: Box;
  centre: vec3;
  /** "beyond": over the paving above the far coping. "before": over the paving on the near side. */
  side: Side;
  /** 1 at full size. */
  size: number;
}

interface Item {
  text: string;
  /** Em, tangent units. */
  em: number;
  weight: number;
  color: vec4;
  /** Middle of the line, from the middle of the block. */
  x: number;
  y: number;
}

interface Layout {
  items: Item[];
  halfW: number;
  halfH: number;
}

const V = (p: V3): vec3 => new vec3(p.x, p.y, p.z);

/** Every character the words use, for measuring them once. */
const GLYPHS = " ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789.,:'×-/?!";

/** Widths of text in ems. The engine allows only a few measurements a frame, so each weight is measured once, from
 * where the cursor stands after each character of one long line. */
class Ruler {
  private static one: Ruler | null = null;
  private readonly text: Text;
  private readonly tables = new Map<number, Map<string, number>>();

  static get(parent: SceneObject): Ruler {
    if (!Ruler.one) Ruler.one = new Ruler(parent);
    return Ruler.one;
  }

  private constructor(parent: SceneObject) {
    const so = global.scene.createSceneObject("Ruler");
    so.setParent(parent);
    so.getTransform().setWorldPosition(new vec3(0, -100000, 0));
    this.text = so.createComponent("Component.Text") as Text;
    this.text.size = 48;
    this.text.horizontalOverflow = HorizontalOverflow.Overflow;
    this.text.textFill.color = new vec4(0, 0, 0, 0);
    // Each character stands between two bars, so spaces count and no pair is tightened.
    this.text.text = "|" + GLYPHS.split("").join("|") + "|";
    for (const w of [MEDIUM, BOLD]) this.tables.set(w, this.measure(w));
    so.enabled = false;
  }

  private measure(weight: number): Map<string, number> {
    const out = new Map<string, number>();
    try {
      this.text.weight = weight;
      const c = this.text.getCursorPositions();
      for (let k = 0; k < GLYPHS.length; k++) {
        const w = (c[2 * k + 2].position.x - c[2 * k + 1].position.x) / EM48_CM;
        if (w > 0.02 && w < 2) out.set(GLYPHS[k], w);
      }
    } catch (e) {
      print("[Ruler] " + e);
    }
    return out;
  }

  width(s: string, weight: number): number {
    const t = this.tables.get(weight);
    let w = 0;
    for (const ch of s) w += t?.get(ch) ?? 0.56;
    return w;
  }
}

export class WordsBlock {
  readonly root: SceneObject;
  private readonly pool: { so: SceneObject; text: Text; shown: string }[] = [];
  private readonly ruler: Ruler;
  private readonly layouts = new Map<string, Layout>();
  private content: Content | null = null;

  constructor(parent: SceneObject, name: string, private readonly order: number) {
    this.root = global.scene.createSceneObject(name);
    this.root.setParent(parent);
    this.ruler = Ruler.get(parent);
    this.root.enabled = false;
  }

  get title(): string {
    return this.root.enabled && this.content ? this.content.title : "";
  }

  /** The lines drawn now, top to bottom, with their size in degrees and whether they are bold (for the scenarios). */
  lines(): { text: string; so: SceneObject; bold: boolean; color: vec4 }[] {
    return this.pool.filter((p) => p.so.enabled).map((p) => ({ text: p.text.text, so: p.so, bold: (p.text.weight ?? 0) >= 600, color: p.text.textFill.color }));
  }

  hide(): void {
    if (this.root.enabled) this.root.enabled = false;
  }

  /**
   * Shows the words as near `want` (tangent units) as they fit: inside the view, above `edge`, off every box of
   * `avoid`, `depth` cm ahead. Facing water so near that no paving is in view, they stand on the paving on the
   * near side, or failing that at the top of the view.
   */
  show(c: Content, want: Spot2, depth: number, head: Head, edge: Seen[], avoid: Box[]): Placement {
    this.content = c;
    if (!this.root.enabled) this.root.enabled = true;
    const gap = tan(0.35);
    const lift = tan(0.35);
    let spot: Spot2 | null = null;
    let lay = this.layout(c, 0);
    let size = 1;
    let side: Side = "beyond";
    const tryAll = (where: Side, off: Box[]): boolean => {
      side = where;
      for (const s of FIT) {
        for (let w = 0; w < WRAP_HALF_DEG.length; w++) {
          const l = this.layout(c, w);
          const p = placeBlock(l.halfW * s, l.halfH * s, want, where, edge, lift, off, gap);
          if (p) {
            spot = p;
            lay = l;
            size = s;
            return true;
          }
        }
      }
      return false;
    };
    if (!tryAll("beyond", avoid) && !tryAll("before", avoid) && !tryAll("anywhere", avoid)) tryAll("anywhere", []);
    const p = spot ?? { x: 0, y: 0 };
    this.draw(lay, p, size, depth, head);
    const hw = lay.halfW * size;
    const hh = lay.halfH * size;
    return { box: { x0: p.x - hw, x1: p.x + hw, y0: p.y - hh, y1: p.y + hh }, centre: V(at(head, p.x, p.y, depth)), side, size };
  }

  private draw(l: Layout, p: Spot2, size: number, depth: number, head: Head): void {
    // Level with the display, so every line is straight in the view.
    const rot = quat.lookAt(new vec3(-head.fwd.x, -head.fwd.y, -head.fwd.z), V(head.up));
    l.items.forEach((it, k) => {
      const t = this.line(k);
      if (!t.so.enabled) t.so.enabled = true;
      const key = it.weight + "|" + it.text;
      if (t.shown !== key) {
        t.shown = key;
        t.text.weight = it.weight;
        t.text.text = it.text;
        t.text.textFill.color = it.color;
      }
      const s = (it.em * size * depth) / EM48_CM;
      const tr = t.so.getTransform();
      tr.setWorldPosition(V(at(head, p.x + it.x * size, p.y + it.y * size, depth)));
      tr.setWorldRotation(rot);
      tr.setWorldScale(new vec3(s, s, s));
    });
    for (let k = l.items.length; k < this.pool.length; k++) if (this.pool[k].so.enabled) this.pool[k].so.enabled = false;
  }

  private line(k: number): { so: SceneObject; text: Text; shown: string } {
    while (this.pool.length <= k) {
      const so = global.scene.createSceneObject("Line " + (this.pool.length + 1));
      so.setParent(this.root);
      const text = so.createComponent("Component.Text") as Text;
      text.size = 48;
      text.horizontalAlignment = HorizontalAlignment.Center;
      text.verticalAlignment = VerticalAlignment.Center;
      text.horizontalOverflow = HorizontalOverflow.Overflow;
      text.verticalOverflow = VerticalOverflow.Overflow;
      text.depthTest = false;
      text.renderOrder = this.order;
      // A thin dark rim: the display shows it as clear, and it keeps bright things off the edge of the letters.
      text.outlineSettings.enabled = true;
      text.outlineSettings.fill.color = new vec4(0.01, 0.05, 0.07, 0.9);
      text.outlineSettings.size = 0.1;
      this.pool.push({ so, text, shown: "" });
    }
    return this.pool[k];
  }

  // ---------- Lines ----------

  /** Breaks `s` into the fewest lines that fit `max` ems, then evens them out. */
  private wrap(s: string, weight: number, max: number): string[] {
    const parts = s.split(" ");
    const space = this.ruler.width(" ", weight);
    const widths = parts.map((p) => this.ruler.width(p, weight));
    const fill = (limit: number): string[] => {
      const out: string[] = [];
      let cur = "";
      let w = 0;
      parts.forEach((p, k) => {
        if (cur && w + space + widths[k] > limit) {
          out.push(cur);
          cur = "";
          w = 0;
        }
        w += (cur ? space : 0) + widths[k];
        cur += (cur ? " " : "") + p;
      });
      if (cur) out.push(cur);
      return out;
    };
    const count = fill(max).length;
    if (count === 1) return fill(max);
    // One sentence a line reads best, when that takes no more lines.
    const sentences = s.split(/(?<=\.) /);
    if (sentences.length > 1) {
      const each = sentences.flatMap((q) => this.wrap(q, weight, max));
      if (each.length <= count) return each;
    }
    let lo = Math.max(...widths);
    let hi = max;
    for (let k = 0; k < 12; k++) {
      const mid = (lo + hi) / 2;
      if (fill(mid).length <= count) hi = mid;
      else lo = mid;
    }
    return fill(hi);
  }

  private layout(c: Content, which: number): Layout {
    const key = which + "|" + [c.title, c.detail, c.hint, ...c.stats.map((s) => s.value + "/" + s.label)].join("|");
    const known = this.layouts.get(key);
    if (known) return known;
    if (this.layouts.size > 80) this.layouts.clear();
    const max = 2 * tan(WRAP_HALF_DEG[which]);
    const items: Item[] = [];
    let y = 0;
    let halfW = 0;
    const para = (s: string, deg: number, weight: number, color: vec4, before: number): void => {
      if (!s) return;
      const em = tan(deg);
      if (y > 0) y += before * em;
      for (const line of this.wrap(s, weight, max / em)) {
        const h = 1.2 * em;
        items.push({ text: line, em, weight, color, x: 0, y: -(y + h / 2) });
        halfW = Math.max(halfW, (this.ruler.width(line, weight) * em) / 2);
        y += h;
      }
    };
    para(c.title, TITLE_DEG, MEDIUM, PURE_WHITE, 0);
    if (c.stats.length > 0) {
      const n = c.stats.length;
      const gap = tan(1.3);
      const full = 2 * LIMIT_X * 0.97;
      const col = (full - gap * (n - 1)) / n;
      const numEm = tan(NUMBER_DEG);
      const labEm = tan(LABEL_DEG);
      const cells = c.stats.map((s) => {
        const w = this.ruler.width(s.value, BOLD);
        const em = Math.min(numEm, col / w);
        return { s, em, w: Math.max(w * em, this.ruler.width(s.label, MEDIUM) * labEm) };
      });
      const wide = Math.max(...cells.map((q) => q.w));
      const total = wide * n + gap * (n - 1);
      y += 0.15 * numEm;
      cells.forEach((q, k) => {
        const x = -total / 2 + wide / 2 + k * (wide + gap);
        items.push({ text: q.s.value, em: q.em, weight: BOLD, color: PURE_WHITE, x, y: -(y + 0.6 * numEm) });
        items.push({ text: q.s.label, em: labEm, weight: MEDIUM, color: PURE_WHITE, x, y: -(y + 1.2 * numEm + 0.6 * labEm) });
      });
      halfW = Math.max(halfW, total / 2);
      y += 1.2 * numEm + 1.2 * labEm;
    } else para(c.detail, DETAIL_DEG, BOLD, PURE_WHITE, 0.15);
    para(c.hint, HINT_DEG, MEDIUM, QUIETER, 0.25);
    for (const it of items) it.y += y / 2;
    const l = { items, halfW: halfW + tan(0.15), halfH: y / 2 };
    this.layouts.set(key, l);
    return l;
  }
}
