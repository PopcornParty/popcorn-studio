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
}

const DB_NAME = 'PopcornStudioDB';
const DB_VERSION = 1;
const STORE_NAME = 'projects';

const openDB = (): Promise<IDBDatabase> => {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = (e) => {
      const db = (e.target as IDBOpenDBRequest).result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
};

const saveProjectToDB = async (project: Project) => {
  const db = await openDB();
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const req = store.put(project);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
};

const loadProjectsFromDB = async (): Promise<Project[]> => {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const req = store.getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
};

function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [layers, setLayers] = useState<Layer[]>([]);
  const [activeLayerId, setActiveLayerId] = useState<string>('');
  const [tool, setTool] = useState<'brush' | 'eraser' | 'fill' | 'picker'>('brush');
  const [brushSize, setBrushSize] = useState(20);
  const [opacity, setOpacity] = useState(1);
  const [color, setColor] = useState('#000000');
  const [projects, setProjects] = useState<Project[]>([]);
  const [showGallery, setShowGallery] = useState(false);
  const [showNewProject, setShowNewProject] = useState(false);
  const [newProjectName, setNewProjectName] = useState('Untitled');
  const [canvasWidth, setCanvasWidth] = useState(1024);
  const [canvasHeight, setCanvasHeight] = useState(1024);
  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving' | 'offline'>('saved');
  const [undoStack, setUndoStack] = useState<string[]>([]);
  const [redoStack, setRedoStack] = useState<string[]>([]);
  const [leftOpen, setLeftOpen] = useState(false);
  const [rightOpen, setRightOpen] = useState(false);
  const lastPoint = useRef<{ x: number; y: number } | null>(null);
  const [isDrawing, setIsDrawing] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.width = canvasWidth;
    canvas.height = canvasHeight;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvasWidth, canvasHeight);
    }
    createNewLayer('Background', true);
  }, []);

  const createNewLayer = (name: string = 'Layer', fillWhite = false) => {
    const canvas = document.createElement('canvas');
    canvas.width = canvasWidth;
    canvas.height = canvasHeight;
    const ctx = canvas.getContext('2d')!;
    if (fillWhite) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvasWidth, canvasHeight);
    }
    const newLayer: Layer = {
      id: crypto.randomUUID(),
      name,
      visible: true,
      opacity: 1,
      blendMode: 'source-over',
      canvas,
      locked: false,
    };
    setLayers(prev => [...prev, newLayer]);
    setActiveLayerId(newLayer.id);
  };

  const compositeLayers = useCallback(() => {
    const mainCanvas = canvasRef.current;
    if (!mainCanvas) return;
    const ctx = mainCanvas.getContext('2d')!;
    ctx.clearRect(0, 0, mainCanvas.width, mainCanvas.height);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, mainCanvas.width, mainCanvas.height);
    layers.forEach(layer => {
      if (!layer.visible) return;
      ctx.globalAlpha = layer.opacity;
      ctx.globalCompositeOperation = layer.blendMode;
      ctx.drawImage(layer.canvas, 0, 0);
    });
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }, [layers]);

  useEffect(() => {
    compositeLayers();
  }, [layers, compositeLayers]);

  const getActiveLayer = () => layers.find(l => l.id === activeLayerId);

  const startDrawing = (e: React.PointerEvent) => {
    setIsDrawing(true);
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const x = (e.clientX - rect.left) * scaleX;
    const y = (e.clientY - rect.top) * scaleY;
    lastPoint.current = { x, y };
    const layer = getActiveLayer();
    if (!layer || layer.locked) return;
    const ctx = layer.canvas.getContext('2d')!;
    ctx.globalAlpha = opacity;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = brushSize;
    ctx.strokeStyle = tool === 'eraser' ? 'rgba(0,0,0,1)' : color;
    ctx.globalCompositeOperation = tool === 'eraser' ? 'destination-out' : 'source-over';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const draw = (e: React.PointerEvent) => {
    if (!isDrawing) return;
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const x = (e.clientX - rect.left) * scaleX;
    const y = (e.clientY - rect.top) * scaleY;
    const layer = getActiveLayer();
    if (!layer || layer.locked || !lastPoint.current) return;
    const ctx = layer.canvas.getContext('2d')!;
    ctx.beginPath();
    ctx.moveTo(lastPoint.current.x, lastPoint.current.y);
    ctx.lineTo(x, y);
    ctx.stroke();
    lastPoint.current = { x, y };
    compositeLayers();
  };

  const stopDrawing = () => {
    setIsDrawing(false);
    lastPoint.current = null;
    compositeLayers();
  };

  const saveCurrentProject = async () => {
    setSaveStatus('saving');
    const layerData = layers.map(l => ({
      id: l.id,
      name: l.name,
      visible: l.visible,
      opacity: l.opacity,
      blendMode: l.blendMode,
      dataURL: l.canvas.toDataURL(),
      locked: l.locked,
    }));
    const thumbCanvas = document.createElement('canvas');
    thumbCanvas.width = 200;
    thumbCanvas.height = 150;
    const tctx = thumbCanvas.getContext('2d')!;
    tctx.drawImage(canvasRef.current!, 0, 0, 200, 150);
    const project: Project = {
      id: crypto.randomUUID(),
      name: newProjectName || 'Untitled',
      width: canvasWidth,
      height: canvasHeight,
      layers: layerData,
      thumbnail: thumbCanvas.toDataURL(),
      updatedAt: Date.now(),
    };
    try {
      await saveProjectToDB(project);
      setSaveStatus('saved');
      const projs = await loadProjectsFromDB();
      setProjects(projs);
    } catch (err) {
      setSaveStatus('offline');
    }
  };

  const exportImage = (format: 'png' | 'jpeg') => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dataURL = canvas.toDataURL(format === 'png' ? 'image/png' : 'image/jpeg', 0.92);
    const a = document.createElement('a');
    a.href = dataURL;
    a.download = `${newProjectName || 'artwork'}.${format === 'png' ? 'png' : 'jpg'}`;
    a.click();
  };

  return (
    <div className="app">
      <div className="top-bar">
        <div className="logo">Popcorn Studio</div>
        <button className="toolbar-btn" onClick={() => setShowNewProject(true)}>New</button>
        <button className="toolbar-btn" onClick={() => setShowGallery(true)}>Gallery</button>
        <button className="toolbar-btn" onClick={saveCurrentProject}>Save</button>
        <button className="toolbar-btn" onClick={() => exportImage('png')}>Export PNG</button>
        <button className="toolbar-btn" onClick={() => exportImage('jpeg')}>Export JPG</button>
        <button className="toolbar-btn mobile-toggle" onClick={() => setLeftOpen(!leftOpen)}>Tools</button>
        <button className="toolbar-btn mobile-toggle" onClick={() => setRightOpen(!rightOpen)}>Layers</button>
        <div style={{ marginLeft: 'auto', fontSize: '12px' }}>{saveStatus}</div>
      </div>
      <div className="main-content">
        <div className={`left-panel ${leftOpen ? 'open' : ''}`}>
          <div className="panel-header">Tools</div>
          <div className="tools-list">
            {['brush', 'eraser', 'fill', 'picker'].map(t => (
              <div key={t} className={`tool-item ${tool === t ? 'active' : ''}`} onClick={() => setTool(t as any)}>
                {t.charAt(0).toUpperCase() + t.slice(1)}
              </div>
            ))}
          </div>
          <div className="brush-settings">
            <div className="slider-group">
              <label>Size: {brushSize}</label>
              <input type="range" min="1" max="200" value={brushSize} onChange={e => setBrushSize(+e.target.value)} />
            </div>
            <div className="slider-group">
              <label>Opacity: {Math.round(opacity * 100)}%</label>
              <input type="range" min="0" max="1" step="0.01" value={opacity} onChange={e => setOpacity(+e.target.value)} />
            </div>
            <div className="slider-group">
              <label>Color</label>
              <input type="color" className="color-input" value={color} onChange={e => setColor(e.target.value)} />
            </div>
          </div>
        </div>
        <div className="canvas-container">
          <canvas
            ref={canvasRef}
            className="drawing-canvas"
            onPointerDown={startDrawing}
            onPointerMove={draw}
            onPointerUp={stopDrawing}
            onPointerLeave={stopDrawing}
          />
        </div>
        <div className={`right-panel ${rightOpen ? 'open' : ''}`}>
          <div className="panel-header">
            Layers
            <button className="toolbar-btn" onClick={() => createNewLayer('Layer ' + (layers.length + 1))}>+</button>
          </div>
          <div className="layers-list">
            {[...layers].reverse().map(layer => (
              <div key={layer.id} className={`layer-item ${layer.id === activeLayerId ? 'selected' : ''}`} onClick={() => setActiveLayerId(layer.id)}>
                <span className="layer-name">{layer.name}</span>
                <button className="toolbar-btn" onClick={(e) => { e.stopPropagation(); setLayers(prev => prev.map(l => l.id === layer.id ? { ...l, visible: !l.visible } : l)); }}>
                  {layer.visible ? '👁' : '🚫'}
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="status-bar">
        <span>Canvas: {canvasWidth} × {canvasHeight}</span>
        <span>Tool: {tool}</span>
        <span>Layers: {layers.length}</span>
      </div>
      {showGallery && (
        <div className="modal-overlay" onClick={() => setShowGallery(false)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <h2>Project Gallery</h2>
            <div className="gallery-grid">
              {projects.map(p => (
                <div key={p.id} className="project-card">
                  <img src={p.thumbnail} className="project-thumb" alt="" />
                  <div className="project-info">{p.name}</div>
                </div>
              ))}
              {projects.length === 0 && <p>No projects yet.</p>}
            </div>
            <button className="btn-primary" onClick={() => setShowGallery(false)}>Close</button>
          </div>
        </div>
      )}
      {showNewProject && (
        <div className="modal-overlay">
          <div className="modal">
            <h2>New Project</h2>
            <div className="form-group">
              <label>Name</label>
              <input value={newProjectName} onChange={e => setNewProjectName(e.target.value)} />
            </div>
            <button className="btn-primary" onClick={() => { setShowNewProject(false); createNewLayer('Background', true); }}>Create</button>
            <button className="toolbar-btn" onClick={() => setShowNewProject(false)}>Cancel</button>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
