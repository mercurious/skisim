# Fall Line · field notes

## Range

Raw WebGPU, no engine or asset pipeline. Node's native TS erasure runs the same 240 Hz core as Vite. Metres; x across, y up, z down the mountain. The simulated point is the centre of mass; a driven unilateral suspension reaches for snow. The contact patch is projected vertically, with the body's lateral offset articulated in the pose. This is a reduced articulated model, not a finite element ski or a joint-by-joint human.

Curve request is geometric. The constrained reaction cancels across-edge gravity and supplies v²/R up to both the snow shear envelope and the inclination limit. Across the knee, attack angle and dissipative ploughing grow; the longitudinal component always costs energy. Ski bend stores work before partial restitution. Rate-sensitive legs do work by changing normal force at different phases of the roller. No forward pump impulse.

The 45° test measures distance divided by change of heading, not the radius parameter. The roller test compares with a tucked run as well as a standing one to separate drag from pumping. A flexed skier can extend lightly onto a receding surface. Foot pressure falls away as the skier runs out of reach or extension speed. The reaction acts on the mass, not just on the visible skis. The absorption check requires strictly positive pressure, not just the absence of a flight flag.

## Flight

Resolve the vertical shoulder couple in the ski frame. Treat the body as an axisymmetric top: precession in world space and proper rotation in the moving frame, with separate posture-dependent axial and transverse inertias. Ski spotting is bounded relative motion, never feedback into whole-body angular momentum. Landing uses normal speed, angular mismatch, leg timing and surface tolerance. A crash releases two independently integrated skis; the body is a reduced tumbling mass, not a ragdoll solver.

The launch fixtures are continuous inputs (including the quarter-short controls), not rotations. A 25° lip above a 31° landing needs about 305° of backward rotation for a backflip because the surface supplies the remaining change of orientation. Measure the world-relative attitude at touchdown instead of asking for 360° around an unchanging horizontal axis. Cut back the approach under a matched cliff landing; an inclined plane extended uphill intersects the flight early.

## Mountain

An integral of continuously changing grade fixes the vertical. Seeded spines, channels and wind modify that surface. Each designed lip is paired with a receiving slope, then sampled again from the final terrain by the ballistic audit. The park has a controlled grade independent of the seed; its decks grow proportional to takeoff speed squared. Holding all decks at 20 m sent the second flight past its landing. The line pilot steers with the same intent as a player and never changes velocity directly.

A design-speed check alone missed a 17.4 m equivalent fall onto a shelf at 90% speed. The cliff apron now starts under a shorter arc and grows steeper under longer arcs. The park knuckle uses the same principle. Two integrated changes of grade match both height and pitch into the next jump: fading the old profile back into the grade had created an accidental fourth jump. The quarters use a circular transition instead of a cubic one that hit the leg-force limit. The test suite runs the skier over the actual map starts as well as measuring a projectile.

The 1949 pilot reaches the lake in 357.67 s without a fall. The first soak exposed a body still travelling fast enough to tumble over a second cliff. Snow now dissipates the sliding body's energy through a separate quadratic plough term. The soak evaluates both sides of the ski underside against the analytic bed; the additional mesh audit reconstructs the displaced triangles from the quantized snow atlas.

## Snow and pose

Compaction and brushed pigment live in a sparse, world-fixed CPU atlas. A reversible journal records only changed texels. The simulation probes the old bed at the shovels; WebGPU uploads dirty tiles and displaces the local terrain, shades the cut and adds finer lines at the edges. Jumps are not decals. Near-snow mesh spacing is 12.5 cm; the deformation map has 6.25 cm cells. Both are approximations at the narrowest cuts.

The skier is a two-link IK solve in the simulated ski and torso frames, dressed in procedural lofts. Easing the pelvis between the supported and free COM frames removed a roughly half-metre jump in the upper body at the lip. A weighted press moves the bindings around the loaded end. At release the full bent board is checked against the lip, including the rockered ends. The leading end also detects hard layers before the boot gets there: a time filter alone carried powder sink into bare ice. Level-of-detail changes in the instanced forest start outside 100 m.

The torso and head respond separately to the instantaneous ski frame. Track the whole orientation, not just the gaze vector, to bound roll at inversion. Predict the stance on arrival from the ballistic intercept and current rotation; the eyes start looking over the leading shoulder before landing switch. This does not apply a torque.

## Structures, playback and measurements

An elevated deck is a separate contact candidate, not a spike in the height field. Existing support and foot clearance decide whether to ride it or pass underneath. Stair support spans the tread noses. The map's feature starts give the skier a run-in. There is no auto-lock onto a rail. Nearby trees, lift towers and structures supply the passing sound.

Settings affecting the simulation are part of the tape. Playback locks those values until the player branches. Visual, haptic and sound controls stay adjustable. The simulation uses unrounded JS numbers; render rates in the same engine reproduce the state exactly. Do not assume bit identity across math-library versions. The optional score is a bank of resonators struck by skiing events, not a running sequencer.

The live ranges are the schema for both launch defaults and the recording header. After changing the schema regenerate the tapes with `npm run record`. After changing the model, use `npm run numbers` and `npm run verify-media` against the last captures. The latter checks every recorded view, telemetry vector and audio cue on the playback engine. It does not compare pixels: visual changes need a new stepped capture.

Native headless canvas exports were unreliable on both machines in different ways. Copy the presented texture before the swapchain advances, pass the mapped pixels to WebCodecs, and explicitly mark full-range output in AVC and the MP4 container. The sound renderer uses the same cues and DSP as the worklet. Timing runs omit capture and encoding. Tile forecasts spend a bounded slice of frame time staging future patches, but the visible cover is always selected by position.

## Current state and next work

The run, map, test range, replay files, settings, pilot, inspection tools and evidence are in place. The highest-value next work is a session with an actual analog controller and skiers: tune edge break, leg release and POV spotting against physical feedback. The speed and direction sweep covers the registered takeoffs but not arbitrary side exits from a lip. See the [measured report](evidence/REPORT.md) for results and limitations.
