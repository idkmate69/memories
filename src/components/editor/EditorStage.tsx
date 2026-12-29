import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, type PointerEvent as ReactPointerEvent } from 'react';
import { RotateCw } from 'lucide-react';
import { clampNum, EDITOR_SIZE, editorId, type EditorModel, type EmojiLayer, type ImageLayer, type TextLayer } from '../../lib/editor/model';
import { textLayerBox } from '../../lib/editor/render';

export type EditorTool = 'select' | 'draw' | 'pan';
export type Selection = { kind: 'text' | 'emoji' | 'image' | 'shape'; id: string };

export interface EditorStageHandle {
  redraw(): void;
}

interface Props {
  /** draw the current composite frame into a 512×512 context */
  draw: (ctx: CanvasRenderingContext2D) => void;
  model: EditorModel;
  onChange: (updater: (m: EditorModel) => EditorModel) => void;
  selection: Selection | null;
  onSelect: (sel: Selection | null) => void;
  tool: EditorTool;
  drawColor: string;
  drawWidth: number;
  /** bump to force a redraw (e.g. an overlay image finished loading) */
  version?: number;
  disabled?: boolean;
  className?: string;
}

interface DragState {
  cleanup: () => void;
}

function findText(m: EditorModel, id: string): TextLayer | undefined {
  return m.texts.find((t) => t.id === id);
}
function findEmoji(m: EditorModel, id: string): EmojiLayer | undefined {
  return m.emojis.find((e) => e.id === id);
}
function findImage(m: EditorModel, id: string): ImageLayer | undefined {
  return m.images.find((i) => i.id === id);
}

function hitTest(m: EditorModel, x: number, y: number): Selection | null {
  for (let i = m.emojis.length - 1; i >= 0; i--) {
    const em = m.emojis[i];
    const half = (em.size / EDITOR_SIZE) * 0.58;
    if (Math.abs(x - em.x) <= half && Math.abs(y - em.y) <= half) return { kind: 'emoji', id: em.id };
  }
  for (let i = m.texts.length - 1; i >= 0; i--) {
    const tx = m.texts[i];
    const b = textLayerBox(tx);
    const padX = Math.max(0.02, 0.35 / EDITOR_SIZE);
    if (x >= b.x - padX && x <= b.x + b.w + padX && y >= b.y - 0.02 && y <= b.y + b.h + 0.02) return { kind: 'text', id: tx.id };
  }
  for (let i = m.images.length - 1; i >= 0; i--) {
    const im = m.images[i];
    const hw = im.size / 2;
    const hh = (im.size * im.aspect) / 2;
    const rad = (-im.rotation * Math.PI) / 180;
    const dx = x - im.x;
    const dy = y - im.y;
    const rx = dx * Math.cos(rad) - dy * Math.sin(rad);
    const ry = dx * Math.sin(rad) + dy * Math.cos(rad);
    if (Math.abs(rx) <= hw && Math.abs(ry) <= hh) return { kind: 'image', id: im.id };
  }
  for (let i = m.shapes.length - 1; i >= 0; i--) {
    const sh = m.shapes[i];
    if (x >= sh.x && x <= sh.x + sh.w && y >= sh.y && y <= sh.y + sh.h) return { kind: 'shape', id: sh.id };
  }
  return null;
}

