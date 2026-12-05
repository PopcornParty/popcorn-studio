# Popcorn Studio

Professional browser-based digital art application inspired by Procreate.

## Features

- **200 distinct brushes** across 10 categories (Pencils, Inking, Painting, Watercolour, Airbrush, Charcoal & Pastel, Textures, Nature & Particles, Comic & FX, Blending Tools)
- Extensible brush engine with type-specific rendering (grain, soft gradients, particles, calligraphy, etc.)
- Editable brush settings: size, opacity, spacing, hardness, scatter, rotation, flow
- Brush previews, search, categories, favourites
- Professional layer system: create, rename, delete, duplicate, lock, visibility, opacity, blend modes (Normal/Multiply/Screen/Overlay/Darken/Lighten/etc.), merge down/visible, thumbnails
- Undo/Redo
- Full ColorStudio (HSV/SV square, harmony, palettes, eyedropper)
- Project gallery with IndexedDB
- Export to PNG/JPG
- Responsive mobile-first UI with bottom sheets, safe areas, large touch targets
- Zoom (wheel + buttons), fit canvas
- PWA support
- Dark professional interface

## Development

```bash
npm install
npm run dev
```

## Build & Deploy

Hosted on GitHub Pages. Push to main triggers automatic build and deploy.

## Known Limitations

- Multi-touch pinch-zoom / two-finger rotate is partial (CSS transform + wheel supported)
- Layer reorder is currently via array order (drag-and-drop coming)
- Selection/transform tools, full animation timeline, and time-lapse recording are not yet implemented
- Brush uniqueness is based on type + parameter variation with distinct rendering paths; not every brush has a completely unique shader
- Pressure sensitivity depends on browser/stylus support
- Large canvases may have performance limits

This is a functional professional core with a real 200-brush library and working layer system.
