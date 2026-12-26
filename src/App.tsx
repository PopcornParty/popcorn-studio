import { useState, useRef, useEffect, useCallback } from 'react';
import './App.css';
import { ColorStudio } from './ColorStudio';
import { GIFEncoder, quantize, applyPalette } from 'gifenc';

interface Layer { id: string; name: string; visible: boolean; opacity: number; blendMode: GlobalCompositeOperation; canvas: HTMLCanvasElement; locked: boolean; }
interface HistoryEntry { layerId: string; dataURL: string; }
interface Project {
  id: string; name: string; width: number; height: number;
  layers: { id: string; name: string; visible: boolean; opacity: number; blendMode: string; dataURL: string; locked: boolean }[];
  thumbnail: string; updatedAt: number; createdAt: number;
  isAnimation?: boolean;
  frames?: { id: string; dataURL: string; duration: number }[];
  fps?: number;
  onion?: boolean;
  onionOpacity?: number;
  currentFrame?: number;
  timelapse?: {t: number; dataURL: string}[];
}
import { BRUSHES, BRUSH_CATEGORIES, createBrushPreviewRandom, type Brush } from './brushes';
import { canContinueStroke, getStrokeSteps, invertCanvasPoint, normalizePressure, shouldIgnoreTouch } from './input';

const CATEGORIES = ['All', ...BRUSH_CATEGORIES];
const PRESETS = [{ name: 'Square', w: 1024, h: 1024 }, { name: 'Portrait', w: 1080, h: 1920 }, { name: 'Landscape', w: 1920, h: 1080 }, { name: '1080p', w: 1920, h: 1080 }];

const DB_NAME = 'PopcornStudioDB';
const STORE = 'projects';

const openDB = (): Promise<IDBDatabase> => new Promise((resolve, reject) => {
  const req = indexedDB.open(DB_NAME, 1);
  req.onupgradeneeded = (e) => { const db = (e.target as IDBOpenDBRequest).result; if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'id' }); };
  req.onsuccess = () => resolve(req.result);
  req.onerror = () => reject(req.error);
});

async function loadAllProjects(): Promise<Project[]> {
  const db = await openDB();
  return new Promise((resolve) => { const tx = db.transaction(STORE, 'readonly'); const req = tx.objectStore(STORE).getAll(); req.onsuccess = () => resolve(req.result || []); req.onerror = () => resolve([]); });
}

async function saveProject(p: Project) {
  const db = await openDB();
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(p);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Project save failed'));
    tx.onabort = () => reject(tx.error || new Error('Project save was cancelled'));
  });
}

async function deleteProject(id: string) {
  const db = await openDB();
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Project delete failed'));
    tx.onabort = () => reject(tx.error || new Error('Project delete was cancelled'));
  });
}

