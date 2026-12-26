export type BrushType =
  | 'pencil' | 'ink' | 'paint' | 'watercolor' | 'airbrush'
  | 'charcoal' | 'pastel' | 'texture' | 'particle' | 'comic'
  | 'blend' | 'calligraphic' | 'round' | 'soft' | 'grainy' | 'textured'
  | 'spray' | 'marker' | 'flat' | 'dry';

export interface Brush {
  id: string;
  name: string;
  category: string;
  description: string;
  size: number;
  opacity: number;
  spacing: number;
  hardness: number;
  scatter: number;
  rotation: number;
  flow: number;
  type: BrushType;
  isEraser?: boolean;
  grain?: number;
  pressureMin?: number;
}

const CATEGORIES = {
  Basic: 10,
  Pencils: 20,
  Inking: 20,
  Painting: 20,
  Watercolour: 20,
  Airbrush: 15,
  'Charcoal and Pastel': 15,
  Textures: 20,
  'Nature and Particles': 20,
  'Comic and Special Effects': 20,
  'Blending and Artistic Tools': 30,
} as const;

const pencilNames = ['HB Graphite', '2B Soft Graphite', '4B Dark Pencil', '6B Heavy Graphite', 'Mechanical Fine', 'Mechanical Medium', 'Charcoal Pencil', 'Graphite Stick', 'Technical Pencil', 'Sketch Pencil', 'Shading Pencil', 'Detail Pencil', 'Soft Lead', 'Hard Lead', 'Colored Pencil Red', 'Colored Pencil Blue', 'Colored Pencil Green', 'Graphite Soft Edge', 'Precision Pencil', 'Artist Pencil'];
const inkNames = ['Fine Liner 0.1', 'Fine Liner 0.3', 'Fine Liner 0.5', 'Technical Pen', 'Brush Pen Soft', 'Brush Pen Hard', 'Calligraphy Nib', 'Fountain Pen', 'Marker Fine', 'Marker Bold', 'Ink Wash Thin', 'Ink Wash Thick', 'Ballpoint', 'Gel Pen', 'Dip Pen', 'Sumi Ink', 'China Marker', 'Permanent Marker', 'Felt Tip', 'Architect Pen'];
const paintNames = ['Round Brush', 'Flat Brush', 'Filbert', 'Fan Brush', 'Dry Brush', 'Oil Round', 'Oil Flat', 'Acrylic Soft', 'Acrylic Hard', 'Impasto', 'Scumble', 'Glaze', 'Bristle', 'Sable', 'Synthetic Round', 'Angular Brush', 'Rigger', 'Dagger', 'Mop Brush', 'Palette Knife'];
const wcNames = ['Wet on Wet', 'Dry Brush WC', 'Soft Wash', 'Hard Edge WC', 'Blooming', 'Granulating', 'Transparent WC', 'Opaque WC', 'Round WC', 'Flat WC', 'Mop WC', 'Squirrel', 'Detail WC', 'Sky Wash', 'Leaf Wash', 'Watercolour Pencil', 'Salt Texture', 'Splatter WC', 'Layered WC', 'Soft Edge WC'];
const airNames = ['Soft Airbrush', 'Hard Airbrush', 'Fine Spray', 'Wide Spray', 'Gradient Air', 'Detail Air', 'Soft Cloud', 'Mist', 'Spray Paint', 'Air Marker', 'Feather Air', 'Dense Air', 'Light Air', 'Heavy Air', 'Studio Airbrush'];
const charPastelNames = ['Compressed Charcoal', 'Willow Charcoal', 'Charcoal Stick', 'Soft Pastel', 'Hard Pastel', 'Pastel Pencil', 'Conté', 'Chalk', 'Soft Chalk', 'Oil Pastel', 'Wax Pastel', 'Charcoal Soft Edge', 'Pastel Grain', 'Dark Charcoal', 'Light Pastel'];
const textureNames = ['Paper Grain', 'Canvas Texture', 'Rough Paper', 'Smooth Paper', 'Crosshatch', 'Stipple', 'Scribble', 'Hatch', 'Dot Pattern', 'Line Pattern', 'Noise Texture', 'Grainy Fill', 'Scratched', 'Worn', 'Fabric', 'Wood Grain', 'Stone', 'Metal', 'Leather', 'Concrete'];
const natureNames = ['Leaves', 'Grass', 'Flowers', 'Stars', 'Snow', 'Rain', 'Bubbles', 'Dust', 'Sparks', 'Fireflies', 'Petals', 'Seeds', 'Clouds', 'Water Drops', 'Sand', 'Pebbles', 'Vines', 'Moss', 'Pollen', 'Mist Particles'];
const comicNames = ['Speed Lines', 'Impact Burst', 'Halftone', 'Screentone', 'Action Lines', 'Explosion', 'Sparkle', 'Glow', 'Shadow Hatch', 'Bold Outline', 'Thin Outline', 'Comic Marker', 'Crosshatch Comic', 'Stipple Shade', 'Ink Splash', 'Blood Spatter', 'Energy', 'Lightning', 'Stars Comic', 'Dots'];
const blendNames = ['Smudge Soft', 'Smudge Hard', 'Blur', 'Sharpen', 'Dodge', 'Burn', 'Sponge', 'Mixer', 'Blender', 'Soft Eraser', 'Hard Eraser', 'Background Eraser', 'Clone Soft', 'Clone Hard', 'Healing', 'Texture Mixer', 'Color Mixer', 'Opacity Mixer', 'Flow Blender', 'Pressure Blender', 'Soft Blend', 'Hard Blend', 'Circular Blend', 'Linear Blend', 'Radial Blend', 'Noise Blend', 'Grain Blend', 'Pastel Blend', 'Oil Blend', 'Water Blend'];

