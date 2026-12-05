import { useState, useRef, useEffect, useCallback } from 'react';
import './App.css';

interface Layer {
  id: string;
  name: string;
  visible: boolean;
  opacity: number;
  blendMode: GlobalCompositeOperation;
  canvas: HTMLCanvasElement;
  locked: boolean;
}

interface Project {
  id: string;
  name: string;
  width: number;
  height: number;
  layers: { id: string; name: string; visible: boolean; opacity: number; blendMode: string; dataURL: string; locked: boolean }[];
  thumbnail: string;
  updatedAt: number;
  createdAt: number;
}

interface Brush {
  id: string;
  name: string;
  category: string;
  description: string;
  size: number;
  opacity: number;
  spacing: number;
  hardness: number;
  scatter: number;
  isEraser?: boolean;
  type: 'round' | 'soft' | 'grainy' | 'textured' | 'particle' | 'calligraphic';
}

const BRUSHES: Brush[] = [
  { id: 'hb', name: 'HB Pencil', category: 'Pencils', description: 'Natural graphite', size: 4, opacity: 0.85, spacing: 0.1, hardness: 0.7, scatter: 0, type: 'grainy' },
  { id: '2b', name: '2B Pencil', category: 'Pencils', description: 'Softer darker graphite', size: 6, opacity: 0.9, spacing: 0.12, hardness: 0.5, scatter: 0.02, type: 'grainy' },
  { id: '6b', name: '6B Pencil', category: 'Pencils', description: 'Very dark expressive', size: 10, opacity: 0.95, spacing: 0.15, hardness: 0.3, scatter: 0.04, type: 'grainy' },
  { id: 'mech', name: 'Mechanical Pencil', category: 'Pencils', description: 'Precise uniform', size: 2, opacity: 1, spacing: 0.05, hardness: 0.9, scatter: 0, type: 'round' },
  { id: 'tech', name: 'Technical Pen', category: 'Inks', description: 'Precise uniform ink', size: 2, opacity: 1, spacing: 0.03, hardness: 1, scatter: 0, type: 'round' },
  { id: 'fineliner', name: 'Fine Liner', category: 'Inks', description: 'Clean outlines', size: 3, opacity: 1, spacing: 0.04, hardness: 0.95, scatter: 0, type: 'round' },
  { id: 'brushpen', name: 'Brush Pen', category: 'Inks', description: 'Tapered calligraphic', size: 12, opacity: 0.95, spacing: 0.06, hardness: 0.6, scatter: 0, type: 'calligraphic' },
  { id: 'fountain', name: 'Fountain Pen', category: 'Inks', description: 'Variable width ink', size: 8, opacity: 0.9, spacing: 0.05, hardness: 0.7, scatter: 0, type: 'calligraphic' },
  { id: 'round', name: 'Round Paint', category: 'Painting', description: 'Traditional round', size: 24, opacity: 0.85, spacing: 0.1, hardness: 0.5, scatter: 0, type: 'soft' },
  { id: 'flat', name: 'Flat Brush', category: 'Painting', description: 'Square-ended strokes', size: 32, opacity: 0.8, spacing: 0.12, hardness: 0.4, scatter: 0, type: 'soft' },
  { id: 'dry', name: 'Dry Brush', category: 'Painting', description: 'Broken texture', size: 28, opacity: 0.7, spacing: 0.2, hardness: 0.3, scatter: 0.15, type: 'textured' },
  { id: 'impasto', name: 'Impasto', category: 'Painting', description: 'Thick raised paint', size: 40, opacity: 0.9, spacing: 0.15, hardness: 0.2, scatter: 0.05, type: 'textured' },
  { id: 'wetwc', name: 'Wet Watercolour', category: 'Watercolour', description: 'Soft spreading', size: 48, opacity: 0.4, spacing: 0.25, hardness: 0.1, scatter: 0.1, type: 'soft' },
  { id: 'wash', name: 'Watercolour Wash', category: 'Watercolour', description: 'Broad translucent', size: 80, opacity: 0.3, spacing: 0.3, hardness: 0.05, scatter: 0.05, type: 'soft' },
  { id: 'granulating', name: 'Granulating WC', category: 'Watercolour', description: 'Visible granulation', size: 36, opacity: 0.5, spacing: 0.2, hardness: 0.2, scatter: 0.25, type: 'particle' },
  { id: 'airsoft', name: 'Soft Airbrush', category: 'Airbrush', description: 'Feathered spray', size: 60, opacity: 0.25, spacing: 0.4, hardness: 0.05, scatter: 0.1, type: 'soft' },
  { id: 'airhard', name: 'Hard Airbrush', category: 'Airbrush', description: 'Defined spray', size: 40, opacity: 0.4, spacing: 0.3, hardness: 0.3, scatter: 0.05, type: 'soft' },
  { id: 'glow', name: 'Glow Brush', category: 'Airbrush', description: 'Luminous soft', size: 50, opacity: 0.35, spacing: 0.35, hardness: 0.1, scatter: 0.15, type: 'soft' },
  { id: 'charcoal', name: 'Compressed Charcoal', category: 'Charcoal', description: 'Dense dark', size: 16, opacity: 0.85, spacing: 0.15, hardness: 0.4, scatter: 0.08, type: 'grainy' },
  { id: 'vine', name: 'Vine Charcoal', category: 'Charcoal', description: 'Loose marks', size: 20, opacity: 0.7, spacing: 0.2, hardness: 0.25, scatter: 0.12, type: 'grainy' },
  { id: 'pastel', name: 'Soft Pastel', category: 'Charcoal', description: 'Powdery pastel', size: 24, opacity: 0.65, spacing: 0.18, hardness: 0.2, scatter: 0.1, type: 'grainy' },
  { id: 'speckle', name: 'Speckle', category: 'Texture', description: 'Scattered dots', size: 20, opacity: 0.8, spacing: 0.5, hardness: 0.6, scatter: 0.4, type: 'particle' },
  { id: 'stipple', name: 'Stipple', category: 'Texture', description: 'Controlled dots', size: 8, opacity: 0.9, spacing: 0.6, hardness: 0.8, scatter: 0.3, type: 'particle' },
  { id: 'halftone', name: 'Halftone', category: 'Texture', description: 'Comic dots', size: 12, opacity: 0.85, spacing: 0.7, hardness: 0.7, scatter: 0.2, type: 'particle' },
  { id: 'paper', name: 'Paper Grain', category: 'Texture', description: 'Paper texture', size: 30, opacity: 0.6, spacing: 0.15, hardness: 0.3, scatter: 0.05, type: 'textured' },
  { id: 'leaf', name: 'Leaf Stamp', category: 'Nature', description: 'Individual leaves', size: 28, opacity: 0.9, spacing: 0.8, hardness: 0.5, scatter: 0.5, type: 'particle' },
  { id: 'grass', name: 'Grass', category: 'Nature', description: 'Grass blades', size: 16, opacity: 0.8, spacing: 0.4, hardness: 0.4, scatter: 0.3, type: 'particle' },
  { id: 'sparkle', name: 'Sparkle', category: 'Nature', description: 'Scattered sparkles', size: 10, opacity: 0.95, spacing: 0.9, hardness: 0.8, scatter: 0.6, type: 'particle' },
  { id: 'eraser', name: 'Eraser', category: 'Tools', description: 'Soft erase', size: 30, opacity: 1, spacing: 0.1, hardness: 0.5, scatter: 0, type: 'soft', isEraser: true },
];

