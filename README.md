# Popcorn Studio

Professional browser-based digital art application.

## Features

### Drawing
- 210 brushes across 11 categories with type-specific rendering (pencil grain, ink, paint, watercolour, airbrush, particles, blend, etc.)
- Brush settings: size, opacity, spacing, hardness, scatter, rotation, flow
- Pressure sensitivity where the browser supports it (including Apple Pencil in compatible Safari versions)
- Professional ColorStudio (HSV, palettes, harmony, eyedropper)
- Two-finger pinch-zoom, pan, and rotation
- Undo / Redo

### iPad & Apple Pencil
- Apple Pencil pressure-aware brush size and opacity where Safari exposes pen pressure
- Single-finger drawing with two-finger navigation; Apple Pencil input takes priority over palm contacts
- Touch-first floating toolbar with quick brush / eraser / eyedropper, undo / redo, colour, brush size, and opacity
- Transform-aware stroke coordinates while zooming, panning, and rotating
- iPad safe-area spacing and tablet-sized controls; desktop and phone layouts remain responsive

### Layers
- Multiple layers with opacity, blend modes, visibility, lock
- Drag-and-drop reorder, duplicate, merge, thumbnails
- Drawing affects only the selected layer

### Selection & Transform
- Rectangular, elliptical, and freehand lasso selection
- Select All, clear selection, copy / cut / paste / paste as new layer
- Transform: move, scale, rotate, flip with confirm / cancel

### Animation
- Timeline with frame thumbnails
- Add, duplicate, delete, select frames
- Per-frame duration, FPS, loop, play / pause
- Onion skin with colour tints (previous red, next blue)
- GIF export and PNG sequence export
- Full animation project persistence in IndexedDB

### Projects & Safety
- IndexedDB gallery for ordinary drawings and animations
- Manual save + debounced autosave after strokes
- Save status indicator and unsaved-changes warning on leave
- Time-lapse recording of strokes (snapshots on pointer-up) with replay and project persistence

### Interface
- Dark professional theme with grouped file, tools, selection, transform, animation, and view controls
- Mobile-first bottom sheets, safe-area support, large touch targets
- PWA-ready

## Development

```bash
npm install
npm run dev
npm test
```

## Build & Deploy

Push to `main` triggers GitHub Actions to build and deploy to GitHub Pages.

Live site: https://popcornparty.github.io/popcorn-studio/

## Export formats
- PNG / JPG (project)
- GIF (animation)
- PNG sequence (animation frames)
- Time-lapse snapshots (stored with project)

## Known limitations
- Brush presets use distinct procedural rendering families; they are not 210 separately hand-coded physical paint simulations
- Full on-canvas transform handles are button-driven
- Select All / Invert / Expand / Contract / Feather are partial
- Time-lapse records stroke-end snapshots rather than every pointer event
- Animated WebP and video export not implemented
- Smudge and blend presets are stylized canvas effects rather than physically simulated paint mixing
- Large canvases can be memory-heavy

This is a functional professional core suitable for real drawing and simple animation.