function generateBrushes(): Brush[] {
  const brushes: Brush[] = [];
  let id = 0;
  const add = (category: string, names: string[], type: BrushType | BrushType[], base: Partial<Brush>) => {
    names.forEach((name, i) => {
      const variation = (i % 5) / 5;
      const lowerName = name.toLowerCase();
      const selectedType: BrushType = lowerName.includes('soft eraser') ? 'soft' : lowerName.includes('eraser') ? 'round' : Array.isArray(type) ? type[i % type.length] : type;
      brushes.push({
        id: `b${id++}`,
        name,
        category,
        description: `${name} — ${selectedType} style`,
        size: base.size! + (i % 7) * 2,
        opacity: Math.min(1, (base.opacity || 0.8) + variation * 0.15),
        spacing: Math.max(0.02, (base.spacing || 0.1) + variation * 0.1),
        hardness: Math.min(1, Math.max(0, (base.hardness || 0.5) + (i % 3 - 1) * 0.15)),
        scatter: Math.max(0, (base.scatter || 0) + variation * 0.2),
        rotation: (i * 15) % 360,
        flow: Math.min(1, (base.flow || 0.8) + variation * 0.1),
        type: selectedType,
        isEraser: lowerName.includes('eraser') || undefined,
        grain: variation,
        pressureMin: 0.2 + variation * 0.3,
        ...base,
      });
    });
  };

  add('Basic', ['Pencil', 'Hard Round', 'Soft Round', 'Paint Brush', 'Flat Paint Brush', 'Marker', 'Spray Paint', 'Airbrush', 'Watercolour Wash', 'Eraser'], 'round', { size: 12, opacity: 1, spacing: 0.08, hardness: 0.85, scatter: 0, flow: 1 });
  const basic = brushes.slice(0, 10);
  const basicTypes: BrushType[] = ['pencil', 'round', 'soft', 'paint', 'flat', 'marker', 'spray', 'airbrush', 'watercolor', 'round'];
  const basicSettings: Partial<Brush>[] = [
    { size: 4, opacity: 0.9, spacing: 0.08, hardness: 0.55, scatter: 0.04, grain: 0.25 },
    { size: 12, opacity: 1, spacing: 0.06, hardness: 1, scatter: 0, flow: 1 },
    { size: 36, opacity: 0.75, spacing: 0.08, hardness: 0.08, scatter: 0, flow: 0.9 },
    { size: 24, opacity: 0.95, spacing: 0.06, hardness: 0.72, scatter: 0.08, flow: 0.9 },
    { size: 30, opacity: 0.9, spacing: 0.08, hardness: 0.85, scatter: 0.12, flow: 0.85 },
    { size: 18, opacity: 0.48, spacing: 0.05, hardness: 0.9, scatter: 0, flow: 0.7 },
    { size: 70, opacity: 0.85, spacing: 0.55, hardness: 0.05, scatter: 0.9, flow: 0.9 },
    { size: 70, opacity: 0.28, spacing: 0.18, hardness: 0.05, scatter: 0.1, flow: 0.7 },
    { size: 54, opacity: 0.3, spacing: 0.16, hardness: 0.08, scatter: 0.22, flow: 0.55 },
    { size: 24, opacity: 1, spacing: 0.06, hardness: 1, scatter: 0, flow: 1 },
  ];
  basic.forEach((brush, i) => { brush.type = basicTypes[i]; Object.assign(brush, basicSettings[i]); if (i === 9) brush.isEraser = true; });
  add('Pencils', pencilNames, ['pencil', 'grainy', 'charcoal'], { size: 4, opacity: 0.85, spacing: 0.08, hardness: 0.6, scatter: 0.05 });
  add('Inking', inkNames, ['ink', 'calligraphic', 'marker', 'round'], { size: 3, opacity: 1, spacing: 0.04, hardness: 0.95, scatter: 0 });
  add('Painting', paintNames, ['paint', 'flat', 'dry', 'round', 'marker'], { size: 20, opacity: 0.8, spacing: 0.12, hardness: 0.4, scatter: 0.05 });
  add('Watercolour', wcNames, ['watercolor', 'soft', 'paint', 'particle'], { size: 40, opacity: 0.35, spacing: 0.2, hardness: 0.1, scatter: 0.15 });
  add('Airbrush', airNames, ['airbrush', 'spray', 'soft'], { size: 50, opacity: 0.2, spacing: 0.35, hardness: 0.05, scatter: 0.1 });
  add('Charcoal and Pastel', charPastelNames, ['charcoal', 'pastel', 'dry', 'pencil'], { size: 16, opacity: 0.75, spacing: 0.15, hardness: 0.3, scatter: 0.12 });
  add('Textures', textureNames, ['texture', 'grainy', 'dry'], { size: 24, opacity: 0.6, spacing: 0.25, hardness: 0.4, scatter: 0.3 });
  add('Nature and Particles', natureNames, 'particle', { size: 18, opacity: 0.7, spacing: 0.4, hardness: 0.5, scatter: 0.5 });
  add('Comic and Special Effects', comicNames, 'comic', { size: 12, opacity: 0.9, spacing: 0.1, hardness: 0.8, scatter: 0.2 });
  add('Blending and Artistic Tools', blendNames, 'blend', { size: 30, opacity: 0.5, spacing: 0.15, hardness: 0.2, scatter: 0.08 });

  // Basic tools are first in the library; keep every named preset available.
  return brushes;
}

export const BRUSHES: Brush[] = generateBrushes();
export const BRUSH_CATEGORIES = Object.keys(CATEGORIES);


/** Stable pseudo-random values for brush thumbnails; unlike Math.random this
 * keeps every preview visually consistent when React re-renders the library. */
export function createBrushPreviewRandom(seed: string): () => number {
  let state = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    state ^= seed.charCodeAt(i);
    state = Math.imul(state, 16777619);
  }
  return () => {
    state += 0x6D2B79F5;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}
