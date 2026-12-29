import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronRight, Loader2, Pause, Play, Save, Send, Sparkles } from 'lucide-react';
import { Portal } from './Portal';
import { useApp } from '../store/AppContext';
import { useI18n } from '../i18n';
import { useMediaUrl, resolveRefToBlob, resolveRefToUrl } from '../lib/useMediaUrl';
import { uploadBlob } from '../lib/mediaStore';
import { defaultEditorModel, EDITOR_SIZE, editorId, type EditorModel, type ImageLayer } from '../lib/editor/model';
import { renderComposite } from '../lib/editor/render';
import {
  createGifSource,
  createVideoSource,
  pickWebmMime,
  recordSourceToWebM,
  type FrameSource,
} from '../lib/editor/source';
import { MAX_STICKER_SECONDS } from '../lib/stickers';
import { clampNum } from '../lib/editor/model';
import { EditorStage, type EditorTool, type EditorStageHandle, type Selection } from './editor/EditorStage';
import { EditorPanel } from './editor/EditorPanel';
import { TrimTimeline } from './editor/TrimTimeline';
import { useLayerAssets } from './editor/useLayerAssets';

interface Props {
  sourceMedia: string;
  sourceKind: 'video' | 'gif';
  sourceName: string;
  /** 'trim': Studio video trim-only editor; 'full': full video editor from Community/Saved */
  mode: 'trim' | 'full';
  onClose: () => void;
}

type Busy = null | 'save' | 'publish' | 'send';

