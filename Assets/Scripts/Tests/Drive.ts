// Drives the Lens itself for the scenarios: turns the head with the override, pinches swimmers through their
// Interaction Kit Interactables, presses UI Kit buttons, and reads back what is drawn.

import { DefaultLeafInteractor } from "Leaf.lspkg/Interactors/interactor/DefaultLeafInteractor";
import { expect } from "Leaf.lspkg/Utils/common/Expect";
import { findSceneObjectByName, nextFrame, waitUntil } from "Leaf.lspkg/Utils/common/Utils";
import { Pose } from "../Core/Swimmers";
import { Pool } from "../Core/Pool";
import { BUTTON_H, BUTTON_W } from "../Lens/ButtonColumn";
import { Layer, MARK_INSET, QuietWaterLens } from "../Lens/QuietWaterLens";
import { Placement } from "../Lens/Words3D";

export const CORNERS = [new vec3(-400, -183, -200), new vec3(400, -183, -200), new vec3(400, -183, -600), new vec3(-400, -183, -600)];
export const POOL_MIDDLE = new vec3(0, -183, -400);

export function lens(): QuietWaterLens {
  const so = findSceneObjectByName("QuietWater");
  if (!so) throw new Error("no QuietWater scene object");
  const c = so.getComponent(QuietWaterLens.getTypeName()) as QuietWaterLens;
  if (!c || !c.session) throw new Error("QuietWaterLens has not started");
  return c;
}

export async function frames(n: number): Promise<void> {
  for (let i = 0; i < n; i++) await nextFrame();
}

export async function waitFor(cond: () => boolean, seconds: number, what: string): Promise<void> {
  await waitUntil(cond, seconds * 1000, () => what);
}

/** Face a point from the override eye. */
export function lookAt(l: QuietWaterLens, p: vec3): void {
  const d = p.sub(l.overrideEye);
  l.overrideYaw = (Math.atan2(-d.x, -d.z) * 180) / Math.PI;
  l.overridePitch = (Math.atan2(d.y, Math.hypot(d.x, d.z)) * 180) / Math.PI;
}

/** Face the way of a point with the head no lower than 20 degrees down, so the paving beyond the pool is in view too. */
export function lookOver(l: QuietWaterLens, p: vec3): void {
  lookAt(l, p);
  l.overridePitch = Math.max(l.overridePitch, -20);
}

/** A fresh session, head override at the watcher's place facing the middle of the pool. */
export async function fresh(seed: number, speed = 1): Promise<QuietWaterLens> {
  const l = lens();
  l.seed = seed;
  l.clockSpeed = speed;
  l.overrideHead = true;
  l.overrideEye = new vec3(0, 0, 0);
  lookAt(l, POOL_MIDDLE);
  l.restart();
  await frames(3);
  return l;
}

export async function pinchNothing(l: QuietWaterLens): Promise<void> {
  l.simulatePinch();
  await frames(3);
}

/** Faces each corner of the stand-in pool and pinches. */
export async function outline(l: QuietWaterLens): Promise<void> {
  for (const c of CORNERS) {
    lookAt(l, c.add(new vec3(c.x > 0 ? -20 : 20, 0, c.z < -300 ? 25 : -25)));
    await frames(2);
    await pinchNothing(l);
  }
  expect(l.view?.screen, "screen after four corners").toBe("menu");
}

/** Presses the UI Kit button that shows `label`, through its Interactable. */
export async function press(l: QuietWaterLens, label: string): Promise<void> {
  let target = null;
  for (const [, it] of l.buttons.items) if (it.so.isEnabledInHierarchy && it.label.text === label) target = it.button.interactable;
  if (!target) throw new Error("no button shown with the label " + label + "; shown: " + l.drawn.buttons.join(", "));
  const who = new DefaultLeafInteractor("ButtonPress");
  who.eventTimeoutMs = 5000;
  await who.trigger(target);
  await frames(3);
}

/** Pinches swimmer `id` through its Interactable. */
export async function pinchSwimmer(l: QuietWaterLens, id: number): Promise<void> {
  const t = l.targets[id];
  if (!t || !t.so.isEnabledInHierarchy) throw new Error("swimmer " + id + " has no pinch target shown");
  const who = new DefaultLeafInteractor("SwimmerPinch");
  who.eventTimeoutMs = 5000;
  await who.trigger(t.interactable);
  await frames(2);
}

export function poses(l: QuietWaterLens): Pose[] {
  const v = l.view;
  if (!v) return [];
  return v.drill ? v.drill.swimmers : v.swimmers;
}

export function pose(l: QuietWaterLens, id: number): Pose {
  const p = poses(l).find((q) => q.id === id);
  if (!p) throw new Error("no swimmer " + id);
  return p;
}

