# Fall Line · field notes

## Range

Raw WebGPU, no engine or asset pipeline. Node's native TS erasure runs the same 240 Hz core as Vite. Metres; x across, y up, z down the mountain. The simulated point is the centre of mass; a driven unilateral suspension reaches for snow. The contact patch is projected vertically, with the body's lateral offset articulated in the pose. This is a reduced articulated model, not a finite element ski or a joint-by-joint human.

Curve request is geometric. The constrained reaction cancels across-edge gravity and supplies v²/R up to both the snow shear envelope and the inclination limit. Across the knee, attack angle and dissipative ploughing grow; the longitudinal component always costs energy. Ski bend stores work before partial restitution. Rate-sensitive legs do work by changing normal force at different phases of the roller. No forward pump impulse.

The 45° test measures distance divided by change of heading, not the radius parameter. The roller test compares with a tucked run as well as a standing one to separate drag from pumping. Chrome on the pinned ICD sometimes exposed a magenta headless canvas via `toDataURL`. The window was correct. Evidence uses a same-task GPU copy from the presented texture, not a screenshot.

## Flight

Resolve the vertical shoulder couple in the ski frame. Treat the body as an axisymmetric top: precession in world space and proper rotation in the moving frame, with separate posture-dependent axial and transverse inertias. Ski spotting is bounded relative motion, never feedback into whole-body angular momentum. Landing uses normal speed, angular mismatch, leg timing and surface tolerance. A crash releases two independently integrated skis; the body is a reduced tumbling mass, not a ragdoll solver.

The launch fixtures are continuous inputs (including the quarter-short controls), not rotations. A 25° lip above a 31° landing needs about 305° of backward rotation for a backflip because the surface supplies the remaining change of orientation. Measure the world-relative attitude at touchdown instead of asking for 360° around an unchanging horizontal axis. Cut back the approach under a matched cliff landing; an inclined plane extended uphill intersects the flight early.

## Mountain

An integral of continuously changing grade fixes the vertical. Seeded spines, channels and wind modify that surface. Each designed lip is paired with a receiving slope, then sampled again from the final terrain by the ballistic audit. The park has a controlled grade independent of the seed; its decks grow proportional to takeoff speed squared. Holding all decks at 20 m sent the second flight past its landing. The line pilot steers with the same intent as a player and never changes velocity directly.

At the mountain checkpoint the 1949 pilot reached the lake in 359 s without a fall. The first soak exposed a body still travelling fast enough to tumble over a second cliff. Snow now dissipates the sliding body's energy through a separate quadratic plough term. The contact check evaluates both sides of the ski underside against the analytic bed, not screen pixels.

## Snow and pose

Compaction and brushed pigment live in a sparse, world-fixed CPU atlas. A reversible journal records only changed texels. The simulation probes the old bed at the shovels; WebGPU uploads dirty tiles and displaces the local terrain, shades the cut and adds finer lines at the edges. Jumps are not decals. Near-snow mesh spacing is 12.5 cm; the deformation map has 6.25 cm cells. Both are approximations at the narrowest cuts.

The skier is a two-link IK solve in the simulated ski and torso frames, dressed in procedural lofts. Easing the pelvis between the supported and free COM frames removed a roughly half-metre jump in the upper body at the lip. Level-of-detail changes in the instanced forest start outside 100 m. Remaining at this checkpoint: lower-mountain geometry, replay tools, recordings and measured report.
