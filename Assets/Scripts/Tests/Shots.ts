// Drives the Lens to one moment for a capture, freezes it (clockSpeed 0) and prints the head pose to put the preview
// camera at. Not a test.

import { CORNERS, POOL_MIDDLE, follow, frames, fresh, lookAt, outline, pinchNothing, pinchSwimmer, pose, press, scanLeft, vec, waitFor } from "./Drive";
import { V3, facing, v3 } from "../Core/Vec3";

export async function shot(name: string): Promise<void> {
  const l = await fresh(90 + name.length, 1);
  let look = POOL_MIDDLE;
  const drill = () => l.session!.drill!;
  const quiet = async (): Promise<number> => {
    await outline(l);
    await press(l, "Practise spotting");
    l.clockSpeed = 8;
    await waitFor(() => drill().troubled !== null, 5, "quiet");
    return drill().troubled as number;
  };
  if (name === "setup") {
    l.overrideEye = new vec3(0, 0, 100);
    for (const c of [CORNERS[0], CORNERS[3]]) {
      lookAt(l, c);
      await frames(2);
      await pinchNothing(l);
    }
    look = new vec3(-330, -183, -420);
  } else if (name === "menu") {
    await outline(l);
  } else if (name === "play") {
    await outline(l);
    await press(l, "Practise spotting");
    await waitFor(() => drill().elapsed >= 2.4, 4, "play");
  } else if (name === "quiet" || name === "found") {
    const q = await quiet();
    const t = drill().elapsed;
    await waitFor(() => drill().elapsed - t >= 3, 3, "settle");
    look = vec(pose(l, q).pos);
    if (name === "quiet") {
      // From 5 m, once a swimmer splashes close enough beside them to share the picture.
      const s = pose(l, q).pos;
      l.overrideEye = new vec3(0, 0, Math.max(-150, s.z + Math.sqrt(Math.max(0, 500 * 500 - 183 * 183 - s.x * s.x))));
      lookAt(l, look);
      const e = l.overrideEye;
      const yaw = (p: V3): number => (Math.atan2(p.x - e.x, e.z - p.z) * 180) / Math.PI;
      const beside = (): V3 | null => {
        for (const p of l.view!.drill!.swimmers) {
          const a = Math.abs(yaw(p.pos) - yaw(s));
          if (p.mode === "play" && p.arms === "splash" && p.upright > 0.8 && a > 11 && a < 19) return p.pos;
        }
        return null;
      };
      l.clockSpeed = 3;
      const until = drill().elapsed + 13;
      await waitFor(() => (drill().elapsed > t + 5 && !!beside()) || drill().elapsed > until, 8, "company");
      l.clockSpeed = 0;
      await frames(2);
      const b = beside();
      if (b) look = new vec3((s.x + b.x) / 2, -183, (s.z + b.z) / 2);
      print("[Dbg] quiet from " + vec(s).distance(l.overrideEye).toFixed(0) + " cm, beside a swimmer at play: " + !!b);
    }
    if (name === "found") {
      lookAt(l, look);
      l.clockSpeed = 1;
      await frames(2);
      await pinchSwimmer(l, q);
      const t2 = drill().elapsed;
      await waitFor(() => drill().elapsed - t2 >= 0.5, 2, "ring");
      look = vec(pose(l, q).pos);
    }
  } else if (name === "reveal") {
    const q = await quiet();
    look = new vec3(pose(l, q).pos.x > 0 ? -330 : 330, -183, -400);
    lookAt(l, look);
    l.clockSpeed = 10;
    await waitFor(() => drill().phase === "revealed", 4, "revealed");
    l.clockSpeed = 1;
    await frames(10);
  } else if (name === "replay" || name === "results") {
    await outline(l);
    await press(l, "Practise spotting");
    l.clockSpeed = 12;
    while (drill().troubled === null) await follow(l, 0, 0.2);
    await follow(l, 0, 6);
    await pinchSwimmer(l, drill().troubled as number);
    await waitFor(() => drill().phase === "replay", 4, "replay");
    if (name === "replay") {
      const s = drill().view().spot!;
      const tr = drill().view().trail;
      const m = tr[Math.floor(tr.length / 2)];
      look = new vec3(s.x * 0.6 + m.x * 0.4, -183, s.z * 0.6 + m.z * 0.4);
    } else {
      for (const round of [2, 3]) {
        await pinchNothing(l);
        if (round === 2) await pinchNothing(l);
        await waitFor(() => drill().troubled !== null, 4, "quiet " + round);
        const q = drill().troubled as number;
        lookAt(l, vec(pose(l, q).pos));
        await frames(3);
        await pinchSwimmer(l, q);
        await waitFor(() => drill().phase === "replay", 4, "replay " + round);
      }
      await pinchNothing(l);
    }
  } else if (name === "watch" || name === "summary") {
    await outline(l);
    lookAt(l, new vec3(-300, -183, -400));
    await frames(2);
    await press(l, "Start watch");
    l.clockSpeed = 10;
    await scanLeft(l, 25);
    if (name === "watch") {
      l.clockSpeed = 0;
      // Face the water beside the stretch of edge that lights up, so both are in the picture.
      const wv = l.session!.watch!.view();
      const pool = l.view!.pool!;
      look = new vec3(110, -183, -430);
      if (wv.rim.length > 0) {
        const r = wv.rim[0];
        const e = pool.edges[r.edge];
        const t = (r.from + r.to) / 2;
        const ex = e.a.x + (e.b.x - e.a.x) * t;
        const ez = e.a.z + (e.b.z - e.a.z) * t;
        look = new vec3(ex + (pool.centre.x - ex) * 0.35, -183, ez + (pool.centre.z - ez) * 0.35);
      }
      lookAt(l, look);
      // One step with the head just turned (faster than 120 degrees a second counts as not looking yet).
      l.session!.update(1 / 30, v3(0, 0, 0), facing(l.overrideYaw, l.overridePitch));
    } else {
      l.clockSpeed = 1;
      lookAt(l, POOL_MIDDLE);
      await frames(2);
      await press(l, "End watch");
    }
  }
  lookAt(l, look);
  await frames(3);
  l.clockSpeed = 0;
  await frames(3);
  const pl = l.wordsPlace;
  if (pl) print("[Dbg] " + name + " side=" + pl.side + " size=" + pl.size + " box=" + [pl.box.x0, pl.box.x1, pl.box.y0, pl.box.y1].map((x) => x.toFixed(3)).join(","));
  const e = l.overrideEye;
  print("[Shot] " + name + " " + [e.x, e.y, e.z, look.x.toFixed(1), look.y.toFixed(1), look.z.toFixed(1)].join(" "));
}
