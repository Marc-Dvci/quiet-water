// Runs LEAF scenarios when the preview starts and prints one line per result. Leave the list empty to run nothing.
// Two groups split by "|" can run at the same time in two previews: the second one belongs to the preview whose
// camera stands beyond x = 500 (the scenarios bring their own head pose, so the camera's place does not matter).

import { DefaultScenarioManager } from "Leaf.lspkg/Scenarios/scenario/manager/DefaultLeafScenarioManager";
import { sleep } from "Leaf.lspkg/Utils/common/Utils";

@component
export class ScenarioRunner extends BaseScriptComponent {
  @input
  @hint("Scenario ids separated by commas, or 'all'. A second group after | runs in the second preview.")
  run: string = "";

  onAwake(): void {
    if (this.run.trim() === "") return;
    this.createEvent("OnStartEvent").bind(() => {
      this.runAll().catch((e) => print("[Runner] stopped: " + e));
    });
  }

  private async runAll(): Promise<void> {
    await sleep(1500);
    const manager = DefaultScenarioManager.getInstance();
    const known = manager.listScenarioIds();
    const groups = this.run.split("|");
    const mine = (groups.length > 1 && this.cameraAt().x > 500 ? groups[1] : groups[0]).trim();
    const ids = mine === "all" ? known : mine.split(",").map((s) => s.trim());
    const captures = ids.every((id) => id.startsWith("shot-"));
    if (captures) this.keepLeafTextOff();
    let passed = 0;
    for (const id of ids) {
      const t0 = getTime();
      const took = () => " (" + (getTime() - t0).toFixed(1) + " s)";
      try {
        await manager.startScenario(id);
        passed++;
        print("[Runner] PASS " + id + took());
      } catch (e) {
        print("[Runner] FAIL " + id + took() + ": " + e);
      }
      if (captures) await this.taken();
      else await sleep(400);
    }
    print("[Runner] DONE " + passed + " of " + ids.length);
  }

  /** Waits until the capture script has put the preview camera at the pose, taken the picture and lifted it away. */
  private async taken(): Promise<void> {
    for (const lifted of [false, true]) for (let k = 0; k < 150 && this.cameraAt().y > 5000 !== lifted; k++) await sleep(100);
  }

  /** Captures show only the Lens: LEAF's own status line is drawn by a camera of its own, kept off from the first line. */
  private keepLeafTextOff(): void {
    this.createEvent("LateUpdateEvent").bind(() => {
      for (let i = 0; i < global.scene.getRootObjectsCount(); i++) {
        const o = global.scene.getRootObject(i);
        if (o.name !== "LeafDebugUICamera") continue;
        const c = o.getComponent("Component.Camera") as Camera;
        if (c && c.enabled) c.enabled = false;
      }
    });
  }

  private cameraAt(): vec3 {
    for (let i = 0; i < global.scene.getRootObjectsCount(); i++) {
      const object = global.scene.getRootObject(i);
      if (object.name !== "LeafDebugUICamera" && object.getComponent("Component.Camera")) return object.getTransform().getWorldPosition();
    }
    return vec3.zero();
  }
}
