import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronRight, Download, Loader2, Save, Sparkles } from 'lucide-react';
import { Portal } from './Portal';
import { useApp } from '../store/AppContext';
import { useI18n } from '../i18n';
import { useMediaUrl, resolveRefToUrl } from '../lib/useMediaUrl';
import { uploadBlob } from '../lib/mediaStore';
import { downloadMediaRef } from '../lib/download';
import { defaultEditorModel, EDITOR_SIZE, editorId, type EditorModel, type ImageLayer } from '../lib/editor/model';
import { renderComposite } from '../lib/editor/render';
import { EditorStage, type EditorTool, type Selection } from './editor/EditorStage';
import { EditorPanel } from './editor/EditorPanel';
import { useLayerAssets } from './editor/useLayerAssets';

interface Props {
  sourceMedia: string;
  sourceName: string;
  onClose: () => void;
}

export function ImageEditor({ sourceMedia, sourceName, onClose }: Props) {
  const { t } = useI18n();
  const { user, db, saveSticker, saveSavedSticker, toast } = useApp();
  const url = useMediaUrl(sourceMedia);

  const [model, setModel] = useState<EditorModel>(() => defaultEditorModel());
  const [selection, setSelection] = useState<Selection | null>(null);
  const [tool, setTool] = useState<EditorTool>('select');
  const [drawColor, setDrawColor] = useState('#ffffff');
  const [drawWidth, setDrawWidth] = useState(10);
  const [name, setName] = useState(sourceName || '');
  const [busy, setBusy] = useState(false);
  const [baseVersion, setBaseVersion] = useState(0);

  const imgRef = useRef<HTMLImageElement | null>(null);
  const modelRef = useRef(model);
  modelRef.current = model;

  // load the base image
  useEffect(() => {
    if (!url) return;
    let alive = true;
    const img = new Image();
    img.onload = () => {
      if (!alive) return;
      imgRef.current = img;
      setBaseVersion((v) => v + 1);
    };
    img.src = url;
    return () => {
      alive = false;
    };
  }, [url]);

  const mySaved = useMemo(
    () => (user ? db.savedStickers.filter((s) => s.ownerId === user.id) : []),
    [db.savedStickers, user]
  );
  const { getImage, version: assetsVersion } = useLayerAssets(model.images);
  const assetsRef = useRef({ getImage });
  assetsRef.current = { getImage };

  const draw = useCallback((ctx: CanvasRenderingContext2D) => {
    ctx.clearRect(0, 0, EDITOR_SIZE, EDITOR_SIZE);
    renderComposite(ctx, imgRef.current, modelRef.current, assetsRef.current, { allowRemoveBg: true });
  }, []);

  const onChange = useCallback((updater: (m: EditorModel) => EditorModel) => {
    setModel((prev) => {
      const next = updater(prev);
      modelRef.current = next;
      return next;
    });
  }, []);

  const addImageLayer = useCallback(
    (src: string, aspect: number) => {
      const id = editorId('img');
      const layer: ImageLayer = { id, src, x: 0.5, y: 0.5, size: 0.45, aspect: aspect || 1, rotation: 0, opacity: 1 };
      onChange((m) => ({ ...m, images: [...m.images, layer] }));
      setSelection({ kind: 'image', id });
      setTool('select');
    },
    [onChange]
  );

  const onAddImageFromFile = useCallback(
    async (file: File) => {
      try {
        const objectUrl = URL.createObjectURL(file);
        const img = new Image();
        await new Promise<void>((resolve, reject) => {
          img.onload = () => resolve();
          img.onerror = () => reject(new Error('LOAD'));
          img.src = objectUrl;
        });
        addImageLayer(objectUrl, img.naturalHeight / Math.max(1, img.naturalWidth));
      } catch {
        toast(t('edImageAddFailed'), '⚠️');
      }
    },
    [addImageLayer, t, toast]
  );

  const onAddImageFromSaved = useCallback(
    async (saved: { id: string; name: string; media: string }) => {
      try {
        const src = await resolveRefToUrl(saved.media);
        if (!src) throw new Error('NO_URL');
        const img = new Image();
        await new Promise<void>((resolve, reject) => {
          img.onload = () => resolve();
          img.onerror = () => reject(new Error('LOAD'));
          img.src = src;
        });
        addImageLayer(src, img.naturalHeight / Math.max(1, img.naturalWidth));
      } catch {
        toast(t('edImageAddFailed'), '⚠️');
      }
    },
    [addImageLayer, t, toast]
  );

  const save = async (publish: boolean) => {
    if (busy) return;
    const img = imgRef.current;
    if (!img) return;
    setBusy(true);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = EDITOR_SIZE;
      canvas.height = EDITOR_SIZE;
      const ctx = canvas.getContext('2d')!;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      renderComposite(ctx, img, modelRef.current, assetsRef.current, { allowRemoveBg: true });
      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('TO_BLOB_FAILED'))), 'image/png');
      });
      const finalName = name.trim() || sourceName || 'Sticker';
      const media = await uploadBlob(blob);
      await saveSavedSticker({ name: finalName, media, kind: 'image', mime: 'image/png' });
      if (publish) {
        await saveSticker(finalName, media, { kind: 'image', mime: 'image/png', publish: true });
      }
      toast(t(publish ? 'edEditedPublishedToast' : 'edEditedSavedToast'), '💟');
      onClose();
    } catch {
      toast(t('uploadFailed'), '⚠️');
    } finally {
      setBusy(false);
    }
  };

  const addName = name.trim() || sourceName || 'sticker';

  return (
    <Portal>
    <div className="overlay-page" style={{ zIndex: 58 }} role="dialog" aria-modal="true" aria-label={t('edTitleImage')}>
      <div className="overlay-inner" style={{ width: 'min(1000px, 100%)' }}>
        <div className="topbar" style={{ position: 'sticky', top: 0, zIndex: 6, paddingInline: 14 }}>
          <button type="button" className="icon-btn" onClick={onClose} aria-label={t('back')}>
            <ChevronRight size={23} className="rtl:rotate-180" />
          </button>
          <div className="flex-1 min-w-0">
            <div className="topbar-title">{t('edTitleImage')}</div>
            <div className="topbar-sub">{t('edCopyNote')}</div>
          </div>
          <button type="button" className="icon-btn" onClick={() => void downloadMediaRef(sourceMedia, addName, 'png')} aria-label={t('stickersDownload')} title={t('stickersDownload')}>
            <Download size={18} />
          </button>
        </div>

        <div className="px-3 sm:px-4 pt-2 pb-4 grid grid-cols-[minmax(0,1fr)] lg:grid-cols-[minmax(0,1fr)_minmax(0,430px)] gap-4 items-start">
          <div className="flex flex-col gap-2.5 min-w-0 lg:sticky lg:top-[74px]">
            <EditorStage
              draw={draw}
              model={model}
              onChange={onChange}
              selection={selection}
              onSelect={setSelection}
              tool={tool}
              drawColor={drawColor}
              drawWidth={drawWidth}
              version={baseVersion + assetsVersion}
              disabled={busy || !imgRef.current}
            />
            {!url && (
              <div className="text-[12px] muted font-semibold text-center flex items-center justify-center gap-2">
                <Loader2 size={14} className="animate-spin-slow" /> {t('loading')}
              </div>
            )}
          </div>
          <EditorPanel
            model={model}
            onChange={onChange}
            selection={selection}
            onSelect={setSelection}
            tool={tool}
            setTool={setTool}
            drawColor={drawColor}
            setDrawColor={setDrawColor}
            drawWidth={drawWidth}
            setDrawWidth={setDrawWidth}
            allowBgRemove
            savedStickers={mySaved}
            onAddImageFromFile={onAddImageFromFile}
            onAddImageFromSaved={onAddImageFromSaved}
          />
        </div>

        <div
          style={{
            position: 'sticky',
            bottom: 0,
            zIndex: 7,
            background: 'color-mix(in srgb, var(--bg) 92%, transparent)',
            backdropFilter: 'blur(16px)',
            WebkitBackdropFilter: 'blur(16px)',
            borderTop: '1px solid var(--line)',
            padding: '10px 14px calc(10px + env(safe-area-inset-bottom, 0px))',
          }}
        >
          <div className="flex flex-col sm:flex-row gap-2 sm:items-center" style={{ maxWidth: 1000, margin: '0 auto' }}>
            <input className="field sm:max-w-[220px]" value={name} maxLength={30} onChange={(e) => setName(e.target.value)} placeholder={t('edName')} data-testid="ed-name" aria-label={t('edName')} />
            <div className="flex gap-2 flex-1">
              <button type="button" className="btn btn-ghost flex-1" data-testid="ed-save" onClick={() => void save(false)} disabled={busy || !imgRef.current}>
                {busy ? <Loader2 size={16} className="animate-spin-slow" /> : <Save size={16} />} {busy ? t('edSaving') : t('save')}
              </button>
              <button type="button" className="btn btn-primary flex-1" data-testid="ed-publish" onClick={() => void save(true)} disabled={busy || !imgRef.current}>
                {busy ? <Loader2 size={16} className="animate-spin-slow" /> : <Sparkles size={16} />} {t('stkSavePublish')}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
    </Portal>
  );
}
