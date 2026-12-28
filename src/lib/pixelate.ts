export type StickerShape = 'square' | 'circle' | 'heart';

export interface StickerOptions {
  cells: number; // grid cells across the longest side
  shape: StickerShape;
  removeBg: boolean;
  tolerance: number; // 0..100
  /** optional explicit key color (hex) to remove instead of auto corners */
  keyColor?: string | null;
  /** output size in px (longest side) */
  outputSize?: number;
}

export interface StickerResult {
  dataUrl: string;
  cols: number;
  rows: number;
  width: number;
  height: number;
}

type Source = HTMLImageElement | HTMLCanvasElement | ImageBitmap;

function hexToRgb(hex: string): [number, number, number] {
  let h = hex.replace('#', '').trim();
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function autoKeyColor(data: Uint8ClampedArray, w: number, h: number): [number, number, number] | null {
  const samples: Array<[number, number]> = [];
  const edge = Math.min(3, Math.floor(Math.min(w, h) / 2));
  for (let y = 0; y < edge; y++) {
    for (let x = 0; x < w; x++) {
      samples.push([x, y]);
      samples.push([x, h - 1 - y]);
    }
  }
  for (let x = 0; x < edge; x++) {
    for (let y = 0; y < h; y++) {
      samples.push([x, y]);
      samples.push([w - 1 - x, y]);
    }
  }
  let r = 0, g = 0, b = 0, n = 0;
  for (const [x, y] of samples) {
    const i = (y * w + x) * 4;
    if (data[i + 3] < 40) continue;
    r += data[i]; g += data[i + 1]; b += data[i + 2]; n++;
  }
  if (!n) return null;
  return [r / n, g / n, b / n];
}

function drawHeart(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number): void {
  const top = cy - s * 0.22;
  ctx.beginPath();
  ctx.moveTo(cx, cy + s * 0.68);
  ctx.bezierCurveTo(cx - s * 1.25, cy - s * 0.08, cx - s * 0.72, cy - s * 0.98, cx, top - s * 0.28);
  ctx.bezierCurveTo(cx + s * 0.72, cy - s * 0.98, cx + s * 1.25, cy - s * 0.08, cx, cy + s * 0.68);
  ctx.closePath();
  ctx.fill();
}

export async function makeSticker(source: Source, opts: StickerOptions): Promise<StickerResult> {
  const sw = 'naturalWidth' in source ? source.naturalWidth : source.width;
  const sh = 'naturalHeight' in source ? source.naturalHeight : source.height;
  if (!sw || !sh) throw new Error('Empty image');

  const cells = Math.max(6, Math.min(72, Math.round(opts.cells)));
  const aspect = sw / sh;
  const cols = aspect >= 1 ? cells : Math.max(4, Math.round(cells * aspect));
  const rows = aspect >= 1 ? Math.max(4, Math.round(cells / aspect)) : cells;

  // Downscale with smoothing to average each cell color
  const small = document.createElement('canvas');
  small.width = cols;
  small.height = rows;
  const sctx = small.getContext('2d', { willReadFrequently: true })!;
  sctx.imageSmoothingEnabled = true;
  sctx.imageSmoothingQuality = 'high';
  sctx.drawImage(source, 0, 0, cols, rows);
  const img = sctx.getImageData(0, 0, cols, rows);
  const data = img.data;

  let key: [number, number, number] | null = null;
  if (opts.removeBg) {
    key = opts.keyColor ? hexToRgb(opts.keyColor) : autoKeyColor(data, cols, rows);
  }
  // tolerance maps 0..100 -> normalized RGB distance 0.06..0.72
  const toleranceNorm = 0.06 + (Math.max(0, Math.min(100, opts.tolerance)) / 100) * 0.66;

  const out: Array<{ x: number; y: number; r: number; g: number; b: number }> = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const i = (y * cols + x) * 4;
      const a = data[i + 3];
      if (a < 50) continue;
      let r = data[i], g = data[i + 1], b = data[i + 2];
      if (key) {
        const dr = r - key[0], dg = g - key[1], db = b - key[2];
        const dist = Math.sqrt(dr * dr + dg * dg + db * db) / 441.67;
        if (dist <= toleranceNorm) continue;
      }
      // Slight vibrance boost so dots pop
      const boost = (v: number) => Math.max(0, Math.min(255, Math.round((v - 128) * 1.12 + 128)));
      r = boost(r); g = boost(g); b = boost(b);
      out.push({ x, y, r, g, b });
    }
  }

  const outLong = Math.max(256, Math.min(768, opts.outputSize ?? 512));
  const cw = outLong / cols;
  const ch = outLong / rows;
  const W = Math.round(cw * cols);
  const H = Math.round(ch * rows);
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, W, H);

  for (const c of out) {
    const cx = (c.x + 0.5) * cw;
    const cy = (c.y + 0.5) * ch;
    const col = `rgb(${c.r}, ${c.g}, ${c.b})`;
    if (opts.shape === 'square') {
      const inset = Math.min(cw, ch) * 0.06;
      const size = Math.min(cw, ch) - inset * 2;
      const rad = Math.min(size * 0.22, 6);
      ctx.fillStyle = col;
      roundRect(ctx, cx - size / 2, cy - size / 2, size, size, rad);
      ctx.fill();
      // soft highlight
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      roundRect(ctx, cx - size / 2 + size * 0.1, cy - size / 2 + size * 0.1, size * 0.42, size * 0.28, rad);
      ctx.fill();
    } else if (opts.shape === 'circle') {
      const rad = Math.min(cw, ch) * 0.44;
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.beginPath();
      ctx.arc(cx - rad * 0.28, cy - rad * 0.3, rad * 0.28, 0, Math.PI * 2);
      ctx.fill();
    } else {
      const s = Math.min(cw, ch) * 0.5;
      ctx.fillStyle = col;
      drawHeart(ctx, cx, cy - ch * 0.02, s);
      ctx.fillStyle = 'rgba(255,255,255,0.2)';
      ctx.beginPath();
      ctx.ellipse(cx - s * 0.34, cy - s * 0.28, s * 0.16, s * 0.1, -0.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  return { dataUrl: canvas.toDataURL('image/png'), cols, rows, width: W, height: H };
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}
