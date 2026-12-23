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
    const mine = (groups.length > 1 && this.cameraX() > 500 ? groups[1] : groups[0]).trim();
    const ids = mine === "all" ? known : mine.split(",").map((s) => s.trim());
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
      await sleep(400);
    }
    print("[Runner] DONE " + passed + " of " + ids.length);
    if (ids.every((id) => id.startsWith("shot-"))) {
      // Captures: hide LEAF's own result line so the picture shows only the Lens.
      await sleep(300);
      this.hideLeafText();
    }
  }

  private hideLeafText(): void {
    const visit = (o: SceneObject): void => {
      const t = o.getComponent("Component.Text") as Text;
      if (t && /PASSED|FAILED|\[\s*\d+\.\d+s\]/.test(t.text)) o.enabled = false;
      for (let i = 0; i < o.getChildrenCount(); i++) visit(o.getChild(i));
    };
    for (let i = 0; i < global.scene.getRootObjectsCount(); i++) visit(global.scene.getRootObject(i));
  }

  private cameraX(): number {
    for (let i = 0; i < global.scene.getRootObjectsCount(); i++) {
      const object = global.scene.getRootObject(i);
      if (object.getComponent("Component.Camera")) return object.getTransform().getWorldPosition().x;
    }
    return 0;
  }
}
