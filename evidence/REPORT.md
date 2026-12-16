# Fall Line · field report

[Watch the descent](showreel.mp4) · [Run and control guide](../README.md) · [Decisions and model notes](../NOTES.md)

## Start here

In the project directory, run `npm install` and then `npm run play`. Press **Enter** to drop. The window uses a temporary Chrome profile and a loopback Vite server. Closing it removes the profile and stops the server. For an existing WebGPU browser, `npm run dev` serves the game; `npm run build` produces a relative-URL static site in `dist/` for HTTPS or localhost.

**First minute:** try A and D in short, alternating holds. Let go between turns. Use the left and right arrows to turn the skis across the fall line and shed speed. C changes between follow and helmet; hold Z to back up, then release to take another line. M opens the map. Try **Terrain park** without steering first. For the cliff, cornice or quarter-pipes, pick a named start under **Features** rather than starting on the brink without speed.

| Intent | Standard gamepad | Laptop |
|---|---|---|
| Incline and pressure tips/tails | Left stick | A/D, W/S |
| Wind and pitch shoulders | Right stick | Arrows, drag on snow, or O for pointer lock |
| Absorb, tuck, then extend | Squeeze and release RT | Hold and release Space |
| Reach and choose grip | LB/RB + right stick | Q/E + arrows |
| Rewind, view, restart | X or LT, B, Y | Z, C, R |
| Start, pause, map | A, Start, View | Enter, P, M |
| Replay, controls, settings | D-pad left, up, down | L, H, G |