function App() {
  const [view, setView] = useState<'home' | 'draw'>('home');
  const [projects, setProjects] = useState<Project[]>([]);
  const [currentProject, setCurrentProject] = useState<Project | null>(null);
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<'recent' | 'name' | 'created'>('recent');
  const [showNew, setShowNew] = useState(false);
  const [newName, setNewName] = useState('Untitled');
  const [newW, setNewW] = useState(1024);
  const [newH, setNewH] = useState(1024);
  const [newBg, setNewBg] = useState('#ffffff');
  const [transparent, setTransparent] = useState(false);
  const [layers, setLayers] = useState<Layer[]>([]);
  const [activeLayerId, setActiveLayerId] = useState('');
  const [tool, setTool] = useState<'brush' | 'eraser' | 'picker'>('brush');
  const [selectedBrush, setSelectedBrush] = useState<Brush>(BRUSHES[0]);
  const [brushSize, setBrushSize] = useState(BRUSHES[0].size);
  const [opacity, setOpacity] = useState(BRUSHES[0].opacity);
  const [brushSpacing, setBrushSpacing] = useState(BRUSHES[0].spacing);
  const [brushHardness, setBrushHardness] = useState(BRUSHES[0].hardness);
  const [brushScatter, setBrushScatter] = useState(BRUSHES[0].scatter);
  const [brushRotation, setBrushRotation] = useState(BRUSHES[0].rotation || 0);
  const [brushFlow, setBrushFlow] = useState(BRUSHES[0].flow || 1);
  const [favoriteBrushes, setFavoriteBrushes] = useState<string[]>([]);
  const [recentBrushes, setRecentBrushes] = useState<string[]>([]);
  const [color, setColor] = useState('#000000');
  const [alpha, setAlpha] = useState(1);
  const [category, setCategory] = useState('Basic');
  const [brushSearch, setBrushSearch] = useState('');
  const [leftOpen, setLeftOpen] = useState(false);
  const [rightOpen, setRightOpen] = useState(false);
  const [colorOpen, setColorOpen] = useState(false);
  const [saveStatus, setSaveStatus] = useState('Saved');
  const [canvasSize, setCanvasSize] = useState({ w: 0, h: 0 });
  const [dirty, setDirty] = useState(false);
  const autosaveTimer = useRef<number | null>(null);
  const [recording, setRecording] = useState(false);
  const [timelapse, setTimelapse] = useState<{t: number; dataURL: string}[]>([]);
  const [replayIndex, setReplayIndex] = useState(0);
  const [replaySpeed, setReplaySpeed] = useState(1);
  const [isDrawing, setIsDrawing] = useState(false);
  const [recentColors, setRecentColors] = useState<string[]>([]);
  const [favoriteColors, setFavoriteColors] = useState<string[]>(['#ff6b35', '#000000', '#ffffff']);
  const [undoStack, setUndoStack] = useState<HistoryEntry[]>([]);
  const [redoStack, setRedoStack] = useState<HistoryEntry[]>([]);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [rotation, setRotation] = useState(0);
  const pointers = useRef<Map<number, {x: number; y: number; type: string}>>(new Map());
  const gestureStart = useRef<{ dist: number; angle: number; mid: {x:number;y:number}; zoom: number; rot: number; pan: {x:number;y:number} } | null>(null);
  const isGesturing = useRef(false);
  const selectionPath = useRef<{x:number;y:number}[]>([]);
  const [selection, setSelection] = useState<{type: 'rect'|'ellipse'|'lasso'; path: {x:number;y:number}[]; bounds?: {x:number;y:number;w:number;h:number}} | null>(null);
  const [selectTool, setSelectTool] = useState<'none'|'rect'|'ellipse'|'lasso'>('none');
  const [transformMode, setTransformMode] = useState(false);
  const [transformState, setTransformState] = useState({ x: 0, y: 0, scaleX: 1, scaleY: 1, rot: 0, flipH: false, flipV: false });
  const transformCanvas = useRef<HTMLCanvasElement | null>(null);
  const originalPixels = useRef<ImageData | null>(null);
  const clipboard = useRef<HTMLCanvasElement | null>(null);
  const [animMode, setAnimMode] = useState(false);
  const [frames, setFrames] = useState<{id: string; canvas: HTMLCanvasElement; duration: number}[]>([]);
  const [currentFrame, setCurrentFrame] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [fps, setFps] = useState(12);
  const [loop, setLoop] = useState(true);
  const [onion, setOnion] = useState(false);
  const [onionOpacity, setOnionOpacity] = useState(0.4);
  const playRef = useRef<number | null>(null);
  const [dragLayerId, setDragLayerId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const lastPoint = useRef<{ x: number; y: number } | null>(null);
  const currentProjectId = useRef<string | null>(null);
  const drawingPointerId = useRef<number | null>(null);
  // Keep Pencil priority independent of the transient pointer map: iPadOS can
  // deliver palm/finger contacts while a Pencil stroke is active.
  const activePenPointers = useRef<Set<number>>(new Set());

  const refreshProjects = useCallback(async () => { try { const all = await loadAllProjects(); setProjects(all.sort((a, b) => b.updatedAt - a.updatedAt)); } catch { setSaveStatus('Storage unavailable'); } }, []);
  useEffect(() => { refreshProjects(); }, [refreshProjects]);
  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => { if (dirty) { e.preventDefault(); e.returnValue = ''; } };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [dirty]);

  const createLayer = (name: string, w: number, h: number, fill?: string) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const ctx = c.getContext('2d')!; if (fill) { ctx.fillStyle = fill; ctx.fillRect(0, 0, w, h); }
    return { id: crypto.randomUUID(), name, visible: true, opacity: 1, blendMode: 'source-over' as GlobalCompositeOperation, canvas: c, locked: false };
  };

  const composite = useCallback(() => {
    const main = canvasRef.current; if (!main) return;
    const ctx = main.getContext('2d')!;
    ctx.clearRect(0, 0, main.width, main.height);
    layers.forEach(l => { if (!l.visible) return; ctx.globalAlpha = l.opacity; ctx.globalCompositeOperation = l.blendMode; ctx.drawImage(l.canvas, 0, 0); });
    if (animMode && onion && frames.length > 1) {
      const prev = frames[currentFrame - 1];
      const next = frames[currentFrame + 1];
      if (prev) {
        ctx.save();
        ctx.globalAlpha = onionOpacity * 0.55;
        ctx.drawImage(prev.canvas, 0, 0);
        ctx.globalCompositeOperation = 'source-atop';
        ctx.fillStyle = 'rgba(255, 100, 100, 0.35)';
        ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
        ctx.restore();
      }
      if (next) {
        ctx.save();
        ctx.globalAlpha = onionOpacity * 0.4;
        ctx.drawImage(next.canvas, 0, 0);
        ctx.globalCompositeOperation = 'source-atop';
        ctx.fillStyle = 'rgba(100, 150, 255, 0.35)';
        ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }, [layers, animMode, onion, frames, currentFrame, onionOpacity]);
  useEffect(() => { composite(); }, [layers, composite]);
  useEffect(() => { if (canvasRef.current && canvasSize.w > 0 && canvasSize.h > 0) composite(); }, [canvasSize, composite]);
  useEffect(() => {
    if (!playing || frames.length === 0) {
      if (playRef.current) cancelAnimationFrame(playRef.current);
      return;
    }
    let idx = currentFrame;
    let last = performance.now();
    const tick = (now: number) => {
      if (now - last > (frames[idx]?.duration || 100)) {
        idx = (idx + 1) % frames.length;
        if (!loop && idx === 0) { setPlaying(false); return; }
        selectFrame(idx);
        last = now;
      }
      playRef.current = requestAnimationFrame(tick);
    };
    playRef.current = requestAnimationFrame(tick);
    return () => { if (playRef.current) cancelAnimationFrame(playRef.current); };
  }, [playing, frames, loop]);


  const getActive = () => layers.find(l => l.id === activeLayerId);

  const pushUndo = () => {
    const layer = getActive();
    if (!layer) return;
    setUndoStack(prev => [...prev.slice(-19), { layerId: layer.id, dataURL: layer.canvas.toDataURL() }]);
    setRedoStack([]);
  };
  const restoreHistoryEntry = (entry: HistoryEntry, layer: Layer) => {
    const img = new Image();
    img.onload = () => {
      const ctx = layer.canvas.getContext('2d')!;
      ctx.clearRect(0, 0, layer.canvas.width, layer.canvas.height);
      ctx.drawImage(img, 0, 0);
      composite();
    };
    img.src = entry.dataURL;
  };
  const undo = () => {
    if (undoStack.length === 0) return;
    const entry = undoStack[undoStack.length - 1];
    const layer = layers.find(item => item.id === entry.layerId);
    setUndoStack(stack => stack.slice(0, -1));
    if (!layer) return;
    setRedoStack(prev => [...prev, { layerId: layer.id, dataURL: layer.canvas.toDataURL() }]);
    if (activeLayerId !== layer.id) setActiveLayerId(layer.id);
    restoreHistoryEntry(entry, layer);
  };
  const redo = () => {
    if (redoStack.length === 0) return;
    const entry = redoStack[redoStack.length - 1];
    const layer = layers.find(item => item.id === entry.layerId);
    setRedoStack(stack => stack.slice(0, -1));
    if (!layer) return;
    setUndoStack(prev => [...prev, { layerId: layer.id, dataURL: layer.canvas.toDataURL() }]);
    if (activeLayerId !== layer.id) setActiveLayerId(layer.id);
    restoreHistoryEntry(entry, layer);
  };

  const drawStamp = (ctx: CanvasRenderingContext2D, x: number, y: number, brush: Brush, size: number, op: number, col: string, pressure = 1) => {
    const p = Math.max(0.03, Math.min(1, pressure));
    const s = Math.max(0.5, size * (0.2 + p * 0.8));
    const strength = Math.max(0, Math.min(1, op * (0.4 + p * 0.6) * (brush.flow ?? 1) * alpha));
    const type = brush.type;
    const erasing = tool === 'eraser';
    ctx.save();
    ctx.globalAlpha = strength;
    ctx.globalCompositeOperation = erasing ? 'destination-out' : 'source-over';
    ctx.fillStyle = col;
    ctx.strokeStyle = col;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (erasing && type === 'soft') {
      const gradient = ctx.createRadialGradient(x, y, 0, x, y, s / 2);
      gradient.addColorStop(0, 'rgba(0,0,0,1)'); gradient.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = gradient; ctx.beginPath(); ctx.arc(x, y, s / 2, 0, Math.PI * 2); ctx.fill();
    } else if (erasing || type === 'round' || type === 'ink') {
      ctx.beginPath(); ctx.arc(x, y, s / 2, 0, Math.PI * 2); ctx.fill();
    } else if (type === 'calligraphic') {
      ctx.translate(x, y);
      ctx.rotate((brush.rotation || 0) * Math.PI / 180);
      ctx.beginPath(); ctx.ellipse(0, 0, s * 0.62, s * 0.19, 0, 0, Math.PI * 2); ctx.fill();
    } else if (type === 'flat') {
      ctx.translate(x, y);
      ctx.rotate((brush.rotation || 28) * Math.PI / 180);
      ctx.beginPath(); ctx.roundRect(-s * 0.48, -s * 0.19, s * 0.96, s * 0.38, s * 0.08); ctx.fill();
      for (let i = -3; i <= 3; i++) {
        ctx.globalAlpha = strength * 0.32;
        ctx.fillRect(i * s * 0.105, -s * 0.17, Math.max(0.6, s * 0.018), s * 0.34);
      }
    } else if (type === 'marker') {
      ctx.globalCompositeOperation = erasing ? 'destination-out' : 'multiply';
      ctx.globalAlpha = strength * 0.62;
      ctx.translate(x, y);
      ctx.rotate((brush.rotation || 0) * Math.PI / 180);
      ctx.beginPath(); ctx.roundRect(-s * 0.46, -s * 0.3, s * 0.92, s * 0.6, s * 0.12); ctx.fill();
    } else if (type === 'spray') {
      const count = Math.max(18, Math.min(110, Math.round(s * (brush.scatter || 0.7) * 1.8)));
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const radius = Math.sqrt(Math.random()) * s * 0.72;
        const dot = Math.max(0.45, s * (0.008 + Math.random() * 0.018));
        ctx.globalAlpha = strength * (0.18 + Math.random() * 0.62);
        ctx.beginPath(); ctx.arc(x + Math.cos(angle) * radius, y + Math.sin(angle) * radius, dot, 0, Math.PI * 2); ctx.fill();
      }
    } else if (type === 'airbrush' || type === 'soft') {
      const g = ctx.createRadialGradient(x, y, 0, x, y, s / 2);
      g.addColorStop(0, col); g.addColorStop(Math.max(0.05, brush.hardness || 0.08), col); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.globalAlpha = strength;
      ctx.beginPath(); ctx.arc(x, y, s / 2, 0, Math.PI * 2); ctx.fill();
    } else if (type === 'watercolor') {
      ctx.globalAlpha = strength * 0.22;
      for (let i = 0; i < 5; i++) {
        const a = Math.random() * Math.PI * 2;
        const r = Math.random() * s * 0.24;
        const rx = s * (0.24 + Math.random() * 0.2);
        const ry = s * (0.2 + Math.random() * 0.2);
        ctx.beginPath(); ctx.ellipse(x + Math.cos(a) * r, y + Math.sin(a) * r, rx, ry, a, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = strength * 0.12;
      ctx.beginPath(); ctx.arc(x, y, s * 0.53, 0, Math.PI * 2); ctx.strokeStyle = col; ctx.lineWidth = Math.max(1, s * 0.025); ctx.stroke();
    } else if (type === 'paint') {
      ctx.globalAlpha = strength * 0.8;
      ctx.beginPath(); ctx.arc(x, y, s * 0.43, 0, Math.PI * 2); ctx.fill();
      for (let i = 0; i < 9; i++) {
        const offset = (i - 4) * s * 0.085;
        ctx.globalAlpha = strength * (0.28 + Math.random() * 0.28);
        ctx.lineWidth = Math.max(1, s * (0.035 + Math.random() * 0.025));
        ctx.beginPath(); ctx.moveTo(x + offset, y - s * 0.38); ctx.lineTo(x + offset + (Math.random() - 0.5) * s * 0.08, y + s * 0.38); ctx.stroke();
      }
    } else if (type === 'dry' || type === 'pencil' || type === 'grainy' || type === 'charcoal' || type === 'pastel') {
      const count = type === 'dry' ? 13 : 7 + Math.floor((brush.grain || 0.2) * 14);
      for (let i = 0; i < count; i++) {
        const ox = (Math.random() - 0.5) * s * (type === 'dry' ? 0.9 : 0.62);
        const oy = (Math.random() - 0.5) * s * 0.6;
        ctx.globalAlpha = strength * (0.18 + Math.random() * (type === 'pencil' ? 0.42 : 0.72));
        if (type === 'dry') {
          ctx.lineWidth = Math.max(0.5, s * (0.012 + Math.random() * 0.025));
          ctx.beginPath(); ctx.moveTo(x + ox, y + oy - s * 0.38); ctx.lineTo(x + ox + s * 0.12, y + oy + s * 0.38); ctx.stroke();
        } else {
          ctx.beginPath(); ctx.arc(x + ox, y + oy, Math.max(0.35, s * (0.025 + Math.random() * 0.075)), 0, Math.PI * 2); ctx.fill();
        }
      }
    } else if (type === 'particle' || type === 'comic' || type === 'texture' || type === 'textured') {
      const count = 5 + Math.floor((brush.scatter || 0.3) * 32);
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const d = Math.sqrt(Math.random()) * s * (0.25 + (brush.scatter || 0.3));
        ctx.globalAlpha = strength * (0.25 + Math.random() * 0.65);
        const dot = Math.max(0.5, s * (0.025 + Math.random() * 0.1));
        ctx.beginPath(); ctx.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, dot, 0, Math.PI * 2); ctx.fill();
      }
    } else if (type === 'blend') {
      const name = brush.name.toLowerCase();
      if (name.includes('dodge') || name.includes('burn')) {
        ctx.globalCompositeOperation = name.includes('dodge') ? 'color-dodge' : 'color-burn';
        ctx.globalAlpha = strength * 0.42;
        ctx.fillStyle = name.includes('dodge') ? '#ffffff' : '#000000';
        ctx.beginPath(); ctx.arc(x, y, s / 2, 0, Math.PI * 2); ctx.fill();
      } else if (name.includes('blur')) {
        const diameter = Math.max(2, Math.ceil(s));
        const sample = document.createElement('canvas'); sample.width = diameter; sample.height = diameter;
        const sampleCtx = sample.getContext('2d');
        if (sampleCtx) {
          sampleCtx.drawImage(ctx.canvas, x - diameter / 2, y - diameter / 2, diameter, diameter, 0, 0, diameter, diameter);
          ctx.globalAlpha = strength;
          ctx.filter = `blur(${Math.max(1, s * 0.035)}px)`;
          ctx.drawImage(sample, x - diameter / 2, y - diameter / 2, diameter, diameter);
          ctx.filter = 'none';
        }
      } else {
        const g = ctx.createRadialGradient(x, y, 0, x, y, s / 2);
        g.addColorStop(0, 'rgba(255,255,255,0.16)'); g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.globalCompositeOperation = 'source-atop'; ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(x, y, s / 2, 0, Math.PI * 2); ctx.fill();
      }
    } else {
      ctx.beginPath(); ctx.arc(x, y, s / 2, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  };

    const getCoords = (e: React.PointerEvent | PointerEvent) => {
    const c = canvasRef.current!;
    const r = c.getBoundingClientRect();
    // Undo the shared canvas-wrapper transform before mapping the point to document pixels.
    // The wrapper also keeps selection and transform overlays aligned with the artwork.
    const cssWidth = c.offsetWidth || c.width;
    const cssHeight = c.offsetHeight || c.height;
    const computed = getComputedStyle(c.parentElement || c).transform;
    const matrix = computed && computed !== 'none' ? new DOMMatrix(computed) : new DOMMatrix();
    const point = invertCanvasPoint(
      e.clientX - (r.left + r.width / 2),
      e.clientY - (r.top + r.height / 2),
      matrix.a, matrix.b, matrix.c, matrix.d
    );
    return {
      x: (point.x + cssWidth / 2) * c.width / cssWidth,
      y: (point.y + cssHeight / 2) * c.height / cssHeight,
      pressure: normalizePressure((e as PointerEvent).pointerType, (e as PointerEvent).pressure)
    };
  };

  const updateGesture = () => {
    const pts = Array.from(pointers.current.values());
    if (pts.length < 2 || !gestureStart.current) return;
    const a = pts[0], b = pts[1];
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const dist = Math.hypot(b.x - a.x, b.y - a.y);
    const angle = Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI;
    const start = gestureStart.current;
    const scale = dist / start.dist;
    const dAngle = angle - start.angle;
    const dMidX = mid.x - start.mid.x;
    const dMidY = mid.y - start.mid.y;
    setZoom(Math.min(6, Math.max(0.15, start.zoom * scale)));
    setRotation(start.rot + dAngle);
    setPan({ x: start.pan.x + dMidX, y: start.pan.y + dMidY });
  };

  const onPointerDown = (e: React.PointerEvent) => {
    e.preventDefault();
    const canvas = canvasRef.current!;
    // Never let a finger/palm contact turn into a navigation gesture while
    // the Pencil is down. Keep this lock separately from the pointer map so
    // pointer-capture changes cannot accidentally re-enable touch gestures.
    if (e.pointerType === 'touch' && activePenPointers.current.size > 0) return;
    if (shouldIgnoreTouch(e.pointerType, Array.from(pointers.current.values()).map(pointer => pointer.type))) return;
    if (e.pointerType === 'pen') activePenPointers.current.add(e.pointerId);
    canvas.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY, type: e.pointerType });
    // A resting palm must never interrupt an active Pencil stroke. When the Pencil
    // becomes active, discard any one-finger touch contacts already on the glass.
    if (e.pointerType === 'pen') {
      for (const [id, pointer] of pointers.current) {
        if (id !== e.pointerId && pointer.type === 'touch') {
          pointers.current.delete(id);
          try { canvas.releasePointerCapture(id); } catch {}
        }
      }
      isGesturing.current = false;
      gestureStart.current = null;
      // Discard any touch-started stroke before handing input to the Pencil.
      if (drawingPointerId.current !== e.pointerId) {
        drawingPointerId.current = null;
        setIsDrawing(false);
        lastPoint.current = null;
      }
    }
    if (pointers.current.size >= 2 && activePenPointers.current.size === 0) {
      isGesturing.current = true;
      setIsDrawing(false);
      lastPoint.current = null;
      const pts = Array.from(pointers.current.values());
      const a = pts[0], b = pts[1];
      gestureStart.current = {
        dist: Math.hypot(b.x - a.x, b.y - a.y) || 1,
        angle: Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI,
        mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
        zoom, rot: rotation, pan: { ...pan }
      };
      return;
    }
    // One finger / Pencil / mouse draws. A second touch switches to navigation gestures.
    if (isGesturing.current) return;
    drawingPointerId.current = e.pointerId;
    if (tool === 'picker') {
      const { x, y } = getCoords(e);
      const ctx = canvas.getContext('2d')!;
      const px = ctx.getImageData(Math.floor(x), Math.floor(y), 1, 1).data;
      const hex = '#' + [px[0], px[1], px[2]].map(v => v.toString(16).padStart(2, '0')).join('');
      setColor(hex); setRecentColors(prev => [hex, ...prev.filter(c => c !== hex)].slice(0, 12)); setTool('brush'); return;
    }
    if (selectTool !== 'none') {
      const { x, y } = getCoords(e);
      selectionPath.current = [{ x, y }];
      setIsDrawing(true);
      return;
    }
    const layer = getActive();
    if (!layer || layer.locked) { drawingPointerId.current = null; return; }
    pushUndo();
    setIsDrawing(true);
    const { x, y, pressure } = getCoords(e);
    lastPoint.current = { x, y };
    drawStamp(layer.canvas.getContext('2d')!, x, y, { ...selectedBrush, hardness: brushHardness, scatter: brushScatter, rotation: brushRotation, flow: brushFlow }, brushSize, opacity, color, pressure);
    composite();
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY, type: e.pointerType });
    if (pointers.current.size >= 2 && isGesturing.current) {
      updateGesture();
      return;
    }
    if (!canContinueStroke(e.pointerId, drawingPointerId.current, isGesturing.current, isDrawing)) return;
    if (selectTool !== 'none') {
      const { x, y } = getCoords(e);
      selectionPath.current.push({ x, y });
      setSelection({ type: selectTool, path: [...selectionPath.current] });
      return;
    }
    if (drawingPointerId.current !== e.pointerId) return;
    const layer = getActive(); if (!layer || layer.locked || !lastPoint.current) return;
    const ctx = layer.canvas.getContext('2d')!;
    const native = e.nativeEvent;
    const samples = typeof native.getCoalescedEvents === 'function' ? native.getCoalescedEvents() : [native];
    for (const sample of samples) {
      const { x, y, pressure } = getCoords(sample);
      const dx = x - lastPoint.current.x, dy = y - lastPoint.current.y;
      const dist = Math.hypot(dx, dy);
      const steps = getStrokeSteps(dist, brushSize, brushSpacing);
      for (let i = 1; i <= steps; i++) {
        const t = i / steps;
        drawStamp(ctx, lastPoint.current.x + dx * t, lastPoint.current.y + dy * t, { ...selectedBrush, hardness: brushHardness, scatter: brushScatter, rotation: brushRotation, flow: brushFlow }, brushSize, opacity, color, pressure);
      }
      lastPoint.current = { x, y };
    }
    composite();
  };

  const onPointerUp = (e: React.PointerEvent) => {
    const wasDrawingPointer = drawingPointerId.current === e.pointerId;
    activePenPointers.current.delete(e.pointerId);
    pointers.current.delete(e.pointerId);
    if (canvasRef.current) { try { canvasRef.current.releasePointerCapture(e.pointerId); } catch {} }
    if (pointers.current.size < 2) {
      isGesturing.current = false;
      gestureStart.current = null;
    }
    if (!wasDrawingPointer) return;
    if (selectTool !== 'none' && selectionPath.current.length > 2) {
      const path = [...selectionPath.current];
      const xs = path.map(p => p.x), ys = path.map(p => p.y);
      setSelection({
        type: selectTool,
        path,
        bounds: { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) }
      });
    }
    drawingPointerId.current = null;
    setIsDrawing(false);
    lastPoint.current = null;
    if (recording && canvasRef.current) {
      setTimelapse(prev => [...prev, { t: Date.now(), dataURL: canvasRef.current!.toDataURL() }]);
    }
    setDirty(true);
    if (autosaveTimer.current) clearTimeout(autosaveTimer.current);
    autosaveTimer.current = window.setTimeout(() => { void saveCurrent(); }, 1800);
    selectionPath.current = [];
  };

