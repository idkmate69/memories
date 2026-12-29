import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type KeyboardEvent, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from 'react';
import {
  Bookmark,
  Check,
  ChevronDown,
  Download,
  Film,
  Flag,
  Globe2,
  ImagePlus,
  Loader2,
  MoreHorizontal,
  Pencil,
  Plus,
  RefreshCw,
  Send,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { useApp } from '../store/AppContext';
import { useI18n, type TranslationKey } from '../i18n';
import { ScreenHeader } from '../components/ScreenHeader';
import { Sheet } from '../components/Sheet';
import { StickerMedia } from '../components/StickerMedia';
import { ImageEditor } from '../components/ImageEditor';
import { VideoEditor } from '../components/VideoEditor';
import { ReportDialog } from '../components/ReportDialog';
import { makeSticker, type StickerOptions as PixelStickerOptions, type StickerShape } from '../lib/pixelate';
import { cx, loadImage } from '../lib/utils';
import { dataUrlToBlob, uploadBlob } from '../lib/mediaStore';
import { downloadMediaRef } from '../lib/download';
import {
  MAX_GIF_MB,
  MAX_PHOTO_MB,
  MAX_VIDEO_MB,
  isSavedUploadAllowed,
  myActiveReport,
  stickerExtension,
  stickerMimeOf,
  uploadKindForFile,
  visibleCommunityStickers,
  visibleSavedStickers,
} from '../lib/stickers';
import type { SavedSticker, Sticker, StickerKind } from '../backend/types';

interface Props {
  onBell: () => void;
}

type ListId = 'studio' | 'saved' | 'community';
type ActionTarget = { source: 'studio' | 'community' | 'saved'; id: string };
type EditorState = { mode: 'image' | 'gif' | 'video'; media: string; name: string };
type StudioBusy = null | 'save' | 'publish' | 'send';

const LIST_STORAGE_KEY = 'memories:stickers:list';

function readStoredList(): ListId {
  try {
    const v = localStorage.getItem(LIST_STORAGE_KEY);
    if (v === 'studio' || v === 'saved' || v === 'community') return v;
  } catch {
    /* ignore */
  }
  return 'studio';
}

/* ------------------------------------------------------------------ */
/* Tile with long-press, right-click and ⋮ menu affordance             */
/* ------------------------------------------------------------------ */
interface TileProps {
  media?: string;
  kind: StickerKind;
  mime?: string;
  name: string;
  onOpen: () => void;
  published?: boolean;
  own?: boolean;
  reported?: boolean;
  typeBadge?: boolean;
  testId?: string;
}

function StickerTile({ media, kind, mime, name, onOpen, published, own, reported, typeBadge, testId }: TileProps) {
  const { t } = useI18n();
  const timerRef = useRef<number | null>(null);
  const longFiredRef = useRef(false);

  const clear = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };
  useEffect(() => clear, []);

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    clear();
    longFiredRef.current = false;
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      longFiredRef.current = true;
      try {
        navigator.vibrate?.(12);
      } catch {
        /* ignore */
      }
      onOpen();
    }, 480);
  };

  const onClick = (e: ReactMouseEvent<HTMLDivElement>) => {
    e.preventDefault();
    clear();
    if (longFiredRef.current) {
      longFiredRef.current = false;
      return;
    }
    onOpen();
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onOpen();
    }
  };

  return (
    <div
      role="button"
      tabIndex={0}
      data-testid={testId}
      data-sticker-name={name}
      className="checker sticker-tile relative rounded-[20px] aspect-square p-2 grid place-items-center overflow-hidden"
      style={{ border: '1px solid var(--line)' }}
      onPointerDown={onPointerDown}
      onPointerUp={clear}
      onPointerLeave={clear}
      onPointerCancel={clear}
      onClick={onClick}
      onKeyDown={onKeyDown}
      onContextMenu={(e) => {
        e.preventDefault();
        clear();
        if (longFiredRef.current) return;
        onOpen();
      }}
      aria-label={name}
    >
      <StickerMedia media={media} kind={kind} mime={mime} alt={name} />

      {(published || own) && (
        <span
          className="absolute top-1.5 start-1.5 pill text-[10px] font-extrabold"
          style={{
            background: published ? 'linear-gradient(135deg, var(--accent), var(--accent-2))' : 'var(--pink)',
            color: '#fff',
            padding: '3px 8px',
            zIndex: 2,
            boxShadow: '0 4px 10px rgba(0,0,0,.18)',
          }}
        >
          {published ? t('stkPublishedBadge') : t('stkOwnBadge')}
        </span>
      )}

      {typeBadge && (
        <span
          className="absolute bottom-1.5 end-1.5 pill text-[10px] font-extrabold"
          style={{ background: 'rgba(8,14,28,.72)', color: '#fff', padding: '3px 7px', zIndex: 2 }}
        >
          {kind === 'video' ? <Film size={10} /> : null}
          {kind === 'video' ? t('stkVideoBadge') : kind === 'gif' ? t('stkGifBadge') : null}
        </span>
      )}

      {reported && (
        <span
          className="absolute inset-x-1 bottom-1 rounded-[12px] px-1.5 py-1 text-[10px] font-extrabold flex items-center justify-center gap-1 truncate"
          style={{ background: 'rgba(8,14,28,.74)', color: '#fff', zIndex: 3 }}
        >
          <Flag size={11} /> {t('rpReportedChip')}
        </span>
      )}

      <button
        type="button"
        className="absolute top-1.5 end-1.5 w-7 h-7 rounded-full grid place-items-center"
        style={{ background: 'var(--glass)', border: '1px solid var(--line)', backdropFilter: 'blur(8px)', zIndex: 4 }}
        onClick={(e) => {
          e.stopPropagation();
          onOpen();
        }}
        onPointerDown={(e) => e.stopPropagation()}
        onContextMenu={(e) => {
          e.preventDefault();
          e.stopPropagation();
          onOpen();
        }}
        aria-label={`${name} options`}
        data-testid="sticker-more"
      >
        <MoreHorizontal size={15} className="rotate-90" />
      </button>
    </div>
  );
}

