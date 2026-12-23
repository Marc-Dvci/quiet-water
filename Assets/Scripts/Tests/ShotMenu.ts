// Capture: menu. Not a test.

import { Scenario } from "Leaf.lspkg/Scenarios/scenario/Scenario";
import { shot } from "./Shots";

@component
export class ShotMenu extends Scenario {
  async run(): Promise<void> {
    await shot("menu");
  }
}