const onPointerCancel = (e: React.PointerEvent) => {
    // Clear Pencil priority even if the browser already removed this pointer
    // from our map before delivering cancellation/lost-capture.
    const wasTrackedPointer = pointers.current.has(e.pointerId);
    const wasPenPointer = activePenPointers.current.delete(e.pointerId);
    const wasDrawingPointer = drawingPointerId.current === e.pointerId;
    if (!wasTrackedPointer && !wasPenPointer && !wasDrawingPointer) return;
    // A cancelled/lost pointer must release the active stroke without treating
    // an incomplete lasso as a finished selection.
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) {
      isGesturing.current = false;
      gestureStart.current = null;
    }
    if (!wasDrawingPointer) return;
    drawingPointerId.current = null;
    setIsDrawing(false);
    lastPoint.current = null;
    selectionPath.current = [];
    if (recording && canvasRef.current) {
      setTimelapse(prev => [...prev, { t: Date.now(), dataURL: canvasRef.current!.toDataURL() }]);
    }
    setDirty(true);
    if (autosaveTimer.current) clearTimeout(autosaveTimer.current);
    autosaveTimer.current = window.setTimeout(() => { void saveCurrent(); }, 1800);
  };

  const startNewProject = () => {
    const w = Math.max(64, Math.min(4096, Math.round(newW) || 1024));
    const h = Math.max(64, Math.min(4096, Math.round(newH) || 1024));
    setNewW(w); setNewH(h);
    const id = crypto.randomUUID();
    const bg = transparent ? undefined : newBg;
    const layer = createLayer('Background', w, h, bg);
    const now = Date.now();
    const thumbnail = document.createElement('canvas'); thumbnail.width = 300; thumbnail.height = 200;
    thumbnail.getContext('2d')!.drawImage(layer.canvas, 0, 0, 300, 200);
    const initialProject: Project = {
      id, name: newName.trim() || 'Untitled', width: w, height: h,
      layers: [{ id: layer.id, name: layer.name, visible: true, opacity: 1, blendMode: 'source-over', dataURL: layer.canvas.toDataURL(), locked: false }],
      thumbnail: thumbnail.toDataURL(), updatedAt: now, createdAt: now
    };
    currentProjectId.current = id;
    setCurrentProject(initialProject);
    setLayers([layer]); setActiveLayerId(layer.id); setUndoStack([]); setRedoStack([]);
    setShowNew(false); setView('draw');
    saveProject(initialProject).then(refreshProjects).catch(() => setSaveStatus('Storage unavailable'));
    setTimeout(() => { if (canvasRef.current) { canvasRef.current.width = w; canvasRef.current.height = h; setCanvasSize({ w, h }); } }, 50);
  };

  const openProject = async (p: Project) => {
    currentProjectId.current = p.id; setCurrentProject(p);
    const newLayers: Layer[] = await Promise.all(p.layers.map(async (ld) => {
      const c = document.createElement('canvas'); c.width = p.width; c.height = p.height;
      return new Promise<Layer>((resolve) => {
        const img = new Image();
        img.onload = () => { c.getContext('2d')!.drawImage(img, 0, 0); resolve({ id: ld.id, name: ld.name, visible: ld.visible, opacity: ld.opacity, blendMode: ld.blendMode as GlobalCompositeOperation, canvas: c, locked: ld.locked }); };
        img.onerror = () => resolve({ id: ld.id, name: ld.name, visible: ld.visible, opacity: ld.opacity, blendMode: ld.blendMode as GlobalCompositeOperation, canvas: c, locked: ld.locked });
        img.src = ld.dataURL;
      });
    }));
    if (newLayers.length === 0) newLayers.push(createLayer('Background', p.width, p.height, '#ffffff'));
    setLayers(newLayers); setActiveLayerId(newLayers[0].id); setUndoStack([]); setRedoStack([]);
    if (p.isAnimation && p.frames && p.frames.length > 0) {
      const restored = await Promise.all(p.frames.map(fd => new Promise<{id:string;canvas:HTMLCanvasElement;duration:number}>(resolve => {
        const c = document.createElement('canvas');
        c.width = p.width; c.height = p.height;
        const img = new Image();
        img.onload = () => { c.getContext('2d')!.drawImage(img, 0, 0); resolve({ id: fd.id, canvas: c, duration: fd.duration }); };
        img.onerror = () => resolve({ id: fd.id, canvas: c, duration: fd.duration });
        img.src = fd.dataURL;
      })));
      setFrames(restored);
      setAnimMode(true);
      setCurrentFrame(p.currentFrame || 0);
      if (p.fps) setFps(p.fps);
      if (p.onion !== undefined) setOnion(p.onion);
      if (p.onionOpacity !== undefined) setOnionOpacity(p.onionOpacity);
      if (p.timelapse) setTimelapse(p.timelapse);
    } else {
      setFrames([]);
      setAnimMode(false);
    }
    setView('draw');
    setTimeout(() => { if (canvasRef.current) { canvasRef.current.width = p.width; canvasRef.current.height = p.height; setCanvasSize({ w: p.width, h: p.height }); } }, 50);
  };

  const saveCurrent = async () => {
    if (!currentProjectId.current || !canvasRef.current) return;
    setSaveStatus('Saving...');
    const layerData = layers.map(l => ({ id: l.id, name: l.name, visible: l.visible, opacity: l.opacity, blendMode: l.blendMode, dataURL: l.canvas.toDataURL(), locked: l.locked }));
    const thumb = document.createElement('canvas'); thumb.width = 300; thumb.height = 200;
    const tctx = thumb.getContext('2d')!; if (!transparent) { tctx.fillStyle = '#fff'; tctx.fillRect(0, 0, 300, 200); }
    tctx.drawImage(canvasRef.current, 0, 0, 300, 200);
    const frameData = animMode && frames.length > 0 ? frames.map(f => ({ id: f.id, dataURL: f.canvas.toDataURL(), duration: f.duration })) : undefined;
    const proj: Project = {
      id: currentProjectId.current, name: currentProject?.name || 'Untitled',
      width: canvasRef.current.width, height: canvasRef.current.height,
      layers: layerData, thumbnail: thumb.toDataURL(),
      updatedAt: Date.now(), createdAt: currentProject?.createdAt || Date.now(),
      isAnimation: animMode && frames.length > 0,
      frames: frameData,
      fps, onion, onionOpacity, currentFrame, timelapse
    };
    try { await saveProject(proj); setCurrentProject(proj); setSaveStatus('Saved'); setDirty(false); refreshProjects(); } catch { setSaveStatus('Save failed'); }
  };

  const deleteLayer = (id: string) => {
    if (layers.length <= 1) { alert('At least one layer is required.'); return; }
    if (!confirm('Delete this layer?')) return;
    const remaining = layers.filter(l => l.id !== id);
    setLayers(remaining);
    setUndoStack(prev => prev.filter(entry => entry.layerId !== id));
    setRedoStack(prev => prev.filter(entry => entry.layerId !== id));
    if (activeLayerId === id) setActiveLayerId(remaining[remaining.length - 1].id);
  };

  
  const duplicateLayer = (id: string) => {
    const src = layers.find(l => l.id === id);
    if (!src) return;
    const c = document.createElement('canvas');
    c.width = src.canvas.width; c.height = src.canvas.height;
    c.getContext('2d')!.drawImage(src.canvas, 0, 0);
    const dup = { ...src, id: crypto.randomUUID(), name: src.name + ' copy', canvas: c };
    const idx = layers.findIndex(l => l.id === id);
    const next = [...layers];
    next.splice(idx + 1, 0, dup);
    setLayers(next);
    setActiveLayerId(dup.id);
    setUndoStack([]); setRedoStack([]);
  };

  
  const reorderLayers = (fromId: string, toId: string) => {
    if (fromId === toId) return;
    const fromIdx = layers.findIndex(l => l.id === fromId);
    const toIdx = layers.findIndex(l => l.id === toId);
    if (fromIdx < 0 || toIdx < 0) return;
    const next = [...layers];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    setLayers(next);
    pushUndo();
    composite();
  };
