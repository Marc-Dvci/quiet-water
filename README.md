# Quiet Water

[![Tests](https://github.com/Marc-Dvci/quiet-water/actions/workflows/tests.yml/badge.svg)](https://github.com/Marc-Dvci/quiet-water/actions/workflows/tests.yml)
[![Lens Studio](https://img.shields.io/badge/Lens%20Studio-5.25-555)](#run-it)
[![License: MIT](https://img.shields.io/badge/license-MIT-555)](LICENSE)

<p align="center"><img src="docs/hero.jpg" width="820" alt="Two views in the Lens Studio preview of SPECS. On the left, a swimmer in trouble: upright in the water, face tipped back, both arms out at the surface. On the right, a watch: thin amber lines lie on the water the watcher has not looked at."></p>

**Quiet Water is a Lens for SPECS for anyone watching a pool: it marks the water you haven't looked at for ten seconds, and lets you practise spotting a swimmer in trouble.**

I planned it with the Devpost `plan-lens` skill and built it with Snap's CLAD agents through the Lens Studio MCP, for Learn AR with SPECS, Round 3.

| | |
|---|---|
| Runs in | Lens Studio 5.25 preview, SPECS, Interactive Preview in the Sunlit Outdoor scene |
| Built with | CLAD, Lens Studio MCP, LEAF, Spectacles Interaction Kit, UI Kit, TypeScript |
| Planning document | [`devpost/design-brief.md`](devpost/design-brief.md) |
| Checked by | One scenario in the preview for each of the brief's seven done criteria, and 61 tests of the logic (99 % of its lines) |

[See it work](#see-it-work) · [Why glasses](#why-it-belongs-on-glasses) · [The idea](#the-idea) · [How it works](#how-it-works) · [Evidence](#evidence) · [Run it](#run-it)

## See it work

Everything below is recorded in the Lens Studio preview.

<p>
  <img src="docs/gif/outline.gif" width="270" alt="The watcher faces a corner of the pool and pinches. A pin stands there, and a white line follows the edge to the next corner.">
  <img src="docs/gif/quiet.gif" width="270" alt="A swimmer in a green cap is upright in the water, head back and arms out at the surface, while the others play. A pinch puts a ring round them and they are helped to the edge.">
  <img src="docs/gif/replay.gif" width="270" alt="A white line on the water shows where the watcher's head was pointing. The Lens says how long they were watching the splashing.">
</p>
<p>
  <img src="docs/gif/marks.gif" width="270" alt="Thin amber lines spread over water the watcher has not faced, and an arrow points to it.">
  <img src="docs/gif/clear.gif" width="270" alt="The watcher turns to the marked water and the lines disappear where they look.">
  <img src="docs/gif/summary.gif" width="270" alt="At the end of the watch the Lens gives its length and the longest any water went unseen, with a map of the gaps on the water.">
</p>

1. **Outline your pool.** Face each corner and pinch. The Lens gives its size and offers practice or a watch.
2. **Practise.** Four swimmers play and splash. Between 8 and 16 seconds in, the one furthest from where you are looking goes quiet: upright, head back, arms pressing down, no splash and no sound. Pinch them. Pinch someone who is only playing and the Lens says so, and the round goes on.
3. **See where you were looking.** The swimmer is helped to the edge. The path your head took is then drawn on the water, from the moment they went quiet, with one sentence about it, such as "For 8.4 s of it you were watching the splashing."
4. **Learn the signs.** After the first round: "Drowning is quiet. Upright, head back, mouth at the water. They can't wave or call out." Three rounds, then your three times side by side.
5. **Keep watch.** Water you haven't faced for ten seconds gets thin amber lines, and the edge beside it lights up. When that water is out of view, a small arrow points to it. Look at it and the lines go.
6. **Hand over.** Every fifteen minutes the Lens asks you to hand over to the next watcher.
7. **End the watch.** You see how long it lasted, the longest any water went unseen and where, and a map of those gaps on the water.

## Why it belongs on glasses

Watching a pool is a job for the eyes, from the first minute to the last. A phone takes them off the water every time you check it. Glasses know which way you are facing, and can put the reminder on the exact piece of water you have missed.

## The idea

A drowning person usually cannot shout or wave. They stay upright, arms pressing down on the water, and struggle at the surface for 20 to 60 seconds before going under ([Vittone, describing Pia's instinctive drowning response](https://dan.org/alert-diver/article/what-drowning-really-looks-like/)). Yet in a [2016 Safe Kids Worldwide survey](https://www.safekids.org/sites/default/files/water_safety_study_2016.pdf) of 1,003 parents in the United States, 48 % thought they would hear their child splashing, crying or screaming. So the practice teaches what to look for.

Looking everywhere is hard too, even for professionals. Lifeguards are taught to scan their whole zone every ten seconds. In a [2025 eye-tracking study](https://doi.org/10.5964/ejop.15577), 25 lifeguards were asked to do that, and only three looked at every part of their zone in each of the three ten-second windows the authors checked. So the watch keeps track of the water for you, and shows you the part you have left alone.

The hand-over comes from Safe Kids Worldwide too, which recommends one "Water Watcher" at a time, taking turns in periods "such as 15 minutes".

## How it works

![The Lens passes where your head points to the watch logic, which keeps the last time you faced every half metre of water, and draws what comes back](docs/how-it-works.png)

The Lens decides nothing by itself. Every frame, [`QuietWaterLens.ts`](Assets/Scripts/Lens/QuietWaterLens.ts) passes the head's position and direction and the time to `Session.update`, and draws the view that comes back. The session is plain TypeScript with no Lens Studio code in it, so the same files run in the Lens and in the tests.

| Core file | What it decides |
|---|---|
| [`Pool.ts`](Assets/Scripts/Core/Pool.ts) | The outline from four corners, in any order, and its cells of about 50 cm |
| [`Coverage.ts`](Assets/Scripts/Core/Coverage.ts) | The last time you faced each cell, which water to mark, which edge to light and where the arrow points |
| [`Swimmers.ts`](Assets/Scripts/Core/Swimmers.ts), [`Drill.ts`](Assets/Scripts/Core/Drill.ts) | How the practice swimmers play, who goes quiet and when, and where you were looking meanwhile |
| [`Watch.ts`](Assets/Scripts/Core/Watch.ts) | The hand-over every fifteen minutes and the summary at the end |
| [`Words.ts`](Assets/Scripts/Core/Words.ts) | Every sentence on screen |

**Where you look.** Lenses read the direction of the head, so a cone of 12 degrees round it stands for what the eyes take in. Water the head whips past, faster than 120 degrees a second, doesn't count as seen.

**Marks you can see through.** Each marked cell gets three thin lines, faint at ten seconds and full strength at twenty. Together they cover less than a tenth of the water, so a swimmer under them stays visible. A scenario measures it.

**Words on a display that adds light.** White text disappears over bright water, so every sentence stands above the paving on the far side of the pool.

**The pool.** On the glasses, the corners are found where your head's direction meets the ground. In the preview, the scene object `StandInPool` puts an 8 by 4 metre pool on the plaza.

## Evidence

| What the brief asks for | Scenario in the preview |
|---|---|
| Facing each corner and pinching outlines the pool, gives its size and offers three buttons | [`OutlineScenario.ts`](Assets/Scripts/Tests/OutlineScenario.ts) |
| One swimmer goes quiet between 8 and 16 s in, furthest from where you face, upright and still, while the others splash | [`QuietScenario.ts`](Assets/Scripts/Tests/QuietScenario.ts) |
| A pinch on the quiet swimmer gives the time and helps them; a pinch on one at play says "Playing" | [`PinchScenario.ts`](Assets/Scripts/Tests/PinchScenario.ts) |
| After 20 s unfound, the swimmer is ringed, pointed to when out of view, and helped to the edge | [`RevealScenario.ts`](Assets/Scripts/Tests/RevealScenario.ts) |
| Each round ends with your head's path on the water and one sentence about it; the last with your three times | [`ReplayScenario.ts`](Assets/Scripts/Tests/ReplayScenario.ts) |
| Water unseen for 10 s is marked, its edge lit, an arrow points to it out of view, and facing it clears it | [`WatchScenario.ts`](Assets/Scripts/Tests/WatchScenario.ts) |
| The end of the watch gives its length, the longest gap and where, and the map | [`SummaryScenario.ts`](Assets/Scripts/Tests/SummaryScenario.ts) |

The scenarios drive the Lens as a watcher would, turning the head, pinching swimmers and pressing the buttons, and check what is drawn. The logic has its own 61 tests, which run on every push:

```
cd tools
npm ci
npm test
```

## Run it

1. Open `QuietWater.esproj` in Lens Studio 5.25.
2. In the Preview panel choose SPECS, Interactive, Sunlit Outdoor. The pool is two metres in front of you.
3. Hold the right button to look around. Put a corner of the pool in the middle of the view and click, four times. Then choose "Practise spotting" or "Start watch". In practice, click the swimmer who needs help.
4. To watch a scenario play, set `run` on the scene object `ScenarioRunner` to its name, for example `6-watch-marks`, or to `all`, and refresh the preview.

## Layout

```
devpost/                 the approved design brief
Assets/Scripts/Core/     pool, watch and practice, plain TypeScript
Assets/Scripts/Lens/     what the wearer sees and pinches
Assets/Scripts/Tests/    scenarios that play the Lens in the preview
tools/                   tests of the logic
```

[MIT licence](LICENSE)