export function VideoEditor({ sourceMedia, sourceKind, sourceName, mode, onClose }: Props) {
  const { t } = useI18n();
  const { user, db, saveSticker, saveSavedSticker, sendMessage, toast } = useApp();
  const url = useMediaUrl(sourceMedia);
  const supported = useMemo(() => !!pickWebmMime(), []);

  const [model, setModel] = useState<EditorModel>(() => defaultEditorModel());
  const [selection, setSelection] = useState<Selection | null>(null);
  const [tool, setTool] = useState<EditorTool>('select');
  const [drawColor, setDrawColor] = useState('#ffffff');
  const [drawWidth, setDrawWidth] = useState(10);
  const [name, setName] = useState(sourceName || '');
  const [duration, setDuration] = useState(0);
  const [start, setStart] = useState(0);
  const [end, setEnd] = useState(0);
  const [playhead, setPlayhead] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [busy, setBusy] = useState<Busy>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [sourceVersion, setSourceVersion] = useState(0);

  const sourceRef = useRef<FrameSource | null>(null);
  const stageRef = useRef<EditorStageHandle>(null);
  const rafRef = useRef(0);
  const playingRef = useRef(false);
  const playheadRef = useRef(0);
  const lastUiRef = useRef(0);
  const rangeRef = useRef({ start: 0, end: 0, duration: 0 });
  rangeRef.current = { start, end, duration };
  const busyRef = useRef<Busy>(null);
  busyRef.current = busy;
  const modelRef = useRef(model);
  modelRef.current = model;

  const mySaved = useMemo(
    () => (user ? db.savedStickers.filter((s) => s.ownerId === user.id) : []),
    [db.savedStickers, user]
  );
  const { getImage, version: assetsVersion } = useLayerAssets(model.images);
  const assetsRef = useRef({ getImage });
  assetsRef.current = { getImage };

  const draw = useCallback((ctx: CanvasRenderingContext2D) => {
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, EDITOR_SIZE, EDITOR_SIZE);
    const src = sourceRef.current;
    renderComposite(ctx, src?.currentSource() ?? null, modelRef.current, assetsRef.current, { allowRemoveBg: false });
    ctx.restore();
  }, []);

  const onChange = useCallback((updater: (m: EditorModel) => EditorModel) => {
    setModel((prev) => {
      const next = updater(prev);
      modelRef.current = next;
      return next;
    });
  }, []);

  /* ---------- load the frame source ---------- */
  useEffect(() => {
    if (!url) return;
    let alive = true;
    let created: FrameSource | null = null;
    setLoadError(null);
    (async () => {
      try {
        if (sourceKind === 'gif') {
          const blob = await resolveRefToBlob(sourceMedia);
          if (!blob) throw new Error('NO_BLOB');
          created = await createGifSource(blob);
        } else {
          created = await createVideoSource(url);
        }
        if (!alive) {
          created.dispose();
          return;
        }
        sourceRef.current = created;
        const dur = Math.max(0.1, created.duration);
        const e = Math.min(dur, MAX_STICKER_SECONDS);
        setDuration(dur);
        setStart(0);
        setEnd(e);
        playheadRef.current = 0;
        setPlayhead(0);
        created.setStopAt(e);
        await created.seek(0);
        if (!alive) return;
        setSourceVersion((v) => v + 1);
      } catch (err) {
        if (!alive) return;
        const msg = (err as Error).message || '';
        setLoadError(msg === 'NO_IMAGE_DECODER' || msg === 'NO_FRAMES' ? t('edNoGifDecoder') : t('edExportFailed'));
      }
    })();
    return () => {
      alive = false;
      playingRef.current = false;
      cancelAnimationFrame(rafRef.current);
      if (created) created.dispose();
      if (sourceRef.current === created) sourceRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url, sourceMedia, sourceKind]);

  const stopPlayback = useCallback(() => {
    playingRef.current = false;
    cancelAnimationFrame(rafRef.current);
    sourceRef.current?.pause();
    setPlaying(false);
  }, []);

  useEffect(() => () => {
    playingRef.current = false;
    cancelAnimationFrame(rafRef.current);
  }, []);

  const seekTokenRef = useRef(0);
  const seekAndRedraw = useCallback(async (time: number) => {
    const src = sourceRef.current;
    if (!src) return;
    const token = ++seekTokenRef.current;
    src.pause();
    try {
      await src.seek(time);
    } catch {
      /* ignore */
    }
    if (token === seekTokenRef.current) stageRef.current?.redraw();
  }, []);

  const togglePlay = useCallback(async () => {
    const src = sourceRef.current;
    if (!src || busyRef.current) return;
    if (playingRef.current) {
      stopPlayback();
      const tt = clampNum(src.time(), rangeRef.current.start, rangeRef.current.end);
      playheadRef.current = tt;
      setPlayhead(tt);
      return;
    }
    const { start: s, end: e } = rangeRef.current;
    let from = playheadRef.current;
    if (from < s - 0.02 || from >= e - 0.05) from = s;
    try {
      src.setStopAt(e);
      await src.start(from);
    } catch {
      setPlaying(false);
      return;
    }
    playingRef.current = true;
    setPlaying(true);
    lastUiRef.current = 0;
    const loop = () => {
      if (!playingRef.current) return;
      const cur = sourceRef.current;
      if (!cur) return;
      const { end: stopAt } = rangeRef.current;
      const alive = cur.tick(stopAt);
      const now = cur.time();
      playheadRef.current = now;
      stageRef.current?.redraw();
      const ts = performance.now();
      if (!alive) {
        playingRef.current = false;
        setPlaying(false);
        playheadRef.current = stopAt;
        setPlayhead(stopAt);
        return;
      }
      if (ts - lastUiRef.current > 66) {
        lastUiRef.current = ts;
        setPlayhead(now);
      }
      rafRef.current = requestAnimationFrame(loop);
    };
    rafRef.current = requestAnimationFrame(loop);
  }, [stopPlayback]);

  // pause when the trim window changes from outside (sliders etc.) is handled in callbacks below
  const handleTrimChange = useCallback((s: number, e: number) => {
    setStart(s);
    setEnd(e);
    sourceRef.current?.setStopAt(e);
    if (playingRef.current) {
      playingRef.current = false;
      cancelAnimationFrame(rafRef.current);
      sourceRef.current?.pause();
      setPlaying(false);
    }
  }, []);

  const handleScrub = useCallback(
    (time: number) => {
      if (playingRef.current) {
        playingRef.current = false;
        cancelAnimationFrame(rafRef.current);
        sourceRef.current?.pause();
        setPlaying(false);
      }
      const tt = clampNum(time, 0, Math.max(0.1, rangeRef.current.duration));
      playheadRef.current = tt;
      setPlayhead(tt);
      void seekAndRedraw(tt);
    },
    [seekAndRedraw]
  );

  /* ---------- overlay image layers (full editor) ---------- */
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

  /* ---------- export & persistence ---------- */
  const exportClip = useCallback(async (): Promise<Blob> => {
    const src = sourceRef.current;
    if (!src) throw new Error('NO_SOURCE');
    stopPlayback();
    const { start: s0, end: e0 } = rangeRef.current;
    const blob = await recordSourceToWebM(src, s0, e0, (ctx, s) => {
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, EDITOR_SIZE, EDITOR_SIZE);
      renderComposite(ctx, s.currentSource(), modelRef.current, assetsRef.current, { allowRemoveBg: false });
      ctx.restore();
    });
    playheadRef.current = s0;
    setPlayhead(s0);
    void seekAndRedraw(s0);
    return blob;
  }, [seekAndRedraw, stopPlayback]);

  const fail = useCallback(
    (err: unknown) => {
      const msg = (err as Error)?.message || '';
      toast(msg === 'MEDIA_RECORDER_UNSUPPORTED' ? t('edVideoUnsupported') : t('edExportFailed'), '⚠️');
    },
    [t, toast]
  );

  const finalName = () => name.trim() || sourceName || 'Sticker';

  const doSave = async (publish: boolean) => {
    if (busyRef.current) return;
    if (!supported) {
      toast(t('edVideoUnsupported'), '⚠️');
      return;
    }
    setBusy(publish ? 'publish' : 'save');
    busyRef.current = publish ? 'publish' : 'save';
    try {
      const blob = await exportClip();
      const media = await uploadBlob(blob);
      const dur = Math.max(0.1, Math.round((rangeRef.current.end - rangeRef.current.start) * 10) / 10);
      const options = { kind: 'video' as const, mime: 'video/webm', duration: dur, publish };
      if (mode === 'trim') {
        await saveSticker(finalName(), media, options);
        toast(t(publish ? 'stkStudioPublished' : 'stkStudioSaved'), '💟');
      } else {
        await saveSavedSticker({ name: finalName(), media, kind: 'video', mime: 'video/webm', duration: dur });
        if (publish) await saveSticker(finalName(), media, { ...options, publish: true });
        toast(t(publish ? 'edEditedPublishedToast' : 'edEditedSavedToast'), '💟');
      }
      onClose();
    } catch (err) {
      fail(err);
    } finally {
      setBusy(null);
      busyRef.current = null;
    }
  };

  const doSend = async () => {
    if (busyRef.current) return;
    if (!supported) {
      toast(t('edVideoUnsupported'), '⚠️');
      return;
    }
    setBusy('send');
    busyRef.current = 'send';
    try {
      const blob = await exportClip();
      const media = await uploadBlob(blob);
      const dur = Math.max(0.1, Math.round((rangeRef.current.end - rangeRef.current.start) * 10) / 10);
      await sendMessage({ kind: 'sticker', media, mime: 'video/webm', duration: dur });
      toast(t('stickersSent'), '💟');
      onClose();
    } catch (err) {
      fail(err);
    } finally {
      setBusy(null);
      busyRef.current = null;
    }
  };

  const busyAny = busy !== null;
  const sourceReady = duration > 0 && !!sourceRef.current;

  return (
    <Portal>
    <div className="overlay-page" style={{ zIndex: 58 }} role="dialog" aria-modal="true" aria-label={mode === 'trim' ? t('edTitleTrim') : t('edTitleVideo')}>
      <div className="overlay-inner" style={{ width: 'min(1000px, 100%)' }}>
        <div className="topbar" style={{ position: 'sticky', top: 0, zIndex: 6, paddingInline: 14 }}>
          <button type="button" className="icon-btn" onClick={onClose} aria-label={t('back')} disabled={busyAny}>
            <ChevronRight size={23} className="rtl:rotate-180" />
          </button>
          <div className="flex-1 min-w-0">
            <div className="topbar-title">{mode === 'trim' ? t('edTitleTrim') : t('edTitleVideo')}</div>
            <div className="topbar-sub">{mode === 'trim' ? t('edVideoExportHint') : t('edCopyNote')}</div>
          </div>
        </div>

        <div className={mode === 'full' ? 'px-3 sm:px-4 pt-2 pb-4 grid grid-cols-[minmax(0,1fr)] lg:grid-cols-[minmax(0,1fr)_minmax(0,430px)] gap-4 items-start' : 'px-3 sm:px-4 pt-2 pb-4 mx-auto w-full'} style={mode === 'trim' ? { maxWidth: 560 } : undefined}>
          <div className="flex flex-col gap-2.5 min-w-0 lg:sticky lg:top-[74px]">
            <EditorStage
              ref={stageRef}
              draw={draw}
              model={model}
              onChange={onChange}
              selection={mode === 'full' ? selection : null}
              onSelect={mode === 'full' ? setSelection : () => {}}
              tool={mode === 'full' ? tool : 'select'}
              drawColor={drawColor}
              drawWidth={drawWidth}
              version={sourceVersion + assetsVersion}
              disabled={busyAny || !sourceReady || (mode === 'full' && playing)}
            />
            {!sourceReady && !loadError && (
              <div className="text-[12px] muted font-semibold text-center flex items-center justify-center gap-2">
                <Loader2 size={14} className="animate-spin-slow" /> {t('loading')}
              </div>
            )}
            {loadError && <div className="text-[12px] font-bold text-center" style={{ color: 'var(--danger)' }}>{loadError}</div>}
            {!supported && (
              <div className="text-[12px] font-bold text-center rounded-2xl px-3 py-2.5" style={{ background: 'var(--danger-soft)', color: 'var(--danger)' }}>
                {t('edVideoUnsupported')}
              </div>
            )}

            {sourceReady && (
              <div className="card p-3.5 flex flex-col gap-3">
                <div className="flex items-center gap-3">
                  <button type="button" className="btn btn-primary btn-sm" style={{ minWidth: 96 }} data-testid="ed-play" onClick={() => void togglePlay()} disabled={busyAny} aria-label={playing ? t('edPause') : t('edPlay')}>
                    {playing ? <Pause size={15} /> : <Play size={15} />} {playing ? t('edPause') : t('edPlay')}
                  </button>
                  <div className="flex-1 text-[11.5px] muted font-semibold leading-5">{mode === 'trim' ? t('edVideoExportHint') : t('edVideoNote')}</div>
                </div>
                <TrimTimeline duration={duration} start={start} end={end} current={playhead} disabled={busyAny} onChange={handleTrimChange} onScrub={handleScrub} />
              </div>
            )}
            {busyAny && (
              <div className="flex items-center justify-center gap-2 text-[12.5px] font-extrabold rounded-2xl px-3 py-2.5" style={{ background: 'var(--accent-soft)', color: 'var(--accent-2)' }}>
                <Loader2 size={15} className="animate-spin-slow" /> {t('edVideoExporting')} {t('edVideoExportHint')}
              </div>
            )}
          </div>

          {mode === 'full' && (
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
              allowBgRemove={false}
              savedStickers={mySaved}
              onAddImageFromFile={onAddImageFromFile}
              onAddImageFromSaved={onAddImageFromSaved}
            />
          )}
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
          <div className="flex flex-col gap-2" style={{ maxWidth: 1000, margin: '0 auto' }}>
            <input className="field" value={name} maxLength={30} onChange={(e) => setName(e.target.value)} placeholder={t('edName')} data-testid="ed-name" aria-label={t('edName')} />
            <div className="flex gap-2">
              <button type="button" className="btn btn-ghost flex-1" data-testid="ed-save" onClick={() => void doSave(false)} disabled={busyAny || !sourceReady || !supported}>
                {busy === 'save' ? <Loader2 size={16} className="animate-spin-slow" /> : <Save size={16} />} {t('save')}
              </button>
              <button type="button" className="btn btn-primary flex-1" data-testid="ed-publish" onClick={() => void doSave(true)} disabled={busyAny || !sourceReady || !supported}>
                {busy === 'publish' ? <Loader2 size={16} className="animate-spin-slow" /> : <Sparkles size={16} />} {t('stkSavePublish')}
              </button>
              {mode === 'trim' && (
                <button type="button" className="btn btn-pink flex-1" data-testid="ed-send" onClick={() => void doSend()} disabled={busyAny || !sourceReady || !supported}>
                  {busy === 'send' ? <Loader2 size={16} className="animate-spin-slow" /> : <Send size={16} className="rtl:-scale-x-100" />} {t('send')}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
    </Portal>
  );
}