const mergeDown = () => {
    const idx = layers.findIndex(l => l.id === activeLayerId);
    if (idx <= 0) return;
    const upper = layers[idx];
    const lower = layers[idx - 1];
    setUndoStack(prev => [...prev.filter(entry => entry.layerId !== upper.id).slice(-19), { layerId: lower.id, dataURL: lower.canvas.toDataURL() }]); setRedoStack([]);
    const ctx = lower.canvas.getContext('2d')!;
    if (upper.visible) {
      ctx.globalAlpha = upper.opacity;
      ctx.globalCompositeOperation = upper.blendMode;
      ctx.drawImage(upper.canvas, 0, 0);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    const next = layers.filter(l => l.id !== upper.id);
    setLayers(next);
    setActiveLayerId(lower.id);
    composite();
  };

  const mergeVisible = () => {
    if (layers.length < 2) return;
    const visibleLayers = layers.filter(l => l.visible);
    if (visibleLayers.length < 2) return;
    const firstVisibleIndex = layers.findIndex(l => l.visible);
    const base = visibleLayers[0];
    const mergedCanvas = document.createElement('canvas');
    mergedCanvas.width = base.canvas.width; mergedCanvas.height = base.canvas.height;
    const ctx = mergedCanvas.getContext('2d')!;
    visibleLayers.forEach(l => {
      ctx.globalAlpha = l.opacity;
      ctx.globalCompositeOperation = l.blendMode;
      ctx.drawImage(l.canvas, 0, 0);
    });
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    const merged = { ...base, name: 'Merged visible', canvas: mergedCanvas, visible: true, opacity: 1, blendMode: 'source-over' as GlobalCompositeOperation, locked: false };
    const hiddenBelow = layers.slice(0, firstVisibleIndex).filter(l => !l.visible);
    const hiddenAbove = layers.slice(firstVisibleIndex + 1).filter(l => !l.visible);
    setLayers([...hiddenBelow, merged, ...hiddenAbove]); setActiveLayerId(merged.id); setUndoStack([]); setRedoStack([]);
  };


  const fitCanvas = () => { setZoom(1); setPan({x:0,y:0}); setRotation(0); };
  const onWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const delta = e.deltaY > 0 ? 0.9 : 1.1;
    setZoom(z => Math.min(5, Math.max(0.2, z * delta)));
  };

  const extractSelection = () => {
    const layer = getActive();
    if (!layer || !selection?.bounds) return null;
    const b = selection.bounds;
    const src = layer.canvas.getContext('2d')!;
    const tmp = document.createElement('canvas');
    tmp.width = Math.max(1, Math.ceil(b.w));
    tmp.height = Math.max(1, Math.ceil(b.h));
    const tctx = tmp.getContext('2d')!;
    tctx.drawImage(layer.canvas, b.x, b.y, b.w, b.h, 0, 0, b.w, b.h);
    // Apply mask for ellipse/lasso
    if (selection.type === 'ellipse' || selection.type === 'lasso') {
      tctx.globalCompositeOperation = 'destination-in';
      tctx.fillStyle = '#000';
      if (selection.type === 'ellipse') {
        tctx.beginPath();
        tctx.ellipse(b.w/2, b.h/2, b.w/2, b.h/2, 0, 0, Math.PI*2);
        tctx.fill();
      } else {
        tctx.beginPath();
        selection.path.forEach((pt, i) => {
          const lx = pt.x - b.x, ly = pt.y - b.y;
          if (i === 0) tctx.moveTo(lx, ly); else tctx.lineTo(lx, ly);
        });
        tctx.closePath();
        tctx.fill();
      }
    }
    return tmp;
  };

  const startTransform = () => {
    if (!selection?.bounds) return;
    const extracted = extractSelection();
    if (!extracted) return;
    transformCanvas.current = extracted;
    const layer = getActive()!;
    const b = selection.bounds;
    pushUndo();
    originalPixels.current = layer.canvas.getContext('2d')!.getImageData(b.x, b.y, b.w, b.h);
    // Clear original area
    const ctx = layer.canvas.getContext('2d')!;
    ctx.clearRect(b.x, b.y, b.w, b.h);
    setTransformState({ x: b.x, y: b.y, scaleX: 1, scaleY: 1, rot: 0, flipH: false, flipV: false });
    setTransformMode(true);
    composite();
  };

  const applyTransform = () => {
    if (!transformCanvas.current || !transformMode) return;
    const layer = getActive();
    if (!layer) return;
    const ctx = layer.canvas.getContext('2d')!;
    const ts = transformState;
    const w = transformCanvas.current.width * ts.scaleX;
    const h = transformCanvas.current.height * ts.scaleY;
    ctx.save();
    ctx.translate(ts.x + w/2, ts.y + h/2);
    ctx.rotate(ts.rot * Math.PI / 180);
    if (ts.flipH) ctx.scale(-1, 1);
    if (ts.flipV) ctx.scale(1, -1);
    ctx.drawImage(transformCanvas.current, -w/2, -h/2, w, h);
    ctx.restore();
    setTransformMode(false);
    transformCanvas.current = null;
    setSelection(null);
    composite();
  };

  const cancelTransform = () => {
    if (!originalPixels.current || !selection?.bounds) { setTransformMode(false); return; }
    const layer = getActive();
    if (layer) {
      const b = selection.bounds;
      layer.canvas.getContext('2d')!.putImageData(originalPixels.current, b.x, b.y);
    }
    setTransformMode(false);
    transformCanvas.current = null;
    composite();
  };

  const copySelection = () => {
    const extracted = extractSelection();
    if (extracted) clipboard.current = extracted;
  };

  const cutSelection = () => {
    copySelection();
    if (selection?.bounds) {
      const layer = getActive();
      if (layer) {
        pushUndo();
        layer.canvas.getContext('2d')!.clearRect(selection.bounds.x, selection.bounds.y, selection.bounds.w, selection.bounds.h);
        composite();
      }
    }
  };

  const pasteSelection = (asNewLayer = false) => {
    if (!clipboard.current) return;
    pushUndo();
    if (asNewLayer) {
      const l = createLayer('Pasted', clipboard.current.width, clipboard.current.height);
      l.canvas.getContext('2d')!.drawImage(clipboard.current, 0, 0);
      setLayers(prev => [...prev, l]);
      setActiveLayerId(l.id);
      setUndoStack([]); setRedoStack([]);
    } else {
      const layer = getActive();
      if (layer) {
        layer.canvas.getContext('2d')!.drawImage(clipboard.current, 20, 20);
      }
    }
    composite();
  };


  const selectFrame = (idx: number) => {
    setCurrentFrame(idx);
    const f = frames[idx];
    if (f && canvasRef.current) {
      const layer = getActive();
      if (layer) {
        const ctx = layer.canvas.getContext('2d')!;
        ctx.clearRect(0, 0, layer.canvas.width, layer.canvas.height);
        ctx.drawImage(f.canvas, 0, 0);
        composite();
      }
    }
  };

  const addFrame = () => {
    const c = document.createElement('canvas');
    c.width = canvasRef.current?.width || 1024;
    c.height = canvasRef.current?.height || 1024;
    const layer = getActive();
    if (layer) c.getContext('2d')!.drawImage(layer.canvas, 0, 0);
    setFrames(prev => {
      const next = [...prev, { id: crypto.randomUUID(), canvas: c, duration: Math.round(1000 / fps) }];
      return next;
    });
    setCurrentFrame(frames.length);
  };

  const duplicateFrame = (idx: number) => {
    const src = frames[idx];
    if (!src) return;
    const c = document.createElement('canvas');
    c.width = src.canvas.width; c.height = src.canvas.height;
    c.getContext('2d')!.drawImage(src.canvas, 0, 0);
    setFrames(prev => {
      const next = [...prev];
      next.splice(idx + 1, 0, { id: crypto.randomUUID(), canvas: c, duration: src.duration });
      return next;
    });
  };

  const deleteFrame = (idx: number) => {
    if (frames.length <= 1) return;
    const nextFrames = frames.filter((_, i) => i !== idx);
    const nextIndex = Math.max(0, Math.min(idx - 1, nextFrames.length - 1));
    setFrames(nextFrames);
    setCurrentFrame(nextIndex);
    const target = nextFrames[nextIndex];
    const layer = getActive();
    if (target && layer) {
      const ctx = layer.canvas.getContext('2d')!;
      ctx.clearRect(0, 0, layer.canvas.width, layer.canvas.height);
      ctx.drawImage(target.canvas, 0, 0);
      composite();
    }
  };

  
  
  const exportImage = (type: 'png' | 'jpeg') => {
    if (!canvasRef.current) return;
    const a = document.createElement('a');
    a.href = canvasRef.current.toDataURL(type === 'png' ? 'image/png' : 'image/jpeg', 0.92);
    a.download = `${currentProject?.name || 'popcorn'}.${type === 'png' ? 'png' : 'jpg'}`;
    a.click();
  };