export const EditorStage = forwardRef<EditorStageHandle, Props>(function EditorStage(
  { draw, model, onChange, selection, onSelect, tool, drawColor, drawWidth, version, disabled, className },
  ref
) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawRef = useRef(draw);
  drawRef.current = draw;
  const modelRef = useRef(model);
  modelRef.current = model;
  const dragRef = useRef<DragState | null>(null);

  const redraw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    drawRef.current(ctx);
  }, []);

  useImperativeHandle(ref, () => ({ redraw }), [redraw]);

  useEffect(() => {
    redraw();
  }, [model, selection, version, redraw]);

  useEffect(() => () => dragRef.current?.cleanup(), []);

  const pointOf = (e: { clientX: number; clientY: number }) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) / rect.width,
      y: (e.clientY - rect.top) / rect.height,
      rect,
    };
  };

  const trackWindow = (onMove: (e: PointerEvent) => void, onUp?: () => void) => {
    const move = (e: PointerEvent) => onMove(e);
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      dragRef.current = null;
      onUp?.();
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    dragRef.current = { cleanup: up };
  };

  const startPan = (e: { clientX: number; clientY: number }) => {
    const p0 = pointOf(e);
    const start = modelRef.current.crop;
    trackWindow((ev) => {
      const p = pointOf(ev);
      onChange((m) => ({
        ...m,
        crop: {
          ...m.crop,
          panX: clampNum(start.panX + (p.x - p0.x) * 2, -1.5, 1.5),
          panY: clampNum(start.panY + (p.y - p0.y) * 2, -1.5, 1.5),
        },
      }));
    });
  };

  const startMove = (sel: Selection, e: { clientX: number; clientY: number }) => {
    const p0 = pointOf(e);
    const m0 = modelRef.current;
    if (sel.kind === 'text') {
      const layer = findText(m0, sel.id);
      if (!layer) return;
      const sx = layer.x, sy = layer.y;
      trackWindow((ev) => {
        const p = pointOf(ev);
        onChange((m) => ({ ...m, texts: m.texts.map((t) => (t.id === sel.id ? { ...t, x: clampNum(sx + p.x - p0.x, -0.05, 1.05), y: clampNum(sy + p.y - p0.y, -0.05, 1.05) } : t)) }));
      });
    } else if (sel.kind === 'emoji') {
      const layer = findEmoji(m0, sel.id);
      if (!layer) return;
      const sx = layer.x, sy = layer.y;
      trackWindow((ev) => {
        const p = pointOf(ev);
        onChange((m) => ({ ...m, emojis: m.emojis.map((t) => (t.id === sel.id ? { ...t, x: clampNum(sx + p.x - p0.x, -0.05, 1.05), y: clampNum(sy + p.y - p0.y, -0.05, 1.05) } : t)) }));
      });
    } else if (sel.kind === 'image') {
      const layer = findImage(m0, sel.id);
      if (!layer) return;
      const sx = layer.x, sy = layer.y;
      trackWindow((ev) => {
        const p = pointOf(ev);
        onChange((m) => ({ ...m, images: m.images.map((t) => (t.id === sel.id ? { ...t, x: clampNum(sx + p.x - p0.x, -0.1, 1.1), y: clampNum(sy + p.y - p0.y, -0.1, 1.1) } : t)) }));
      });
    } else {
      const sh = m0.shapes.find((s) => s.id === sel.id);
      if (!sh) return;
      const sx = sh.x, sy = sh.y;
      trackWindow((ev) => {
        const p = pointOf(ev);
        const dx = p.x - p0.x, dy = p.y - p0.y;
        onChange((m) => ({
          ...m,
          shapes: m.shapes.map((s) =>
            s.id === sel.id
              ? { ...s, x: clampNum(sx + dx, -s.w * 0.85, 0.95), y: clampNum(sy + dy, -s.h * 0.85, 0.95) }
              : s
          ),
        }));
      });
    }
  };

  const onCanvasPointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (disabled) return;
    if (e.button !== undefined && e.button !== 0) return;
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
    if (tool === 'draw') {
      const p = pointOf(e);
      const id = editorId('stroke');
      const pt = { x: clampNum(p.x, 0, 1), y: clampNum(p.y, 0, 1) };
      onChange((m) => ({ ...m, strokes: [...m.strokes, { id, color: drawColor, width: drawWidth, points: [pt] }] }));
      trackWindow((ev) => {
        const q = pointOf(ev);
        const np = { x: clampNum(q.x, 0, 1), y: clampNum(q.y, 0, 1) };
        onChange((m) => ({
          ...m,
          strokes: m.strokes.map((s) => {
            if (s.id !== id) return s;
            const last = s.points[s.points.length - 1];
            if (last && Math.hypot(np.x - last.x, np.y - last.y) < 0.004) return s;
            return { ...s, points: [...s.points, np] };
          }),
        }));
      });
      return;
    }
    if (tool === 'pan') {
      startPan(e);
      return;
    }
    const p = pointOf(e);
    const hit = hitTest(modelRef.current, p.x, p.y);
    if (hit) {
      onSelect(hit);
      startMove(hit, e);
    } else if (modelRef.current.crop.zoom > 1.01) {
      onSelect(null);
      startPan(e);
    } else {
      onSelect(null);
    }
  };

  const startScale = (e: ReactPointerEvent<HTMLButtonElement>) => {
    if (!selection) return;
    e.preventDefault();
    e.stopPropagation();
    const rect = canvasRef.current!.getBoundingClientRect();
    const m0 = modelRef.current;
    const geoms: Array<{ id: string; x: number; y: number; size: number }> =
      selection.kind === 'emoji' ? m0.emojis : selection.kind === 'image' ? m0.images : selection.kind === 'text' ? m0.texts : [];
    const layer = geoms.find((l) => l.id === selection.id);
    if (!layer) return;
    const cx = rect.left + layer.x * rect.width;
    const cy = rect.top + layer.y * rect.height;
    const startDist = Math.max(8, Math.hypot(e.clientX - cx, e.clientY - cy));
    const startSize = layer.size;
    trackWindow((ev) => {
      const dist = Math.hypot(ev.clientX - cx, ev.clientY - cy);
      const factor = dist / startDist;
      if (selection.kind === 'emoji') {
        const size = clampNum(startSize * factor, 24, 300);
        onChange((m) => ({ ...m, emojis: m.emojis.map((t) => (t.id === selection.id ? { ...t, size } : t)) }));
      } else if (selection.kind === 'image') {
        const size = clampNum(startSize * factor, 0.05, 1.8);
        onChange((m) => ({ ...m, images: m.images.map((t) => (t.id === selection.id ? { ...t, size } : t)) }));
      } else if (selection.kind === 'text') {
        const size = clampNum(startSize * factor, 12, 150);
        onChange((m) => ({ ...m, texts: m.texts.map((t) => (t.id === selection.id ? { ...t, size } : t)) }));
      }
    });
  };

  const startRotate = (e: ReactPointerEvent<HTMLButtonElement>) => {
    if (!selection || (selection.kind !== 'emoji' && selection.kind !== 'image')) return;
    e.preventDefault();
    e.stopPropagation();
    const rect = canvasRef.current!.getBoundingClientRect();
    const m0 = modelRef.current;
    const layer = selection.kind === 'emoji' ? findEmoji(m0, selection.id) : findImage(m0, selection.id);
    if (!layer) return;
    const cx = rect.left + layer.x * rect.width;
    const cy = rect.top + layer.y * rect.height;
    const startAngle = Math.atan2(e.clientY - cy, e.clientX - cx);
    const startRot = layer.rotation;
    trackWindow((ev) => {
      const angle = Math.atan2(ev.clientY - cy, ev.clientX - cx);
      let deg = startRot + ((angle - startAngle) * 180) / Math.PI;
      if (ev.shiftKey) deg = Math.round(deg / 15) * 15;
      deg = Math.round(deg);
      if (selection.kind === 'emoji') {
        onChange((m) => ({ ...m, emojis: m.emojis.map((t) => (t.id === selection.id ? { ...t, rotation: deg } : t)) }));
      } else {
        onChange((m) => ({ ...m, images: m.images.map((t) => (t.id === selection.id ? { ...t, rotation: deg } : t)) }));
      }
    });
  };

  const selectionBox = useMemo(() => {
    if (!selection || !model) return null;
    if (selection.kind === 'text') {
      const t = findText(model, selection.id);
      if (!t) return null;
      const b = textLayerBox(t);
      return { x: b.x, y: b.y, w: b.w, h: b.h, rotation: 0, canRotate: false };
    }
    if (selection.kind === 'emoji') {
      const e = findEmoji(model, selection.id);
      if (!e) return null;
      const half = (e.size / EDITOR_SIZE) * 0.58;
      return { x: e.x - half, y: e.y - half, w: half * 2, h: half * 2, rotation: e.rotation, canRotate: true };
    }
    if (selection.kind === 'image') {
      const im = findImage(model, selection.id);
      if (!im) return null;
      const w = im.size;
      const h = im.size * im.aspect;
      return { x: im.x - w / 2, y: im.y - h / 2, w, h, rotation: im.rotation, canRotate: true };
    }
    const sh = model.shapes.find((s) => s.id === selection.id);
    if (!sh) return null;
    return { x: sh.x, y: sh.y, w: sh.w, h: sh.h, rotation: 0, canRotate: false };
  }, [selection, model]);

  return (
    <div className={className} style={{ position: 'relative', width: '100%', aspectRatio: '1 / 1', touchAction: 'none', userSelect: 'none' }}>
      <canvas
        ref={canvasRef}
        width={EDITOR_SIZE}
        height={EDITOR_SIZE}
        className="checker"
        style={{ width: '100%', height: '100%', display: 'block', borderRadius: 22, border: '1px solid var(--line)', touchAction: 'none', cursor: disabled ? 'default' : tool === 'draw' ? 'crosshair' : tool === 'pan' ? 'grab' : 'default' }}
        onPointerDown={onCanvasPointerDown}
        onDragStart={(e) => e.preventDefault()}
        data-testid="editor-canvas"
      />
      {selectionBox && !disabled && tool === 'select' && (
        <div
          style={{
            position: 'absolute',
            left: `${selectionBox.x * 100}%`,
            top: `${selectionBox.y * 100}%`,
            width: `${selectionBox.w * 100}%`,
            height: `${selectionBox.h * 100}%`,
            transform: selectionBox.rotation ? `rotate(${selectionBox.rotation}deg)` : undefined,
            transformOrigin: 'center',
            border: '1.5px dashed var(--accent)',
            borderRadius: 10,
            pointerEvents: 'none',
            boxShadow: '0 0 0 1px rgba(255,255,255,.65)',
          }}
        >
          <button
            type="button"
            aria-label="scale"
            title="scale"
            onPointerDown={startScale}
            style={{
              position: 'absolute', insetInlineEnd: -11, bottom: -11, width: 24, height: 24, borderRadius: '50%',
              background: 'var(--accent)', border: '2.5px solid #fff', boxShadow: '0 2px 8px rgba(0,0,0,.35)', cursor: 'nwse-resize',
              pointerEvents: 'auto', touchAction: 'none', padding: 0, display: 'grid', placeItems: 'center', color: '#fff',
            }}
          >
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round"><path d="M21 3l-7 7M21 3h-6M21 3v6M3 21l7-7M3 21h6M3 21v-6" /></svg>
          </button>
          {selectionBox.canRotate && (
            <button
              type="button"
              aria-label="rotate"
              title="rotate"
              onPointerDown={startRotate}
              style={{
                position: 'absolute', left: '50%', top: -34, transform: 'translateX(-50%)', width: 24, height: 24, borderRadius: '50%',
                background: 'var(--surface)', border: '2px solid var(--accent)', color: 'var(--accent-2)', boxShadow: '0 2px 8px rgba(0,0,0,.25)',
                cursor: 'grab', pointerEvents: 'auto', touchAction: 'none', padding: 0, display: 'grid', placeItems: 'center',
              }}
            >
              <RotateCw size={12} />
            </button>
          )}
        </div>
      )}
    </div>
  );
});
