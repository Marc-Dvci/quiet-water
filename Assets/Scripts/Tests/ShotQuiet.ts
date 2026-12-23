// Capture: quiet. Not a test.

import { Scenario } from "Leaf.lspkg/Scenarios/scenario/Scenario";
import { shot } from "./Shots";

@component
export class ShotQuiet extends Scenario {
  async run(): Promise<void> {
    await shot("quiet");
  }
}
