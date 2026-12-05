import { useState, useRef, useEffect } from 'react';

interface HSV { h: number; s: number; v: number; a: number; }

const clamp = (n: number, min = 0, max = 1) => Math.min(max, Math.max(min, n));

export function hsvToRgb(h: number, s: number, v: number): [number, number, number] {
  const c = v * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = v - c;
  let r = 0, g = 0, b = 0;
  if (h < 60) { r = c; g = x; }
  else if (h < 120) { r = x; g = c; }
  else if (h < 180) { g = c; b = x; }
  else if (h < 240) { g = x; b = c; }
  else if (h < 300) { r = x; b = c; }
  else { r = c; b = x; }
  return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)];
}

export function rgbToHsv(r: number, g: number, b: number): [number, number, number] {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  if (d !== 0) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  const s = max === 0 ? 0 : d / max;
  return [h, s, max];
}

export function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h = 0, s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
    else if (max === g) h = ((b - r) / d + 2) / 6;
    else h = ((r - g) / d + 4) / 6;
  }
  return [h * 360, s, l];
}

export function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    return l - a * Math.max(Math.min(k - 3, 9 - k, 1), -1);
  };
  return [Math.round(f(0) * 255), Math.round(f(8) * 255), Math.round(f(4) * 255)];
}

export function toHex(r: number, g: number, b: number) {
  return '#' + [r, g, b].map(x => x.toString(16).padStart(2, '0')).join('');
}

