import { scenariosIndex } from "Leaf.lspkg/Scenarios/decorator/ScenarioIndexDecorator";
import { ScenarioMetadata } from "Leaf.lspkg/Scenarios/scenario/ScenarioMetadata";
import { ProbeScenario } from "./ProbeScenario";
import { OutlineScenario } from "./OutlineScenario";
import { QuietScenario } from "./QuietScenario";
import { PinchScenario } from "./PinchScenario";
import { RevealScenario } from "./RevealScenario";
import { ReplayScenario } from "./ReplayScenario";
import { WatchScenario } from "./WatchScenario";
import { SummaryScenario } from "./SummaryScenario";
import { ShotSetup } from "./ShotSetup";
import { ShotMenu } from "./ShotMenu";
import { ShotPlay } from "./ShotPlay";
import { ShotQuiet } from "./ShotQuiet";
import { ShotFound } from "./ShotFound";
import { ShotReveal } from "./ShotReveal";
import { ShotReplay } from "./ShotReplay";
import { ShotResults } from "./ShotResults";
import { ShotWatch } from "./ShotWatch";
import { ShotSummary } from "./ShotSummary";

@component
export class LeafIndex extends BaseScriptComponent {
  @scenariosIndex
  static scenariosIndex: ScenarioMetadata[] = [
    { id: "0-probe", typename: ProbeScenario.getTypeName() },
    { id: "1-outline", typename: OutlineScenario.getTypeName() },
    { id: "2-goes-quiet", typename: QuietScenario.getTypeName() },
    { id: "3-pinch", typename: PinchScenario.getTypeName() },
    { id: "4-reveal", typename: RevealScenario.getTypeName() },
    { id: "5-replay", typename: ReplayScenario.getTypeName() },
    { id: "6-watch-marks", typename: WatchScenario.getTypeName() },
    { id: "7-summary", typename: SummaryScenario.getTypeName() },
    { id: "shot-setup", typename: ShotSetup.getTypeName() },
    { id: "shot-menu", typename: ShotMenu.getTypeName() },
    { id: "shot-play", typename: ShotPlay.getTypeName() },
    { id: "shot-quiet", typename: ShotQuiet.getTypeName() },
    { id: "shot-found", typename: ShotFound.getTypeName() },
    { id: "shot-reveal", typename: ShotReveal.getTypeName() },
    { id: "shot-replay", typename: ShotReplay.getTypeName() },
    { id: "shot-results", typename: ShotResults.getTypeName() },
    { id: "shot-watch", typename: ShotWatch.getTypeName() },
    { id: "shot-summary", typename: ShotSummary.getTypeName() },
  ];
}
