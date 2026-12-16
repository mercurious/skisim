# A ski simulator that feels like skiing

Build me a freeride ski simulator that runs in the browser on WebGPU. It's a from-scratch build in the empty repository you're in. I'll be away for all of it, so this brief has to stand in for me: what I want, how it should move, what you have to work with, and how you can tell whether you've got there. When you finish, I should be able to run `npm run play` and ski, and find in `evidence/` the proof that it does what's asked here.

The brief is also on disk as `PROMPT.md`. Re-read it whenever you've lost the thread.

## What I'm after

What I'm after is a feeling, and everything else in this brief serves it.

I want to drop into a mountain and ski it the way Candide Thovex does: flowing down any terrain at all, carving, slashing, buttering, floating off every lip and roller, flipping and spinning because the terrain invited it, landing and already looking at the next thing. He is the reference for how it should move, in the "One of Those Days" films above all, and not a character to put in the game. Skiing at that level is closer to playing an instrument than to driving a vehicle. The mountain is the score, the body is the instrument, and virtuosity is timing: when you load the ski, when you release it, when you leave the ground. It is a human body in conversation with gravity, frozen water, air and earth, and what makes it beautiful is what it does to the inner ear: the compression at the bottom of a turn, the float over a roll, the long weightless quiet of a big air, the weight coming back on the landing. I want to feel that sitting at a screen, and I want anyone who can't get to it on snow to be able to feel it too.

That sets the design problem. At a screen the inner ear feels nothing, so the eyes, ears and hands have to carry the whole signal. Two things therefore matter more than everything else combined: the physics has to produce the right accelerations, and the camera, sound and controller have to transmit them. One slope that feels like skiing is worth more than a whole mountain that feels like steering a sled. Whenever content or polish competes with feel, feel wins.

## What realistic means here

Realistic means the motion comes from forces: SI units, real gravity, real scale, real speeds. It doesn't mean punishing. The skier is one of the best in the world, and his body already knows how to balance, absorb, stay centered and spot a landing. So the player doesn't operate joints. The player supplies intent and timing (where to go, how hard to edge, when to load and release, when to pop, how to set a rotation), and a reflex layer underneath turns that into what an expert body would do, within what the physics allows. Someone new should link turns and catch air in the first minute, and the ceiling should be years away. Make the strength of those reflexes a setting, from raw to generous, with a default that lets me ski like him.

Nothing is a canned animation and no button performs a trick. Every trick is the consequence of how the player left the ground, and every pose is derived from the physical state.

## How it should move

These are the behaviors I expect to see and feel. How you model them is yours to decide, and to change if a first approach doesn't produce them. The numbers are calibration targets from real skiing. Check them against what you know and against the literature: Howe's *Skiing Mechanics*, Lind and Sanders' *The Physics of Skiing*, and Hubbard and McNeil's work on jump landings.

**The skier and the ski.** About 75 kg plus 15 kg of gear, on twin-tip freeride skis roughly 1.85 m long, 110 mm underfoot, with a sidecut radius near 20 m. Cruising is 12–20 m/s and fast freeriding is 20–30. Straight down a sustained 30° pitch he tops out at about 35–40 m/s standing and about 60 in a tuck, because air is one of the forces.

**Carving.** A ski is an edged, flexible plank with sidecut. Tipped on edge and loaded, it bends into an arc and runs along it, so the turn tightens as the edge angle rises: on firm snow the radius approaches sidecut radius × cos(edge angle). The player never commands a turn rate. They tip and load the ski, and the ski's shape and the snow decide the arc. A clean carve leaves two pencil lines and almost no spray.

**Grip and its limit.** The edge holds until the snow gives. When a turn demands more sideways force than this snow, at this edge angle and load, can hold, the ski lets go progressively, with chatter as the warning, into a skid that scrubs speed and throws snow. The player can also pivot the skis across their direction of travel on purpose, to smear, slash, drift or stop. Along its length a ski glides with friction of a few hundredths; across its length it resists hard. That carving geometry has a ceiling: on it, a 20 m ski can rail its own arc only up to about 14 m/s, because beyond that the lean the arc needs is more than the edge angle that makes it. Faster than that, long turns are stable drifts, with the ski a few degrees across its path and the snow yielding under it, and they have to feel as controlled as a carve.