export const vec = (p: { x: number; y: number; z: number }): vec3 => new vec3(p.x, p.y, p.z);

/** Angle between where the head faces and a point, degrees. */
export function offAxis(l: QuietWaterLens, p: vec3): number {
  const hp = l.headPose();
  const d = p.sub(hp.eye).normalize();
  return (Math.acos(Math.max(-1, Math.min(1, d.dot(hp.fwd)))) * 180) / Math.PI;
}

export function expectInView(l: QuietWaterLens, p: vec3, what: string): void {
  const a = l.viewAngles(p);
  expect(l.inView(p, 0), what + " in view (at " + a.ax.toFixed(1) + ", " + a.ay.toFixed(1) + " deg)").toBe(true);
}

/** Words drawn, visible, wholly inside the view, and clear of everything; above the far coping unless `anySide`. */
export function expectWords(l: QuietWaterLens, title: string | null, anySide = false): void {
  expect(l.words.root.isEnabledInHierarchy, "words shown").toBe(true);
  if (title !== null) expect(l.words.title, "title drawn").toBe(title);
  expect(l.fits(l.wordsPlace), "words wholly in view").toBe(true);
  expectClear(l, l.wordsPlace as Placement, "words", anySide);
}

/** Where a point is seen: x right and y up, as tangents, or null when it is not ahead. */
function seen(l: QuietWaterLens, p: vec3): { x: number; y: number } | null {
  const hp = l.headPose();
  const d = p.sub(hp.eye);
  const z = d.dot(hp.fwd);
  return z > 5 ? { x: d.dot(hp.right) / z, y: d.dot(hp.up) / z } : null;
}

/** The outer edge of the stand-in pool's coping, every 20 cm. */
function copingPoints(): vec3[] {
  const out: vec3[] = [];
  for (let x = -430; x <= 430; x += 20) for (const z of [-630, -170]) out.push(new vec3(x, -171, z));
  for (let z = -630; z <= -170; z += 20) for (const x of [-430, 430]) out.push(new vec3(x, -171, z));
  return out;
}

/** The block stands above the far coping, so never on the water, and covers no swimmer, ring, spot or button. */
export function expectClear(l: QuietWaterLens, pl: Placement, what: string, anySide = false): void {
  const b = pl.box;
  const inside = (p: vec3): boolean => {
    const s = seen(l, p);
    return !!s && s.x > b.x0 && s.x < b.x1 && s.y > b.y0 && s.y < b.y1;
  };
  if (!anySide) {
    expect(pl.side, what + " beyond the pool").toBe("beyond");
    for (const p of copingPoints()) {
      const s = seen(l, p);
      if (s && s.x > b.x0 && s.x < b.x1) expect(s.y < b.y0, what + " above the coping at " + p.x + ", " + p.z).toBe(true);
    }
  }
  const right = l.headPose().right;
  for (const p of poses(l))
    for (const s of [-50, -25, 0, 25, 50])
      for (const h of [0, 15, 30]) expect(inside(vec(p.pos).add(right.uniformScale(s)).add(new vec3(0, h, 0))), what + " clear of swimmer " + p.id).toBe(false);
  for (const so of [l.ring, l.spot, l.reticle]) {
    if (!so.isEnabledInHierarchy) continue;
    expect(inside(so.getTransform().getWorldPosition()), what + " clear of the " + so.name).toBe(false);
  }
  for (const [id, it] of l.buttons.items) {
    if (!it.so.isEnabledInHierarchy) continue;
    const t = it.so.getTransform();
    for (const i of [-1, 0, 1])
      for (const j of [-1, 0, 1])
        expect(inside(t.getWorldPosition().add(t.right.uniformScale((i * BUTTON_W) / 2)).add(t.up.uniformScale((j * BUTTON_H) / 2))), what + " clear of button " + id).toBe(false);
  }
}

/** How far off the line of sight to `p` a block stands, sideways, degrees. */
export function sideways(l: QuietWaterLens, pl: Placement, p: { x: number; z: number }): number {
  const e = l.headPose().eye;
  const a = Math.atan2(pl.centre.x - e.x, pl.centre.z - e.z) - Math.atan2(p.x - e.x, p.z - e.z);
  return Math.abs((Math.atan2(Math.sin(a), Math.cos(a)) * 180) / Math.PI);
}