const CATEGORIES = ['All', 'Pencils', 'Inks', 'Painting', 'Watercolour', 'Airbrush', 'Charcoal', 'Texture', 'Nature', 'Tools'];

const PRESETS = [
  { name: 'Square', w: 1024, h: 1024 },
  { name: 'Portrait', w: 1080, h: 1920 },
  { name: 'Landscape', w: 1920, h: 1080 },
  { name: '1080p', w: 1920, h: 1080 },
  { name: 'Instagram', w: 1080, h: 1080 },
  { name: 'Story', w: 1080, h: 1920 },
];

const DB_NAME = 'PopcornStudioDB';
const STORE = 'projects';

const openDB = (): Promise<IDBDatabase> => new Promise((resolve, reject) => {
  const req = indexedDB.open(DB_NAME, 1);
  req.onupgradeneeded = (e) => {
    const db = (e.target as IDBOpenDBRequest).result;
    if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'id' });
  };
  req.onsuccess = () => resolve(req.result);
  req.onerror = () => reject(req.error);
});

async function loadAllProjects(): Promise<Project[]> {
  const db = await openDB();
  return new Promise((resolve) => {
    const tx = db.transaction(STORE, 'readonly');
    const req = tx.objectStore(STORE).getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => resolve([]);
  });
}