**Balance.** In a turn the body inclines until gravity plus the turn's load passes through the feet, and angulates at hip and knee to add edge. The outside leg is long and carries most of the load; the inside leg is short. The legs work while the upper body stays quiet and faces down the hill. Expert carving runs 1.5–2.5 g at the apex.

**Pressure.** This is the rhythm section. Extending the legs loads the skis, which means more grip, rebound, pumping and pop. Flexing unloads them, which absorbs bumps and landings and lets the skis pass under the body at the edge change. A loaded ski stores energy in its bend and returns it on release, throwing the skier across the hill into the next turn. Linked turns therefore have a pulse (load, release, float, load), and a skier who pumps the back of each roller leaves a roller line faster than one who rides it passively.

**Fore and aft.** Pressure toward the tips bites and tightens the start of a turn. Too far back and the tails wash out or he wheelies. Hard forward pressure on a flat ski lifts the tails so he can spin on the shovels, which is a nose butter, and the tails give the mirror of it. He rides and lands switch (backwards) as easily as forwards.

**Snow.** The surface changes all of the above, and surfaces should feel as different as they do in life:

- Groomed corduroy grips, carves cleanly and hisses.
- Ice and wind-scoured hardpack give little grip, chatter, are loud, and are unforgiving to land on.
- In powder the skis sink at low speed and plane up as speed builds. There is no hard edge to stand on, so turns are banked and bouncy with a slower start, snow comes over the head, and landings forgive a great deal.
- Crust and chop are grabby and irregular.
- Spring corn and slush are slow and heavy, with wet spray.
- Off the snow: grass is slow and grabby, dirt and scree are slower and rough, rock kills speed and throws sparks, wood and metal (roofs, rails) are very slippery with no edge to set, and there is lake ice.

**Leaving the ground.** The takeoff decides the trick. In flight the body's angular momentum is whatever the snow gave it in the last instant of contact. Flip comes from the curve of the transition and from where the center of mass sat over the feet when the legs pushed: late and behind sets a backflip, over the tips sets a front flip. Spin comes from the carve up the lip and from the shoulders winding up and then unwinding against edges that still grip. Off-axis rotations (corks, mistys, rodeos, flat spins) are combinations of these.

**In the air.** Flight is ballistic and angular momentum is conserved. The player controls shape, not rotation: tucking about doubles the flip rate, opening slows it, and pulling the arms and skis in or out does the same for spin (the skis are a large share of the spin inertia). Small counter-movements of hips and arms allow small corrections. A grab is a hand reaching a ski and holding it, which changes the body's shape and therefore its rotation. With real gravity a big park jump (about a 20 m table, leaving at around 16 m/s) gives about two seconds of air, and it should feel long.

**Spotting.** The reflex layer helps here the way an expert's eyes do. As the ground comes up and the player opens out, the body tries to bring the skis around to match the slope and the direction of travel. It does this by moving the body, never by adding rotation that the takeoff didn't supply. It can save a rotation that is 20–30° out. It can't save 90°.

**Coming down.** What matters is the velocity into the slope, not the height fallen. A steep landing that matches the trajectory takes almost nothing, and a flat one takes everything. A useful scale is equivalent fall height, v⊥²/2g: around a meter is a clean stomp, two to three is heavy and needs the legs timed right, and much beyond that onto hardpack is a crash, while deep powder tolerates two or three times as much. The legs absorb over a few tenths of a second, the skis bend, the snow compresses. Past the limit there is a sequence: back seat, hand down, skis released, tumble.

**Crashing.** Crashes are physical, brief, and never the end of anything. He is up within a couple of seconds, and the player can hold a button to rewind time and take the phrase again, the way a musician repeats a bar.

## The instrument

The gamepad is the instrument: analog on every axis, read every physics step, with as little latency as the browser allows. This is a starting layout, and you should change it if testing shows a better one:

- **Left stick** is the hips over the feet. Side to side is inclination and edge; forward and back is fore-aft pressure.
- **Right stick** is the shoulders over the hips. Side to side winds the torso against the skis (pivoting and smearing on snow, setting spin at takeoff, shifties in the air). Forward and back throws the shoulders (setting flips, small corrections in the air).
- **Right trigger** is the legs. Squeeze to flex, release to extend, and the speed of the release is the force of the push. One control therefore absorbs a bump, pumps a roller, pops off a lip, tucks in the air and soaks up a landing.
- **Bumpers** are the left and right hands. Held in the air, a hand reaches for a ski, and the right stick chooses where.
- One button held rewinds, one changes camera, one drops in again.

Whatever the final layout, hold to these: every axis is continuous; an input means the same physical thing on snow and in the air (legs are legs, shoulders are shoulders); rate and timing matter as well as position; nothing triggers a trick.

Keyboard and trackpad have to be a real way to play, because a laptop is often what I'll have in front of me. Keys are on or off, so shape them: feed the same axes through attack and release envelopes so that taps, holds and rolls give graded input, and consider pointer-locked mouse movement as an analog axis. Say in the README what is lost compared with the gamepad.

## What the player sees, hears and feels

**Camera.** Two cameras, both first-class: a point-of-view camera with ski tips, hands and poles in frame, and a close follow camera. Treat the camera as the player's inner ear. Under load it sinks and firms up. When the skier goes light it floats. It banks part of the way into a turn. Speed opens the field of view a little and pulls detail streaming through the periphery. In the air the ground falls away and the picture goes calm, steady enough to read the rotation and spot the landing: the follow camera keeps its horizon through flips, and the POV camera rotates with the head, with an option to steady it. The camera never clips through terrain, never snaps, never loses the skier, and never uses shake as a substitute for motion. Expose its behaviors (field of view, bank, sink, blur) as settings, since tolerance for this varies and I'll want to tune it.

The sense of speed comes from the near field: snow texture, wind ridges, old tracks, trees passing close, crystals in the air. If a true 25 m/s feels slow, fix the camera and the near field. Don't touch gravity, scale or speed.

**Sound.** All of it is synthesized and driven by the physics, per ski and positioned in space. Skis on snow: a hiss that rises with load on groomed snow, scrape and chatter on ice, a soft rush in powder, the slap of a ski landing flat. Wind that climbs steeply with airspeed. The whoosh of trees, rocks and towers passing close. At takeoff the ski sound stops dead and leaves wind and cloth, and the landing brings it back with a low thump scaled to the impact. A run should be readable with eyes closed: load, release, silence, impact. There is no music.

**Hands.** Use controller vibration as a third channel: low frequency for compression and impact, high frequency for snow texture and for an edge starting to let go, so the hands learn that grip is running out before the eyes see it.

Keep the screen clean. There is no score and no meter outside the debug overlay. If the game names a trick, it works the name out afterwards from what physically happened.

## The mountain

One continuous mountain, generated from a seed (a new seed is a new mountain), at real scale: about 2,000 m of vertical, four to eight minutes from top to bottom. No loading, no gates, no menus in the way. The page opens at the top of a line and one input drops in, and after that the player can drop in anywhere by picking a point on a map.

From the top down: a summit ridge with cornices and scoured ice; steep faces (40–50°) with spines, couloirs and cliff bands of 5–20 m; open powder bowls; wind lips, natural quarter-pipes and gullies that ride like half-pipes; a pillow field; glades of snow-loaded conifers; groomed pistes (10–30°) with rollers, and cat tracks cutting across them to gap; a terrain park with a line of three properly built jumps, a quarter-pipe and a few rails and boxes; then the snow line, where spring snow gives way to grass, dirt and scree, a frozen lake, and a village whose snow-loaded roofs, stairs, road and underpass are all there to be ridden. If a surface exists he can ski it, and friction and hardness decide what happens.

Snow cover follows altitude, aspect, steepness, wind and trees: powder in lee bowls and glades, ice on ridges, corduroy on pistes, slush low down.

Three rules for generating it:

- What throws the skier into the air has to give him somewhere to come down. Real terrain flows because lips, cliffs and rollers sit above slopes that match the trajectory, and plain noise produces jumps to flat. Shape features along the fall line and check each one ballistically.
- The ground is smooth at the scale of a ski, with continuous slope and no facets to feel, and it carries real texture on top: rollers, compressions, wind lips, moguls.
- The simulation and the picture share one source of truth for height, slope, surface type and snow deformation. Skis that hover over the rendered snow or sink into it break the illusion at once.

