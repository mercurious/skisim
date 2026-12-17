# Fall Line

A single-player freeride simulator for WebGPU. [Watch the 65.5-second descent](evidence/showreel.mp4) · [Measured report](evidence/REPORT.md) · [Model and design decisions](NOTES.md)

## Start

With Node 24 or newer and Chrome installed:

```sh
npm install
npm run play
```

Press **Enter**, click **Drop in**, or move a stick. The controls disappear. There are no gates or points. Close the game window to shut down the local server and discard the profile. The launcher uses its own `.chrome-*` directory, not your regular browser. It pins the Asahi Vulkan ICD when present and enables Vulkan, Vulkan ANGLE and WebGPU in that instance only. Set `CHROME_PATH` if Chrome isn't `/usr/bin/google-chrome`.

`npm run dev` starts Vite on loopback without launching a browser. `npm run build` creates a static `dist/` with relative asset URLs. Serve it from HTTPS or localhost; don't open the HTML directly from disk. If Chrome has no adapter, use `npm run play` and check `chrome://gpu` for driver errors. There is no WebGL renderer.

## Your first line

- **On snow:** start with A or D for half a second, release and roll onto the other edge. More edge tightens a loaded ski until grip runs out. To shed speed, turn the shoulders across your path with the arrow keys. Hold W to pole away from a standstill.
- **In the park:** press M, choose **Terrain park** and click **Choose zone**. The start speed suits the first table. Try going straight first. Get low before a roller or press rapidly into the back of it. A fast release of the leg control gives a much stronger push than easing it out.
- **To press and pivot:** go flat, hold W or S firmly, then roll the shoulders sideways. Let the shoulders go and centre the hips as the skis come back in line. Let them run backwards for switch. Try the [nose](evidence/inputs/nose.ski) and [tail](evidence/inputs/tail.ski) recordings in follow view.
- **In the air:** set the rotation *before* the last contact. Weight back and roll the shoulders back for backward pitch; over the shovels for forward pitch. Wind and reverse the shoulders against a gripping ski for spin. Compact to rotate faster; open to spot the landing. No key selects a trick.
- **Experiment:** hold Z to rewind up to 15 seconds. Release to ski a different line. Try the **20 m table** in the test range to repeat one jump, or load [the three-table take](evidence/inputs/triple.ski) with J, watch the first flight, then rewind to the approach and take over.

## Controls

Standard mapped gamepad, Xbox button names. The left stick is the hips, the right stick is the shoulders. The two triggers are independent.

| Intent | Gamepad | Keyboard / trackpad |
|---|---|---|
| Start or continue | A or move a stick | Enter, click or a riding key |
| Edge / incline | Left stick sideways | A / D |
| Tips / tails | Left stick forward / back | W / S |
| Wind, pivot, smear or shifty | Right stick sideways | Left / Right arrow or drag horizontally |
| Shoulder pitch / reach along ski | Right stick forward / back | Up / Down arrow or drag vertically |
| Flex, absorb or tuck; release to extend | RT | Space |
| Left / right hand | LB / RB | Q / E |
| Rewind | Hold X or LT | Hold Z or Backspace |
| Follow / POV | B or D-pad right | C |
| Restart this drop | Y | R |
| Map | View / Select | M |
| Pause | Start | P or Esc |
| Controls / settings | D-pad up / down | H / G |
| Replay current run | D-pad left | L |
| Cinema / overhead / follow | | V |
| Telemetry / feedback pilot | | T / B |
| Save / open `.ski` | | K / J |
| Pointer lock / fullscreen | | O / F |

Drag directly on the snow for shoulder input. O locks the pointer; Esc releases it. Keyboard axes rise and fall over time: tap for a little pressure, hold for full travel. Releasing Space is deliberately brisk. Keys can't hold a precise intermediate edge angle or deliver a continuously variable trigger release like a pad. Short taps and alternating edges help. The trackpad supplies two continuous axes but has to recenter and cannot return the pressure or texture cues of a dual-rumble pad. Some keyboards drop simultaneous key combinations.

## Explore and tune

**M** shows the seeded relief. Click anywhere to set a drop. Zoom around the pointer with the wheel or trackpad. The line marks the main descent; outlined triangles mark designed takeoffs. Change the seed or choose **New mountain**, then pick your start. The default is `1949`. To share a mountain, use `?seed=1949`. The test range is separate from the mountain.

For an approach with speed already on, choose a **Features** start: summit cornice, 20 m cliff, wind wall, park quarter-pipe, twin rail, box, lodge roof, stairs, bridge, underpass or boathouse. On the walls you start heading across the hill. Try Enter and let the skis run before adding input.

