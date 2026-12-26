export type PointerKind = 'mouse' | 'pen' | 'touch' | string;

export function shouldIgnoreTouch(pointerType: PointerKind, activePointerTypes: PointerKind[]): boolean {
  return pointerType === 'touch' && activePointerTypes.includes('pen');
}

export function normalizePressure(pointerType: PointerKind, pressure: number): number {
  if (pointerType !== 'pen') return 1;
  return Math.max(0.03, Math.min(1, pressure || 0.03));
}

export function canContinueStroke(pointerId: number, drawingPointerId: number | null, gesturing: boolean, isDrawing: boolean): boolean {
  return !gesturing && isDrawing && drawingPointerId === pointerId;
}

export function getStrokeSteps(distance: number, brushSize: number, spacing: number): number {
  const safeDistance = Number.isFinite(distance) ? Math.max(0, distance) : 0;
  const safeStep = Math.max(1, (Number.isFinite(brushSize) ? brushSize : 1) * (Number.isFinite(spacing) ? spacing : 0.1));
  return Math.max(1, Math.ceil(safeDistance / safeStep));
}