## The look

Low sun by default, early or late, because long shadows are how a skier reads snow. A physically based sky, haze over distance, and a time-of-day control.

Snow is the material that has to be right: blue in shadow with a soft glow at the shadow's edge, glints at grazing angles, wind texture, corduroy, visible depth where it is deep. It keeps a record of what was done to it: thin clean arcs from a carve, a wide brushed smear from a skid, trenches in powder, a crater where someone landed. Spray leaves the ski where and when force is applied and goes where the force sends it. Powder hangs in the air and catches the sun, hardpack throws chips, slush throws water.

The skier is built and animated in code: a believable body in loose freeride clothing, helmet and goggles, skis that visibly bend in a turn and on a landing, poles. His pose is derived from the physical state every frame: legs independent, knees over toes, hips angulating, hands forward and quiet, a pole plant at the start of a turn, head steady and looking where he's going, cloth moving in the wind.

Generate everything in code: geometry, textures, sound. No downloaded or AI-generated models, textures, environment maps or samples. npm packages are fine.

## Ground rules

- TypeScript, in the browser, rendered with WebGPU. Whether that is Three.js's WebGPU renderer or your own renderer on the raw API is your call: choose whichever gets the feel and the look furthest, and say which and why in the README. If you use Three.js, its WebGPU and shading-language APIs have changed a great deal between releases, so read the installed version's source and examples rather than writing from memory.
- The simulation runs on a fixed timestep, independent of rendering, and is deterministic for a given seed and input recording. Rewind, replay and all the verification below depend on that. Ski-snow contact is stiff, so expect a few hundred steps a second. The simulation must also run headless in Node with no DOM or GPU.
- Every tuning constant lives in one typed config, editable live in a debug panel, alongside a telemetry overlay: speed, g, edge angle and load per ski, slip, surface, angular momentum, equivalent fall height. I'll tune by feel when you're done. You'll tune by numbers before that.
- `npm install && npm run dev` runs it. `npm run build` produces a static site. `npm run play` opens it on this laptop ready to ski (see the note on the laptop's browser below).
- Use only WebGPU features that both graphics cards below offer, or detect and degrade.
- Frame pacing counts for more than average frame rate, since one stutter in the middle of a carve breaks the illusion. Targets: on Box 4, GPU time per frame at or under 8.3 ms at 1920×1080. On this laptop's GPU, at or under 16.6 ms, scaling the internal resolution if needed. The laptop's panel is 3024×1890 at 120 Hz.

## What you have to work with

You're running in omp on my laptop, in `/home/dave/skisim`, a git repository that holds only this brief. The machine is a 14-inch MacBook Pro, M1 Max, 64 GB, running Fedora Asahi Linux (aarch64, with 16K pages, which occasionally breaks prebuilt native binaries) and KDE on Wayland. Node 24, npm 11, ffmpeg 9 and Chrome 159 are installed.

### Box 4: a real graphics card to test on

My lab lends a headless Chrome 158 with WebGPU on an NVIDIA RTX A4000 to one agent at a time, over the Chrome DevTools Protocol. The guide is short and you should read it first: http://d12-compute.scaptonyx-morpho.ts.net:8800/guides/browser

What was checked from this machine on 2026-12-15:

- You have to hold a lab text box first. One small request to the lab model does it: an OpenAI-style API at `http://d12-compute.scaptonyx-morpho.ts.net:8800/v1`, key `d12`, model `d12-qwen-flash`. After that, `GET http://d12-compute.scaptonyx-morpho.ts.net:8800/cdp/json/version` returns the WebSocket address. That check connected over raw CDP; the guide's Playwright example uses `chromium.connectOverCDP('http://d12-compute.scaptonyx-morpho.ts.net:8800/cdp')`.
- The browser has no network. A page served into it by request interception at a made-up `https://` origin is a secure context, and `navigator.gpu` is there.
- `canvas.toDataURL()` returned the drawn WebGPU frame correctly, both straight after drawing and two frames later.
- The adapter offers `timestamp-query`, `float32-filterable`, `float32-blendable`, `rg11b10ufloat-renderable`, `texture-compression-bc`, `bgra8unorm-storage`, `dual-source-blending` and `subgroups`. It doesn't offer `shader-f16`. The preferred canvas format is `rgba8unorm`.

What the guide says, not re-checked here:

- A page screenshot shows a WebGPU canvas as black, so read frames from the canvas itself.
- There is no display, so `requestAnimationFrame` runs as fast as the card can draw, about 650 times a second. For captures, step the clock by hand. For performance, measure GPU time per frame rather than counting frames.
- Refusals come as JSON with an `error.type`. On `needs_text_box`, send the model request again. On `d12_busy`, wait the `Retry-After` it gives and get on with something else meanwhile. On `d12_closed` or `backend_down`, carry on with the laptop's browser and tell me in the report.

Box 4 shares its card with the lab's image box, which students queue for, so use it in batches: connect, capture or measure, disconnect. When a batch is finished, hand the text box back with `d12 checkin`, unless `d12 status` showed a box already held before your first request. That one is mine, so leave it. Reach the lab only through the addresses in the guide.

### The laptop's own browser: where I'll play

Headless Chrome here finds no WebGPU adapter by default. It finds one, and creates a device, with `--enable-unsafe-webgpu --enable-features=Vulkan --use-angle=vulkan`. The adapter then describes itself as vendor `mesa`, architecture `software`. It says the same when only the Asahi driver is visible (`VK_DRIVER_FILES` and `VK_ICD_FILENAMES` set to `/usr/share/vulkan/icd.d/asahi_icd.aarch64.json`), because the GPU driver and the software rasterizer report the same vendor and device IDs. So that label can't tell you which one you're on. Pin the driver when you measure here.

A normal window hasn't been tried. `npm run play` should launch Chrome with whatever this machine needs, in a throwaway profile inside the project, and if the page can't get an adapter it should say so and say what to do. You may open a Chrome window on my desktop to check this. Close it afterwards.

## How you'll know

Feel can't be asserted, but nearly everything that produces it can be measured, watched or heard, and you can do all three. Build these instruments early and steer by them, rather than saving them for sign-off.

To capture anything longer than a few seconds you'll need a closed-loop autopilot that can link turns down the fall line and hit features. It is also a useful test of the control model: if a simple controller can't link turns with it, a person will struggle too.

My standing instructions in `AGENTS.md` ask you to test less than you're inclined to, and omp asks for checks that run in seconds. Both are aimed at re-running things out of habit. Here the instruments are how you steer, and I'm asking for them. Use the quick ones while you iterate, and run the long ones (the soak, the captures, the performance descents) when a level is ready to pass.

### Numbers

A headless test suite that plays recorded inputs through the simulation and checks the physics. At least:

1. Determinism: the same seed and inputs give identical state after a minute, at any render rate.
2. Straight down a uniform 30° firm slope he reaches the terminal speeds above, and energy never rises without input.
3. A steady 45° edge on firm snow at about 12 m/s carves an arc within 25% of sidecut radius × cos(edge angle), with under 0.3 m/s of sideways slip.
4. The same turn taken too fast, or on ice, breaks away progressively into a skid and loses speed.
5. Linked turns swing smoothly between well under 1 g at the transition and 1.5–2.5 g at the apex.
6. Over a roller line, pumping exits measurably faster than riding passively, and absorbing keeps the skis on the snow where riding stiff leaves it.
7. Flight off a jump matches the ballistic prediction to within 2%, angular momentum in the air holds to within 1%, and tucking changes the rotation rate by the ratio of the inertias.
8. Recorded backflip, 360, off-axis and switch takeoffs land clean on a built landing. The same tricks a quarter-turn short don't.
9. The same drop onto a matched 35° landing and onto flat gives the equivalent fall heights and the outcomes described above, on hardpack and in powder.
10. In powder, sink falls as speed rises, and a turn starts later than on corduroy.
11. Twenty minutes of autopilot and randomized input over the whole mountain: no NaN, no falling through the ground, no loaded ski more than a few centimeters off the surface, no energy spike, and always back to skiing after a crash.
12. A terrain audit: for every generated takeoff, where the arc comes down at natural speed and at what equivalent fall height.

### Pictures

Render replays on Box 4 with a stepped clock into short clips from both cameras, and go through them frame by frame around edge changes, takeoffs and landings. (`read` on a video returns a contact sheet, or a single frame by number or time.) Check the motion between frames:

- In a clean carve the skis run along their own tracks. They don't slide sideways.
- Skis sit on the snow surface, neither hovering nor buried, and tracks and spray appear under them at the moment of contact.
- The lean matches the turn. The outside leg is long, the inside leg short, the upper body quiet.
- At the edge change the skis pass under the body over several frames, without a snap.
- Knees flex and the camera sinks under compression, and both rise when he goes light.
- Rotation in the air is continuous and visibly speeds up in a tuck. A grabbing hand reaches the ski and stays on it.
- A landing is absorbed over several frames, with the skis aligned to the slope.
- No joint bends the wrong way, no limb passes through another, no boot leaves its ski while he's riding.
- The camera stays out of the terrain and keeps the skier framed. Nothing pops or swims within a hundred meters.
- From directly above after a run, carves are pencil lines and skids are smears.

### Sound

Render the soundtrack of the same replays offline to audio files and listen to them: `read` on an audio file should pass it to you as sound. The ski sound should stop within a frame of takeoff and return with a thump that scales with the landing. The hiss should rise with load. Groomed snow, ice and powder should be distinguishable without the picture. Wind should follow airspeed. There should be no clicks, dropouts or clipping.

Measure the same things against the telemetry as well (levels, onsets, spectra), so the checks still hold if the audio doesn't reach you.

### Performance

GPU time per frame along a scripted descent, on Box 4 and on the laptop's GPU, against the targets above, with the worst frames reported as well as the typical ones.

### What to keep

Keep what these produce in `evidence/`, along with one showreel of a minute or so, a descent cut from replays with its sound, that I can watch before I touch the controls.

## Order of work

Build depth-first, and don't move on until the level you're on passes its checks:

1. Skis on snow, on a small test range (a groomed slope, a roller line, a powder field, an ice patch), with the cameras, the sound, and enough light and surface detail to read the snow. This level is the product. Spend most of your effort here.
2. Air: takeoff, rotation, grabs, landing, crashing and rewind, on built jumps and a cliff.
3. The mountain, with landings.
4. The look: snow, light, spray, tracks, the skier's body.
5. Breadth: the village, rails, surfaces that aren't snow, a cinematic replay camera, weather. Last of all, optional and off by default, a generative score that the skiing itself plays.

If time runs short, I want the first three excellent rather than all five passable. Leave the last stretch for the evidence and the report.

## Working without me

- Decide for yourself wherever this brief is silent. Note the decisions that matter in `NOTES.md`, along with the current state and what's next. It is for me afterwards and for you after a long gap.
- If an approach stops working, change approach within the brief and keep going. The physics model, the renderer architecture and the control layout are all yours to rethink.
- If you hand part of the work to a helper, point it at the sections of `PROMPT.md` that govern its part, since helpers start without this brief. Keep the feel loop (physics, camera, sound, tuning) in your own hands.
- Don't substitute an easier result for the one asked for: no WebGL in place of WebGPU, no scripted motion in place of simulated motion, no downloaded asset in place of a generated one. If something can't be done, finish everything else and tell me exactly what is missing and why.
- If you conclude that a number in this brief is wrong, change it and show me why in the report. Don't loosen a check just to pass it.
- Keep your changes inside this directory, plus temporary directories and the usual package caches. No sudo, no system packages, no changes to system settings. Use a Chrome you launch yourself with its own profile, never my own browser session. Commit locally as each piece starts working. Don't push or add a remote.
- Post a short update when a level passes its checks or when you change direction, saying what works now and how you know. Skip routine narration.
- When you finish, leave nothing running: no dev server, no Chrome, no held lab box.

## The report

Write the final report for someone arriving cold, because I will be. It should cover how to run it and the controls, what exists at each level, a table of the checks with their measured values, and where the clips, audio and showreel are. It should also state plainly what is unverified, what is weak, and the three things you'd tune first.
