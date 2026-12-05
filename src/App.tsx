import { useState, useRef, useEffect, useCallback } from 'react';
import './App.css';
import { ColorStudio } from './ColorStudio';

interface Layer { id: string; name: string; visible: boolean; opacity: number; blendMode: GlobalCompositeOperation; canvas: HTMLCanvasElement; locked: boolean; }
interface Project { id: string; name: string; width: number; height: number; layers: { id: string; name: string; visible: boolean; opacity: number; blendMode: string; dataURL: string; locked: boolean }[]; thumbnail: string; updatedAt: number; createdAt: number; }
interface Brush { id: string; name: string; category: string; description: string; size: number; opacity: number; spacing: number; hardness: number; scatter: number; isEraser?: boolean; type: 'round' | 'soft' | 'grainy' | 'textured' | 'particle' | 'calligraphic'; }

const BRUSHES: Brush[] = [
  { id: 'hb', name: 'HB Pencil', category: 'Pencils', description: 'Natural graphite grain', size: 4, opacity: 0.85, spacing: 0.1, hardness: 0.7, scatter: 0.02, type: 'grainy' },
  { id: '2b', name: '2B Pencil', category: 'Pencils', description: 'Softer darker graphite', size: 6, opacity: 0.9, spacing: 0.12, hardness: 0.5, scatter: 0.04, type: 'grainy' },
  { id: 'mech', name: 'Mechanical Pencil', category: 'Pencils', description: 'Precise uniform lines', size: 2, opacity: 1, spacing: 0.05, hardness: 0.95, scatter: 0, type: 'round' },
  { id: 'tech', name: 'Technical Pen', category: 'Inks', description: 'Precise uniform ink', size: 2, opacity: 1, spacing: 0.03, hardness: 1, scatter: 0, type: 'round' },
  { id: 'brushpen', name: 'Brush Pen', category: 'Inks', description: 'Tapered calligraphic', size: 12, opacity: 0.95, spacing: 0.06, hardness: 0.6, scatter: 0, type: 'calligraphic' },
  { id: 'round', name: 'Round Paint', category: 'Painting', description: 'Traditional round', size: 24, opacity: 0.85, spacing: 0.1, hardness: 0.5, scatter: 0, type: 'soft' },
  { id: 'dry', name: 'Dry Brush', category: 'Painting', description: 'Broken bristly texture', size: 28, opacity: 0.7, spacing: 0.2, hardness: 0.3, scatter: 0.18, type: 'textured' },
  { id: 'wetwc', name: 'Wet Watercolour', category: 'Watercolour', description: 'Soft spreading pigment', size: 48, opacity: 0.4, spacing: 0.25, hardness: 0.1, scatter: 0.12, type: 'soft' },
  { id: 'airsoft', name: 'Soft Airbrush', category: 'Airbrush', description: 'Feathered soft spray', size: 60, opacity: 0.25, spacing: 0.4, hardness: 0.05, scatter: 0.1, type: 'soft' },
  { id: 'charcoal', name: 'Compressed Charcoal', category: 'Charcoal', description: 'Dense dark charcoal', size: 16, opacity: 0.85, spacing: 0.15, hardness: 0.4, scatter: 0.1, type: 'grainy' },
  { id: 'speckle', name: 'Speckle', category: 'Texture', description: 'Scattered dots', size: 20, opacity: 0.8, spacing: 0.5, hardness: 0.6, scatter: 0.45, type: 'particle' },
  { id: 'eraser', name: 'Eraser', category: 'Tools', description: 'Soft erase', size: 30, opacity: 1, spacing: 0.1, hardness: 0.5, scatter: 0, type: 'soft', isEraser: true },
];

const CATEGORIES = ['All', 'Pencils', 'Inks', 'Painting', 'Watercolour', 'Airbrush', 'Charcoal', 'Texture', 'Tools'];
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
  return new Promise<void>((resolve, reject) => { const tx = db.transaction(STORE, 'readwrite'); const req = tx.objectStore(STORE).put(p); req.onsuccess = () => resolve(); req.onerror = () => reject(req.error); });
}

