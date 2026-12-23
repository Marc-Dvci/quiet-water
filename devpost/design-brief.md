---
status: approved
---

# Design brief: Quiet Water

## The one spatial moment
Someone is watching swimmers from the side of a pool. Water they haven't faced for 10 seconds gets a soft mark, and the edge beside it lights up, so their eyes come back to it. Before the swim they practise: four swimmers play in their own pool, one goes quiet the way drowning really looks, and afterwards they see where they were looking while it happened: "For 5.1 s of it you were watching the splashing."

## Why it belongs on glasses
- Uses: shares your view, draws in the world, leaves your body free.
- Why it's better than the phone or laptop version: the whole job is where your eyes are. Only glasses know which water you have faced, and they can put the mark on the water itself while your eyes stay on the pool. Looking at a phone is exactly what draws the watcher's eyes away.

## Product or overlay
- Type: overlay for the watch (it responds to where the wearer looks over a real pool); product for the practice (the swimmers are the experience).
- What the real version would sense: the four corners of the pool, found where the head's ray meets the ground (World Query), and where the head points. Lenses get no eye position, so the Lens measures where the wearer is facing, with a cone of 12 degrees round it for the eyes' own movement. It never recognises people.
- Stand-in for the preview: the preview has no pool, so the Lens draws one on the plaza of the "Sunlit Outdoor" scene, at real size: 8 x 4 m, corners at (-400, -183, -200), (400, -183, -200), (400, -183, -600) and (-400, -183, -600), water 10 cm below the paving (y = -173). The watcher stands where the preview camera starts, (0, 0, 0), 2 m back from the near side. In the preview, four swimmers at play also stand in for real swimmers during a watch. Pinched corners snap to the stand-in's corners within 60 cm.

## Where things live
- Where the user is looking during the main task: over the water, from the near side to the far side and end to end.
- Stand-in pool: on the plaza in front of the watcher, as above, with a coping of light stone 30 cm wide round it and a ladder at the far right corner.
- Reticle (setup only): a ring 30 cm across on the ground where the head points. Corner pins: small upright markers 30 cm tall at each corner pinched; a line joins them.
- Swimmers: in the water, life size. Head and shoulders above the surface, the rest under it, tinted by the water.
- Marks on unwatched water: on the water surface, over the cells the Lens reports, never a solid fill: the water must stay visible through them.
- Edge light: on the coping beside a marked patch, the stretch the Lens reports.
- Arrow: one small arrow at the edge of the view, pointing toward marked water or a swimmer to find (default).
- Words: on the thing they are about, facing the eye and wholly inside the view: setup words beside the reticle; menu and summary words above the middle of the pool; a "Playing" note above the swimmer pinched; replay words beside the spot where the swimmer went quiet. One title, one line of detail, one small hint at most.
- Buttons: a short column at arm's reach, 50 cm ahead, 25 cm to the right and 35 cm below eye level (default), clear of the line of sight to the water.

## Hands and input
- Outline: face a corner and pinch, four times. In the preview, look with the mouse and click.
- Spot the swimmer in trouble: pinch on that swimmer (far-field pinch on a swimmer target). In the preview, click on them.
- Go on after a replay or a lesson: a pinch anywhere.
- Buttons (UI Kit): "Practise spotting", "Start watch", "Outline again", "Practise again", "End watch". Only the ones the Lens returns are shown.
- Targets are big and highlight when aimed at. Swimmer targets are larger than the swimmer (default: 70 cm wide).
- Voice: none.

## When things show
- Setup: reticle, pins, line and words until the fourth corner, then the pool's size and three buttons.
- Practice: swimmers play from the start; the round's words for 4 s. Between 8 and 16 s in, the swimmer furthest from where the wearer is facing goes quiet: upright, head low and tilted back, arms pressing down at the sides, no headway, no splash, no sound. The others keep moving and splashing, with splash sounds where they are.
- Found: a ring round the swimmer, "Found after 6.4 s", and the swimmer is helped to the edge, where they hold on. Every swimmer in trouble is helped to the edge.
- Not found in 20 s: a ring round them, "Here", the arrow if they are out of view; then they are helped to the edge.
- Replay: the trail of where the head pointed on the water, from the moment the swimmer went quiet, and the spot where it started, until the next pinch. After round 1, "Drowning is quiet". After round 3, the three times and two buttons.
- Watch: "On watch" for 6 s, then nothing at all until some water goes 10 s unseen. Marks start faint and reach full strength at 20 s; facing the water clears them. The arrow shows only for marked water out of view that has waited 12 s. Every 15 minutes, "Hand over to the next watcher" for 12 s.
- End of watch: how long it lasted and the longest any water went unseen, and where, with the map of each cell's longest gap on the water.
- If something needs attention out of view: the small arrow (default).

