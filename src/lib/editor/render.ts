import { EDITOR_SIZE, filterCss, type EditorModel, type StickerMaskShape, type TextLayer } from './model';

export interface RenderAssets {
  getImage(layerId: string): CanvasImageSource | null;
}

function makeCanvas(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = EDITOR_SIZE;
  c.height = EDITOR_SIZE;
  return c;
}

let baseScratch: HTMLCanvasElement | null = null;
let stageScratch: HTMLCanvasElement | null = null;

function getBaseScratch(): HTMLCanvasElement {
  if (!baseScratch) baseScratch = makeCanvas();
  return baseScratch;
}
function getStageScratch(): HTMLCanvasElement {
  if (!stageScratch) stageScratch = makeCanvas();
  return stageScratch;
}

function dimsOf(src: CanvasImageSource): { w: number; h: number } {
  const anySrc = src as unknown as {
    naturalWidth?: number;
    naturalHeight?: number;
    videoWidth?: number;
    videoHeight?: number;
    width?: number | SVGAnimatedLength;
    height?: number | SVGAnimatedLength;
  };
  const num = (v: unknown): number => {
    if (typeof v === 'number') return v;
    if (v && typeof v === 'object' && 'baseVal' in (v as object)) return Number((v as { baseVal?: { value?: number } }).baseVal?.value ?? 0);
    return 0;
  };
  const w = anySrc.naturalWidth || anySrc.videoWidth || num(anySrc.width);
  const h = anySrc.naturalHeight || anySrc.videoHeight || num(anySrc.height);
  return { w: w || EDITOR_SIZE, h: h || EDITOR_SIZE };
}

/** Draw the base frame transformed to fill the 512 square (cover + zoom + pan + 90° rotate). */
function drawBaseTransformed(
  ctx: CanvasRenderingContext2D,
  base: CanvasImageSource,
  crop: EditorModel['crop']
): void {
  const { w, h } = dimsOf(base);
  const rot = ((crop.rotate % 360) + 360) % 360;
  const rw = rot === 90 || rot === 270 ? h : w;
  const rh = rot === 90 || rot === 270 ? w : h;
  const scale = Math.max(EDITOR_SIZE / rw, EDITOR_SIZE / rh) * Math.max(1, crop.zoom);
  ctx.save();
  ctx.translate(EDITOR_SIZE / 2 + crop.panX * (EDITOR_SIZE / 2), EDITOR_SIZE / 2 + crop.panY * (EDITOR_SIZE / 2));
  ctx.rotate((rot * Math.PI) / 180);
  ctx.drawImage(base, (-w * scale) / 2, (-h * scale) / 2, w * scale, h * scale);
  ctx.restore();
}

function removeBackgroundFromCanvas(canvas: HTMLCanvasElement, tolerance: number): void {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return;
  const { width: w, height: h } = canvas;
  const img = ctx.getImageData(0, 0, w, h);
  const data = img.data;
  // average the four corner patches as the key color
  let sr = 0, sg = 0, sb = 0, n = 0;
  const patch = 10;
  for (const [ox, oy] of [[0, 0], [w - patch, 0], [0, h - patch], [w - patch, h - patch]]) {
    for (let y = oy; y < oy + patch; y++) {
      for (let x = ox; x < ox + patch; x++) {
        const i = (y * w + x) * 4;
        if (data[i + 3] < 40) continue;
        sr += data[i]; sg += data[i + 1]; sb += data[i + 2]; n++;
      }
    }
  }
  if (!n) return;
  const kr = sr / n, kg = sg / n, kb = sb / n;
  const tol = 0.06 + (Math.max(0, Math.min(100, tolerance)) / 100) * 0.66;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 20) continue;
    const dr = data[i] - kr, dg = data[i + 1] - kg, db = data[i + 2] - kb;
    const dist = Math.sqrt(dr * dr + dg * dg + db * db) / 441.67;
    if (dist <= tol) data[i + 3] = 0;
  }
  ctx.putImageData(img, 0, 0);
}

function roundRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function heartPath(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number): void {
  ctx.beginPath();
  ctx.moveTo(cx, cy + s * 0.68);
  ctx.bezierCurveTo(cx - s * 1.25, cy - s * 0.08, cx - s * 0.72, cy - s * 0.98, cx, cy - s * 0.28);
  ctx.bezierCurveTo(cx + s * 0.72, cy - s * 0.98, cx + s * 1.25, cy - s * 0.08, cx, cy + s * 0.68);
  ctx.closePath();
}

