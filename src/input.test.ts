import { describe, expect, it } from 'vitest';
import { BRUSHES, BRUSH_CATEGORIES, createBrushPreviewRandom } from './brushes';
import { canContinueStroke, getStrokeSteps, invertCanvasPoint, normalizePressure, shouldIgnoreTouch } from './input';

describe('brush library', () => {
  it('has a dedicated Basic section with the expected everyday tools', () => {
    expect(BRUSH_CATEGORIES[0]).toBe('Basic');
    const names = BRUSHES.filter(b => b.category === 'Basic').map(b => b.name);
    for (const name of ['Pencil', 'Hard Round', 'Soft Round', 'Paint Brush', 'Flat Paint Brush', 'Marker', 'Spray Paint', 'Airbrush', 'Watercolour Wash', 'Eraser']) {
      expect(names).toContain(name);
    }
  });

  it('keeps brush identifiers unique and exposes genuinely varied rendering types', () => {
    expect(new Set(BRUSHES.map(b => b.id)).size).toBe(BRUSHES.length);
    expect(BRUSHES.length).toBeGreaterThanOrEqual(210);
    expect(new Set(BRUSHES.map(b => b.type)).size).toBeGreaterThanOrEqual(10);
  });

  it('gives the Basic tools different rendering types', () => {
    const basic = (name: string) => BRUSHES.find(b => b.name === name && b.category === 'Basic');
    expect(basic('Paint Brush')?.type).toBe('paint');
    expect(basic('Flat Paint Brush')?.type).toBe('flat');
    expect(basic('Spray Paint')?.type).toBe('spray');
    expect(basic('Airbrush')?.type).toBe('airbrush');
    expect(basic('Watercolour Wash')?.type).toBe('watercolor');
  });

  it('marks all named eraser presets as erasers', () => {
    const erasers = BRUSHES.filter(b => b.name.toLowerCase().includes('eraser'));
    expect(erasers.length).toBeGreaterThan(1);
    expect(erasers.every(b => b.isEraser)).toBe(true);
    expect(erasers.find(b => b.name === 'Soft Eraser')?.type).toBe('soft');
  });
});

describe('drawing input', () => {
  it('allows finger drawing unless an Apple Pencil is currently active', () => {
    expect(shouldIgnoreTouch('touch', [])).toBe(false);
    expect(shouldIgnoreTouch('touch', ['pen'])).toBe(true);
    expect(shouldIgnoreTouch('touch', ['touch', 'pen'])).toBe(true);
    expect(shouldIgnoreTouch('pen', ['touch'])).toBe(false);
    expect(shouldIgnoreTouch('mouse', ['pen'])).toBe(false);
  });

  it('uses full brush pressure for fingers and mouse, and pen pressure for Pencil', () => {
    expect(normalizePressure('touch', 0.2)).toBe(1);
    expect(normalizePressure('mouse', 0)).toBe(1);
    expect(normalizePressure('pen', 0.7)).toBe(0.7);
    expect(normalizePressure('pen', 0)).toBe(0.03);
  });

  it('stops a stroke during a two-pointer gesture and ignores other pointers', () => {
    expect(canContinueStroke(4, 4, false, true)).toBe(true);
    expect(canContinueStroke(4, 4, true, true)).toBe(false);
    expect(canContinueStroke(5, 4, false, true)).toBe(false);
    expect(canContinueStroke(4, 4, false, false)).toBe(false);
  });

  it('calculates safe, gap-resistant interpolation steps', () => {
    expect(getStrokeSteps(0, 20, 0.1)).toBe(1);
    expect(getStrokeSteps(100, 20, 0.1)).toBe(50);
    expect(getStrokeSteps(100, 0, 0.1)).toBe(100);
    expect(getStrokeSteps(-1, 20, 0.1)).toBe(1);
  });
});

describe('canvas coordinate transforms', () => {
  it('maps untransformed canvas coordinates unchanged', () => {
    expect(invertCanvasPoint(12, -8, 1, 0, 0, 1)).toEqual({ x: 12, y: -8 });
  });

  it('undoes zoom without applying pan translation twice', () => {
    expect(invertCanvasPoint(30, 18, 2, 0, 0, 2)).toEqual({ x: 15, y: 9 });
  });

  it('undoes rotation and non-uniform scale', () => {
    const point = invertCanvasPoint(0, 20, 0, 2, -3, 0);
    expect(point.x).toBeCloseTo(10);
    expect(point.y).toBeCloseTo(0);
  });
});


describe('brush preview randomness', () => {
  it('produces repeatable thumbnail texture for the same brush', () => {
    const first = createBrushPreviewRandom('brush-pencil');
    const second = createBrushPreviewRandom('brush-pencil');
    expect(Array.from({ length: 12 }, first)).toEqual(Array.from({ length: 12 }, second));
  });

  it('keeps different brushes visually distinct', () => {
    const first = createBrushPreviewRandom('brush-pencil');
    const second = createBrushPreviewRandom('brush-spray');
    expect(Array.from({ length: 8 }, first)).not.toEqual(Array.from({ length: 8 }, second));
  });
});
