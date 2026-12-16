---
name: Fall Line
description: Freeride skiing in low alpine light, with compact instruments at the edge of the frame.
colors:
  sun: "#ffba54"
  sun-hover: "#ffd18b"
  sun-text: "#19212c"
  readout: "#ffcf82"
  focus: "#88eaf0"
  descent: "#ea5323"
  ink: "#101e2def"
  header: "#112030"
  snow: "#f2f6f9"
  light: "#c1d5e3"
  rule: "#4f6479"
  row-rule: "#9db4cb3b"
  hover: "#43627b80"
  field: "#243849"
  map-action: "#36556e"
  map-hover: "#49728f"
typography:
  title:
    fontFamily: "ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.38rem"
    fontWeight: 640
    letterSpacing: "-.022em"
    lineHeight: 1.45
  body:
    fontFamily: "ui-sans-serif, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.45
  label:
    fontFamily: "ui-sans-serif, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 560
    lineHeight: 1.45
  keycap:
    fontFamily: "system-ui, sans-serif"
    fontSize: ".79rem"
    fontWeight: 600
    lineHeight: 1.5
  telemetry:
    fontFamily: "ui-monospace, monospace"
    fontSize: ".8rem"
    fontWeight: 570
    lineHeight: 1.45
rounded:
  field: "3px"
  keycap: "4px"
  shell: "5px"
spacing:
  tight: ".42rem"
  button-gap: ".66rem"
  standard: "1rem"
  column: "1.2rem"
  inset: "20px"
  compact-inset: "10px"
components:
  button-drop:
    backgroundColor: "{colors.sun}"
    textColor: "{colors.sun-text}"
    typography: "{typography.label}"
    padding: ".93rem 1.13rem"
  button-drop-hover:
    backgroundColor: "{colors.sun-hover}"
  button-tool:
    textColor: "{colors.snow}"
    typography: "{typography.label}"
    padding: ".93rem 1.13rem"
  button-tool-hover:
    backgroundColor: "{colors.hover}"
    textColor: "white"
  button-map:
    backgroundColor: "{colors.map-action}"
    textColor: "{colors.snow}"
    rounded: "{rounded.field}"
    padding: ".44rem"
  button-map-hover:
    backgroundColor: "{colors.map-hover}"
  button-line:
    width: "100%"
    padding: ".52rem 0"
  cue:
    backgroundColor: "{colors.ink}"
    rounded: "{rounded.shell}"
  keycap:
    typography: "{typography.keycap}"
    rounded: "{rounded.keycap}"
    padding: "0 .28rem"
  panel:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.snow}"
    rounded: "{rounded.shell}"
    padding: "0 1.36rem 1.4rem"
  select:
    backgroundColor: "{colors.field}"
    rounded: "{rounded.field}"
    padding: ".52rem .65rem"
  seed:
    backgroundColor: "#273c50"
    rounded: "2px"
    padding: ".41rem .54rem"
  tuning-row:
    textColor: "{colors.light}"
  telemetry:
    backgroundColor: "{colors.ink}"
    rounded: "{rounded.shell}"
    padding: ".98rem 1.1rem"
  telemetry-value:
    textColor: "{colors.readout}"
    typography: "{typography.telemetry}"
  status:
    backgroundColor: "{colors.ink}"
    rounded: "{rounded.shell}"
    padding: ".42rem .86rem"
---

# Design System: Fall Line

## Overview

**Creative North Star: "The Skier’s Field Notes"**

Low sun casts long blue shadows across the snow. Dark rock frames the descent and distant ridges fade into haze. The skier’s vermilion shell stands out in follow view. In POV, the same sleeves, dark gloves and bright ski tips frame the snow ahead.

The tools read like notes in the margin of a freeride film. A short instruction, a key or a number sits on dark slate. When the skier drops in, the controls leave the frame.

**Key Characteristics:**
- Warm light on snow, cool shade and a clear view downhill.
- One amber start action beside quiet tool labels.
- Compact, ruled rows with values aligned on the right.

## Colors

The tools borrow the blues of shaded snow and the warmth of the low sun.

### Primary
- **Sun** fills Drop in and Continue under dark lettering. A lighter amber marks hover. Smaller touches pick out native controls, the map prompt and file feedback. Pale amber distinguishes live telemetry.