**T** shows telemetry, **V** selects cinema/overhead/follow, **B** on the keyboard toggles the pilot, **K/J** save/open a `.ski` recording. Try [triple.ski](inputs/triple.ski), rewind on the approach and release to take over. Keyboard taps and holds are shaped into the same axes but cannot reproduce a continuously feathered trigger. The [two keyboard drills](../README.md#two-keyboard-drills) include precise recorded examples.

## What is here

1. **Skis on snow.** A 240 Hz deterministic TypeScript simulation, playable independently of the renderer in Node. Defaults: 90 kg including gear, 9.81 m/s², 1.85 m twin tips, 110 mm waist and 20 m sidecut. Geometric curvature competes with the available snow reaction and balance. Leg travel, a pressure-dependent shear limit, edge chatter, ski flex energy, drag and ploughing govern the result. The range separates groom, ice, rollers and powder. The upper body lags the feet; input drives pressure, not a prescribed heading.
2. **Air.** The last loaded interval builds a world angular momentum from the transition, carve, hips and shoulders. In flight the athlete changes inertia and can move the feet relative to the torso. There is no air torque control. Both cameras, both hands, press pivots, switch, timed absorption, a tumbling body with released skis, recovery, a 15-second rewind window and full-run recording are active.
3. **Mountain.** Seed 1949 has 1,998.91 m of measured vertical. The feedback pilot reached the lake line in **5:57.67** with six flights and no falls. Summit ice, cornices, steep spines and cliff bands lead to bowls, wind lips, side walls, pillows, trees, pistes, rollers and crossings. Three park tables share one approach and carry. A zoomable relief map permits arbitrary starts. No zone transition reloads the page.
4. **Picture.** Raw WebGPU gives direct control over the near-snow mesh, displacement texture, shadows, lens pass, readback and timestamp queries. A procedural sky, haze, low sun, glints, corduroy, old lines, persistent cuts and force-driven spray give the eye scale. The rider uses joint solves, articulated boots, bent skis, clothing lofts and wind-driven folds. Nothing requires downloaded art or audio.
5. **Lower mountain and extras.** Rails and boxes, steps, roof approaches, the road and the snow below its bridge, spring snow, grass, dirt, scree, rock and a frozen lake. The road and underpass are separate support layers at the same plan coordinate. Overcast, snowfall, drift, sun, camera response, controls and model parameters are adjustable under G. The turn-excited resonator score is **off** by default. Sound otherwise consists of synthesized contact, wind, cloth, flybys and impacts.

## Physical checks

[44 passing tests, including the soak](numbers/tests.tap) · [Range data](numbers/range.json) · [Flight and impact data](numbers/flight.json) · [Input catalogue](inputs/manifest.json)

The numbers below are observations from the default model, not estimates of human skill or injury tolerance. Slip is speed across the ski; load is resultant support divided by weight. Equivalent fall height (EFH) is the square of the incoming normal velocity divided by twice gravity, not the drop's elevation difference.

| # | Test | Observed |
|---|---|---|
| 1 | [Replay one minute](numbers/determinism.json) | Same 14,400-tick state hash at 24, 30, 59, 60, 90, 120, 144, 165 and 240 rendered frames/s. Saved-run tests also replay live settings edits and branches. |
| 2 | Uniform 30° firm pitch, 90 seconds | Standing **37.23 m/s**, tucked **59.82 m/s**. Largest per-tick energy changes −0.118 and −0.0018 J respectively. Neither fixed-posture run gained energy. |
| 3 | 45° edge, 12.3 m/s entry | **14.42 m** measured from travel / heading change versus 14.14 m ideal (+1.97%). Model slip ≤0.032 m/s after engagement. Independent boot-edge drift ≤0.100 m/s; the trailing sample missed its own prior boot path by at most 3.15 mm. |
| 4 | Same turn fast, or on ice | Fast: 23 → 19.45 m/s, 3.69 m/s slip. Ice: 12.3 → 11.23 m/s, 2.03 m/s slip. Largest slip increments 0.0745 and 0.0396 m/s per tick. A gentler 16° edge on a 13° slope held a 4.80–5.66° drift at 19.82–20.23 m/s over the last two seconds of a three-second run. |
| 5 | Six linked turns | **0.631–0.635 g** transition minima; **1.75–1.90 g** apex maxima; 85.2–85.5% on the outside ski. Largest tick-to-tick change 0.0892 g. |
| 6 | Same five rollers, 125 m finish | Pump **15.49 m/s**, passive 13.33, constant tuck 14.87. Stiff: 0.392 s airborne, 5.07 g peak. Absorbing: zero flight time, positive normal pressure throughout (minimum 0.00456 g), 3.24 g peak. |
| 7 | 20 m table, free flight | **15.77 m/s, 2.029 s**; touchdown 29.90 m past the lip, 0.905 m EFH. Worst absolute trajectory residual across six runs <3×10⁻¹³ m. Stored world momentum drift zero; worst orientation-derived relative error **0.00103%**. Backflip tucked/open rate 2.0398× versus 2.04× inertia ratio. |
| 8 | Recorded rotations and deliberate misses | Backflip, front flip, 360, off-axis to switch, and switch takeoff to forward all clean. Five companion settings ended 86.65–90.58° out before trim and all crashed. A separate 24.17° error trimmed to 2.45° and landed clean. Keyboard-only flip and spin both landed. |
| 9 | 6 m ledge, same 12 m/s approach | 35° receiving slope: groom and ice 0.126 m EFH, powder 0.206 m, all clean. Flat: groom and ice 6.020 m, both crashes; powder 6.156 m, heavy but recovered on skis. For a 2.95 m flat drop only timed flex survived; extension and static legs failed. At 3.5 m even timed flex failed. |
| 10 | Powder depth and turn onset | 45.4 cm after starting at 3 m/s versus 7.76 cm at 21 m/s. Lateral response crossed 2 m/s² at 138 ms versus 29 ms on groom. |
| 11 | [20 minutes on the mountain](numbers/soak.json) | 288,000 ticks, 202,159 randomized; 14.93 km, 86 flights, **53/53 recoveries**, worst 1.863 s. No non-finite state or ground breakthrough. Minimum body clearance 0.278 m. Largest positive changes 0.421 J/kg and 0.189 m/s in one tick; the active run includes player work. |
| 12 | [Every registered takeoff](numbers/terrain.csv) | 51 per seed × 9 seeds = **459** nominal trajectories. Worst nominal EFH 1.3595 m, worst on seed 1949 1.3391 m. [Seed summary and landing coordinates](numbers/terrain.json). |

### What those checks mean

- The full-edge speed sweep first exceeds 0.3 m/s slip between measured speeds of 13.58 and 13.92 m/s. The simple level-snow scale √(g × sidecut) is 14.01 m/s. This is a crossover, not a speed cap. The 45° radius study uses the last 0.7 seconds on flat firm snow to isolate sidecut, not a whole downhill turn.
- The trajectory comparator starts at actual separation and uses the analytic vacuum parabola. The angular check differentiates consecutive **orientation frames**, then reconstructs momentum with the posture-dependent inertia tensor. The tiny errors indicate numerical consistency, not a measurement of real airborne drag. The 360 covered 359.97° of heading. A flip between the rising lip and a descending slope need not cover 360° about a horizontal axis: the clean backflip covered −309.3°, the front flip +414.7°.
- [Triple](inputs/triple.ski) is a continuous input run, not three starts. It landed the backflip, spin and off-axis rotation at 0.905, 1.146 and 1.110 m EFH, the last backwards. The cornice, 20 m cliff and both side walls also had full-body neutral runs from their map inruns on all nine seeds. The default 20 m cliff gave 2.25 s of air and 1.26 m EFH.
- The separate [sensitivity sweep](numbers/sensitivity.json) varied speed by up to ±10% and direction by ±7° on seed 1949. Of 714 additional cases, 694 produced an arc; 20 slow roller entries never cleared the 3 mm threshold. Of the arcs, 25 exceeded 1.5 m EFH, none exceeded 3 m; the maximum was 2.278 m on the last table at 110% speed. The initial flat shelves gave a 17.4 m worst case. I changed the slopes, not the EFH limits. These are centre launches with prescribed speeds, **not** a guarantee for every line across every crest.

## What to look for

[Clips](clips/) · [Consecutive frames and telemetry index](frames/index.json) · [Per-frame data](telemetry/) · [Edit list](edit.json)

- Compare [linked turns](clips/06-turns.mp4) with [the same inputs in POV](clips/16-turns-pov.mp4). The [edge change](frames/edge-change.jpg) spans consecutive frames. In the linked-turn study the outside hip-to-ankle span exceeded the inside by at least 8.3 cm above 0.6 rad of lean. Compare [overhead carve](frames/carve.png) with [smear](frames/smear.png).
- The [follow](clips/17-air-follow.mp4) and [helmet](clips/18-air-pov.mp4) clips show the same takeoff, grab and landing. For close inspection: [release from the lip](frames/takeoff.jpg), [hand on ski](frames/grab.jpg), [touchdown](frames/touchdown.jpg) and [POV touchdown](frames/touchdown-pov.jpg). The right-hand hold lasted 283 simulation ticks, 1.18 s. [Missing a spin](clips/21-short.mp4) shows the other outcome.
- [Cliff](clips/25-cliff.mp4), [cliff POV](clips/30-cliff-pov.mp4), [nose press](clips/26-butter.mp4), [quarter-pipe](clips/27-wall.mp4), [front flip](clips/28-frontflip.mp4) and [deep-snow POV](clips/29-powder-pov.mp4) cover additional edge cases. For village layering see [roof](clips/13-roof.mp4) and [underpass](clips/14-underpass.mp4).

[Motion measurements](numbers/motion.json) sampled 21 courses at 60 Hz, 16:9. Minimum camera clearance over the height field was 0.24 m. The largest normalized distance of head, hand or ski end from the follow-frame centre was 0.876, where 1 is the border. Maximum one-frame changes were 2.92° follow gaze, 7.39° POV gaze and 7.33° POV right-axis rotation. In the full mountain study both running ends projected inside the helmet frame on all 21,362 snow frames. This checks the frustum, not occlusion. The nose press is the exception among the studies: the rider rotates above the shovels and both ends were in frame on 241/330 snow frames.

The soak's 463,907 loaded-ski checks measured at most 2 mm against the analytic, sink-adjusted bed. That clearance is partly by construction. A separate [mesh audit](numbers/mesh-contact.json) reconstructed the two rendered triangles and filtered deformation at 21 sections on both edges of each loaded ski, excluding elevated decks. Across 52,441 observations the worst minimum gap was **+29.2 mm** leaving powder; none exceeded 30 mm. The deepest minimum was **−36.5 mm** in slush, so matching is not exact. The clean carve was between −1.15 and +1.72 mm; the three-table take between −1.11 and +1.79 mm.

### Capture and listening

The [65.5-second film](showreel.mp4) is a cut from simulated replays, not one unbroken run. Its 16 cuts include the cliff at 0:08.5, nose press at 0:33, three linked park flights from 0:36 and lake at 1:00. To watch the entire continuous run instead, load [descent.ski](inputs/descent.ski) with J. Each `.ski` file stores a starting state specification, settings and seven continuous control channels; it contains no movie or poses.

All 30 source clips came from stepped Chrome on Box 4, four simulation ticks per frame. I checked all 9,480 frame timestamps against the source ticks and inspected 17 twelve-frame sequences plus two overhead stills. The first table goes airborne on frame 102 of clip 17; frame 224 brings contact back, and body clearance is down to 0.798 m by frame 230. The switch landing is frame 239 of clip 10. The shoot used a GPU copy of the presented texture before swapchain advance, not a page screenshot. Full-range H.264 is marked in the stream and container. FFmpeg decoded the whole showreel without errors: 3,930 frames at 1920×1080/60, stereo AAC at 48 kHz, both streams starting at zero and lasting 65.500 s.

[Offline WAVs](audio/) have the same basenames as the clips. I listened to all 30 and the [wind-muted comparison](audio/materials.wav): groom from 0–3 s, ice from 3–6 s, powder from 6–9 s. The ice has a much more abrasive, pulsing edge than the groom; the powder is a lower rush. The pressure pulses are easiest to hear on [rollers](audio/07-rollers.wav); [the cliff](audio/25-cliff.wav) isolates the sound of accelerating wind before the low impact. The quieter passage between contact sounds is intentional, not a mute of the whole mix. The sustained hard-surface sounds still have a synthetic buzz.

| [Sound measurements](audio/measurements.json) | Result |
|---|---|
| Groom / ice / powder, RMS dBFS | −35.17 / −29.18 / −36.96 |
| Power-weighted spectral centroid | 9,526 / 10,307 / 2,209 Hz |
| Contact after takeoff | All 15 measured releases reached the −140 dB reporting floor relative to recent ski power by the next video frame. Wind continues. |
| First impact cue | 0–12.5 ms after the impact tick in the 60 Hz capture, 15 landings including repeated camera angles. Not a speaker-latency test. |
| Correlation with physics | 0.954 normalized hiss versus √load; 0.968 wind versus the speed/shape curve; 0.995 thump versus normal speed. These are internal stems and the model's transforms. |
| PCM integrity | Peak −8.01 dBFS, 0 clipped samples, 0 frames below the dropout threshold, 0 adjacent jumps above 0.95. Frame-boundary RMS difference was 1.028× the within-frame value. |

## Frame pacing and launch

The same [360-second input sequence](inputs/descent.ski) ran at fixed resolution without encoding or readback of the picture. The samples below are GPU timestamps from the beginning of the shadow pass through the end of the lens pass. They exclude CPU setup and display presentation. The CPU column includes stepping, geometry preparation and command submission, not waiting for the GPU. The harness drained the queue every six frames. This is not an FPS claim based on headless animation callbacks.

| Machine | Internal pixels | Samples | Budget | GPU median / p95 / p99 / worst | GPU over | CPU p99 / worst |
|---|---:|---:|---:|---:|---:|---:|
| [Box 4 · RTX A4000, Chrome 158](performance/lab.json) | 1920×1080 | 43,200 at 120/s | 8.3 ms | 0.943 / 1.180 / 1.240 / **1.473 ms** | 0 | 4.4 / 14.5 ms |
| [M1 Max · Asahi, Chrome 159](performance/local.json) | 3024×1890 | 21,600 at 60/s | 16.6 ms | 5.085 / 6.131 / 6.390 / **7.150 ms** | 0 | 4.2 / 9.7 ms |

The worst GPU samples were in the wind gully at 1,224 m on Box 4 and the fir glades at 2,081 m on Asahi. **19 Box 4 CPU submissions exceeded 8.3 ms**; the 14.5 ms outlier was near the end of the piste. There were no laptop submissions over 16.6 ms. Both runs reached tick 86,400 at the same position beyond the lake line with no falls. The [lab](performance/lab.csv.gz) and [laptop](performance/local.csv.gz) frame logs include every sample in tick order. Both Vulkan driver variables were pinned to `asahi_icd.aarch64.json` locally. Chrome's `mesa/software` label alone cannot distinguish the two drivers. No resolution reduction was needed for this run; a real 120 Hz display session and its input-to-photon latency were not benchmarked.

I launched [the actual play command](launch.json) in its own window and profile, dropped in, edged, switched cameras and closed it cleanly. The window used a 3024×1695 canvas at 1.5× desktop scaling. [Opening view](ui/user-3024.png) · [Live telemetry](ui/launch-motion.png) · [Map](ui/desktop-map.png) · [Settings](ui/desktop-settings.png) · [Quarter-pipe](ui/quarter.png) · [No-adapter guidance](ui/no-adapter.png). The [interaction check](ui/interactive.json) used real browser pointer events, entered and released pointer lock, rode the wall, saved and reloaded that run, zoomed and chose a point on the map. Additional window checks exercised rewind, takeover, settings locks and reset. The UI reviewer's **ship** verdict scored three fixes resolved: cuff seams, legibility of the summit/map markers and the full equivalent-fall-height label.

[All 38 recordings](numbers/browser-replay.json) reached the expected duration and fall count in local Chrome. The largest endpoint difference from Node was 7.81 micrometres. This is **not** bit identity across JavaScript runtimes; exact state equality was checked at different render cadences within the same runtime. Replaying all 9,480 source frames in local Chrome reproduced the Box 4 view, audio cues and skier telemetry to a maximum numeric component difference of 7.11×10⁻¹⁵. This compares data, not pixels.

**Live tuning:** G exposes 476 values in 31 groups, including [pressure transfer](ui/transfer.png), shear, pivot thresholds, angular response, impact tolerance, camera motion and [haptics](ui/haptics.png). I [changed, reset and exported](ui/tuning.json) one value from each of those seven groups, then verified physical controls were locked during replay while camera and haptics remained adjustable. The default control hashes, events, endpoints and numerical result files were unchanged by exposing the extra parameters.

## Calibration and limits

- [Lind and Sanders, *The Physics of Skiing*](https://link.springer.com/book/10.1007/978-1-4757-4345-6) identifies sidecut as central to carving. [Reid et al., *Alpine Ski Motion Characteristics in Slalom*](https://pmc.ncbi.nlm.nih.gov/articles/PMC7739813/) gives Howe's rigid-snow cosine relation in Eq. 1 and discusses where real trajectories and the ski's local attack angles diverge. [Komissarov's force balance](https://arxiv.org/html/1812.02539v3#S3) distinguishes normal and cross-slope reactions. I used the published descriptions and equations, not a full-text review of both books. The drag areas are calibrated to the requested terminal speeds, not a measurement of this particular outfit.
- [Petrone, Cognolato, McNeil and Hubbard](https://link.springer.com/article/10.1007/s12283-017-0253-y) report construction and testing of an impact-controlled landing. Here EFH guides terrain shape and gameplay thresholds. The aprons are curved approximations tested over a speed envelope, not exact constant-EFH designs or safety guidance. No acceptance target from the brief was relaxed.
- The ski pair has one mass and combined force solve, with separate load shares, edge angles, boot transforms, tracks and sound. It is not two independent elastic beams or a layered snow continuum. The motion model uses one transverse and one axial inertia, vacuum flight, bounded relative ski spotting and explicit touchdown tolerances. The upper limb and clothing solves do not model self-collision. Released equipment moves independently; the body is not a full ragdoll. I cannot rule out intersections during tumbles, at abrupt terrain seams, or on unusually angled entries.
- Terrain, structure and support queries share profiles, but triangle spacing and snow quantization limit the rendered match. Tracks are local to the run and rewind history; a fresh drop starts fresh snow. The forest, rock and building collisions are approximate; stairs bridge tread noses and rails do not lock on. Close obstructions, distant detail changes and extreme user settings have not been exhaustively tested. The camera can lose sight of hands or skis during a press, inversion or switch look. Use **Steady POV in flight** or follow view if rotation is uncomfortable.
- [The typed config](../src/config.ts) is the source for live tuning. Fixed terrain construction, anatomical dimensions, shader formulas and internal DSP coefficients are not sliders. The gamepad polling and dual-rumble calculations are implemented; I tested signal response, not a physical pad, a particular trackpad, or human comfort. Offline PCM checks cannot certify a specific sound device or prove absence of every audible artifact.

## The first three things I would tune with a skier

1. **Grip onset.** Alternate [carve](inputs/carve.ski) and [smear](inputs/smear.ski) with a real pad. Adjust **Ski → Grip knee / Drift angle** and **Response → Grip warning** until the hands warn just before the ski washes.
2. **Release timing.** Run the rollers and first table back to back. Match **Controls → Leg release**, **Body → Pump rate / Push** and **Foot pressure** to the player's trigger travel. Preserve the speed advantage over both passive and tucked controls.
3. **Spotting comfort.** Watch the switch landing and take it over just before the lip. Tune **Camera → Head lag / Air lag / Bank / Sink** before changing **Flight → Spot window**. Keep the approximately 90° misses unsaveable.

For commands to rebuild the data, videos and timing traces see [Reproduce the checks](../README.md#reproduce-the-checks).