async function saveProject(p: Project) {
  const db = await openDB();
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    const req = tx.objectStore(STORE).put(p);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

async function deleteProject(id: string) {
  const db = await openDB();
  return new Promise<void>((resolve) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).delete(id);
    tx.oncomplete = () => resolve();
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
  const [tool, setTool] = useState<'brush' | 'eraser' | 'fill' | 'picker'>('brush');
  const [selectedBrush, setSelectedBrush] = useState<Brush>(BRUSHES[0]);
  const [brushSize, setBrushSize] = useState(BRUSHES[0].size);
  const [opacity, setOpacity] = useState(BRUSHES[0].opacity);
  const [color, setColor] = useState('#000000');
  const [category, setCategory] = useState('All');
  const [brushSearch, setBrushSearch] = useState('');
  const [leftOpen, setLeftOpen] = useState(false);
  const [rightOpen, setRightOpen] = useState(false);
  const [saveStatus, setSaveStatus] = useState('Saved');
  const [isDrawing, setIsDrawing] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const lastPoint = useRef<{x: number; y: number} | null>(null);
  const currentProjectId = useRef<string | null>(null);

  const refreshProjects = useCallback(async () => {
    const all = await loadAllProjects();
    setProjects(all.sort((a, b) => b.updatedAt - a.updatedAt));
  }, []);

  useEffect(() => { refreshProjects(); }, [refreshProjects]);

  const createLayer = (name: string, w: number, h: number, fill?: string) => {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d')!;
    if (fill) { ctx.fillStyle = fill; ctx.fillRect(0, 0, w, h); }
    return { id: crypto.randomUUID(), name, visible: true, opacity: 1, blendMode: 'source-over' as GlobalCompositeOperation, canvas: c, locked: false };
  };

  const startNewProject = () => {
    const id = crypto.randomUUID();
    const bg = transparent ? undefined : newBg;
    const layer = createLayer('Background', newW, newH, bg);
    const proj: Project = { id, name: newName || 'Untitled', width: newW, height: newH, layers: [], thumbnail: '', updatedAt: Date.now(), createdAt: Date.now() };
    currentProjectId.current = id;
    setCurrentProject(proj);
    setLayers([layer]);
    setActiveLayerId(layer.id);
    setShowNew(false);
    setView('draw');
    setTimeout(() => {
      if (canvasRef.current) {
        canvasRef.current.width = newW;
        canvasRef.current.height = newH;
        composite();
      }
    }, 50);
  };

  const openProject = (p: Project) => {
    currentProjectId.current = p.id;
    setCurrentProject(p);
    const newLayers: Layer[] = [];
    p.layers.forEach(ld => {
      const c = document.createElement('canvas');
      c.width = p.width; c.height = p.height;
      const img = new Image();
      img.onload = () => { c.getContext('2d')!.drawImage(img, 0, 0); composite(); };
      img.src = ld.dataURL;
      newLayers.push({ id: ld.id, name: ld.name, visible: ld.visible, opacity: ld.opacity, blendMode: ld.blendMode as GlobalCompositeOperation, canvas: c, locked: ld.locked });
    });
    if (newLayers.length === 0) newLayers.push(createLayer('Background', p.width, p.height, '#ffffff'));
    setLayers(newLayers);
    setActiveLayerId(newLayers[0].id);
    setView('draw');
    setTimeout(() => {
      if (canvasRef.current) {
        canvasRef.current.width = p.width;
        canvasRef.current.height = p.height;
        composite();
      }
    }, 100);
  };

  const composite = useCallback(() => {
    const main = canvasRef.current;
    if (!main) return;
    const ctx = main.getContext('2d')!;
    ctx.clearRect(0, 0, main.width, main.height);
    layers.forEach(l => {
      if (!l.visible) return;
      ctx.globalAlpha = l.opacity;
      ctx.globalCompositeOperation = l.blendMode;
      ctx.drawImage(l.canvas, 0, 0);
    });
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }, [layers]);

  useEffect(() => { composite(); }, [layers, composite]);

  const getActive = () => layers.find(l => l.id === activeLayerId);

  const getCoords = (e: React.PointerEvent) => {
    const c = canvasRef.current!;
    const r = c.getBoundingClientRect();
    return { x: (e.clientX - r.left) * (c.width / r.width), y: (e.clientY - r.top) * (c.height / r.height) };
  };

  const drawStamp = (ctx: CanvasRenderingContext2D, x: number, y: number, brush: Brush, size: number, op: number, col: string) => {
    ctx.save();
    ctx.globalAlpha = op;
    if (brush.isEraser || tool === 'eraser') {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = 'rgba(0,0,0,1)';
    } else {
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = col;
    }
    const s = size;
    if (brush.type === 'round' || brush.type === 'calligraphic') {
      ctx.beginPath(); ctx.arc(x, y, s / 2, 0, Math.PI * 2); ctx.fill();
    } else if (brush.type === 'soft') {
      const g = ctx.createRadialGradient(x, y, 0, x, y, s / 2);
      g.addColorStop(0, col); g.addColorStop(1, 'transparent');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, s / 2, 0, Math.PI * 2); ctx.fill();
    } else if (brush.type === 'grainy' || brush.type === 'textured') {
      for (let i = 0; i < 8; i++) {
        const ox = (Math.random() - 0.5) * s * brush.scatter * 4;
        const oy = (Math.random() - 0.5) * s * brush.scatter * 4;
        ctx.globalAlpha = op * (0.4 + Math.random() * 0.6);
        ctx.beginPath(); ctx.arc(x + ox, y + oy, s * (0.2 + Math.random() * 0.3), 0, Math.PI * 2); ctx.fill();
      }
    } else if (brush.type === 'particle') {
      const count = 4 + Math.floor(brush.scatter * 12);
      for (let i = 0; i < count; i++) {
        const ang = Math.random() * Math.PI * 2;
        const dist = Math.random() * s * brush.scatter * 2;
        ctx.globalAlpha = op * (0.5 + Math.random() * 0.5);
        ctx.beginPath(); ctx.arc(x + Math.cos(ang) * dist, y + Math.sin(ang) * dist, s * 0.15, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.restore();
  };

  const onPointerDown = (e: React.PointerEvent) => {
    e.preventDefault();
    if (tool === 'picker') {
      const { x, y } = getCoords(e);
      const ctx = canvasRef.current!.getContext('2d')!;
      const px = ctx.getImageData(x, y, 1, 1).data;
      setColor('#' + [px[0], px[1], px[2]].map(v => v.toString(16).padStart(2, '0')).join(''));
      setTool('brush');
      return;
    }
    setIsDrawing(true);
    const layer = getActive();
    if (!layer || layer.locked) return;
    const { x, y } = getCoords(e);
    lastPoint.current = { x, y };
    drawStamp(layer.canvas.getContext('2d')!, x, y, selectedBrush, brushSize, opacity, color);
    composite();
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (!isDrawing) return;
    const layer = getActive();
    if (!layer || layer.locked || !lastPoint.current) return;
    const { x, y } = getCoords(e);
    const dx = x - lastPoint.current.x, dy = y - lastPoint.current.y;
    const dist = Math.hypot(dx, dy);
    const step = Math.max(1, brushSize * selectedBrush.spacing);
    const steps = Math.max(1, Math.floor(dist / step));
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      drawStamp(layer.canvas.getContext('2d')!, lastPoint.current.x + dx * t, lastPoint.current.y + dy * t, selectedBrush, brushSize, opacity, color);
    }
    lastPoint.current = { x, y };
    composite();
  };

  const onPointerUp = () => { setIsDrawing(false); lastPoint.current = null; };

  const saveCurrent = async () => {
    if (!currentProjectId.current || !canvasRef.current) return;
    setSaveStatus('Saving...');
    const layerData = layers.map(l => ({ id: l.id, name: l.name, visible: l.visible, opacity: l.opacity, blendMode: l.blendMode, dataURL: l.canvas.toDataURL(), locked: l.locked }));
    const thumb = document.createElement('canvas');
    thumb.width = 300; thumb.height = 200;
    const tctx = thumb.getContext('2d')!;
    tctx.fillStyle = '#fff'; tctx.fillRect(0, 0, 300, 200);
    tctx.drawImage(canvasRef.current, 0, 0, 300, 200);
    const proj: Project = { id: currentProjectId.current, name: currentProject?.name || 'Untitled', width: canvasRef.current.width, height: canvasRef.current.height, layers: layerData, thumbnail: thumb.toDataURL(), updatedAt: Date.now(), createdAt: currentProject?.createdAt || Date.now() };
    await saveProject(proj);
    setCurrentProject(proj);
    setSaveStatus('Saved');
    refreshProjects();
  };

  const filteredBrushes = BRUSHES.filter(b => (category === 'All' || b.category === category) && b.name.toLowerCase().includes(brushSearch.toLowerCase()));
  const filteredProjects = projects.filter(p => p.name.toLowerCase().includes(search.toLowerCase())).sort((a, b) => sortBy === 'name' ? a.name.localeCompare(b.name) : sortBy === 'created' ? b.createdAt - a.createdAt : b.updatedAt - a.updatedAt);

  const selectBrush = (b: Brush) => { setSelectedBrush(b); setBrushSize(b.size); setOpacity(b.opacity); setTool(b.isEraser ? 'eraser' : 'brush'); setLeftOpen(false); };

  if (view === 'home') {
    return (
      <div className="app">
        <div className="home">
          <div className="home-header">
            <div className="logo-large">Popcorn Studio</div>
            <button className="btn-primary" onClick={() => setShowNew(true)}>+ New Canvas</button>
          </div>
          <div className="search-row">
            <input className="search-input" placeholder="Search projects..." value={search} onChange={e => setSearch(e.target.value)} />
            <select className="select-input" value={sortBy} onChange={e => setSortBy(e.target.value as any)}>
              <option value="recent">Recently edited</option>
              <option value="name">Name</option>
              <option value="created">Date created</option>
            </select>
          </div>
          {filteredProjects.length === 0 ? (
            <div className="empty-state">
              <p>No projects yet</p>
              <button className="btn-primary" style={{ marginTop: 16 }} onClick={() => setShowNew(true)}>Create your first canvas</button>
            </div>
          ) : (
            <div className="gallery-grid">
              {filteredProjects.map(p => (
                <div key={p.id} className="project-card" onClick={() => openProject(p)}>
                  <img src={p.thumbnail || ''} className="project-thumb" alt="" />
                  <div className="project-info"><h3>{p.name}</h3><small>{new Date(p.updatedAt).toLocaleDateString()}</small></div>
                  <div className="project-actions">
                    <button className="icon-btn" onClick={e => { e.stopPropagation(); const n = prompt('Rename', p.name); if (n) { saveProject({ ...p, name: n, updatedAt: Date.now() }); refreshProjects(); } }}>Rename</button>
                    <button className="icon-btn" onClick={e => { e.stopPropagation(); if (confirm('Delete?')) { deleteProject(p.id); refreshProjects(); } }}>Delete</button>
                  </div>
                </div>
              ))}
            </div>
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
          <button onClick={saveCurrent}>Save</button>
          <button className={tool === 'brush' ? 'active' : ''} onClick={() => setTool('brush')}>Brush</button>
          <button className={tool === 'eraser' ? 'active' : ''} onClick={() => setTool('eraser')}>Eraser</button>
          <button className={tool === 'picker' ? 'active' : ''} onClick={() => setTool('picker')}>Eyedropper</button>
          <button onClick={() => setLeftOpen(true)}>Brushes</button>
          <button onClick={() => setRightOpen(true)}>Layers</button>
          <input type="color" value={color} onChange={e => setColor(e.target.value)} style={{ width: 32, height: 32, border: 'none', background: 'transparent' }} />
          <span style={{ marginLeft: 'auto', fontSize: 12, color: '#aaa' }}>{saveStatus}</span>
        </div>
        <div className="main-area">
          <div className={`side-panel ${leftOpen ? 'mobile-open' : ''}`}>
            <div className="panel-header">Brushes <button className="icon-btn" onClick={() => setLeftOpen(false)}>X</button></div>
            <div className="panel-content">
              <input className="search-input" placeholder="Search brushes..." value={brushSearch} onChange={e => setBrushSearch(e.target.value)} style={{ marginBottom: 10, width: '100%' }} />
              <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginBottom: 10 }}>
                {CATEGORIES.map(c => <button key={c} className={`preset-btn ${category === c ? 'active' : ''}`} style={{ padding: '6px 10px', fontSize: 12 }} onClick={() => setCategory(c)}>{c}</button>)}
              </div>
              {filteredBrushes.map(b => (
                <div key={b.id} className={`brush-item ${selectedBrush.id === b.id ? 'active' : ''}`} onClick={() => selectBrush(b)}>
                  <div><div style={{ fontSize: 14 }}>{b.name}</div><div style={{ fontSize: 11, color: '#aaa' }}>{b.description}</div></div>
                </div>
              ))}
              <div style={{ marginTop: 16 }}>
                <div className="form-group"><label>Size: {brushSize}</label><input type="range" min="1" max="200" value={brushSize} onChange={e => setBrushSize(+e.target.value)} style={{ width: '100%' }} /></div>
                <div className="form-group"><label>Opacity: {Math.round(opacity * 100)}%</label><input type="range" min="0.05" max="1" step="0.01" value={opacity} onChange={e => setOpacity(+e.target.value)} style={{ width: '100%' }} /></div>
              </div>
            </div>
          </div>
          <div className="canvas-wrap">
            <canvas ref={canvasRef} className="drawing-canvas" onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerLeave={onPointerUp} />
          </div>
          <div className={`side-panel right ${rightOpen ? 'mobile-open' : ''}`}>
            <div className="panel-header">Layers <button className="icon-btn" onClick={() => setRightOpen(false)}>X</button></div>
            <div className="panel-content">
              <button className="btn-secondary" style={{ width: '100%', marginBottom: 10 }} onClick={() => { const l = createLayer('Layer ' + (layers.length + 1), canvasRef.current?.width || 1024, canvasRef.current?.height || 1024); setLayers(prev => [...prev, l]); setActiveLayerId(l.id); }}>+ Add Layer</button>
              {[...layers].reverse().map(l => (
                <div key={l.id} className={`layer-item ${l.id === activeLayerId ? 'selected' : ''}`} onClick={() => setActiveLayerId(l.id)}>
                  <span style={{ flex: 1 }}>{l.name}</span>
                  <button className="icon-btn" onClick={e => { e.stopPropagation(); setLayers(prev => prev.map(x => x.id === l.id ? { ...x, visible: !x.visible } : x)); }}>{l.visible ? 'Show' : 'Hide'}</button>
                  <button className="icon-btn" onClick={e => { e.stopPropagation(); setLayers(prev => prev.filter(x => x.id !== l.id)); }}>X</button>
                </div>
              ))}
            </div>
          </div>
        </div>
        <div className="mobile-bottom-bar">
          <button className="icon-btn" onClick={() => setLeftOpen(true)}>Brushes</button>
          <button className="icon-btn" onClick={() => setTool('brush')}>Brush</button>
          <button className="icon-btn" onClick={() => setTool('eraser')}>Eraser</button>
          <button className="icon-btn" onClick={() => setRightOpen(true)}>Layers</button>
          <button className="icon-btn" onClick={() => setView('home')}>Home</button>
        </div>
        <div className="status-bar">
          <span>{canvasRef.current?.width || 0} x {canvasRef.current?.height || 0}</span>
          <span>{selectedBrush.name}</span>
          <span>Tool: {tool}</span>
          <span>Layers: {layers.length}</span>
        </div>
      </div>
    </div>
  );
}

export default App;
