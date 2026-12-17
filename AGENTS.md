# Repository Guidelines

## Project Overview

Fall Line is a single-player freeride skiing simulator built with TypeScript and raw WebGPU. Players control physical intent, not scripted tricks. Generate terrain, visuals and sound in code; don't add downloaded assets, scoring or gates.

## Architecture & Data Flow

- `index.html` loads `src/main.ts`, which wires browser services and passes terrain, drop and settings into `Session`. Keep the simulation runnable in Node without a DOM or GPU.
- `Clock` converts elapsed time to fixed 240 Hz ticks. Each tick, player input or pilot steering supplies an `Intent`. `Session.advance()` records or replays that intent and calls `Simulation.step()`. Camera and traces follow ticks; drawing, audio and UI updates follow frames.
- Use SI units: x across, y up, z downhill. Physics and rendering share the same terrain and deformable snow. Never steer by writing velocity directly.

## Key Directories

- `src/` contains the model and browser adapters; `src/render/` owns GPU passes, meshes and WGSL shaders.
- `test/` contains scenario tests and measurement helpers shared with `tools/`, which runs audits and browser captures.
- `evidence/` holds saved inputs, telemetry and measured results. Regeneration overwrites files here; use `.cache/` for scratch captures.

## Development Commands

```sh
npm ci                       # Install locked dependencies
npm run dev                  # Loopback Vite server only
npm run play                 # Launch isolated Chrome and server
npm run check                # Strict tsc --noEmit; no separate lint script
node --test test/snow.test.ts # Focused test
npm test                     # All test/*.test.ts, including the simulated 20-minute soak
npm run build                # Type-check, then build dist/ with relative URLs
```

## Code Conventions & Common Patterns

- Use two spaces, single quotes, no trailing semicolons, explicit `.ts` extensions and type-only imports. Use PascalCase for types/classes, camelCase for functions/fields and `HZ`/`DT` for timing.
- **Replace state vectors rather than mutating them.** `src/session.ts` stores shallow snapshots for rewind. Keep snow changes reversible through the journal in `src/snow.ts`.
- Keep ticks synchronous. Await browser I/O at the boundary; report fatal startup errors through `failure()` and recoverable errors through UI status.

## Important Files

- `src/sim.ts` and `src/flight.ts` handle contact, launch and landing. See `NOTES.md` for model assumptions.
- `src/config.ts` defines `ranges` for defaults, live controls and recording validation. `src/recording.ts` stores settings edits and Float64 inputs, not poses. Changing `HZ`, axis order in `src/control.ts` or the settings schema can invalidate `.ski` files.

## Runtime/Tooling Preferences

Use npm and Node 24+ with native TypeScript stripping. `tsconfig.json` requires erasable syntax. Serve builds over localhost or HTTPS. Chrome needs WebGPU; there is no WebGL fallback. Set `CHROME_PATH` if needed.

## Testing & QA

Use `node:test` and `node:assert/strict`. Cover observable outcomes with seeded scenarios and physical bounds. For replay changes, check rewind, branching and exact state across frame rates in `test/recording.test.ts`.

Regenerate tapes with `npm run record` after schema changes. For model changes, run `npm run numbers`, rebuild, then `npm run verify-media`. Browser tools use `dist/` and the `?step` harness in `src/main.ts`. Verification compares telemetry, not pixels. Inspect visual changes with `npm run capture -- local .cache/stills linked:follow:1.2 park:pov:3`. See `README.md` for the full capture workflow.
