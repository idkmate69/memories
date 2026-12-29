import { useEffect, useMemo, useRef, useState, type ChangeEvent, type ReactNode } from 'react';
import {
  Bookmark,
  Circle,
  Eraser,
  Image as ImageIcon,
  ImagePlus,
  Pencil,
  Plus,
  RotateCw,
  Shapes,
  SlidersHorizontal,
  Smile,
  Square,
  Trash2,
  Type,
  Undo2,
} from 'lucide-react';
import { useI18n, type TranslationKey } from '../../i18n';
import { useMediaUrl } from '../../lib/useMediaUrl';
import { cx } from '../../lib/utils';
import { clampNum, editorId, type EditorModel, type StickerMaskShape } from '../../lib/editor/model';
import type { SavedSticker } from '../../backend/types';
import type { EditorTool, Selection } from './EditorStage';

const EMOJIS = ['😂', '❤️', '🔥', '😍', '😎', '🥰', '😭', '👍', '✨', '💀', '🎉', '😡', '🥺', '👀', '💯', '🙏', '😅', '🤍', '💖', '⭐', '🌸', '🦋', '🍓', '🌙'];

interface Props {
  model: EditorModel;
  onChange: (updater: (m: EditorModel) => EditorModel) => void;
  selection: Selection | null;
  onSelect: (sel: Selection | null) => void;
  tool: EditorTool;
  setTool: (tool: EditorTool) => void;
  drawColor: string;
  setDrawColor: (c: string) => void;
  drawWidth: number;
  setDrawWidth: (w: number) => void;
  allowBgRemove: boolean;
  savedStickers: SavedSticker[];
  onAddImageFromFile: (file: File) => Promise<void>;
  onAddImageFromSaved: (saved: SavedSticker) => Promise<void>;
}

type TabId = 'text' | 'emoji' | 'image' | 'shapes' | 'filters' | 'draw' | 'bg';

function RangeRow({
  label,
  value,
  min,
  max,
  step = 1,
  onChange,
  display,
  testId,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (v: number) => void;
  display?: string;
  testId?: string;
}) {
  return (
    <div>
      <div className="flex items-center justify-between mb-1.5">
        <span className="text-[12px] font-bold sub">{label}</span>
        <span className="text-[11.5px] font-extrabold tabular-nums" style={{ color: 'var(--accent-2)' }}>{display ?? Math.round(value * 100) / 100}</span>
      </div>
      <input type="range" className="range" data-testid={testId} min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} aria-label={label} />
    </div>
  );
}

function SavedThumb({ sticker, onPick }: { sticker: SavedSticker; onPick: () => void }) {
  const url = useMediaUrl(sticker.media);
  return (
    <button
      type="button"
      className="checker rounded-2xl p-1.5 aspect-square grid place-items-center overflow-hidden transition-transform active:scale-95"
      style={{ border: '1px solid var(--line)' }}
      onClick={onPick}
      title={sticker.name}
    >
      {url ? <img src={url} alt={sticker.name} className="max-w-full max-h-full object-contain" draggable={false} /> : null}
    </button>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="rounded-[18px] p-3 flex flex-col gap-3" style={{ background: 'var(--surface-2)', border: '1px solid var(--line)' }}>
      <div className="text-[12.5px] font-extrabold">{title}</div>
      {children}
    </div>
  );
}

