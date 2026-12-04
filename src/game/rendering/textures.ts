import * as THREE from 'three';
import { PATTERN_GLYPHS, type PatternShape } from '@/game/core/constants';

const textureCache = new Map<string, THREE.CanvasTexture>();

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

export function getTileTexture(
  key: string,
  baseColor: string,
  lineColor: string,
  accentColor: string,
  style: 'porcelain' | 'stone' | 'metal' | 'obsidian' | 'emerald'
): THREE.CanvasTexture {
  const cached = textureCache.get(key);
  if (cached) return cached;

  const size = 512;
  const [canvas, ctx] = makeCanvas(size, size);

  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, size, size);

  // Subtle micro-grain noise for realistic satin architectural sheen
  const tiles = style === 'metal' ? 4 : 2;
  const step = size / tiles;

  for (let gx = 0; gx < tiles; gx++) {
    for (let gy = 0; gy < tiles; gy++) {
      const shade = ((gx + gy) % 2 === 0 ? 1 : -1) * (style === 'obsidian' ? 8 : 4);
      ctx.fillStyle = shade > 0 ? 'rgba(255,255,255,0.035)' : 'rgba(8,12,24,0.03)';
      ctx.fillRect(gx * step + 2, gy * step + 2, step - 4, step - 4);
    }
  }

  if (style === 'stone') {
    // Warm sunlit travertine flecks
    ctx.fillStyle = 'rgba(180, 155, 120, 0.08)';
    for (let i = 0; i < 420; i++) {
      const x = (i * 97) % size;
      const y = (i * 211) % size;
      ctx.fillRect(x, y, 10 + (i % 16), 2);
    }
  } else if (style === 'metal') {
    // Fine brushed metal streaks
    ctx.fillStyle = 'rgba(255,255,255,0.05)';
    for (let y = 0; y < size; y += 4) {
      ctx.fillRect(0, y, size, 1);
    }
  } else if (style === 'emerald') {
    // Organic stylized moss/botanical geometric weave
    ctx.fillStyle = 'rgba(16, 185, 129, 0.25)';
    for (let i = 0; i < 160; i++) {
      const x = (i * 73) % size;
      const y = (i * 139) % size;
      ctx.beginPath();
      ctx.arc(x, y, 6 + (i % 10), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Soft chamfer highlight & primary architectural seams
  ctx.strokeStyle = lineColor;
  ctx.lineWidth = style === 'obsidian' ? 4 : 3;
  for (let i = 0; i <= tiles; i++) {
    const p = i * step;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }

  // Secondary micro-grid
  ctx.strokeStyle = style === 'obsidian' ? 'rgba(244,247,251,0.08)' : 'rgba(15,23,42,0.045)';
  ctx.lineWidth = 1;
  const sub = step / 2;
  for (let i = 1; i < tiles * 2; i += 2) {
    const p = i * sub;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }

  // Corner architectural intersection pips
  ctx.fillStyle = accentColor;
  ctx.globalAlpha = style === 'obsidian' ? 0.45 : 0.28;
  for (let gx = 0; gx < tiles; gx++) {
    for (let gy = 0; gy < tiles; gy++) {
      ctx.fillRect(gx * step - 4, gy * step - 4, 8, 8);
    }
  }
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  textureCache.set(key, tex);
  return tex;
}

export function getConveyorTexture(accentHex = '#22D3EE'): THREE.CanvasTexture {
  const key = `conveyor_${accentHex}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#1E293B';
  ctx.fillRect(0, 0, 256, 256);

  // Side rails
  ctx.fillStyle = '#334155';
  ctx.fillRect(0, 0, 256, 18);
  ctx.fillRect(0, 238, 256, 18);

  // Tread slats
  ctx.fillStyle = '#0F172A';
  for (let x = 0; x < 256; x += 32) {
    ctx.fillRect(x, 18, 6, 220);
  }

  // Glowing directional chevrons pointing +X
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 10;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let x = 36; x < 256; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x - 20, 74);
    ctx.lineTo(x + 14, 128);
    ctx.lineTo(x - 20, 182);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  textureCache.set(key, tex);
  return tex;
}

export function createAfterimageBadgeTexture(
  order: number,
  name: string,
  colorHex: string,
  shape: PatternShape,
  showShape: boolean
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(280, 76);
  ctx.clearRect(0, 0, 280, 76);

  // Pill background
  ctx.fillStyle = 'rgba(8, 12, 24, 0.78)';
  roundRect(ctx, 10, 12, 260, 52, 26);
  ctx.fill();

  ctx.strokeStyle = colorHex;
  ctx.lineWidth = 3.5;
  roundRect(ctx, 10, 12, 260, 52, 26);
  ctx.stroke();

  // Left color chip
  ctx.fillStyle = colorHex;
  ctx.beginPath();
  ctx.arc(38, 38, 14, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#080C18';
  ctx.font = 'bold 17px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(showShape ? PATTERN_GLYPHS[shape] : `${order}`, 38, 39);

  // Label text
  ctx.fillStyle = '#F4F7FB';
  ctx.font = '700 22px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'left';
  const shortName = name.length > 12 ? `${name.slice(0, 11)}…` : name;
  ctx.fillText(`T${order} · ${shortName}`, 64, 39);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createTerminalScreenTexture(code: string, title: string, accent: string): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 160);
  ctx.fillStyle = '#071120';
  ctx.fillRect(0, 0, 256, 160);

  ctx.strokeStyle = accent;
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, 240, 144);

  // Scan lines
  ctx.fillStyle = 'rgba(34, 211, 238, 0.08)';
  for (let y = 12; y < 148; y += 6) {
    ctx.fillRect(10, y, 236, 2);
  }

  ctx.fillStyle = accent;
  ctx.font = '700 18px monospace';
  ctx.fillText(`CHRONOS // ${code}`, 22, 42);

  ctx.fillStyle = '#F4F7FB';
  ctx.font = '600 20px system-ui, sans-serif';
  ctx.fillText(title.slice(0, 19), 22, 78);

  // Decorative waveform bars
  ctx.fillStyle = accent;
  for (let i = 0; i < 16; i++) {
    const h = 8 + Math.abs(Math.sin(i * 0.7)) * 28;
    ctx.fillRect(22 + i * 13, 134 - h, 8, h);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export function disposeCachedTextures(): void {
  for (const tex of textureCache.values()) {
    tex.dispose();
  }
  textureCache.clear();
}