/** Marks are drawn cell by cell: three thin lines in each marked cell, none within 4.5 cm of its edges. */
export function expectMarksPerCell(l: QuietWaterLens, pool: Pool, cells: number): void {
  const g = l.marks.geo;
  const lines = new Map<number, number>();
  for (let i = 0; i + 5 < g.indices.length; i += 6) {
    const pts = [0, 1, 2, 3, 4, 5].map((k) => g.position(g.indices[i + k]));
    const uv = pts.map((p) => {
      const d = { x: p.x - pool.origin.x, z: p.z - pool.origin.z };
      return { u: (d.x * pool.u.x + d.z * pool.u.z) / pool.cellU, v: (d.x * pool.v.x + d.z * pool.v.z) / pool.cellV };
    });
    const ci = Math.floor(uv[0].u);
    const cj = Math.floor(uv[0].v);
    const cell = pool.cells.findIndex((c) => c.i === ci && c.j === cj);
    expect(cell >= 0, "line inside a cell").toBe(true);
    const mu = (MARK_INSET - 0.5) / pool.cellU;
    const mv = (MARK_INSET - 0.5) / pool.cellV;
    for (const q of uv) expect(q.u - ci > mu && q.u - ci < 1 - mu && q.v - cj > mv && q.v - cj < 1 - mv, "line inset inside cell " + cell).toBe(true);
    lines.set(cell, (lines.get(cell) ?? 0) + 1);
  }
  expect(lines.size, "every marked cell drawn on its own").toBe(cells);
  for (const [cell, n] of lines) expect(n, "lines in cell " + cell).toBe(3);
}

/** The shown buttons: labels in order, each visible and inside the view. */
export function expectButtons(l: QuietWaterLens, labels: string[]): void {
  const shown: string[] = [];
  for (const [, it] of l.buttons.items) if (it.so.isEnabledInHierarchy) shown.push(it.label.text);
  expect(shown.length, "button count").toBe(labels.length);
  const pos = l.buttons.positions();
  // In column order, top to bottom.
  const order = labels.map((lab) => {
    for (const [, it] of l.buttons.items) if (it.so.isEnabledInHierarchy && it.label.text === lab) return it.so.getTransform().getWorldPosition();
    throw new Error("button not shown: " + lab);
  });
  for (let k = 1; k < order.length; k++) expect(order[k].y < order[k - 1].y, "button " + labels[k] + " below " + labels[k - 1]).toBe(true);
  pos.forEach((p, k) => expectInView(l, p, "button " + k));
  for (const [, it] of l.buttons.items) if (it.so.isEnabledInHierarchy) expect((it.button.size as vec3).x >= 8, "button at least 8 cm wide").toBe(true);
}

/** Share of the cells' area covered by the hatch lines (0 to 1). */
export function hatchCoverage(layer: Layer, cellArea: number, cells: number): number {
  const g = layer.geo;
  let area = 0;
  for (let i = 0; i + 2 < g.indices.length; i += 3) {
    const a = g.position(g.indices[i]);
    const b = g.position(g.indices[i + 1]);
    const c = g.position(g.indices[i + 2]);
    const ux = b.x - a.x, uz = b.z - a.z, vx = c.x - a.x, vz = c.z - a.z;
    area += Math.abs(ux * vz - uz * vx) / 2;
  }
  return area / Math.max(1, cellArea * cells);
}

/** Bounds of a code-built layer's mesh, world. */
export function bounds(layer: Layer): { min: vec3; max: vec3 } {
  const g = layer.geo;
  let min = new vec3(1e9, 1e9, 1e9);
  let max = new vec3(-1e9, -1e9, -1e9);
  for (let i = 0; i < g.count; i++) {
    const p = g.position(i);
    min = new vec3(Math.min(min.x, p.x), Math.min(min.y, p.y), Math.min(min.z, p.z));
    max = new vec3(Math.max(max.x, p.x), Math.max(max.y, p.y), Math.max(max.z, p.z));
  }
  return { min, max };
}

/** Keeps the head on swimmer `id` for `simSeconds` of Lens time. */
export async function follow(l: QuietWaterLens, id: number, simSeconds: number): Promise<void> {
  const start = l.session!.drill!.elapsed;
  while (l.session!.drill!.elapsed - start < simSeconds) {
    lookAt(l, vec(pose(l, id).pos));
    await nextFrame();
  }
}

/** Scans the left half of the pool (x -380 to -20) with the head until `until()` holds or `simSeconds` pass. */
export async function scanLeft(l: QuietWaterLens, simSeconds: number, until: () => boolean = () => false): Promise<void> {
  const w = l.session!.watch!;
  const start = w.elapsed;
  while (w.elapsed - start < simSeconds && !until()) {
    const t = w.elapsed;
    lookAt(l, new vec3(-200 + 175 * Math.sin((2 * Math.PI * t) / 5), -183, -400 + 165 * Math.sin((2 * Math.PI * t) / 3.1)));
    await nextFrame();
  }
}