### Secondary
- **Glacial cyan** marks keyboard focus and text selection.

### Tertiary
- **Descent orange** traces the main route over shaded relief. An outlined gold dot marks the skier.

### Neutral
- **Ink** backs overlays. A solid header keeps scrolling text out of the title. Snow white carries actions and headings, pale blue carries explanations and row labels.
- **Slate** separates fields, map actions and hover states. Strong rules divide actions, faint ones divide readings.

**The Sun Rule.** Reserve the solid amber button for entering or resuming a run. Map actions stay blue.

## Typography

**Body and labels:** UI sans with system and generic sans fallbacks. **Telemetry values:** UI monospace with a generic monospace fallback.

- **Title** (640, 1.38rem) heads the tool panel. Section headings stay at body size (1rem) in bold.
- **Body** (400, 15px/1.45) sets the base. Controls pair lighter-colored labels with stronger answers (.91rem, 570 for answers).
- **Labels** (560, 14px) use sentence case. Keycaps (600, .79rem/1.5) show the actual key name. Settings labels (.89rem) sit beside white outputs.
- **Telemetry** (.8rem) keeps labels in sans and values in mono. Map names use semibold canvas text (600, 13px) with a dark outline.

**The Right Edge Rule.** Align bindings and changing values to the right. Use tabular figures so updates hold their column.

## Layout

The canvas fills the viewport (100vw × 100dvh). The cue and notices sit at lower left, inset by clamp(16px, 3vw, 50px) horizontally and clamp(18px, 4vh, 54px) vertically. A short mode label sits at top center (18px down).

Tools dock at top right and telemetry at top left (20px insets). Width caps are 25.5rem for tools, 19rem for telemetry and 44rem for the map. Panels scroll internally. The map splits relief and controls (1.5fr to 1fr, 11rem minimum for controls, 1.2rem gap). Its controls stack tightly (.42rem gap).

- **At 680px and below**, stretch the cue between 12px side insets, 16px above the bottom. Hide its keycaps, reduce labels to .82rem and share the row. Move the tool panel to 10px insets and hide telemetry while it is open.
- **At 535px and below**, stack the map above its controls and leave 10px on either side.

## Elevation & Depth

One soft shadow (`0 7px 24px rgb(0 0 0 / .18)`) separates the cue, notices, status and panels from bright terrain. The scene shows faintly through ink. Inside a panel, fields change tone and rows share hairlines.

**The Single Shadow Rule.** Lift the whole instrument. Keep the controls inside it flat.

## Shapes

Clip the cue as a single strip with gently rounded outer corners (5px), shared by panels and notices. Keep joins square. Round keycaps (4px), selects, map buttons and relief (3px) and the seed field (2px). Use fine borders (1px) on keys, selects and row divisions.

## Components

### Cue and buttons
A small solid play triangle leads Drop in or Continue. Controls, Map and Settings sit directly on ink. Show this strip while waiting or paused, hide it when a tool opens, and hide both strip and pointer during a run. Shortcuts sit inside outlined keycaps.

Tool buttons and selects turn white over a slate wash on hover. Map buttons lighten their fill. A press turns ordinary button text amber. Keyboard focus draws a cyan outline (2px, offset −2px). State changes are immediate.

### Tool panel
A sticky title and SVG close button sit above one scrolling section. Opening moves focus to Close, closing returns it to the slope. Controls pairs actions with bindings, then groups Save run and Open run between rules.

### Settings
A group selector precedes full-width native sliders with a label and value above each track. Binary settings use checkboxes. Replay locks recorded physics controls and their reset action, with an explanation above the rows.

### Relief map
Shade terrain by slope and trace contours at 100 m intervals. Dark triangles with light outlines mark takeoffs. A crosshair updates the zone and altitude beside the map. Pair point selection with a zone selector, a numeric seed and left-aligned test lines.

### Status and telemetry
A brief mode name such as Pilot sits alone. Notices use the cue corner, with wrapped, scrollable error text. Optional telemetry pairs each reading with its unit where applicable. The Tune shortcut opens settings.

## Do's and Don'ts

### Do:
- **Do** leave the snow ahead visible in both cameras.
- **Do** pair shortcut names with their actions and numbers with their units.

### Don't:
- **Don't** put a title screen or menu between the skier and the first input.
- **Don't** turn telemetry into a permanent HUD or add a score.
