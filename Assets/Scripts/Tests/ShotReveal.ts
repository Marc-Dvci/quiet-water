// Capture: reveal. Not a test.

import { Scenario } from "Leaf.lspkg/Scenarios/scenario/Scenario";
import { shot } from "./Shots";

@component
export class ShotReveal extends Scenario {
  async run(): Promise<void> {
    await shot("reveal");
  }
}
