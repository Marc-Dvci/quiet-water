// Checks that the scenarios run in this project and that the Core runs inside the Lens runtime.

import { Scenario } from "Leaf.lspkg/Scenarios/scenario/Scenario";
import { expect } from "Leaf.lspkg/Utils/common/Expect";
import { seeded } from "../Core/Random";
import { Session } from "../Core/Session";
import { facing, v3 } from "../Core/Vec3";

const CORNERS = [v3(-400, -183, -200), v3(400, -183, -200), v3(400, -183, -600), v3(-400, -183, -600)];

@component
export class ProbeScenario extends Scenario {
  async run(): Promise<void> {
    const s = new Session(seeded(1), { waterY: -183, snap: CORNERS });
    for (const c of CORNERS) {
      const d = v3(c.x, c.y, c.z);
      const len = Math.hypot(d.x, d.y, d.z);
      s.update(1 / 30, v3(0, 0, 0), v3(d.x / len, d.y / len, d.z / len));
      s.pinch();
    }
    expect(s.view().words?.title).toBe("Pool outlined: 8 × 4 m");
    expect(s.view().pool?.cells.length).toBe(128);
    s.update(1 / 30, v3(0, 0, 0), facing(0, -20));
    print("[Probe] Core runs in the Lens: " + s.view().words?.title);
  }
}
