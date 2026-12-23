// Capture: summary. Not a test.

import { Scenario } from "Leaf.lspkg/Scenarios/scenario/Scenario";
import { shot } from "./Shots";

@component
export class ShotSummary extends Scenario {
  async run(): Promise<void> {
    await shot("summary");
  }
}