function starPath(ctx: CanvasRenderingContext2D, cx: number, cy: number, outer: number, inner: number): void {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function polygonPath(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, sides: number, rotation = -Math.PI / 2): void {
  ctx.beginPath();
  for (let i = 0; i < sides; i++) {
    const a = rotation + (i * Math.PI * 2) / sides;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function clipShape(ctx: CanvasRenderingContext2D, mask: StickerMaskShape): void {
  const S = EDITOR_SIZE;
  const c = S / 2;
  ctx.beginPath();
  switch (mask) {
    case 'square':
      roundRectPath(ctx, 4, 4, S - 8, S - 8, 42);
      break;
    case 'circle':
      ctx.arc(c, c, c - 6, 0, Math.PI * 2);
      break;
    case 'heart':
      heartPath(ctx, c, c - 6, 236);
      break;
    case 'star':
      starPath(ctx, c, c + 4, 252, 116);
      break;
    case 'hexagon':
      polygonPath(ctx, c, c, 252, 6, 0);
      break;
    default:
      ctx.rect(0, 0, S, S);
  }
  ctx.clip();
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split('\n')) {
    const words = paragraph.split(/\s+/).filter(Boolean);
    if (!words.length) {
      lines.push('');
      continue;
    }
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidth || !current) {
        current = candidate;
      } else {
        lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);
  }
  return lines;
}

function drawMemeCaption(ctx: CanvasRenderingContext2D, raw: string, side: 'top' | 'bottom'): void {
  const text = raw.trim();
  if (!text) return;
  const S = EDITOR_SIZE;
  const maxWidth = S * 0.92;
  let fontPx = 54;
  let lines: string[] = [];
  while (fontPx >= 18) {
    ctx.font = `900 ${fontPx}px "Cairo Variable", "Outfit Variable", "Segoe UI", sans-serif`;
    lines = wrapLines(ctx, text, maxWidth).slice(0, 4);
    if (lines.length <= 2 || fontPx <= 22) break;
    fontPx -= 4;
  }
  const lineH = fontPx * 1.12;
  const total = lines.length * lineH;
  const firstY = side === 'top' ? 14 + lineH / 2 : S - 14 - total + lineH / 2;
  ctx.save();
  ctx.font = `900 ${fontPx}px "Cairo Variable", "Outfit Variable", "Segoe UI", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.miterLimit = 2;
  ctx.strokeStyle = '#000000';
  ctx.fillStyle = '#ffffff';
  ctx.lineWidth = Math.max(5, fontPx * 0.17);
  lines.forEach((line, i) => {
    const y = firstY + i * lineH;
    ctx.strokeText(line, S / 2, y, maxWidth);
    ctx.fillText(line, S / 2, y, maxWidth);
  });
  ctx.restore();
}

function drawFreeText(ctx: CanvasRenderingContext2D, layer: TextLayer): void {
  const text = layer.text;
  if (!text.trim()) return;
  const S = EDITOR_SIZE;
  const x = layer.x * S;
  const y = layer.y * S;
  const size = Math.max(8, layer.size);
  const lines = text.split('\n');
  const lineH = size * 1.12;
  const firstY = y - ((lines.length - 1) * lineH) / 2;
  ctx.save();
  ctx.font = `800 ${size}px "Cairo Variable", "Outfit Variable", "Segoe UI", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  lines.forEach((line, i) => {
    const ly = firstY + i * lineH;
    if (layer.strokeWidth > 0) {
      ctx.strokeStyle = layer.strokeColor;
      ctx.lineWidth = layer.strokeWidth;
      ctx.strokeText(line, x, ly);
    }
    ctx.fillStyle = layer.color;
    ctx.fillText(line, x, ly);
  });
  ctx.restore();
}

export function renderComposite(
  ctx: CanvasRenderingContext2D,
  base: CanvasImageSource | null,
  model: EditorModel,
  assets: RenderAssets,
  opts: { allowRemoveBg?: boolean } = {}
): void {
  const S = EDITOR_SIZE;
  const stage = getStageScratch();
  const sctx = stage.getContext('2d')!;
  sctx.save();
  sctx.setTransform(1, 0, 0, 1, 0, 0);
  sctx.clearRect(0, 0, S, S);

  if (base) {
    const bc = getBaseScratch();
    const bctx = bc.getContext('2d', { willReadFrequently: true })!;
    bctx.save();
    bctx.setTransform(1, 0, 0, 1, 0, 0);
    bctx.clearRect(0, 0, S, S);
    drawBaseTransformed(bctx, base, model.crop);
    bctx.restore();
    if (opts.allowRemoveBg !== false && model.removeBg) {
      removeBackgroundFromCanvas(bc, model.bgTolerance);
    }
    sctx.save();
    sctx.filter = filterCss(model.filters);
    sctx.drawImage(bc, 0, 0);
    sctx.restore();
  }

  // overlay shapes
  for (const sh of model.shapes) {
    sctx.save();
    sctx.globalAlpha = sh.opacity;
    sctx.fillStyle = sh.color;
    if (sh.type === 'rect') {
      sctx.fillRect(sh.x * S, sh.y * S, sh.w * S, sh.h * S);
    } else {
      sctx.beginPath();
      sctx.ellipse((sh.x + sh.w / 2) * S, (sh.y + sh.h / 2) * S, (sh.w * S) / 2, (sh.h * S) / 2, 0, 0, Math.PI * 2);
      sctx.fill();
    }
    sctx.restore();
  }

  // overlay image layers
  for (const layer of model.images) {
    const img = assets.getImage(layer.id);
    if (!img) continue;
    const { w, h } = dimsOf(img);
    const dw = layer.size * S;
    const dh = (dw * h) / w;
    sctx.save();
    sctx.globalAlpha = layer.opacity;
    sctx.translate(layer.x * S, layer.y * S);
    sctx.rotate((layer.rotation * Math.PI) / 180);
    sctx.drawImage(img, -dw / 2, -dh / 2, dw, dh);
    sctx.restore();
  }

  // freehand strokes
  sctx.save();
  sctx.lineCap = 'round';
  sctx.lineJoin = 'round';
  for (const st of model.strokes) {
    if (!st.points.length) continue;
    sctx.strokeStyle = st.color;
    sctx.lineWidth = st.width;
    sctx.beginPath();
    st.points.forEach((p, i) => {
      if (i === 0) sctx.moveTo(p.x * S, p.y * S);
      else sctx.lineTo(p.x * S, p.y * S);
    });
    if (st.points.length === 1) {
      const p = st.points[0];
      sctx.lineTo(p.x * S + 0.01, p.y * S);
    }
    sctx.stroke();
  }
  sctx.restore();

  // free text layers
  for (const layer of model.texts) drawFreeText(sctx, layer);

  // emoji layers
  for (const em of model.emojis) {
    sctx.save();
    sctx.translate(em.x * S, em.y * S);
    sctx.rotate((em.rotation * Math.PI) / 180);
    sctx.font = `${em.size}px "Segoe UI Emoji", "Noto Color Emoji", "Apple Color Emoji", sans-serif`;
    sctx.textAlign = 'center';
    sctx.textBaseline = 'middle';
    sctx.fillText(em.emoji, 0, 0);
    sctx.restore();
  }

  // meme captions above everything
  drawMemeCaption(sctx, model.topCaption, 'top');
  drawMemeCaption(sctx, model.bottomCaption, 'bottom');

  sctx.restore();

  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, S, S);
  if (model.mask !== 'none') {
    ctx.save();
    clipShape(ctx, model.mask);
    ctx.drawImage(stage, 0, 0);
    ctx.restore();
  } else {
    ctx.drawImage(stage, 0, 0);
  }
  ctx.restore();
}

/** Bounding box of a text layer (normalized) for hit testing / optional outlines. */
export function textLayerBox(layer: TextLayer): { x: number; y: number; w: number; h: number } {
  const lines = layer.text.split('\n');
  const longest = Math.max(1, ...lines.map((l) => l.length));
  const w = Math.min(1, (longest * layer.size * 0.58) / EDITOR_SIZE);
  const h = Math.min(1, (lines.length * layer.size * 1.12) / EDITOR_SIZE);
  return { x: layer.x - w / 2, y: layer.y - h / 2, w, h };
}