## Done criteria
Each one can be checked in Lens Studio's preview.
1. Facing each corner of the pool and pinching outlines it; after the fourth the Lens says "Pool outlined: 8 × 4 m" and shows three buttons.
2. In practice, one swimmer goes quiet between 8 and 16 s in, at the place furthest from where the wearer faces: upright, no headway, no splash. The others keep splashing.
3. A pinch on the quiet swimmer says how long it took and helps them to the edge; a pinch on a swimmer at play says "Playing" and the round goes on.
4. Unfound for 20 s, the swimmer is ringed, an arrow points to them when out of view, and they are helped to the edge.
5. After each round the trail of where the wearer faced is drawn on the water with one sentence about where they were looking; "Drowning is quiet" follows round 1; the three times follow round 3.
6. On watch, water not faced for 10 s gets marked, the edge beside it lights up, and an arrow points to marked water out of view. Facing it clears the mark.
7. Ending the watch shows how long it lasted, the longest any water went unseen and where, and the map of gaps.

## Out of scope
- Recognising swimmers, counting heads or detecting drowning. The Lens only knows where the watcher has looked.
- Ever saying the water is safe or clear.
- Rescue and CPR teaching, alarms to other people, records kept across sessions.

## Risks and open questions
- Head direction stands in for the eyes. People also move their eyes without moving their head, so the cone is generous (12 degrees), and a head turning faster than 120 degrees a second counts as not looking.
- Feel unproven: wearing the display for a long watch in sunlight, how the marks read over real water with reflections, whether marks distract more than they help.
- The practice swimmers are stylised figures, never children by name or look, and every one in trouble is helped to the edge.
- Real pools: corners found by the ground's height; a pool with curves is outlined by its four extreme points.

## Build notes for CLAD
- Build for SPECS so it runs and can be demonstrated in Lens Studio's preview. No SPECS device is available.
- Use Spectacles Interaction Kit (SIK) and UI Kit for all interactions, so they work with the mouse in Interactive Preview and with LEAF.
- Build any stand-in exactly as described above, and keep it obvious in the scene.
- The logic already exists as plain TypeScript in `Assets/Scripts/Core/` (Session, Setup, Pool, Gaze, Coverage, Places, Swimmers, Drill, Watch, Words, Vec3, Random), with tests in `tools/`. Do not reimplement it. One main component passes the frame time, the head position and direction to `Session.update` every frame, calls `pinch()`, `pick(id)` and `press(id)`, and draws the returned view. Every sentence on screen comes from that view.
- LEAF cannot move the preview camera, so give the main component a head-pose override for the scenarios, and a fixed random seed.
- Look: a backyard pool on a summer afternoon. Pale aqua water with slow moving light lines, light stone coping, a steel ladder. Swimmers are simple figures with bright swim caps. Marks on unwatched water are a light amber hatch, never a solid fill, so they never rely on colour alone and never hide the water. The trail is a thin white line.
- Use real-world scale in centimeters. Keep content inside the user's view during the main task.
- The display is additive: black renders as transparent. Don't rely on black or very dark content to be seen; keep text light and readable from where the user stands.
- Get the basic flow working first, then add detail.
- Write LEAF scenarios for each done criterion, run them in preview, and report which pass. Say which criteria have no test.
- Don't record, identify, or follow people.

## After the build: judge it
This part is for you, after CLAD finishes.

1. **Does it work?** Ask your agent which LEAF tests passed and which done criteria have no test.
2. **Walk around it.** Open the preview in Interactive Preview. Use WASD to move, Q and E to go down and up, and right-drag (or hold Shift) to look around. Clicking acts as a pinch. Stand where a user would and look at the task.
3. **Ask the three questions.**
   - Does it use what I'm looking at?
   - Does it put something in my space, where it belongs?
   - Does it free my hands or let me keep my eyes up?
   - Would it be just as good on a phone? If so, what would make it need the glasses?
4. **Check comfort.**
   - Everything I need is in view while I do the task. Nothing sits at the edges, behind me, or stuck to my face.
   - Every control is within reach of someone standing there.
   - Text reads easily from where I stand. No dark UI disappearing.
   - Things show when needed and get out of the way.
5. **Label what you know.** Write "logic proven" next to anything the tests and preview show working, and "feel unproven" next to anything only real glasses could tell you (comfort over time, real hand tracking, real recognition).
6. **Fix with design notes, not code.** Tell your agent what to change in design terms, for example: "Move the step card 15 cm lower and next to the pan. Make the Next button twice as big. Re-run the tests." If a fix takes under a minute, like nudging a panel, do it yourself in the scene.
7. **Submit.** Record a video under 2 minutes of your Lens in the preview, public on YouTube. Make your repo public with your Lens Studio project and this `devpost/` folder. Details are on the hackathon site: https://learn-specs.devpost.com/resources