const exportPNGSequence = () => {
    frames.forEach((f, i) => {
      const a = document.createElement('a');
      a.href = f.canvas.toDataURL('image/png');
      a.download = `frame-${String(i+1).padStart(3,'0')}.png`;
      a.click();
    });
  };
const exportGIF = async () => {
    if (frames.length === 0) return;
    const encoder = GIFEncoder();
    for (const f of frames) {
      const ctx = f.canvas.getContext('2d')!;
      const data = ctx.getImageData(0, 0, f.canvas.width, f.canvas.height).data;
      const palette = quantize(data, 256);
      const index = applyPalette(data, palette);
      encoder.writeFrame(index, f.canvas.width, f.canvas.height, { palette, delay: f.duration });
    }
    encoder.finish();
    const blob = new Blob([encoder.bytes()], { type: 'image/gif' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'popcorn-animation.gif';
    a.click();
    URL.revokeObjectURL(url);
  };

const filteredBrushes = BRUSHES.filter(b => (category === 'All' || b.category === category) && b.name.toLowerCase().includes(brushSearch.toLowerCase()));
  const filteredProjects = projects.filter(p => p.name.toLowerCase().includes(search.toLowerCase())).sort((a, b) => sortBy === 'name' ? a.name.localeCompare(b.name) : sortBy === 'created' ? b.createdAt - a.createdAt : b.updatedAt - a.updatedAt);
  const selectBrush = (b: Brush) => { setSelectedBrush(b); setBrushSize(b.size); setOpacity(b.opacity); setBrushSpacing(b.spacing); setBrushHardness(b.hardness); setBrushScatter(b.scatter); setBrushRotation(b.rotation || 0); setBrushFlow(b.flow ?? 1); setRecentBrushes(prev => [b.id, ...prev.filter(id => id !== b.id)].slice(0, 12)); setTool(b.isEraser ? 'eraser' : 'brush'); setLeftOpen(false); };

  if (view === 'home') {
    return (
      <div className="app">
        <div className="home">
          <div className="home-header"><div className="logo-large">Popcorn Studio</div><button className="btn-primary" onClick={() => setShowNew(true)}>+ New Canvas</button></div>
          <div className="search-row">
            <input className="search-input" placeholder="Search projects..." value={search} onChange={e => setSearch(e.target.value)} />
            <select className="select-input" value={sortBy} onChange={e => setSortBy(e.target.value as any)}><option value="recent">Recently edited</option><option value="name">Name</option><option value="created">Date created</option></select>
          </div>
          {filteredProjects.length === 0 ? (
            <div className="empty-state"><p>No projects yet</p><button className="btn-primary" style={{ marginTop: 16 }} onClick={() => setShowNew(true)}>Create your first canvas</button></div>
          ) : (
            <div className="gallery-grid">{filteredProjects.map(p => (
              <div key={p.id} className="project-card" onClick={() => openProject(p)}>
                <img src={p.thumbnail || ''} className="project-thumb" alt="" />
                <div className="project-info"><h3>{p.name}</h3><small>{new Date(p.updatedAt).toLocaleDateString()}</small></div>
                <div className="project-actions">
                  <button className="icon-btn" onClick={async e => { e.stopPropagation(); const n = prompt('Rename', p.name); if (n) { await saveProject({ ...p, name: n, updatedAt: Date.now() }); await refreshProjects(); } }}>Rename</button>
                  <button className="icon-btn" onClick={async e => { e.stopPropagation(); if (confirm('Delete this project?')) { await deleteProject(p.id); await refreshProjects(); } }}>Delete</button>
                </div>
              </div>
            ))}</div>
          )}
        </div>
        {showNew && (
          <div className="modal-overlay" onClick={() => setShowNew(false)}>
            <div className="modal" onClick={e => e.stopPropagation()}>
              <h2>New Canvas</h2>
              <div className="preset-grid">{PRESETS.map(pr => <button key={pr.name} className="preset-btn" onClick={() => { setNewW(pr.w); setNewH(pr.h); }}>{pr.name}</button>)}</div>
              <div className="form-group"><label>Name</label><input value={newName} onChange={e => setNewName(e.target.value)} /></div>
              <div style={{ display: 'flex', gap: 12 }}>
                <div className="form-group" style={{ flex: 1 }}><label>Width</label><input type="number" value={newW} onChange={e => setNewW(+e.target.value)} /></div>
                <div className="form-group" style={{ flex: 1 }}><label>Height</label><input type="number" value={newH} onChange={e => setNewH(+e.target.value)} /></div>
              </div>
              <div className="form-group"><label>Background</label><div className="color-row"><input type="color" value={newBg} onChange={e => setNewBg(e.target.value)} className="color-swatch" /><label><input type="checkbox" checked={transparent} onChange={e => setTransparent(e.target.checked)} /> Transparent</label></div></div>
              <div style={{ display: 'flex', gap: 8 }}><button className="btn-primary" onClick={startNewProject}>Create</button><button className="btn-secondary" onClick={() => setShowNew(false)}>Cancel</button></div>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="app">
      <div className="workspace">
        <div className="top-bar">
          <div className="toolbar-group">
            <span className="toolbar-label">FILE</span>
            <button onClick={() => { saveCurrent(); setView('home'); }}>Gallery</button>
            <button onClick={undo} disabled={undoStack.length === 0}>Undo</button>
            <button onClick={redo} disabled={redoStack.length === 0}>Redo</button>
            <button onClick={saveCurrent}>Save</button>
            <button onClick={() => exportImage('png')}>PNG</button>
            <button onClick={() => exportImage('jpeg')}>JPG</button>
            <button onClick={() => setRecording(r => !r)} className={recording ? 'active' : ''}>{recording ? 'Stop Rec' : 'Record'}</button>
            {timelapse.length > 0 && <button onClick={() => {
              if (timelapse[replayIndex]) {
                const img = new Image();
                img.onload = () => { const l = getActive(); if (l) { l.canvas.getContext('2d')!.drawImage(img, 0, 0); composite(); } };
                img.src = timelapse[replayIndex].dataURL;
                setReplayIndex(i => (i + 1) % timelapse.length);
              }
            }}>Replay</button>}
          </div>
          <div className="toolbar-group">
            <span className="toolbar-label">TOOLS</span>
            <button className={tool === 'brush' ? 'active' : ''} onClick={() => setTool('brush')}>Brush</button>
            <button className={tool === 'eraser' ? 'active' : ''} onClick={() => setTool('eraser')}>Eraser</button>
            <button className={tool === 'picker' ? 'active' : ''} onClick={() => setTool('picker')}>Picker</button>
            <button onClick={() => setLeftOpen(true)}>Brush Library</button>
            <button onClick={() => setRightOpen(true)}>Layers</button>
          </div>
          <div className="toolbar-group">
            <span className="toolbar-label">SELECT</span>
            <button onClick={() => setSelectTool('none')} className={selectTool === 'none' ? 'active' : ''}>Exit Select</button>
            <button onClick={() => setSelectTool('rect')} className={selectTool === 'rect' ? 'active' : ''}>Rectangle</button>
            <button onClick={() => setSelectTool('ellipse')} className={selectTool === 'ellipse' ? 'active' : ''}>Ellipse</button>
            <button onClick={() => setSelectTool('lasso')} className={selectTool === 'lasso' ? 'active' : ''}>Lasso</button>
            <button onClick={() => {
              const canvas = canvasRef.current;
              if (canvas) setSelection({ type: 'rect', path: [{x:0,y:0},{x:canvas.width,y:0},{x:canvas.width,y:canvas.height},{x:0,y:canvas.height}], bounds: {x:0,y:0,w:canvas.width,h:canvas.height} });
            }}>Select All</button>
            <button onClick={() => setSelection(null)}>Deselect</button>
            <button onClick={() => { if (selection?.bounds) { const layer = getActive(); if (layer) { pushUndo(); layer.canvas.getContext('2d')!.clearRect(selection.bounds.x, selection.bounds.y, selection.bounds.w, selection.bounds.h); composite(); } } }}>Clear</button>
          </div>
          <div className="toolbar-group">
            <span className="toolbar-label">TRANSFORM</span>
            <button onClick={startTransform} disabled={!selection}>Transform</button>
            {transformMode && <>
              <button onClick={() => setTransformState(s => ({...s, scaleX: s.scaleX * 1.1, scaleY: s.scaleY * 1.1}))}>Scale +</button>
              <button onClick={() => setTransformState(s => ({...s, scaleX: s.scaleX / 1.1, scaleY: s.scaleY / 1.1}))}>Scale -</button>
              <button onClick={() => setTransformState(s => ({...s, rot: s.rot + 15}))}>Rotate</button>
              <button onClick={() => setTransformState(s => ({...s, flipH: !s.flipH}))}>Flip H</button>
              <button onClick={() => setTransformState(s => ({...s, flipV: !s.flipV}))}>Flip V</button>
              <button onClick={applyTransform}>Apply</button>
              <button onClick={cancelTransform}>Cancel</button>
            </>}
            <button onClick={copySelection}>Copy</button>
            <button onClick={cutSelection}>Cut</button>
            <button onClick={() => pasteSelection(false)}>Paste</button>
            <button onClick={() => pasteSelection(true)}>Paste Layer</button>
          </div>
          <div className="toolbar-group">
            <span className="toolbar-label">ANIMATION</span>
            <button onClick={() => setAnimMode(a => !a)} className={animMode ? 'active' : ''}>Timeline</button>
            {animMode && <>
              <button onClick={addFrame}>+ Frame</button>
              <button onClick={() => setPlaying(p => !p)}>{playing ? 'Pause' : 'Play'}</button>
              <button onClick={exportGIF}>Export GIF</button>
              <button onClick={exportPNGSequence}>PNG Sequence</button>
              <label className="toolbar-inline">FPS <input type="number" min={1} max={60} value={fps} onChange={e => setFps(Math.max(1, Math.min(60, +e.target.value || 1)))} /></label>
              <label className="toolbar-inline"><input type="checkbox" checked={loop} onChange={e => setLoop(e.target.checked)} /> Loop</label>
              <label className="toolbar-inline"><input type="checkbox" checked={onion} onChange={e => setOnion(e.target.checked)} /> Onion</label>
            </>}
          </div>
          <div className="toolbar-group">
            <span className="toolbar-label">VIEW</span>
            <button onClick={fitCanvas}>Fit</button>
            <button onClick={() => { setZoom(1); setPan({x:0,y:0}); }}>Reset Zoom</button>
            <button onClick={() => setRotation(0)}>Reset Rotation</button>
            <button onClick={() => setZoom(z => Math.min(5, z*1.2))}>Zoom +</button>
            <button onClick={() => setZoom(z => Math.max(0.2, z/1.2))}>Zoom −</button>
            <button onClick={() => setColorOpen(true)} className="toolbar-colour" style={{ background: color }} aria-label="Open colour studio" title="Colour Studio" />
          </div>
          <span className="toolbar-status">{saveStatus}{dirty ? ' • Unsaved' : ''}</span>
        </div>
        <div className="main-area">
          <div className={`side-panel ${leftOpen ? 'mobile-open' : ''}`}>
            <div className="panel-header">Brushes <button className="icon-btn" onClick={() => setLeftOpen(false)}>X</button></div>
            <div className="panel-content">
              <input className="search-input" placeholder="Search brushes..." value={brushSearch} onChange={e => setBrushSearch(e.target.value)} style={{ marginBottom: 10, width: '100%' }} />
              <div className="brush-category-list">{CATEGORIES.map(c => <button key={c} className={`brush-category ${category === c ? 'active' : ''}`} onClick={() => setCategory(c)}>{c}</button>)}</div>
              <div className="brush-section-heading"><strong>{category === 'All' ? 'All brushes' : category}</strong><span>{filteredBrushes.length} tools</span></div>
              {filteredBrushes.map(b => (
                <div key={b.id} className={`brush-item ${selectedBrush.id === b.id ? 'active' : ''}`} onClick={() => selectBrush(b)}>
                  <canvas width={48} height={24} style={{ borderRadius: 4, background: '#fff', border: '1px solid #444' }} ref={el => {
                    if (!el) return;
                    const c = el.getContext('2d')!;
                    const random = createBrushPreviewRandom(b.id);
                    c.clearRect(0,0,48,24);
                    c.fillStyle = '#fff'; c.fillRect(0,0,48,24);
                    c.strokeStyle = '#292929'; c.fillStyle = '#292929';
                    c.lineCap = 'round'; c.lineJoin = 'round';
                    if (b.type === 'spray' || b.type === 'particle' || b.type === 'texture' || b.type === 'comic') {
                      for (let i = 0; i < 22; i++) { const x = 5 + random()*38, y = 3 + random()*18; c.globalAlpha = .25 + random()*.7; c.beginPath(); c.arc(x,y,b.type === 'spray' ? .7 : 1.1,0,Math.PI*2); c.fill(); }
                    } else if (b.type === 'flat') {
                      c.save(); c.translate(24,12); c.rotate(-.2); c.fillRect(-18,-4,36,8); c.restore();
                    } else if (b.type === 'marker') {
                      c.globalAlpha = .55; c.lineWidth = 8; c.beginPath(); c.moveTo(5,13); c.lineTo(43,9); c.stroke();
                    } else if (b.type === 'airbrush' || b.type === 'soft' || b.type === 'watercolor') {
                      const g = c.createRadialGradient(24,12,1,24,12,17); g.addColorStop(0,'#333'); g.addColorStop(1,'rgba(40,40,40,0)'); c.fillStyle = g; c.beginPath(); c.arc(24,12,17,0,Math.PI*2); c.fill();
                    } else if (b.type === 'paint' || b.type === 'dry') {
                      c.lineWidth = 5; c.beginPath(); c.moveTo(5,13); c.lineTo(43,10); c.stroke();
                      for(let i=0;i<7;i++){ c.globalAlpha=.35; c.lineWidth=1; c.beginPath(); c.moveTo(9+i*5,6); c.lineTo(10+i*5,18); c.stroke(); }
                    } else {
                      c.globalAlpha = b.type === 'pencil' || b.type === 'charcoal' ? .65 : 1;
                      c.lineWidth = Math.max(1.5, Math.min(9,b.size/5));
                      c.beginPath(); c.moveTo(4, 15); c.quadraticCurveTo(24, 3, 44, 11); c.stroke();
                    }
                    c.globalAlpha = 1;
                  }} />
                  <div style={{ flex: 1 }}><div style={{ fontSize: 14 }}>{b.name}</div><div style={{ fontSize: 11, color: '#aaa' }}>{b.category} · {b.type}</div></div>
                  {favoriteBrushes.includes(b.id) && <span style={{ color: '#ff6b35' }}>★</span>}
                </div>
              ))}
              <div style={{ marginTop: 16 }}>
                <div className="form-group"><label>Size: {brushSize}</label><input type="range" min={1} max={200} value={brushSize} onChange={e => setBrushSize(+e.target.value)} style={{ width: '100%' }} /></div>
                <div className="form-group"><label>Opacity: {Math.round(opacity * 100)}%</label><input type="range" min={0.05} max={1} step={0.01} value={opacity} onChange={e => setOpacity(+e.target.value)} style={{ width: '100%' }} /></div>
                <div className="form-group"><label>Spacing: {brushSpacing.toFixed(2)}</label><input type="range" min={0.01} max={1} step={0.01} value={brushSpacing} onChange={e => setBrushSpacing(+e.target.value)} style={{ width: '100%' }} /></div>
                <div className="form-group"><label>Hardness: {brushHardness.toFixed(2)}</label><input type="range" min={0} max={1} step={0.01} value={brushHardness} onChange={e => setBrushHardness(+e.target.value)} style={{ width: '100%' }} /></div>
                <div className="form-group"><label>Scatter: {brushScatter.toFixed(2)}</label><input type="range" min={0} max={1} step={0.01} value={brushScatter} onChange={e => setBrushScatter(+e.target.value)} style={{ width: '100%' }} /></div>
                <div className="form-group"><label>Rotation: {Math.round(brushRotation)}°</label><input type="range" min={0} max={360} value={brushRotation} onChange={e => setBrushRotation(+e.target.value)} style={{ width: '100%' }} /></div>
                <div className="form-group"><label>Flow: {Math.round(brushFlow * 100)}%</label><input type="range" min={0.1} max={1} step={0.01} value={brushFlow} onChange={e => setBrushFlow(+e.target.value)} style={{ width: '100%' }} /></div>
                <button className="btn-secondary" style={{ width: '100%', marginTop: 8 }} onClick={() => setFavoriteBrushes(prev => prev.includes(selectedBrush.id) ? prev.filter(id => id !== selectedBrush.id) : [...prev, selectedBrush.id])}>{favoriteBrushes.includes(selectedBrush.id) ? 'Unfavourite' : 'Favourite'} Brush</button>
              </div>
            </div>
          </div>
          <div className="canvas-wrap">
            <div className="canvas-transform-wrap" style={{ position: 'relative', display: 'inline-block', transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom}) rotate(${rotation}deg)`, transformOrigin: 'center' }}>
            <canvas ref={canvasRef} className="drawing-canvas" onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerCancel} onLostPointerCapture={onPointerCancel} onWheel={onWheel} />
              {transformMode && transformCanvas.current && (
                <div style={{
                  position: 'absolute',
                  left: `${(transformState.x / (canvasRef.current?.width || 1)) * 100}%`,
                  top: `${(transformState.y / (canvasRef.current?.height || 1)) * 100}%`,
                  width: `${(transformCanvas.current.width * transformState.scaleX / (canvasRef.current?.width || 1)) * 100}%`,
                  height: `${(transformCanvas.current.height * transformState.scaleY / (canvasRef.current?.height || 1)) * 100}%`,
                  transform: `rotate(${transformState.rot}deg) scaleX(${transformState.flipH ? -1 : 1}) scaleY(${transformState.flipV ? -1 : 1})`,
                  transformOrigin: 'center',
                  border: '1px dashed #ff6b35',
                  pointerEvents: 'auto',
                  cursor: 'move',
                  background: `url(${transformCanvas.current.toDataURL()}) center/contain no-repeat`
                }}
                onPointerDown={e => { e.stopPropagation(); (e.target as HTMLElement).setPointerCapture(e.pointerId); }}
                onPointerMove={e => {
                  if (e.buttons) {
                    const { x, y } = getCoords(e);
                    setTransformState(s => ({...s, x: x - (transformCanvas.current!.width * s.scaleX)/2, y: y - (transformCanvas.current!.height * s.scaleY)/2 }));
                  }
                }}
                />
              )}
              {selection && selection.path.length > 1 && (
                <svg style={{ position: 'absolute', inset: 0, pointerEvents: 'none', width: '100%', height: '100%' }} viewBox={`0 0 ${canvasRef.current?.width || 1} ${canvasRef.current?.height || 1}`}>
                  <path d={`M ${selection.path.map(p => `${p.x},${p.y}`).join(' L ')} Z`} fill="none" stroke="#ff6b35" strokeWidth="2" strokeDasharray="6 4" />
                </svg>
              )}
            </div>
            <div className="ipad-quick-dock" onPointerDown={e => e.stopPropagation()}>
              <div className="dock-tools">
                <button className={tool === 'brush' ? 'selected' : ''} onClick={() => setTool('brush')} aria-label="Brush" title="Brush">✎</button>
                <button className={tool === 'eraser' ? 'selected' : ''} onClick={() => setTool('eraser')} aria-label="Eraser" title="Eraser">⌫</button>
                <button className={tool === 'picker' ? 'selected' : ''} onClick={() => setTool('picker')} aria-label="Colour picker" title="Colour picker">⌖</button>
                <span className="dock-divider" />
                <button onClick={undo} disabled={undoStack.length === 0} aria-label="Undo" title="Undo">↶</button>
                <button onClick={redo} disabled={redoStack.length === 0} aria-label="Redo" title="Redo">↷</button>
                <button className="dock-color" onClick={() => setColorOpen(true)} style={{ background: color }} aria-label="Choose colour" title="Choose colour" />
              </div>
              <div className="dock-adjust">
                <label><span>Size</span><input aria-label="Brush size" type="range" min="1" max="200" step="1" value={brushSize} onChange={e => setBrushSize(Number(e.target.value))} /><output>{Math.round(brushSize)}</output></label>
                <label><span>Opacity</span><input aria-label="Brush opacity" type="range" min="0.05" max="1" step="0.01" value={opacity} onChange={e => setOpacity(Number(e.target.value))} /><output>{Math.round(opacity * 100)}%</output></label>
              </div>
              <button className="dock-brushes" onClick={() => setLeftOpen(true)} title={selectedBrush.name}>
                <span className="brush-preview" style={{ width: Math.max(5, Math.min(28, brushSize * 0.35)), height: Math.max(5, Math.min(28, brushSize * 0.35)), background: color }} />
                <span>{selectedBrush.name}</span>
              </button>
            </div>
          </div>
          <div className={`side-panel right ${rightOpen ? 'mobile-open' : ''}`}>
            <div className="panel-header">Layers <button className="icon-btn" onClick={() => setRightOpen(false)}>X</button></div>
            <div className="panel-content">
              <button className="btn-secondary" style={{ width: '100%', marginBottom: 10 }} onClick={() => { const l = createLayer('Layer ' + (layers.length + 1), canvasRef.current?.width || 1024, canvasRef.current?.height || 1024); setLayers(prev => [...prev, l]); setActiveLayerId(l.id); setUndoStack([]); setRedoStack([]); }}>+ Add Layer</button>
              {[...layers].reverse().map(l => (
                <div key={l.id} className={`layer-item ${l.id === activeLayerId ? 'selected' : ''} ${dragOverId === l.id ? 'drag-over' : ''}`}
                  onClick={() => setActiveLayerId(l.id)}
                  onPointerDown={e => { e.stopPropagation(); setDragLayerId(l.id); }}
                  onPointerEnter={() => dragLayerId && setDragOverId(l.id)}
                  onPointerUp={e => { e.stopPropagation(); if (dragLayerId && dragLayerId !== l.id) reorderLayers(dragLayerId, l.id); setDragLayerId(null); setDragOverId(null); }}
                  style={{ touchAction: 'none' }}>
                  <canvas width={32} height={32} ref={el => { if (el) { const c = el.getContext('2d')!; c.clearRect(0,0,32,32); c.drawImage(l.canvas, 0, 0, 32, 32); } }} style={{ borderRadius: 4, border: '1px solid #444', background: '#fff' }} />
                  <span style={{ flex: 1 }} onDoubleClick={() => { const n = prompt('Rename layer', l.name); if (n) setLayers(prev => prev.map(x => x.id === l.id ? { ...x, name: n } : x)); }}>{l.name}{l.locked ? ' 🔒' : ''}</span>
                  <button className="icon-btn" onClick={e => { e.stopPropagation(); setLayers(prev => prev.map(x => x.id === l.id ? { ...x, visible: !x.visible } : x)); }}>{l.visible ? '👁' : '🚫'}</button>
                  <button className="icon-btn" onClick={e => { e.stopPropagation(); setLayers(prev => prev.map(x => x.id === l.id ? { ...x, locked: !x.locked } : x)); }}>🔒</button>
                  <button className="icon-btn" onClick={e => { e.stopPropagation(); duplicateLayer(l.id); }}>⧉</button>
                  <button className="icon-btn" onClick={e => { e.stopPropagation(); deleteLayer(l.id); }}>✕</button>
                </div>
              ))}
              {getActive() && (
                <>
                  <div className="form-group" style={{ marginTop: 12 }}>
                    <label>Blend Mode</label>
                    <select value={getActive()?.blendMode || 'source-over'} onChange={e => setLayers(prev => prev.map(l => l.id === activeLayerId ? { ...l, blendMode: e.target.value as GlobalCompositeOperation } : l))} style={{ width: '100%', padding: 8, background: '#1e1e1e', color: '#fff', border: '1px solid #333', borderRadius: 6 }}>
                      {['source-over','multiply','screen','overlay','darken','lighten','color-dodge','color-burn','difference','lighter','destination-over'].map(m => <option key={m} value={m}>{m}</option>)}
                    </select>
                  </div>
                  <div className="form-group"><label>Layer Opacity: {Math.round((getActive()?.opacity || 1) * 100)}%</label><input type="range" min={0} max={1} step={0.01} value={getActive()?.opacity ?? 1} onChange={e => setLayers(prev => prev.map(l => l.id === activeLayerId ? { ...l, opacity: +e.target.value } : l))} style={{ width: '100%' }} /></div>
                  <button className="btn-secondary" style={{ width: '100%', marginTop: 8 }} onClick={() => mergeDown()}>Merge Down</button>
                  <button className="btn-secondary" style={{ width: '100%', marginTop: 4 }} onClick={() => mergeVisible()}>Merge Visible</button>
                </>
              )}
            </div>
          </div>
        </div>
        
        {animMode && (
          <div className="bottom-sheet open" style={{ zIndex: 120, maxHeight: '40vh' }}>
            <div className="sheet-handle" />
            <div className="panel-header">Timeline ({frames.length} frames)
              <button className="icon-btn" onClick={() => currentFrame > 0 && selectFrame(currentFrame - 1)}>Prev</button>
              <button className="icon-btn" onClick={() => currentFrame < frames.length - 1 && selectFrame(currentFrame + 1)}>Next</button> <button className="icon-btn" onClick={() => setAnimMode(false)}>X</button></div>
            <div style={{ display: 'flex', gap: 8, overflowX: 'auto', padding: 10, alignItems: 'center' }}>
              {frames.map((f, i) => (
                <div key={f.id} style={{ textAlign: 'center', cursor: 'pointer', border: i === currentFrame ? '2px solid #ff6b35' : '1px solid #444', borderRadius: 6, padding: 4 }} onClick={() => selectFrame(i)}>
                  <canvas width={64} height={48} ref={el => { if (el) { const c = el.getContext('2d')!; c.clearRect(0,0,64,48); c.drawImage(f.canvas, 0, 0, 64, 48); } }} style={{ background: '#fff' }} />
                  <div style={{ fontSize: 10 }}>{i+1}</div>
                  <input type="number" value={f.duration} onClick={e => e.stopPropagation()} onChange={e => setFrames(prev => prev.map((fr, j) => j === i ? { ...fr, duration: +e.target.value } : fr))} style={{ width: 48, fontSize: 10 }} />
                  <button className="icon-btn" onClick={e => { e.stopPropagation(); duplicateFrame(i); }}>Dup</button>
                  <button className="icon-btn" onClick={e => { e.stopPropagation(); deleteFrame(i); }}>Del</button>
                </div>
              ))}
              {frames.length === 0 && <button className="btn-secondary" onClick={addFrame}>Add first frame</button>}
            </div>
          </div>
        )}
<div className="mobile-bottom-bar">
          <button className="icon-btn" onClick={() => setLeftOpen(true)}>Brushes</button>
          <button className="icon-btn" onClick={() => setTool('brush')}>Brush</button>
          <button className="icon-btn" onClick={() => setTool('eraser')}>Eraser</button>
          <button className="icon-btn" onClick={() => setColorOpen(true)} style={{ background: color, width: 36, height: 36, borderRadius: 8 }}> </button>
          <button className="icon-btn" onClick={() => setRightOpen(true)}>Layers</button>
          <button className="icon-btn" onClick={() => setView('home')}>Home</button>
        </div>
        <div className="status-bar"><span>{canvasSize.w} x {canvasSize.h}</span><span>{selectedBrush.name}</span><span>Tool: {tool}</span><span>Layers: {layers.length}</span></div>
      </div>
      <ColorStudio color={color} alpha={alpha} onChange={(hex, a) => { setColor(hex); setAlpha(a); setRecentColors(prev => [hex, ...prev.filter(c => c !== hex)].slice(0, 12)); }} onEyedropper={() => { setColorOpen(false); setTool('picker'); }} recent={recentColors} favorites={favoriteColors} onToggleFavorite={(hex) => setFavoriteColors(prev => prev.includes(hex) ? prev.filter(c => c !== hex) : [...prev, hex])} open={colorOpen} onClose={() => setColorOpen(false)} />
    </div>
  );
}

export default App;
