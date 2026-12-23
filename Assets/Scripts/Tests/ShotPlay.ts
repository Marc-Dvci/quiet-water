// Capture: play. Not a test.

import { Scenario } from "Leaf.lspkg/Scenarios/scenario/Scenario";
import { shot } from "./Shots";

@component
export class ShotPlay extends Scenario {
  async run(): Promise<void> {
    await shot("play");
  }
}