export function EditorPanel({
  model,
  onChange,
  selection,
  onSelect,
  tool,
  setTool,
  drawColor,
  setDrawColor,
  drawWidth,
  setDrawWidth,
  allowBgRemove,
  savedStickers,
  onAddImageFromFile,
  onAddImageFromSaved,
}: Props) {
  const { t } = useI18n();
  const [tab, setTab] = useState<TabId>('text');
  const [showSaved, setShowSaved] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  // selecting a layer on the canvas reveals its properties
  useEffect(() => {
    if (!selection) return;
    if (selection.kind === 'text') setTab('text');
    else if (selection.kind === 'emoji') setTab('emoji');
    else if (selection.kind === 'image') setTab('image');
    else if (selection.kind === 'shape') setTab('shapes');
  }, [selection]);

  const staticSaved = useMemo(() => savedStickers.filter((s) => s.kind === 'image'), [savedStickers]);

  const tabs: Array<{ id: TabId; label: string; icon: typeof Type }> = [
    { id: 'text', label: t('edTabText'), icon: Type },
    { id: 'emoji', label: t('edTabEmoji'), icon: Smile },
    { id: 'image', label: t('edTabImage'), icon: ImageIcon },
    { id: 'shapes', label: t('edTabShapes'), icon: Shapes },
    { id: 'filters', label: t('edTabFilters'), icon: SlidersHorizontal },
    { id: 'draw', label: t('edTabDraw'), icon: Pencil },
    ...(allowBgRemove ? [{ id: 'bg' as TabId, label: t('edTabBg'), icon: Eraser }] : []),
  ];

  const patch = (fn: (m: EditorModel) => EditorModel) => onChange(fn);

  const updateText = (id: string, fn: (tx: EditorModel['texts'][number]) => EditorModel['texts'][number]) =>
    patch((m) => ({ ...m, texts: m.texts.map((x) => (x.id === id ? fn(x) : x)) }));
  const updateEmoji = (id: string, fn: (em: EditorModel['emojis'][number]) => EditorModel['emojis'][number]) =>
    patch((m) => ({ ...m, emojis: m.emojis.map((x) => (x.id === id ? fn(x) : x)) }));
  const updateImage = (id: string, fn: (im: EditorModel['images'][number]) => EditorModel['images'][number]) =>
    patch((m) => ({ ...m, images: m.images.map((x) => (x.id === id ? fn(x) : x)) }));
  const updateShape = (id: string, fn: (sh: EditorModel['shapes'][number]) => EditorModel['shapes'][number]) =>
    patch((m) => ({ ...m, shapes: m.shapes.map((x) => (x.id === id ? fn(x) : x)) }));

  const deleteSelected = () => {
    if (!selection) return;
    const { kind, id } = selection;
    patch((m) => ({
      ...m,
      texts: kind === 'text' ? m.texts.filter((x) => x.id !== id) : m.texts,
      emojis: kind === 'emoji' ? m.emojis.filter((x) => x.id !== id) : m.emojis,
      images: kind === 'image' ? m.images.filter((x) => x.id !== id) : m.images,
      shapes: kind === 'shape' ? m.shapes.filter((x) => x.id !== id) : m.shapes,
    }));
    onSelect(null);
  };

  const selText = selection?.kind === 'text' ? model.texts.find((x) => x.id === selection.id) : undefined;
  const selEmoji = selection?.kind === 'emoji' ? model.emojis.find((x) => x.id === selection.id) : undefined;
  const selImage = selection?.kind === 'image' ? model.images.find((x) => x.id === selection.id) : undefined;
  const selShape = selection?.kind === 'shape' ? model.shapes.find((x) => x.id === selection.id) : undefined;

  const masks: Array<{ id: StickerMaskShape; key: TranslationKey; glyph: string }> = [
    { id: 'none', key: 'edMaskNone', glyph: '⬚' },
    { id: 'square', key: 'edMaskSquare', glyph: '▢' },
    { id: 'circle', key: 'edMaskCircle', glyph: '◯' },
    { id: 'heart', key: 'edMaskHeart', glyph: '♥' },
    { id: 'star', key: 'edMaskStar', glyph: '★' },
    { id: 'hexagon', key: 'edMaskHexagon', glyph: '⬡' },
  ];

  const onImageFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await onAddImageFromFile(file);
  };

  return (
    <div className="card p-3 sm:p-4 flex flex-col gap-3 min-w-0">
      <input ref={fileRef} type="file" accept="image/png,image/webp,image/jpeg" className="hidden" onChange={(e) => void onImageFile(e)} />
      <div className="flex gap-1.5 overflow-x-auto thin-scroll pb-1 min-w-0 max-w-full" role="tablist">
        {tabs.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            role="tab"
            data-testid={`ed-tab-${id}`}
            aria-selected={tab === id}
            className={cx('btn btn-sm shrink-0', tab === id ? 'btn-primary' : 'btn-ghost')}
            style={{ padding: '8px 11px', borderRadius: 14 }}
            onClick={() => setTab(id)}
          >
            <Icon size={14} /> {label}
          </button>
        ))}
      </div>

      {tab === 'text' && (
        <div className="flex flex-col gap-3">
          <input
            className="field"
            value={model.topCaption}
            maxLength={90}
            onChange={(e) => patch((m) => ({ ...m, topCaption: e.target.value }))}
            placeholder={t('edTopCaption')}
            data-testid="ed-top-caption"
            aria-label={t('edTopCaption')}
          />
          <input
            className="field"
            value={model.bottomCaption}
            maxLength={90}
            onChange={(e) => patch((m) => ({ ...m, bottomCaption: e.target.value }))}
            placeholder={t('edBottomCaption')}
            data-testid="ed-bottom-caption"
            aria-label={t('edBottomCaption')}
          />
          <div className="text-[11.5px] muted font-semibold leading-5">{t('edCaptionHint')}</div>
          <button
            type="button"
            className="btn btn-soft btn-sm"
            data-testid="ed-add-text"
            onClick={() => {
              const id = editorId('txt');
              patch((m) => ({
                ...m,
                texts: [...m.texts, { id, text: t('edNewText'), x: 0.5, y: 0.5, size: 46, color: '#ffffff', strokeColor: '#000000', strokeWidth: 6 }],
              }));
              onSelect({ kind: 'text', id });
              setTool('select');
            }}
          >
            <Plus size={15} /> {t('edAddText')}
          </button>
          {selText && (
            <Section title={t('edSelectedText')}>
              <textarea
                className="field min-h-[64px] resize-none"
                data-testid="ed-text-input"
                value={selText.text}
                maxLength={140}
                onChange={(e) => updateText(selText.id, (x) => ({ ...x, text: e.target.value }))}
                aria-label={t('edSelectedText')}
              />
              <RangeRow label={t('edFontSize')} min={14} max={140} value={Math.round(selText.size)} onChange={(v) => updateText(selText.id, (x) => ({ ...x, size: v }))} />
              <div className="grid grid-cols-2 gap-3">
                <label className="flex items-center justify-between gap-2 text-[12px] font-bold sub">
                  {t('edTextColor')}
                  <input type="color" value={selText.color} onChange={(e) => updateText(selText.id, (x) => ({ ...x, color: e.target.value }))} style={{ width: 38, height: 30, borderRadius: 10, border: '1px solid var(--line-2)', background: 'transparent' }} aria-label={t('edTextColor')} />
                </label>
                <label className="flex items-center justify-between gap-2 text-[12px] font-bold sub">
                  {t('edStrokeColor')}
                  <input type="color" value={selText.strokeColor} onChange={(e) => updateText(selText.id, (x) => ({ ...x, strokeColor: e.target.value }))} style={{ width: 38, height: 30, borderRadius: 10, border: '1px solid var(--line-2)', background: 'transparent' }} aria-label={t('edStrokeColor')} />
                </label>
              </div>
              <RangeRow label={t('edStrokeWidth')} min={0} max={24} value={selText.strokeWidth} onChange={(v) => updateText(selText.id, (x) => ({ ...x, strokeWidth: v }))} />
              <button type="button" className="btn btn-danger btn-sm self-start" data-testid="ed-delete-layer" onClick={deleteSelected}>
                <Trash2 size={14} /> {t('edDeleteLayer')}
              </button>
            </Section>
          )}
        </div>
      )}

      {tab === 'emoji' && (
        <div className="flex flex-col gap-3">
          <div className="text-[12px] muted font-semibold leading-5">{t('edEmojiHint')}</div>
          <div className="grid grid-cols-8 gap-1.5">
            {EMOJIS.map((em, i) => (
              <button
                key={em}
                type="button"
                className="rounded-xl grid place-items-center text-[24px] transition-transform active:scale-90"
                style={{ aspectRatio: '1 / 1', background: 'var(--surface-2)', border: '1px solid var(--line)' }}
                onClick={() => {
                  const id = editorId('emo');
                  patch((m) => ({ ...m, emojis: [...m.emojis, { id, emoji: em, x: 0.5, y: 0.5, size: 96, rotation: 0 }] }));
                  onSelect({ kind: 'emoji', id });
                  setTool('select');
                }}
                data-testid={`ed-emoji-${i}`}
                aria-label={em}
              >
                {em}
              </button>
            ))}
          </div>
          {selEmoji && (
            <Section title={`${t('edSelectedEmoji')} ${selEmoji.emoji}`}>
              <RangeRow label={t('edFontSize')} min={24} max={300} value={Math.round(selEmoji.size)} onChange={(v) => updateEmoji(selEmoji.id, (x) => ({ ...x, size: v }))} />
              <RangeRow label={t('edRotation')} min={-180} max={180} value={selEmoji.rotation} onChange={(v) => updateEmoji(selEmoji.id, (x) => ({ ...x, rotation: v }))} display={`${selEmoji.rotation}°`} />
              <button type="button" className="btn btn-danger btn-sm self-start" data-testid="ed-delete-layer" onClick={deleteSelected}>
                <Trash2 size={14} /> {t('edDeleteLayer')}
              </button>
            </Section>
          )}
        </div>
      )}

      {tab === 'image' && (
        <div className="flex flex-col gap-3">
          <div className="text-[12px] muted font-semibold leading-5">{t('edImageHint')}</div>
          <div className="flex gap-2">
            <button type="button" className="btn btn-soft btn-sm flex-1" onClick={() => fileRef.current?.click()}>
              <ImagePlus size={15} /> {t('edAddImageDevice')}
            </button>
            <button type="button" className="btn btn-ghost btn-sm flex-1" onClick={() => setShowSaved((v) => !v)}>
              <Bookmark size={15} /> {t('edAddImageSaved')}
            </button>
          </div>
          {showSaved && (
            <Section title={t('edPickSaved')}>
              {staticSaved.length === 0 ? (
                <div className="text-[12px] muted font-semibold">{t('edNoStaticSaved')}</div>
              ) : (
                <div className="grid grid-cols-4 sm:grid-cols-6 gap-2 max-h-[200px] overflow-y-auto thin-scroll">
                  {staticSaved.map((s) => (
                    <SavedThumb
                      key={s.id}
                      sticker={s}
                      onPick={() => {
                        setShowSaved(false);
                        void onAddImageFromSaved(s);
                      }}
                    />
                  ))}
                </div>
              )}
            </Section>
          )}
          {selImage && (
            <Section title={t('edTabImage')}>
              <RangeRow label={t('edOpacity')} min={0.05} max={1} step={0.05} value={selImage.opacity} onChange={(v) => updateImage(selImage.id, (x) => ({ ...x, opacity: v }))} />
              <RangeRow label={t('edFontSize')} min={5} max={180} value={Math.round(selImage.size * 100)} onChange={(v) => updateImage(selImage.id, (x) => ({ ...x, size: v / 100 }))} display={`${Math.round(selImage.size * 100)}%`} />
              <RangeRow label={t('edRotation')} min={-180} max={180} value={selImage.rotation} onChange={(v) => updateImage(selImage.id, (x) => ({ ...x, rotation: v }))} display={`${selImage.rotation}°`} />
              <button type="button" className="btn btn-danger btn-sm self-start" data-testid="ed-delete-layer" onClick={deleteSelected}>
                <Trash2 size={14} /> {t('edDeleteLayer')}
              </button>
            </Section>
          )}
        </div>
      )}

      {tab === 'shapes' && (
        <div className="flex flex-col gap-3">
          <div>
            <div className="label">{t('edMask')}</div>
            <div className="grid grid-cols-3 gap-2">
              {masks.map((mk) => (
                <button
                  key={mk.id}
                  type="button"
                  data-testid={`ed-mask-${mk.id}`}
                  className={cx('btn btn-sm', model.mask === mk.id ? 'btn-primary' : 'btn-ghost')}
                  style={{ borderRadius: 14 }}
                  onClick={() => patch((m) => ({ ...m, mask: mk.id }))}
                >
                  <span className="text-[15px] leading-none">{mk.glyph}</span> {t(mk.key)}
                </button>
              ))}
            </div>
          </div>
          <div>
            <div className="label">{t('edOverlayShapes')}</div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                className="btn btn-soft btn-sm"
                data-testid="ed-add-rect"
                onClick={() => {
                  const id = editorId('shp');
                  patch((m) => ({ ...m, shapes: [...m.shapes, { id, type: 'rect', x: 0.28, y: 0.28, w: 0.44, h: 0.44, color: '#000000', opacity: 0.5 }] }));
                  onSelect({ kind: 'shape', id });
                  setTool('select');
                }}
              >
                <Square size={14} /> {t('edAddRect')}
              </button>
              <button
                type="button"
                className="btn btn-soft btn-sm"
                data-testid="ed-add-ellipse"
                onClick={() => {
                  const id = editorId('shp');
                  patch((m) => ({ ...m, shapes: [...m.shapes, { id, type: 'ellipse', x: 0.28, y: 0.28, w: 0.44, h: 0.44, color: '#000000', opacity: 0.5 }] }));
                  onSelect({ kind: 'shape', id });
                  setTool('select');
                }}
              >
                <Circle size={14} /> {t('edAddEllipse')}
              </button>
            </div>
          </div>
          {selShape && (
            <Section title={t('edOverlayShapes')}>
              <div className="flex items-center gap-3 flex-wrap">
                <label className="flex items-center gap-2 text-[12px] font-bold sub">
                  {t('edShapeColor')}
                  <input type="color" value={selShape.color} onChange={(e) => updateShape(selShape.id, (x) => ({ ...x, color: e.target.value }))} style={{ width: 38, height: 30, borderRadius: 10, border: '1px solid var(--line-2)', background: 'transparent' }} aria-label={t('edShapeColor')} />
                </label>
                <div className="flex gap-1.5">
                  {['#000000', '#ffffff', '#ef4444', '#0ea5e9', '#f59e0b', '#ec4899'].map((c) => (
                    <button
                      key={c}
                      type="button"
                      aria-label={c}
                      onClick={() => updateShape(selShape.id, (x) => ({ ...x, color: c }))}
                      className="w-6 h-6 rounded-full"
                      style={{ background: c, border: '2px solid var(--line-2)' }}
                    />
                  ))}
                </div>
              </div>
              <RangeRow label={t('edShapeOpacity')} min={0.05} max={1} step={0.05} value={selShape.opacity} onChange={(v) => updateShape(selShape.id, (x) => ({ ...x, opacity: v }))} />
              <RangeRow label={t('edShapeX')} min={-0.2} max={1} step={0.01} value={selShape.x} onChange={(v) => updateShape(selShape.id, (x) => ({ ...x, x: v }))} />
              <RangeRow label={t('edShapeY')} min={-0.2} max={1} step={0.01} value={selShape.y} onChange={(v) => updateShape(selShape.id, (x) => ({ ...x, y: v }))} />
              <RangeRow label={t('edShapeW')} min={0.05} max={1} step={0.01} value={selShape.w} onChange={(v) => updateShape(selShape.id, (x) => ({ ...x, w: v }))} />
              <RangeRow label={t('edShapeH')} min={0.05} max={1} step={0.01} value={selShape.h} onChange={(v) => updateShape(selShape.id, (x) => ({ ...x, h: v }))} />
              <button type="button" className="btn btn-danger btn-sm self-start" data-testid="ed-delete-layer" onClick={deleteSelected}>
                <Trash2 size={14} /> {t('edDeleteLayer')}
              </button>
            </Section>
          )}
        </div>
      )}

      {tab === 'filters' && (
        <div className="flex flex-col gap-3">
          <RangeRow label={t('edBrightness')} min={40} max={160} value={model.filters.brightness} onChange={(v) => patch((m) => ({ ...m, filters: { ...m.filters, brightness: v } }))} display={`${model.filters.brightness}%`} />
          <RangeRow label={t('edContrast')} min={40} max={160} value={model.filters.contrast} onChange={(v) => patch((m) => ({ ...m, filters: { ...m.filters, contrast: v } }))} display={`${model.filters.contrast}%`} />
          <RangeRow label={t('edSaturation')} min={0} max={200} value={model.filters.saturation} onChange={(v) => patch((m) => ({ ...m, filters: { ...m.filters, saturation: v } }))} display={`${model.filters.saturation}%`} />
          <RangeRow label={t('edGrayscale')} min={0} max={100} value={model.filters.grayscale} onChange={(v) => patch((m) => ({ ...m, filters: { ...m.filters, grayscale: v } }))} display={`${model.filters.grayscale}%`} />
          <button type="button" className="btn btn-ghost btn-sm self-start" onClick={() => patch((m) => ({ ...m, filters: { brightness: 100, contrast: 100, saturation: 100, grayscale: 0 } }))}>
            {t('edResetFilters')}
          </button>
          <div className="h-px" style={{ background: 'var(--line)' }} />
          <div className="text-[12.5px] font-extrabold">{t('edCrop')}</div>
          <RangeRow label={t('edZoom')} testId="ed-zoom" min={1} max={4} step={0.05} value={model.crop.zoom} onChange={(v) => patch((m) => ({ ...m, crop: { ...m.crop, zoom: v } }))} display={`${model.crop.zoom.toFixed(2)}×`} />
          <RangeRow label="Pan X" min={-1.5} max={1.5} step={0.02} value={model.crop.panX} onChange={(v) => patch((m) => ({ ...m, crop: { ...m.crop, panX: v } }))} />
          <RangeRow label="Pan Y" min={-1.5} max={1.5} step={0.02} value={model.crop.panY} onChange={(v) => patch((m) => ({ ...m, crop: { ...m.crop, panY: v } }))} />
          <div className="flex gap-2 flex-wrap">
            <button type="button" className="btn btn-soft btn-sm" data-testid="ed-rotate90" onClick={() => patch((m) => ({ ...m, crop: { ...m.crop, rotate: (((m.crop.rotate + 90) % 360) as 0 | 90 | 180 | 270) } }))}>
              <RotateCw size={14} /> {t('edRotate90')}
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => patch((m) => ({ ...m, crop: { zoom: 1, panX: 0, panY: 0, rotate: 0 } }))}>
              {t('edResetCrop')}
            </button>
            <button
              type="button"
              className={cx('btn btn-sm', tool === 'pan' ? 'btn-primary' : 'btn-ghost')}
              onClick={() => setTool(tool === 'pan' ? 'select' : 'pan')}
              aria-pressed={tool === 'pan'}
            >
              {t('edPanTool')}
            </button>
          </div>
        </div>
      )}

      {tab === 'draw' && (
        <div className="flex flex-col gap-3">
          <div className="text-[12px] muted font-semibold leading-5">{t('edDrawHint')}</div>
          <div className="flex gap-2 flex-wrap">
            <button
              type="button"
              data-testid="ed-pen"
              className={cx('btn btn-sm', tool === 'draw' ? 'btn-primary' : 'btn-ghost')}
              onClick={() => setTool(tool === 'draw' ? 'select' : 'draw')}
              aria-pressed={tool === 'draw'}
            >
              <Pencil size={14} /> {t('edPen')}
            </button>
            <button type="button" className="btn btn-ghost btn-sm" data-testid="ed-undo" disabled={!model.strokes.length} onClick={() => patch((m) => ({ ...m, strokes: m.strokes.slice(0, -1) }))}>
              <Undo2 size={14} /> {t('edUndoStroke')}
            </button>
            <button type="button" className="btn btn-danger btn-sm" data-testid="ed-clear" disabled={!model.strokes.length} onClick={() => patch((m) => ({ ...m, strokes: [] }))}>
              <Trash2 size={14} /> {t('edClearStrokes')}
            </button>
          </div>
          <label className="flex items-center justify-between gap-2 text-[12px] font-bold sub">
            {t('edDrawColor')}
            <input type="color" value={drawColor} onChange={(e) => setDrawColor(e.target.value)} style={{ width: 44, height: 32, borderRadius: 10, border: '1px solid var(--line-2)', background: 'transparent' }} aria-label={t('edDrawColor')} />
          </label>
          <div className="flex gap-1.5">
            {['#ffffff', '#000000', '#ef4444', '#f59e0b', '#22c55e', '#0ea5e9', '#ec4899', '#8b5cf6'].map((c) => (
              <button key={c} type="button" aria-label={c} onClick={() => setDrawColor(c)} className="w-7 h-7 rounded-full" style={{ background: c, border: drawColor === c ? '2.5px solid var(--accent)' : '2px solid var(--line-2)' }} />
            ))}
          </div>
          <RangeRow label={t('edBrushSize')} min={2} max={40} value={drawWidth} onChange={(v) => setDrawWidth(clampNum(v, 2, 40))} display={`${drawWidth}px`} />
        </div>
      )}

      {tab === 'bg' && allowBgRemove && (
        <div className="flex flex-col gap-3">
          <div className="rounded-[20px] p-3.5" style={{ background: 'var(--surface-2)', border: '1px solid var(--line)' }}>
            <div className="flex items-center gap-3">
              <div className="flex-1 min-w-0">
                <div className="text-[13.5px] font-extrabold">{t('stickersRemoveBg')}</div>
                <div className="text-[11px] muted font-semibold leading-5">{t('stickersRemoveBgHint')}</div>
              </div>
              <button type="button" data-testid="ed-bg-switch"
              className={cx('switch', model.removeBg && 'on')} onClick={() => patch((m) => ({ ...m, removeBg: !m.removeBg }))} role="switch" aria-checked={model.removeBg} aria-label={t('stickersRemoveBg')} />
            </div>
            {model.removeBg && (
              <div className="mt-3.5 pt-3.5" style={{ borderTop: '1px solid var(--line)' }}>
                <RangeRow label={t('stickersTolerance')} min={0} max={100} value={model.bgTolerance} onChange={(v) => patch((m) => ({ ...m, bgTolerance: v }))} display={`${model.bgTolerance}%`} />
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