/* ------------------------------------------------------------------ */

export function StickersScreen({ onBell }: Props) {
  const { t } = useI18n();
  const {
    user,
    db,
    now,
    saveSticker,
    updateStickerPublish,
    deleteSticker,
    saveSavedSticker,
    deleteSavedSticker,
    sendMessage,
    toast,
  } = useApp();

  const studioInputRef = useRef<HTMLInputElement>(null);
  const savedInputRef = useRef<HTMLInputElement>(null);

  const [list, setList] = useState<ListId>(readStoredList);
  const [listMenu, setListMenu] = useState(false);

  /* ---------- derived lists ---------- */
  const myStudio = useMemo(
    () => (user ? db.stickers.filter((s) => s.ownerId === user.id).sort((a, b) => b.createdAt - a.createdAt) : []),
    [db.stickers, user]
  );
  const community = useMemo(() => visibleCommunityStickers(db, user?.id, now), [db, user?.id, now]);
  const saved = useMemo(() => visibleSavedStickers(db, user?.id, now), [db, user?.id, now]);

  /* ---------- studio: static photo ---------- */
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [photoName, setPhotoName] = useState('');
  const [imgEl, setImgEl] = useState<HTMLImageElement | null>(null);
  const [cells, setCells] = useState(26);
  const [shape, setShape] = useState<StickerShape>('circle');
  const [removeBg, setRemoveBg] = useState(true);
  const [tolerance, setTolerance] = useState(34);
  const [result, setResult] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [studioBusy, setStudioBusy] = useState<StudioBusy>(null);

  /* ---------- studio: gif as-is / video trim ---------- */
  const [gifDraft, setGifDraft] = useState<{ url: string; name: string; blob: Blob } | null>(null);
  const [trim, setTrim] = useState<{ url: string; name: string } | null>(null);

  /* ---------- overlays ---------- */
  const [actionTarget, setActionTarget] = useState<ActionTarget | null>(null);
  const [reportSticker, setReportSticker] = useState<Sticker | null>(null);
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [uploadingSaved, setUploadingSaved] = useState(false);

  useEffect(() => {
    return () => {
      if (photoUrl) URL.revokeObjectURL(photoUrl);
    };
  }, [photoUrl]);
  useEffect(() => {
    return () => {
      if (gifDraft) URL.revokeObjectURL(gifDraft.url);
    };
  }, [gifDraft]);
  useEffect(() => {
    return () => {
      if (trim) URL.revokeObjectURL(trim.url);
    };
  }, [trim]);

  /* ---------- studio: photo picker ---------- */
  const onPickStudio = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const isVideo = file.type.startsWith('video/') || /\.(mp4|webm|mov|m4v|mkv)$/i.test(file.name);
    const isGif = !isVideo && (file.type === 'image/gif' || /\.gif$/i.test(file.name));
    const isImage = !isVideo && !isGif && file.type.startsWith('image/');
    const baseName = file.name.replace(/\.[^.]+$/, '') || 'Sticker';

    if (isVideo) {
      if (file.size > MAX_VIDEO_MB * 1024 * 1024) {
        toast(t('fileTooLarge', { n: MAX_VIDEO_MB }), '⚠️');
        return;
      }
      const url = URL.createObjectURL(file);
      setTrim({ url, name: baseName });
      return;
    }
    if (isGif) {
      if (file.size > MAX_GIF_MB * 1024 * 1024) {
        toast(t('stkGifTooLarge'), '⚠️');
        return;
      }
      setGifDraft((prev) => {
        if (prev) URL.revokeObjectURL(prev.url);
        return { url: URL.createObjectURL(file), name: baseName, blob: file };
      });
      setPhotoUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
      setImgEl(null);
      setResult(null);
      setErr(null);
      setName('');
      return;
    }
    if (!isImage) {
      toast(t('stkPickTypeErr'), '⚠️');
      return;
    }
    if (file.size > MAX_PHOTO_MB * 1024 * 1024) {
      toast(t('fileTooLarge', { n: MAX_PHOTO_MB }), '⚠️');
      return;
    }
    try {
      const url = URL.createObjectURL(file);
      const img = await loadImage(url);
      setGifDraft((prev) => {
        if (prev) URL.revokeObjectURL(prev.url);
        return null;
      });
      setPhotoUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return url;
      });
      setImgEl(img);
      setPhotoName(baseName);
      setResult(null);
      setErr(null);
      setName('');
    } catch {
      toast(t('imageLoadError'), '⚠️');
    }
  };

  const render = useCallback(async () => {
    if (!imgEl) return;
    setBusy(true);
    setErr(null);
    try {
      const opts: PixelStickerOptions = { cells, shape, removeBg, tolerance, outputSize: 512 };
      const res = await makeSticker(imgEl, opts);
      setResult(res.dataUrl);
    } catch {
      setErr(t('stickersProcessing'));
      setResult(null);
    } finally {
      setBusy(false);
    }
  }, [imgEl, cells, shape, removeBg, tolerance, t]);

  useEffect(() => {
    if (!imgEl) return;
    const id = window.setTimeout(() => void render(), 90);
    return () => window.clearTimeout(id);
  }, [imgEl, cells, shape, removeBg, tolerance, render]);

  const saveImageDraft = async (publish: boolean) => {
    if (!result || !user || studioBusy) return;
    setStudioBusy(publish ? 'publish' : 'save');
    try {
      const blob = await dataUrlToBlob(result);
      const media = await uploadBlob(blob);
      await saveSticker(name.trim() || photoName || `Sticker ${myStudio.length + 1}`, media, { kind: 'image', mime: 'image/png', publish });
      toast(t(publish ? 'stkStudioPublished' : 'stkStudioSaved'), '💟');
      setName('');
    } catch {
      toast(t('uploadFailed'), '⚠️');
    } finally {
      setStudioBusy(null);
    }
  };

  const sendImageDraft = async () => {
    if (!result || studioBusy) return;
    setStudioBusy('send');
    try {
      const blob = await dataUrlToBlob(result);
      const media = await uploadBlob(blob);
      await sendMessage({ kind: 'sticker', media, mime: 'image/png' });
      toast(t('stickersSent'), '💟');
    } catch {
      toast(t('uploadFailed'), '⚠️');
    } finally {
      setStudioBusy(null);
    }
  };

  const saveGifDraft = async (publish: boolean) => {
    if (!gifDraft || !user || studioBusy) return;
    setStudioBusy(publish ? 'publish' : 'save');
    try {
      const media = await uploadBlob(gifDraft.blob);
      await saveSticker(name.trim() || gifDraft.name || `Sticker ${myStudio.length + 1}`, media, { kind: 'gif', mime: 'image/gif', publish });
      toast(t(publish ? 'stkStudioPublished' : 'stkStudioSaved'), '💟');
      setName('');
      setGifDraft((prev) => {
        if (prev) URL.revokeObjectURL(prev.url);
        return null;
      });
    } catch {
      toast(t('uploadFailed'), '⚠️');
    } finally {
      setStudioBusy(null);
    }
  };

  const sendGifDraft = async () => {
    if (!gifDraft || studioBusy) return;
    setStudioBusy('send');
    try {
      const media = await uploadBlob(gifDraft.blob);
      await sendMessage({ kind: 'sticker', media, mime: 'image/gif' });
      toast(t('stickersSent'), '💟');
    } catch {
      toast(t('uploadFailed'), '⚠️');
    } finally {
      setStudioBusy(null);
    }
  };

  /* ---------- saved: upload ---------- */
  const onUploadSaved = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !user) return;
    if (!isSavedUploadAllowed(file)) {
      toast(t('stkUploadTypeErr'), '⚠️');
      return;
    }
    const kind = uploadKindForFile(file);
    if (kind === 'video') {
      toast(t('stkUploadTypeErr'), '⚠️');
      return;
    }
    if (kind === 'gif' && file.size > MAX_GIF_MB * 1024 * 1024) {
      toast(t('stkGifTooLarge'), '⚠️');
      return;
    }
    if (file.size > 30 * 1024 * 1024) {
      toast(t('fileTooLarge', { n: 30 }), '⚠️');
      return;
    }
    setUploadingSaved(true);
    try {
      const media = await uploadBlob(file);
      await saveSavedSticker({
        name: file.name.replace(/\.[^.]+$/, '') || 'Sticker',
        media,
        kind,
        mime: file.type || (kind === 'gif' ? 'image/gif' : 'image/png'),
      });
      toast(t('stkSavedToast'), '💾');
    } catch {
      toast(t('uploadFailed'), '⚠️');
    } finally {
      setUploadingSaved(false);
    }
  };

  /* ---------- action sheet target ---------- */
  const action = useMemo(() => {
    if (!actionTarget) return null;
    if (actionTarget.source === 'saved') {
      const s = saved.find((x) => x.id === actionTarget.id);
      return s ? ({ source: 'saved' as const, saved: s } as const) : null;
    }
    const s = actionTarget.source === 'studio' ? myStudio.find((x) => x.id === actionTarget.id) : community.find((x) => x.id === actionTarget.id);
    return s ? ({ source: actionTarget.source === 'studio' ? ('studio' as const) : ('community' as const), sticker: s } as const) : null;
  }, [actionTarget, saved, myStudio, community]);

  const sheetSticker: Sticker | null = action ? (action.source === 'saved' ? null : action.sticker) : null;
  const sheetSaved: SavedSticker | null = action && action.source === 'saved' ? action.saved : null;
  const sheetSavedSource = useMemo(() => {
    if (!sheetSaved?.sourceStickerId) return undefined;
    return db.stickers.find((s) => s.id === sheetSaved.sourceStickerId);
  }, [sheetSaved, db.stickers]);
  const sheetActiveReport = useMemo(() => {
    if (!user) return undefined;
    if (sheetSticker) return myActiveReport(db.reports, user.id, 'sticker', sheetSticker.id);
    if (sheetSaved?.sourceStickerId) return myActiveReport(db.reports, user.id, 'sticker', sheetSaved.sourceStickerId);
    return undefined;
  }, [db.reports, user, sheetSticker, sheetSaved]);

  const savedCopyOf = (stickerId: string): SavedSticker | undefined =>
    user ? db.savedStickers.find((s) => s.ownerId === user.id && s.sourceStickerId === stickerId) : undefined;

  const doSendSticker = async (sticker: Sticker) => {
    setActionTarget(null);
    try {
      await sendMessage({ kind: 'sticker', media: sticker.media, mime: stickerMimeOf(sticker) });
      toast(t('stickersSent'), '💟');
    } catch {
      toast(t('uploadFailed'), '⚠️');
    }
  };

  const doSendSaved = async (s: SavedSticker) => {
    setActionTarget(null);
    try {
      await sendMessage({ kind: 'sticker', media: s.media, mime: stickerMimeOf(s) });
      toast(t('stickersSent'), '💟');
    } catch {
      toast(t('uploadFailed'), '⚠️');
    }
  };

  const doDownload = async (media: string, nm: string, ext: string) => {
    const ok = await downloadMediaRef(media, nm, ext);
    if (ok) toast(t('stkDownloadedToast'), '⬇️');
  };

  const doSaveToSaved = async (sticker: Sticker) => {
    try {
      await saveSavedSticker({
        name: sticker.name,
        media: sticker.media,
        kind: sticker.kind,
        mime: sticker.mime,
        duration: sticker.duration,
        sourceStickerId: sticker.id,
        sourceOwnerId: sticker.ownerId,
      });
      toast(t('stkSavedToast'), '💾');
      setActionTarget(null);
    } catch {
      toast(t('uploadFailed'), '⚠️');
    }
  };

  const doTogglePublish = async (sticker: Sticker) => {
    try {
      const next = !sticker.isPublic;
      await updateStickerPublish(sticker.id, next);
      toast(t(next ? 'stkPublishedToast' : 'stkUnpublishedToast'), next ? '🌍' : '🔒');
      setActionTarget(null);
    } catch {
      toast(t('uploadFailed'), '⚠️');
    }
  };

  const openEditorFor = (kind: StickerKind, media: string, nm: string) => {
    setActionTarget(null);
    setEditor({ mode: kind === 'image' ? 'image' : kind === 'gif' ? 'gif' : 'video', media, name: nm });
  };

  /* ---------- list selector config ---------- */
  const lists: Array<{ id: ListId; labelKey: TranslationKey; subKey: TranslationKey; icon: typeof Sparkles; color: string; bg: string }> = [
    { id: 'studio', labelKey: 'stkListStudio', subKey: 'stkStudioSub', icon: Sparkles, color: '#7c3aed', bg: 'rgba(124,58,237,.12)' },
    { id: 'saved', labelKey: 'stkListSaved', subKey: 'stkSavedSub', icon: Bookmark, color: '#0ea5e9', bg: 'rgba(14,165,233,.12)' },
    { id: 'community', labelKey: 'stkListCommunity', subKey: 'stkCommunitySub', icon: Globe2, color: '#ec4899', bg: 'rgba(236,72,153,.12)' },
  ];
  const activeList = lists.find((l) => l.id === list) ?? lists[0];
  const counts: Record<ListId, number> = { studio: myStudio.length, saved: saved.length, community: community.length };

  const chooseList = (id: ListId) => {
    setList(id);
    setListMenu(false);
    try {
      localStorage.setItem(LIST_STORAGE_KEY, id);
    } catch {
      /* ignore */
    }
  };

  const shapes: Array<{ id: StickerShape; label: string; glyph: string }> = [
    { id: 'square', label: t('stickersShapeSquare'), glyph: '■' },
    { id: 'circle', label: t('stickersShapeCircle'), glyph: '●' },
    { id: 'heart', label: t('stickersShapeHeart'), glyph: '❤' },
  ];

  const hasDraft = !!photoUrl || !!gifDraft;

  return (
    <div className="page">
      <ScreenHeader title={t('navStickers')} sub={t(activeList.subKey)} emoji="💟" onBell={onBell} />

      <input
        ref={studioInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif,video/*"
        className="hidden"
        onChange={(e) => void onPickStudio(e)}
        data-testid="studio-file-input"
      />
      <input
        ref={savedInputRef}
        type="file"
        accept="image/png,image/webp,image/jpeg,image/gif"
        className="hidden"
        onChange={(e) => void onUploadSaved(e)}
        data-testid="saved-file-input"
      />

      {/* list selector */}
      <div className="relative mt-4" style={{ zIndex: 25 }}>
        <button
          type="button"
          className="card w-full flex items-center gap-3 px-4 py-3 text-start"
          onClick={() => setListMenu((v) => !v)}
          aria-haspopup="listbox"
          aria-expanded={listMenu}
          data-testid="stk-list-switch"
        >
          <span className="w-10 h-10 rounded-[14px] grid place-items-center shrink-0" style={{ background: activeList.bg, color: activeList.color }}>
            <activeList.icon size={20} />
          </span>
          <span className="flex-1 min-w-0">
            <span className="block text-[14.5px] font-extrabold truncate">{t(activeList.labelKey)}</span>
            <span className="block text-[11.5px] muted font-semibold truncate">{t(activeList.subKey)}</span>
          </span>
          <span className="pill tabular-nums">{counts[list]}</span>
          <ChevronDown size={18} className={cx('muted transition-transform', listMenu && 'rotate-180')} />
        </button>

        {listMenu && (
          <>
            <div className="fixed inset-0" style={{ zIndex: 30 }} onClick={() => setListMenu(false)} />
            <div
              className="absolute inset-x-0 mt-2 rounded-[20px] p-1.5 flex flex-col gap-0.5"
              role="listbox"
              style={{ zIndex: 40, background: 'var(--surface)', border: '1px solid var(--line-2)', boxShadow: 'var(--shadow-lg)' }}
            >
              {lists.map((item) => {
                const Icon = item.icon;
                const activeItem = list === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="option"
                    aria-selected={activeItem}
                    data-testid={`stk-list-${item.id}`}
                    className="sticker-menu-item"
                    style={{ background: activeItem ? 'var(--surface-2)' : undefined }}
                    onClick={() => chooseList(item.id)}
                  >
                    <span className="w-9 h-9 rounded-[13px] grid place-items-center shrink-0" style={{ background: item.bg, color: item.color }}>
                      <Icon size={18} />
                    </span>
                    <span className="flex-1 min-w-0">
                      <span className="block text-[13.5px] font-extrabold">{t(item.labelKey)}</span>
                      <span className="block text-[11px] muted font-semibold truncate">{t(item.subKey)}</span>
                    </span>
                    <span className="pill tabular-nums">{counts[item.id]}</span>
                    {activeItem && <Check size={17} style={{ color: 'var(--accent-2)' }} />}
                  </button>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* ============================= STUDIO ============================= */}
      {list === 'studio' && (
        <>
          {!hasDraft ? (
            <div className="mt-4 flex flex-col gap-4">
              <button type="button" className="dropzone" style={{ padding: '34px 18px' }} onClick={() => studioInputRef.current?.click()} data-testid="studio-pick">
                <div className="mx-auto w-16 h-16 rounded-[22px] grid place-items-center mb-3 text-white" style={{ background: 'linear-gradient(135deg,#a78bfa,#7c3aed)', boxShadow: '0 14px 30px rgba(124,58,237,.35)' }}>
                  <ImagePlus size={28} />
                </div>
                <div className="font-extrabold text-[15.5px]">{t('stkPickMedia')}</div>
                <div className="text-[12.5px] muted leading-6 max-w-[380px] mx-auto mt-1.5">{t('stkPickHint')}</div>
              </button>
              <div className="grid grid-cols-3 gap-2.5">
                {[
                  { e: '🖼️', k: 'edTitleImage' as const },
                  { e: '🎬', k: 'edTitleTrim' as const },
                  { e: '✨', k: 'stkGifBadge' as const },
                ].map((x, i) => (
                  <div key={i} className="card p-3.5 text-center">
                    <div className="text-[26px]">{x.e}</div>
                    <div className="text-[11.5px] font-bold sub mt-1">{t(x.k)}</div>
                  </div>
                ))}
              </div>
            </div>
          ) : gifDraft ? (
            <div className="mt-4 grid lg:grid-cols-2 gap-4 items-start">
              <div className="card p-4">
                <div className="flex items-center justify-between mb-3">
                  <span className="eyebrow">{t('edGifPreview')}</span>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => studioInputRef.current?.click()}>
                    <RefreshCw size={14} /> {t('stickersChange')}
                  </button>
                </div>
                <div className="checker rounded-[22px] grid place-items-center min-h-[280px] p-4 relative overflow-hidden" style={{ border: '1px solid var(--line)' }}>
                  <img src={gifDraft.url} alt="gif preview" className="max-h-[330px] max-w-full object-contain" style={{ filter: 'drop-shadow(0 12px 22px rgba(0,0,0,.18))' }} />
                </div>
                <div className="text-[12px] muted font-semibold leading-5 mt-3">{t('stkGifReady')}</div>
              </div>
              <div className="card p-4 flex flex-col gap-3">
                <input className="field" value={name} maxLength={30} onChange={(e) => setName(e.target.value)} placeholder={t('stickersNamePh')} data-testid="studio-name" />
                <button type="button" className="btn btn-ghost w-full" data-testid="gif-save" onClick={() => void saveGifDraft(false)} disabled={studioBusy !== null}>
                  {studioBusy === 'save' ? <Loader2 size={16} className="animate-spin-slow" /> : <Sparkles size={16} />} {t('stkSave')}
                </button>
                <button type="button" className="btn btn-primary w-full" data-testid="gif-publish" onClick={() => void saveGifDraft(true)} disabled={studioBusy !== null}>
                  {studioBusy === 'publish' ? <Loader2 size={16} className="animate-spin-slow" /> : <Globe2 size={16} />} {t('stkSavePublish')}
                </button>
                <button type="button" className="btn btn-pink w-full" data-testid="gif-send" onClick={() => void sendGifDraft()} disabled={studioBusy !== null}>
                  {studioBusy === 'send' ? <Loader2 size={16} className="animate-spin-slow" /> : <Send size={16} className="rtl:-scale-x-100" />} {t('stickersSend')}
                </button>
                <button type="button" className="btn btn-ghost w-full" onClick={() => void doDownload(gifDraft.url, name || gifDraft.name, 'gif')} disabled={studioBusy !== null}>
                  <Download size={15} /> {t('stickersDownload')}
                </button>
                <div className="text-[11.5px] muted font-semibold leading-5">{t('stkGifNotice')}</div>
              </div>
            </div>
          ) : (
            <div className="mt-4 grid lg:grid-cols-2 gap-4 items-start">
              {/* preview */}
              <div className="card p-4">
                <div className="flex items-center justify-between mb-3">
                  <span className="eyebrow">{t('giftPreview')}</span>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => studioInputRef.current?.click()}>
                    <RefreshCw size={14} /> {t('stickersChange')}
                  </button>
                </div>
                <div className="checker rounded-[22px] grid place-items-center min-h-[280px] p-4 relative overflow-hidden" style={{ border: '1px solid var(--line)' }}>
                  {result ? (
                    <img src={result} alt="sticker preview" className="max-h-[330px] max-w-full object-contain" style={{ filter: 'drop-shadow(0 12px 22px rgba(0,0,0,.18))' }} />
                  ) : (
                    <div className="flex flex-col items-center gap-2 text-[12.5px] muted font-semibold py-10">
                      <Loader2 size={22} className="animate-spin-slow" />
                      {t('stickersProcessing')}
                    </div>
                  )}
                  {busy && result && (
                    <span className="absolute top-3 end-3 pill pill-accent"><Loader2 size={12} className="animate-spin-slow" /> {t('stickersProcessing')}</span>
                  )}
                </div>
                {err && <div className="text-[12px] font-bold mt-2" style={{ color: 'var(--danger)' }}>{err}</div>}

                <div className="flex flex-col gap-2.5 mt-4">
                  <input className="field" value={name} maxLength={30} onChange={(e) => setName(e.target.value)} placeholder={t('stickersNamePh')} data-testid="studio-name" />
                  <div className="flex gap-2">
                    <button type="button" className="btn btn-ghost flex-1" data-testid="studio-save" onClick={() => void saveImageDraft(false)} disabled={!result || studioBusy !== null}>
                      {studioBusy === 'save' ? <Loader2 size={16} className="animate-spin-slow" /> : <Sparkles size={16} />} {t('stkSave')}
                    </button>
                    <button type="button" className="btn btn-primary flex-1" data-testid="studio-publish" onClick={() => void saveImageDraft(true)} disabled={!result || studioBusy !== null}>
                      {studioBusy === 'publish' ? <Loader2 size={16} className="animate-spin-slow" /> : <Globe2 size={16} />} {t('stkSavePublish')}
                    </button>
                  </div>
                  <div className="flex gap-2">
                    <button type="button" className="btn btn-pink flex-1" data-testid="studio-send" onClick={() => void sendImageDraft()} disabled={!result || studioBusy !== null}>
                      {studioBusy === 'send' ? <Loader2 size={16} className="animate-spin-slow" /> : <Send size={16} className="rtl:-scale-x-100" />} {t('stickersSend')}
                    </button>
                    <button type="button" className="btn btn-ghost flex-1" onClick={() => result && void doDownload(result, name || photoName || 'sticker', 'png')} disabled={!result}>
                      <Download size={15} /> {t('stickersDownload')}
                    </button>
                  </div>
                </div>
              </div>

              {/* controls */}
              <div className="card p-4 flex flex-col gap-4">
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <label className="label mb-0">{t('stickersSize')}</label>
                    <span className="pill pill-accent tabular-nums">{t('stickersSizeCell', { n: cells })}</span>
                  </div>
                  <input type="range" className="range" min={10} max={56} step={1} value={cells} onChange={(e) => setCells(Number(e.target.value))} aria-label={t('stickersSize')} />
                  <div className="flex justify-between text-[10.5px] muted font-bold mt-1.5">
                    <span>10</span><span>56</span>
                  </div>
                </div>

                <div>
                  <label className="label">{t('stickersShape')}</label>
                  <div className="segmented seg-accent">
                    {shapes.map((s) => (
                      <button key={s.id} type="button" className={shape === s.id ? 'active' : ''} onClick={() => setShape(s.id)}>
                        <span className="me-1">{s.glyph}</span>{s.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="rounded-[20px] p-3.5" style={{ background: 'var(--surface-2)', border: '1px solid var(--line)' }}>
                  <div className="flex items-center gap-3">
                    <div className="flex-1 min-w-0">
                      <div className="text-[13.5px] font-extrabold">{t('stickersRemoveBg')}</div>
                      <div className="text-[11px] muted font-semibold leading-5">{t('stickersRemoveBgHint')}</div>
                    </div>
                    <button type="button" className={cx('switch', removeBg && 'on')} onClick={() => setRemoveBg((v) => !v)} role="switch" aria-checked={removeBg} aria-label={t('stickersRemoveBg')} />
                  </div>
                  {removeBg && (
                    <div className="mt-3.5 pt-3.5" style={{ borderTop: '1px solid var(--line)' }}>
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-[12px] font-bold sub">{t('stickersTolerance')}</span>
                        <span className="text-[12px] font-extrabold" style={{ color: 'var(--accent-2)' }}>{tolerance}%</span>
                      </div>
                      <input type="range" className="range" min={0} max={100} step={1} value={tolerance} onChange={(e) => setTolerance(Number(e.target.value))} aria-label={t('stickersTolerance')} />
                    </div>
                  )}
                </div>

                <div className="flex items-start gap-2.5 text-[12px] font-semibold sub leading-6 rounded-[18px] px-3.5 py-3" style={{ background: 'var(--accent-soft)', color: 'var(--accent-2)' }}>
                  <Upload size={16} className="mt-1 shrink-0" />
                  <span>{t('stickersHint')}</span>
                </div>
              </div>
            </div>
          )}

          {/* studio library */}
          <section className="mt-7">
            <div className="flex items-center justify-between mb-3">
              <h2 className="section-title">{t('stickersLibrary')}</h2>
              <span className="pill tabular-nums">{myStudio.length}</span>
            </div>
            {myStudio.length === 0 ? (
              <div className="card empty-state">
                <div className="empty-emoji">🧩</div>
                <div className="empty-title">{t('stickersEmpty')}</div>
                <div className="text-[12.5px] muted leading-6">{t('stickersEmptySub')}</div>
              </div>
            ) : (
              <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-2.5">
                {myStudio.map((st) => (
                  <StickerTile
                    key={st.id}
                    testId="tile-studio"
                    media={st.media}
                    kind={st.kind}
                    mime={st.mime}
                    name={st.name}
                    published={st.isPublic}
                    typeBadge={st.kind !== 'image'}
                    onOpen={() => setActionTarget({ source: 'studio', id: st.id })}
                  />
                ))}
              </div>
            )}
          </section>
        </>
      )}

      {/* ============================= SAVED ============================= */}
      {list === 'saved' && (
        <section className="mt-4">
          <div className="flex items-center gap-3 mb-3">
            <div className="flex-1 min-w-0">
              <div className="text-[12.5px] muted font-semibold leading-5">{t('stkTapHint')}</div>
            </div>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => savedInputRef.current?.click()} disabled={uploadingSaved} data-testid="saved-add">
              {uploadingSaved ? <Loader2 size={15} className="animate-spin-slow" /> : <Plus size={16} />} {t('stkAdd')}
            </button>
          </div>
          <div className="text-[11.5px] muted font-semibold leading-5 mb-3">{t('stkUploadSavedHint')}</div>
          {saved.length === 0 ? (
            <div className="card empty-state">
              <div className="empty-emoji">🔖</div>
              <div className="empty-title">{t('stkEmptySaved')}</div>
              <div className="text-[12.5px] muted leading-6 max-w-[380px] mx-auto">{t('stkEmptySavedSub')}</div>
            </div>
          ) : (
            <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-2.5">
              {saved.map((s) => (
                <StickerTile
                  key={s.id}
                  testId="tile-saved"
                  media={s.media}
                  kind={s.kind}
                  mime={s.mime}
                  name={s.name}
                  typeBadge={s.kind !== 'image'}
                  reported={!!user && !!s.sourceStickerId && !!myActiveReport(db.reports, user.id, 'sticker', s.sourceStickerId)}
                  onOpen={() => setActionTarget({ source: 'saved', id: s.id })}
                />
              ))}
            </div>
          )}
        </section>
      )}

      {/* ============================= COMMUNITY ============================= */}
      {list === 'community' && (
        <section className="mt-4">
          <div className="text-[12.5px] muted font-semibold leading-5 mb-3">{t('stkTapHint')}</div>
          {community.length === 0 ? (
            <div className="card empty-state">
              <div className="empty-emoji">🌍</div>
              <div className="empty-title">{t('stkEmptyCommunity')}</div>
              <div className="text-[12.5px] muted leading-6 max-w-[380px] mx-auto">{t('stkEmptyCommunitySub')}</div>
            </div>
          ) : (
            <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-2.5">
              {community.map((st) => (
                <StickerTile
                  key={st.id}
                  testId="tile-community"
                  media={st.media}
                  kind={st.kind}
                  mime={st.mime}
                  name={st.name}
                  own={st.ownerId === user?.id}
                  typeBadge={st.kind !== 'image'}
                  reported={!!user && !!myActiveReport(db.reports, user.id, 'sticker', st.id)}
                  onOpen={() => setActionTarget({ source: 'community', id: st.id })}
                />
              ))}
            </div>
          )}
        </section>
      )}

      {/* ============================= ACTION SHEET ============================= */}
      <Sheet open={!!action} onClose={() => setActionTarget(null)} title={sheetSticker?.name ?? sheetSaved?.name}>
        {action && (
          <div className="flex flex-col items-center gap-3.5 pb-2" data-testid="sticker-sheet">
            <div className="checker rounded-[24px] w-full max-w-[240px] aspect-square grid place-items-center p-4 relative overflow-hidden" style={{ border: '1px solid var(--line)' }}>
              {sheetSticker ? (
                <StickerMedia media={sheetSticker.media} kind={sheetSticker.kind} mime={sheetSticker.mime} alt={sheetSticker.name} />
              ) : sheetSaved ? (
                <StickerMedia media={sheetSaved.media} kind={sheetSaved.kind} mime={sheetSaved.mime} alt={sheetSaved.name} />
              ) : null}
            </div>

            {/* meta badges */}
            <div className="flex flex-wrap items-center justify-center gap-1.5">
              {sheetSticker?.isPublic && action.source !== 'community' && <span className="pill pill-accent">{t('stkPublishedBadge')}</span>}
              {sheetSticker && action.source === 'community' && sheetSticker.ownerId === user?.id && <span className="pill pill-pink">{t('stkOwnBadge')}</span>}
              {sheetSticker && sheetSticker.kind !== 'image' && <span className="pill">{sheetSticker.kind === 'video' ? t('stkVideoBadge') : t('stkGifBadge')}</span>}
              {sheetSaved && sheetSaved.kind !== 'image' && <span className="pill">{sheetSaved.kind === 'video' ? t('stkVideoBadge') : t('stkGifBadge')}</span>}
              {sheetActiveReport && (
                <span className="pill" style={{ background: 'var(--danger-soft)', color: 'var(--danger)' }}>
                  <Flag size={11} /> {t('rpReportedChip')}
                </span>
              )}
            </div>
            {sheetActiveReport && (
              <div className="text-[11.5px] font-semibold muted text-center leading-5">
                {t('stkReportedHint')}
                {sheetActiveReport.hideAt > now ? ` · ${Math.max(0, Math.ceil((sheetActiveReport.hideAt - now) / 1000))}s` : ''}
              </div>
            )}

            <div className="w-full flex flex-col gap-2 mt-1">
              {/* -------- STUDIO -------- */}
              {action.source === 'studio' && sheetSticker && (
                <>
                  <button type="button" className="btn btn-pink w-full" onClick={() => void doSendSticker(sheetSticker)}>
                    <Send size={16} className="rtl:-scale-x-100" /> {t('stickersSend')}
                  </button>
                  {sheetSticker.isPublic ? (
                    <button type="button" className="btn btn-ghost w-full" onClick={() => void doTogglePublish(sheetSticker)}>
                      <Globe2 size={16} /> {t('stkUnpublish')}
                    </button>
                  ) : (
                    <button type="button" className="btn btn-primary w-full" onClick={() => void doTogglePublish(sheetSticker)}>
                      <Globe2 size={16} /> {t('stkPublish')}
                    </button>
                  )}
                  <div className="flex gap-2">
                    <button type="button" className="btn btn-ghost flex-1" onClick={() => void doDownload(sheetSticker.media, sheetSticker.name, stickerExtension(sheetSticker))}>
                      <Download size={15} /> {t('stickersDownload')}
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger flex-1"
                      onClick={async () => {
                        const id = sheetSticker.id;
                        setActionTarget(null);
                        await deleteSticker(id);
                        toast(t('stickersDeleted'), '🗑️');
                      }}
                    >
                      <Trash2 size={15} /> {t('delete')}
                    </button>
                  </div>
                </>
              )}

              {/* -------- COMMUNITY -------- */}
              {action.source === 'community' && sheetSticker && (
                <>
                  {sheetSticker.ownerId !== user?.id && (
                    <>
                      {savedCopyOf(sheetSticker.id) ? (
                        <button
                          type="button"
                          className="btn btn-soft w-full"
                          onClick={async () => {
                            const copy = savedCopyOf(sheetSticker.id);
                            setActionTarget(null);
                            if (copy) {
                              await deleteSavedSticker(copy.id);
                              toast(t('stkRemovedSavedToast'), '🗑️');
                            }
                          }}
                        >
                          <Bookmark size={16} /> {t('stkRemoveSaved')}
                        </button>
                      ) : (
                        <button type="button" className="btn btn-primary w-full" onClick={() => void doSaveToSaved(sheetSticker)} data-testid="sheet-save">
                          <Bookmark size={16} /> {t('stkSave')}
                        </button>
                      )}
                    </>
                  )}
                  <button
                    type="button"
                    className="btn btn-soft w-full"
                    onClick={() => openEditorFor(sheetSticker.kind, sheetSticker.media, sheetSticker.name)}
                    data-testid="sheet-edit"
                  >
                    <Pencil size={16} /> {t('stkEdit')}
                  </button>
                  <div className="flex gap-2">
                    <button type="button" className="btn btn-ghost flex-1" onClick={() => void doDownload(sheetSticker.media, sheetSticker.name, stickerExtension(sheetSticker))}>
                      <Download size={15} /> {t('stickersDownload')}
                    </button>
                    <button type="button" className="btn btn-pink flex-1" onClick={() => void doSendSticker(sheetSticker)}>
                      <Send size={15} className="rtl:-scale-x-100" /> {t('stkSendChat')}
                    </button>
                  </div>
                  {sheetSticker.ownerId === user?.id ? (
                    <button type="button" className="btn btn-ghost w-full" onClick={() => void doTogglePublish(sheetSticker)}>
                      <Globe2 size={16} /> {t('stkUnpublish')}
                    </button>
                  ) : !sheetActiveReport ? (
                    <button
                      type="button"
                      className="btn btn-danger w-full"
                      data-testid="sheet-report"
                      onClick={() => {
                        setActionTarget(null);
                        setReportSticker(sheetSticker);
                      }}
                    >
                      <Flag size={15} /> {t('stkReport')}
                    </button>
                  ) : null}
                </>
              )}

              {/* -------- SAVED -------- */}
              {action.source === 'saved' && sheetSaved && (
                <>
                  <button type="button" className="btn btn-pink w-full" onClick={() => void doSendSaved(sheetSaved)}>
                    <Send size={16} className="rtl:-scale-x-100" /> {t('stickersSend')}
                  </button>
                  <button
                    type="button"
                    className="btn btn-soft w-full"
                    onClick={() => openEditorFor(sheetSaved.kind, sheetSaved.media, sheetSaved.name)}
                    data-testid="sheet-edit"
                  >
                    <Pencil size={16} /> {t('stkEdit')}
                  </button>
                  <div className="flex gap-2">
                    <button type="button" className="btn btn-ghost flex-1" onClick={() => void doDownload(sheetSaved.media, sheetSaved.name, stickerExtension(sheetSaved))}>
                      <Download size={15} /> {t('stickersDownload')}
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger flex-1"
                      data-testid="sheet-remove-saved"
                      onClick={async () => {
                        const id = sheetSaved.id;
                        setActionTarget(null);
                        await deleteSavedSticker(id);
                        toast(t('stkRemovedSavedToast'), '🗑️');
                      }}
                    >
                      <Trash2 size={15} /> {t('stkRemoveSaved')}
                    </button>
                  </div>
                  {sheetSaved.sourceStickerId && sheetSavedSource && sheetSavedSource.isPublic && sheetSavedSource.ownerId !== user?.id && !sheetActiveReport && (
                    <button
                      type="button"
                      className="btn btn-danger w-full"
                      data-testid="sheet-report"
                      onClick={() => {
                        setActionTarget(null);
                        setReportSticker(sheetSavedSource);
                      }}
                    >
                      <Flag size={15} /> {t('stkReport')}
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        )}
      </Sheet>

      {/* report dialog */}
      {reportSticker && <ReportDialog sticker={reportSticker} onClose={() => setReportSticker(null)} />}

      {/* full editors */}
      {editor?.mode === 'image' && <ImageEditor sourceMedia={editor.media} sourceName={editor.name} onClose={() => setEditor(null)} />}
      {editor && editor.mode !== 'image' && (
        <VideoEditor
          sourceMedia={editor.media}
          sourceKind={editor.mode === 'gif' ? 'gif' : 'video'}
          sourceName={editor.name}
          mode="full"
          onClose={() => setEditor(null)}
        />
      )}

      {/* studio trim-only video editor */}
      {trim && (
        <VideoEditor
          sourceMedia={trim.url}
          sourceKind="video"
          sourceName={trim.name}
          mode="trim"
          onClose={() => setTrim(null)}
        />
      )}
    </div>
  );
}