async function deleteProject(id: string) {
  const db = await openDB();
  return new Promise<void>((resolve) => { const tx = db.transaction(STORE, 'readwrite'); tx.objectStore(STORE).delete(id); tx.oncomplete = () => resolve(); });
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
  const [color, setColor] = useState('#000000');
  const [alpha, setAlpha] = useState(1);
  const [category, setCategory] = useState('All');
  const [brushSearch, setBrushSearch] = useState('');
  const [leftOpen, setLeftOpen] = useState(false);
  const [rightOpen, setRightOpen] = useState(false);
  const [colorOpen, setColorOpen] = useState(false);
  const [saveStatus, setSaveStatus] = useState('Saved');
  const [isDrawing, setIsDrawing] = useState(false);
  const [recentColors, setRecentColors] = useState<string[]>([]);
  const [favoriteColors, setFavoriteColors] = useState<string[]>(['#ff6b35', '#000000', '#ffffff']);
  const [undoStack, setUndoStack] = useState<string[]>([]);
  const [redoStack, setRedoStack] = useState<string[]>([]);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const lastPoint = useRef<{ x: number; y: number } | null>(null);
  const currentProjectId = useRef<string | null>(null);
  const drawingPointerId = useRef<number | null>(null);

  const refreshProjects = useCallback(async () => { const all = await loadAllProjects(); setProjects(all.sort((a, b) => b.updatedAt - a.updatedAt)); }, []);
  useEffect(() => { refreshProjects(); }, [refreshProjects]);

  const createLayer = (name: string, w: number, h: number, fill?: string) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const ctx = c.getContext('2d')!; if (fill) { ctx.fillStyle = fill; ctx.fillRect(0, 0, w, h); }
    return { id: crypto.randomUUID(), name, visible: true, opacity: 1, blendMode: 'source-over' as GlobalCompositeOperation, canvas: c, locked: false };
  };

  const composite = useCallback(() => {
    const main = canvasRef.current; if (!main) return;
    const ctx = main.getContext('2d')!;
    ctx.clearRect(0, 0, main.width, main.height);
    if (!transparent) { ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, main.width, main.height); }
    layers.forEach(l => { if (!l.visible) return; ctx.globalAlpha = l.opacity; ctx.globalCompositeOperation = l.blendMode; ctx.drawImage(l.canvas, 0, 0); });
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }, [layers, transparent]);
  useEffect(() => { composite(); }, [layers, composite]);

  const getActive = () => layers.find(l => l.id === activeLayerId);

  const pushUndo = () => { const layer = getActive(); if (!layer) return; setUndoStack(prev => [...prev.slice(-19), layer.canvas.toDataURL()]); setRedoStack([]); };
  const undo = () => {
    if (undoStack.length === 0) return; const layer = getActive(); if (!layer) return;
    const current = layer.canvas.toDataURL(); setRedoStack(prev => [...prev, current]);
    const prevData = undoStack[undoStack.length - 1]; setUndoStack(s => s.slice(0, -1));
    const img = new Image(); img.onload = () => { const ctx = layer.canvas.getContext('2d')!; ctx.clearRect(0, 0, layer.canvas.width, layer.canvas.height); ctx.drawImage(img, 0, 0); composite(); }; img.src = prevData;
  };
  const redo = () => {
    if (redoStack.length === 0) return; const layer = getActive(); if (!layer) return;
    const current = layer.canvas.toDataURL(); setUndoStack(prev => [...prev, current]);
    const nextData = redoStack[redoStack.length - 1]; setRedoStack(s => s.slice(0, -1));
    const img = new Image(); img.onload = () => { const ctx = layer.canvas.getContext('2d')!; ctx.clearRect(0, 0, layer.canvas.width, layer.canvas.height); ctx.drawImage(img, 0, 0); composite(); }; img.src = nextData;
  };

  const getCoords = (e: React.PointerEvent | PointerEvent) => {
    const c = canvasRef.current!; const r = c.getBoundingClientRect();
    return { x: (e.clientX - r.left) * (c.width / r.width), y: (e.clientY - r.top) * (c.height / r.height), pressure: (e as PointerEvent).pressure || 0.5 };
  };

  const drawStamp = (ctx: CanvasRenderingContext2D, x: number, y: number, brush: Brush, size: number, op: number, col: string, pressure = 0.5) => {
    const pSize = size * (0.4 + pressure * 0.6); const pOp = op * (0.5 + pressure * 0.5);
    ctx.save(); ctx.globalAlpha = pOp * alpha;
    if (brush.isEraser || tool === 'eraser') { ctx.globalCompositeOperation = 'destination-out'; ctx.fillStyle = 'rgba(0,0,0,1)'; }
    else { ctx.globalCompositeOperation = 'source-over'; ctx.fillStyle = col; }
    const s = pSize;
    if (brush.type === 'round' || brush.type === 'calligraphic') { ctx.beginPath(); ctx.arc(x, y, s / 2, 0, Math.PI * 2); ctx.fill(); }
    else if (brush.type === 'soft') {
      const g = ctx.createRadialGradient(x, y, 0, x, y, s / 2);
      g.addColorStop(0, col); g.addColorStop(Math.max(0.1, brush.hardness), col); g.addColorStop(1, 'transparent');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, s / 2, 0, Math.PI * 2); ctx.fill();
    } else if (brush.type === 'grainy' || brush.type === 'textured') {
      const n = 6 + Math.floor(brush.scatter * 10);
      for (let i = 0; i < n; i++) {
        const ox = (Math.random() - 0.5) * s * (0.3 + brush.scatter); const oy = (Math.random() - 0.5) * s * (0.3 + brush.scatter);
        ctx.globalAlpha = pOp * alpha * (0.35 + Math.random() * 0.65);
        ctx.beginPath(); ctx.arc(x + ox, y + oy, s * (0.15 + Math.random() * 0.25), 0, Math.PI * 2); ctx.fill();
      }
    } else if (brush.type === 'particle') {
      const count = 3 + Math.floor(brush.scatter * 14);
      for (let i = 0; i < count; i++) {
        const ang = Math.random() * Math.PI * 2; const dist = Math.random() * s * brush.scatter * 1.8;
        ctx.globalAlpha = pOp * alpha * (0.45 + Math.random() * 0.55);
        ctx.beginPath(); ctx.arc(x + Math.cos(ang) * dist, y + Math.sin(ang) * dist, s * 0.12, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.restore();
  };

  const onPointerDown = (e: React.PointerEvent) => {
    e.preventDefault();
    const canvas = canvasRef.current!;
    canvas.setPointerCapture(e.pointerId);
    drawingPointerId.current = e.pointerId;
    if (tool === 'picker') {
      const { x, y } = getCoords(e);
      const ctx = canvas.getContext('2d')!;
      const px = ctx.getImageData(Math.floor(x), Math.floor(y), 1, 1).data;
      const hex = '#' + [px[0], px[1], px[2]].map(v => v.toString(16).padStart(2, '0')).join('');
      setColor(hex); setRecentColors(prev => [hex, ...prev.filter(c => c !== hex)].slice(0, 12)); setTool('brush'); return;
    }
    pushUndo();
    setIsDrawing(true);
    const layer = getActive(); if (!layer || layer.locked) return;
    const { x, y, pressure } = getCoords(e);
    lastPoint.current = { x, y };
    drawStamp(layer.canvas.getContext('2d')!, x, y, { ...selectedBrush, hardness: brushHardness, scatter: brushScatter }, brushSize, opacity, color, pressure);
    composite();
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (!isDrawing || drawingPointerId.current !== e.pointerId) return;
    const layer = getActive(); if (!layer || layer.locked || !lastPoint.current) return;
    const { x, y, pressure } = getCoords(e);
    const dx = x - lastPoint.current.x, dy = y - lastPoint.current.y;
    const dist = Math.hypot(dx, dy);
    const step = Math.max(1, brushSize * brushSpacing);
    const steps = Math.max(1, Math.floor(dist / step));
    const ctx = layer.canvas.getContext('2d')!;
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      drawStamp(ctx, lastPoint.current.x + dx * t, lastPoint.current.y + dy * t, { ...selectedBrush, hardness: brushHardness, scatter: brushScatter }, brushSize, opacity, color, pressure);
    }
    lastPoint.current = { x, y }; composite();
  };

  const onPointerUp = (e: React.PointerEvent) => {
    if (canvasRef.current && drawingPointerId.current === e.pointerId) { try { canvasRef.current.releasePointerCapture(e.pointerId); } catch {} }
    drawingPointerId.current = null; setIsDrawing(false); lastPoint.current = null;
  };
  const onPointerCancel = onPointerUp;

  const startNewProject = () => {
    const id = crypto.randomUUID();
    const bg = transparent ? undefined : newBg;
    const layer = createLayer('Background', newW, newH, bg);
    currentProjectId.current = id;
    setCurrentProject({ id, name: newName || 'Untitled', width: newW, height: newH, layers: [], thumbnail: '', updatedAt: Date.now(), createdAt: Date.now() });
    setLayers([layer]); setActiveLayerId(layer.id); setUndoStack([]); setRedoStack([]);
    setShowNew(false); setView('draw');
    setTimeout(() => { if (canvasRef.current) { canvasRef.current.width = newW; canvasRef.current.height = newH; composite(); } }, 50);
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
    setView('draw');
    setTimeout(() => { if (canvasRef.current) { canvasRef.current.width = p.width; canvasRef.current.height = p.height; composite(); } }, 50);
  };

  const saveCurrent = async () => {
    if (!currentProjectId.current || !canvasRef.current) return;
    setSaveStatus('Saving...');
    const layerData = layers.map(l => ({ id: l.id, name: l.name, visible: l.visible, opacity: l.opacity, blendMode: l.blendMode, dataURL: l.canvas.toDataURL(), locked: l.locked }));
    const thumb = document.createElement('canvas'); thumb.width = 300; thumb.height = 200;
    const tctx = thumb.getContext('2d')!; if (!transparent) { tctx.fillStyle = '#fff'; tctx.fillRect(0, 0, 300, 200); }
    tctx.drawImage(canvasRef.current, 0, 0, 300, 200);
    const proj: Project = { id: currentProjectId.current, name: currentProject?.name || 'Untitled', width: canvasRef.current.width, height: canvasRef.current.height, layers: layerData, thumbnail: thumb.toDataURL(), updatedAt: Date.now(), createdAt: currentProject?.createdAt || Date.now() };
    await saveProject(proj); setCurrentProject(proj); setSaveStatus('Saved'); refreshProjects();
  };

  const deleteLayer = (id: string) => {
    if (layers.length <= 1) { alert('At least one layer is required.'); return; }
    if (!confirm('Delete this layer?')) return;
    const remaining = layers.filter(l => l.id !== id);
    setLayers(remaining);
    if (activeLayerId === id) setActiveLayerId(remaining[remaining.length - 1].id);
  };

  const filteredBrushes = BRUSHES.filter(b => (category === 'All' || b.category === category) && b.name.toLowerCase().includes(brushSearch.toLowerCase()));
  const filteredProjects = projects.filter(p => p.name.toLowerCase().includes(search.toLowerCase())).sort((a, b) => sortBy === 'name' ? a.name.localeCompare(b.name) : sortBy === 'created' ? b.createdAt - a.createdAt : b.updatedAt - a.updatedAt);
  const selectBrush = (b: Brush) => { setSelectedBrush(b); setBrushSize(b.size); setOpacity(b.opacity); setBrushSpacing(b.spacing); setBrushHardness(b.hardness); setBrushScatter(b.scatter); setTool(b.isEraser ? 'eraser' : 'brush'); setLeftOpen(false); };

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
                  <button className="icon-btn" onClick={e => { e.stopPropagation(); const n = prompt('Rename', p.name); if (n) { saveProject({ ...p, name: n, updatedAt: Date.now() }); refreshProjects(); } }}>Rename</button>
                  <button className="icon-btn" onClick={e => { e.stopPropagation(); if (confirm('Delete this project?')) { deleteProject(p.id); refreshProjects(); } }}>Delete</button>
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
          <button onClick={() => { saveCurrent(); setView('home'); }}>Gallery</button>
          <button onClick={undo}>Undo</button>
          <button onClick={redo}>Redo</button>
          <button onClick={saveCurrent}>Save</button>
          <button className={tool === 'brush' ? 'active' : ''} onClick={() => setTool('brush')}>Brush</button>
          <button className={tool === 'eraser' ? 'active' : ''} onClick={() => setTool('eraser')}>Eraser</button>
          <button className={tool === 'picker' ? 'active' : ''} onClick={() => setTool('picker')}>Eyedropper</button>
          <button onClick={() => setLeftOpen(true)}>Brushes</button>
          <button onClick={() => setRightOpen(true)}>Layers</button>
          <button onClick={() => setColorOpen(true)} style={{ background: color, width: 28, height: 28, borderRadius: 6, border: '1px solid #555' }} />
          <span style={{ marginLeft: 'auto', fontSize: 12, color: '#aaa' }}>{saveStatus}</span>
        </div>
        <div className="main-area">
          <div className={`side-panel ${leftOpen ? 'mobile-open' : ''}`}>
            <div className="panel-header">Brushes <button className="icon-btn" onClick={() => setLeftOpen(false)}>X</button></div>
            <div className="panel-content">
              <input className="search-input" placeholder="Search brushes..." value={brushSearch} onChange={e => setBrushSearch(e.target.value)} style={{ marginBottom: 10, width: '100%' }} />
              <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginBottom: 10 }}>{CATEGORIES.map(c => <button key={c} className={`preset-btn ${category === c ? 'active' : ''}`} style={{ padding: '6px 10px', fontSize: 12 }} onClick={() => setCategory(c)}>{c}</button>)}</div>
              {filteredBrushes.map(b => (<div key={b.id} className={`brush-item ${selectedBrush.id === b.id ? 'active' : ''}`} onClick={() => selectBrush(b)}><div><div style={{ fontSize: 14 }}>{b.name}</div><div style={{ fontSize: 11, color: '#aaa' }}>{b.description} · {b.type}</div></div></div>))}
              <div style={{ marginTop: 16 }}>
                <div className="form-group"><label>Size: {brushSize}</label><input type="range" min={1} max={200} value={brushSize} onChange={e => setBrushSize(+e.target.value)} style={{ width: '100%' }} /></div>
                <div className="form-group"><label>Opacity: {Math.round(opacity * 100)}%</label><input type="range" min={0.05} max={1} step={0.01} value={opacity} onChange={e => setOpacity(+e.target.value)} style={{ width: '100%' }} /></div>
                <div className="form-group"><label>Spacing: {brushSpacing.toFixed(2)}</label><input type="range" min={0.01} max={1} step={0.01} value={brushSpacing} onChange={e => setBrushSpacing(+e.target.value)} style={{ width: '100%' }} /></div>
                <div className="form-group"><label>Hardness: {brushHardness.toFixed(2)}</label><input type="range" min={0} max={1} step={0.01} value={brushHardness} onChange={e => setBrushHardness(+e.target.value)} style={{ width: '100%' }} /></div>
                <div className="form-group"><label>Scatter: {brushScatter.toFixed(2)}</label><input type="range" min={0} max={1} step={0.01} value={brushScatter} onChange={e => setBrushScatter(+e.target.value)} style={{ width: '100%' }} /></div>
              </div>
            </div>
          </div>
          <div className="canvas-wrap">
            <canvas ref={canvasRef} className="drawing-canvas" onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerCancel} />
          </div>
          <div className={`side-panel right ${rightOpen ? 'mobile-open' : ''}`}>
            <div className="panel-header">Layers <button className="icon-btn" onClick={() => setRightOpen(false)}>X</button></div>
            <div className="panel-content">
              <button className="btn-secondary" style={{ width: '100%', marginBottom: 10 }} onClick={() => { const l = createLayer('Layer ' + (layers.length + 1), canvasRef.current?.width || 1024, canvasRef.current?.height || 1024); setLayers(prev => [...prev, l]); setActiveLayerId(l.id); }}>+ Add Layer</button>
              {[...layers].reverse().map(l => (
                <div key={l.id} className={`layer-item ${l.id === activeLayerId ? 'selected' : ''}`} onClick={() => setActiveLayerId(l.id)}>
                  <span style={{ flex: 1 }} onDoubleClick={() => { const n = prompt('Rename layer', l.name); if (n) setLayers(prev => prev.map(x => x.id === l.id ? { ...x, name: n } : x)); }}>{l.name}</span>
                  <button className="icon-btn" onClick={e => { e.stopPropagation(); setLayers(prev => prev.map(x => x.id === l.id ? { ...x, visible: !x.visible } : x)); }}>{l.visible ? 'Eye' : 'Hide'}</button>
                  <button className="icon-btn" onClick={e => { e.stopPropagation(); deleteLayer(l.id); }}>X</button>
                </div>
              ))}
              {getActive() && (<div className="form-group" style={{ marginTop: 12 }}><label>Layer Opacity: {Math.round((getActive()?.opacity || 1) * 100)}%</label><input type="range" min={0} max={1} step={0.01} value={getActive()?.opacity || 1} onChange={e => setLayers(prev => prev.map(l => l.id === activeLayerId ? { ...l, opacity: +e.target.value } : l))} style={{ width: '100%' }} /></div>)}
            </div>
          </div>
        </div>
        <div className="mobile-bottom-bar">
          <button className="icon-btn" onClick={() => setLeftOpen(true)}>Brushes</button>
          <button className="icon-btn" onClick={() => setTool('brush')}>Brush</button>
          <button className="icon-btn" onClick={() => setTool('eraser')}>Eraser</button>
          <button className="icon-btn" onClick={() => setColorOpen(true)} style={{ background: color, width: 36, height: 36, borderRadius: 8 }}> </button>
          <button className="icon-btn" onClick={() => setRightOpen(true)}>Layers</button>
          <button className="icon-btn" onClick={() => setView('home')}>Home</button>
        </div>
        <div className="status-bar"><span>{canvasRef.current?.width || 0} x {canvasRef.current?.height || 0}</span><span>{selectedBrush.name}</span><span>Tool: {tool}</span><span>Layers: {layers.length}</span></div>
      </div>
      <ColorStudio color={color} alpha={alpha} onChange={(hex, a) => { setColor(hex); setAlpha(a); setRecentColors(prev => [hex, ...prev.filter(c => c !== hex)].slice(0, 12)); }} onEyedropper={() => { setColorOpen(false); setTool('picker'); }} recent={recentColors} favorites={favoriteColors} onToggleFavorite={(hex) => setFavoriteColors(prev => prev.includes(hex) ? prev.filter(c => c !== hex) : [...prev, hex])} open={colorOpen} onClose={() => setColorOpen(false)} />
    </div>
  );
}

export default App;