export function parseHex(hex: string): [number, number, number] | null {
  const m = hex.replace('#', '').match(/^([0-9a-f]{6}|[0-9a-f]{3})$/i);
  if (!m) return null;
  let h = m[1];
  if (h.length === 3) h = h.split('').map(c => c + c).join('');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

const PALETTES: Record<string, string[]> = {
  Pastel: ['#ffd6e0', '#ffe5d9', '#fff5d6', '#d6f5e0', '#d6e8ff', '#e8d6ff'],
  Neon: ['#ff006e', '#fb5607', '#ffbe0b', '#8338ec', '#3a86ff', '#06d6a0'],
  Earth: ['#8b4513', '#a0522d', '#cd853f', '#deb887', '#f5deb3', '#556b2f'],
  Ocean: ['#003049', '#0077b6', '#00b4d8', '#90e0ef', '#caf0f8', '#023e8a'],
  Monochrome: ['#111111', '#333333', '#666666', '#999999', '#cccccc', '#ffffff'],
  Warm: ['#ff6b35', '#f7c59f', '#efefd0', '#004e89', '#1a659e', '#c1121f'],
};

export function ColorStudio({
  color, alpha, onChange, onEyedropper, recent, favorites, onToggleFavorite, open, onClose
}: {
  color: string;
  alpha: number;
  onChange: (hex: string, a: number) => void;
  onEyedropper: () => void;
  recent: string[];
  favorites: string[];
  onToggleFavorite: (hex: string) => void;
  open: boolean;
  onClose: () => void;
}) {
  const rgb0 = parseHex(color) || [0, 0, 0];
  const [hsv, setHsv] = useState<HSV>(() => {
    const [h, s, v] = rgbToHsv(...rgb0);
    return { h, s, v, a: alpha };
  });
  const [hexInput, setHexInput] = useState(color);
  const svRef = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);

  useEffect(() => {
    const rgb = parseHex(color) || [0, 0, 0];
    const [h, s, v] = rgbToHsv(...rgb);
    setHsv(prev => ({ ...prev, h, s, v, a: alpha }));
    setHexInput(color);
  }, [color, alpha]);

  const apply = (next: HSV) => {
    setHsv(next);
    const [r, g, b] = hsvToRgb(next.h, next.s, next.v);
    const hex = toHex(r, g, b);
    setHexInput(hex);
    onChange(hex, next.a);
  };

  const onSvPointer = (e: React.PointerEvent) => {
    const el = svRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const s = clamp((e.clientX - r.left) / r.width);
    const v = clamp(1 - (e.clientY - r.top) / r.height);
    apply({ ...hsv, s, v });
  };

  if (!open) return null;

  const [r, g, b] = hsvToRgb(hsv.h, hsv.s, hsv.v);
  const [hl, sl, ll] = rgbToHsl(r, g, b);
  const complementary = toHex(...hsvToRgb((hsv.h + 180) % 360, hsv.s, hsv.v));
  const analogous = [30, -30].map(d => toHex(...hsvToRgb((hsv.h + d + 360) % 360, hsv.s, hsv.v)));
  const triadic = [120, 240].map(d => toHex(...hsvToRgb((hsv.h + d) % 360, hsv.s, hsv.v)));

  return (
    <div className="bottom-sheet open" style={{ zIndex: 300, maxHeight: '85vh' }}>
      <div className="sheet-handle" />
      <div className="panel-header">Colour <button className="icon-btn" onClick={onClose}>X</button></div>
      <div className="panel-content" style={{ padding: 16 }}>
        <div
          ref={svRef}
          className="sv-square"
          style={{ background: `linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, hsl(${hsv.h},100%,50%))` }}
          onPointerDown={(e) => { dragging.current = true; (e.target as HTMLElement).setPointerCapture(e.pointerId); onSvPointer(e); }}
          onPointerMove={(e) => { if (dragging.current) onSvPointer(e); }}
          onPointerUp={(e) => { dragging.current = false; try { (e.target as HTMLElement).releasePointerCapture(e.pointerId); } catch {} }}
        >
          <div className="sv-cursor" style={{ left: `${hsv.s * 100}%`, top: `${(1 - hsv.v) * 100}%` }} />
        </div>
        <div className="slider-row"><label>Hue</label><input type="range" min={0} max={360} value={hsv.h} onChange={e => apply({ ...hsv, h: +e.target.value })} /></div>
        <div className="slider-row"><label>Alpha {Math.round(hsv.a * 100)}%</label><input type="range" min={0} max={1} step={0.01} value={hsv.a} onChange={e => apply({ ...hsv, a: +e.target.value })} /></div>
        <div className="color-preview-row">
          <div className="preview-box" style={{ background: color }} />
          <div className="preview-box" style={{ background: `rgba(${r},${g},${b},${hsv.a})` }} />
          <button className="btn-secondary" onClick={onEyedropper}>Eyedropper</button>
          <button className="btn-secondary" onClick={() => onToggleFavorite(toHex(r, g, b))}>Fav</button>
        </div>
        <div className="input-grid">
          <div><label>HEX</label><input value={hexInput} onChange={e => { setHexInput(e.target.value); const p = parseHex(e.target.value); if (p) { const [hh, ss, vv] = rgbToHsv(...p); apply({ ...hsv, h: hh, s: ss, v: vv }); } }} /></div>
          <div><label>R</label><input type="number" min={0} max={255} value={r} onChange={e => { const [hh, ss, vv] = rgbToHsv(+e.target.value, g, b); apply({ ...hsv, h: hh, s: ss, v: vv }); }} /></div>
          <div><label>G</label><input type="number" min={0} max={255} value={g} onChange={e => { const [hh, ss, vv] = rgbToHsv(r, +e.target.value, b); apply({ ...hsv, h: hh, s: ss, v: vv }); }} /></div>
          <div><label>B</label><input type="number" min={0} max={255} value={b} onChange={e => { const [hh, ss, vv] = rgbToHsv(r, g, +e.target.value); apply({ ...hsv, h: hh, s: ss, v: vv }); }} /></div>
          <div><label>H</label><input type="number" min={0} max={360} value={Math.round(hl)} onChange={e => { const rgb = hslToRgb(+e.target.value, sl, ll); const [hh, ss, vv] = rgbToHsv(...rgb); apply({ ...hsv, h: hh, s: ss, v: vv }); }} /></div>
          <div><label>S%</label><input type="number" min={0} max={100} value={Math.round(sl * 100)} onChange={e => { const rgb = hslToRgb(hl, +e.target.value / 100, ll); const [hh, ss, vv] = rgbToHsv(...rgb); apply({ ...hsv, h: hh, s: ss, v: vv }); }} /></div>
          <div><label>L%</label><input type="number" min={0} max={100} value={Math.round(ll * 100)} onChange={e => { const rgb = hslToRgb(hl, sl, +e.target.value / 100); const [hh, ss, vv] = rgbToHsv(...rgb); apply({ ...hsv, h: hh, s: ss, v: vv }); }} /></div>
          <div><label>V%</label><input type="number" min={0} max={100} value={Math.round(hsv.v * 100)} onChange={e => apply({ ...hsv, v: +e.target.value / 100 })} /></div>
        </div>
        <div className="harmony">
          <div>Complementary <span className="swatch" style={{ background: complementary }} onClick={() => { const p = parseHex(complementary)!; const [hh, ss, vv] = rgbToHsv(...p); apply({ ...hsv, h: hh, s: ss, v: vv }); }} /></div>
          <div>Analogous {analogous.map(c => <span key={c} className="swatch" style={{ background: c }} onClick={() => { const p = parseHex(c)!; const [hh, ss, vv] = rgbToHsv(...p); apply({ ...hsv, h: hh, s: ss, v: vv }); }} />)}</div>
          <div>Triadic {triadic.map(c => <span key={c} className="swatch" style={{ background: c }} onClick={() => { const p = parseHex(c)!; const [hh, ss, vv] = rgbToHsv(...p); apply({ ...hsv, h: hh, s: ss, v: vv }); }} />)}</div>
        </div>
        <div className="palette-section">
          <div>Recent</div>
          <div className="swatch-row">{recent.map(c => <span key={c} className="swatch" style={{ background: c }} onClick={() => { const p = parseHex(c)!; const [hh, ss, vv] = rgbToHsv(...p); apply({ ...hsv, h: hh, s: ss, v: vv }); }} />)}</div>
          <div>Favourites</div>
          <div className="swatch-row">{favorites.map(c => <span key={c} className="swatch" style={{ background: c }} onClick={() => { const p = parseHex(c)!; const [hh, ss, vv] = rgbToHsv(...p); apply({ ...hsv, h: hh, s: ss, v: vv }); }} />)}</div>
          {Object.entries(PALETTES).map(([name, cols]) => (
            <div key={name}><div>{name}</div><div className="swatch-row">{cols.map(c => <span key={c} className="swatch" style={{ background: c }} onClick={() => { const p = parseHex(c)!; const [hh, ss, vv] = rgbToHsv(...p); apply({ ...hsv, h: hh, s: ss, v: vv }); }} />)}</div></div>
          ))}
        </div>
      </div>
    </div>
  );
}