**G** opens the live editor. Try **Body → Reflex**, **Camera → Bank / Sink / Steady POV in flight**, **View → Sun / Resolution scale**, and **Weather → Snowfall**. The optional turn-excited score is **Sound → Generative score**; zero means no music. Settings are per session; K embeds the recorded settings and changes in a run. **T** toggles the measured speed, per-ski load and edge, slip, grip loss, surface, sink, flight, angular momentum, equivalent fall height and GPU timing. Loads are multiples of body-plus-gear weight. Equivalent fall height uses only the component of velocity into the landing.

For finer control, **Transfer** sets the pressure pulse and how the ski follows changing snow; **Shear** adjusts the onset of edge loss and chatter. **Butter**, **Rotation** and **Impact** separate pressure pivots, takeoff and air control, and landing tolerance. **Camera motion** exposes the timing of bank, load, float and speed response. **Haptics** separates compression and impact from texture and grip warnings. Reset one group at a time. Time constants are seconds unless marked otherwise.

**L** replays the latest take. **J** opens a recording from disk; [38 examples](evidence/inputs/manifest.json) are in `evidence/inputs/`. These files contain input samples, not animated poses. Camera, sound, controls, haptics, weather and view stay adjustable during playback. Physics settings follow the recording. Release rewind to branch, or use Continue at the end to ski on. Save with K first to keep both versions. B toggles an input-only steering pilot; it is not a recovery guarantee from an arbitrary drop.

### Two keyboard drills

Use **M → 20 m table** and press Enter with no other keys held. The lip comes about 2.2 seconds after the start. These are the actual key envelopes in two saved tapes, not commands bound to those tricks:

- [Backflip](evidence/inputs/keys-back.ski): about half a second before the lip, start holding S and Down together. Let go just past the lip; tuck with Space shortly afterwards and open roughly half a second before landing.
- [Spin](evidence/inputs/keys-spin.ski): start winding left about 0.75 s before the lip, reverse to Right about 0.5 s before it, and briefly tap S. Let the shoulders go just before takeoff. Tuck in flight and open before the skis reach the slope. For exact times see `test/keyboard.ts`.

These are sensitive to the entry speed and the timing of the release. Rewind to just before the ramp rather than starting with a different approach.

## How it's built

TypeScript and raw WebGPU/WGSL. Direct control over the shadow and lens passes, terrain streaming, the deformable snow texture, readback and GPU timestamps mattered more here than a scene graph. The renderer needs no optional GPU feature; it enables `timestamp-query` when present. Terrain, clothing, skies, lighting, textures and sound are generated locally. AudioWorklet and offline rendering share the stereo synthesizer.

The model runs at 240 Hz with SI units, independently of drawing. `src/config.ts` holds typed live tuning ranges and initial values. `src/sim.ts`, `src/flight.ts`, `src/snow.ts` and the terrain modules run in Node without a DOM or GPU. `src/session.ts` stores a rolling rollback history and a full input tape. `.ski` uses a gzip-compressed, versioned preamble and lossless Float64 control samples.

## Reproduce the checks

```sh
npm run check                 # strict TypeScript
npm test                      # includes the 20-minute simulated soak
npm run record                # regenerate the input tapes
npm run numbers               # physics, terrain and near-mesh contact audits
npm run build
npm run ride -- window        # drive an isolated, visible Chrome
npm run timing -- local       # pinned Asahi, 3024×1890
```

The remaining capture commands require ffmpeg/ffprobe with H.264 and AAC, and an encoder-enabled Chrome. On the authorized lab network with `d12`, [Box 4](http://d12-compute.scaptonyx-morpho.ts.net:8800/guides/browser) is `lab`. The helper checks for a pre-existing text lease and returns only a lease it borrowed. Use separate batches. Outside that network substitute `local` for `lab` in the film commands. Regeneration overwrites the evidence files.

```sh
npm run film -- lab 01 02 03 04 05 06 07 08
npm run film -- lab 09 10 11 12 13 14 15 16
npm run film -- lab 17 18 19 20 21 22 23 24
npm run film -- lab 25 26 27 28 29 30
npm run mix                   # mux clips and assemble the showreel
npm run listen                # compare PCM to telemetry and measure spectra
npm run inspect               # consecutive frame plates and overhead stills
npm run verify-media          # replay all tapes locally; compare every shot to captured telemetry
npm run timing -- lab         # 1920×1080, 120 sampled frames/s
```

For a quick still, `npm run capture -- local .cache/stills linked:follow:1.2 park:pov:3`. For a short timing trace, `npm run timing -- local 4 127` measures four seconds starting at 127 seconds into the descent without replacing the full measurement. Details, caveats and results are in [the report](evidence/REPORT.md).

## AI Attribution
Coded by Astra 6.3
