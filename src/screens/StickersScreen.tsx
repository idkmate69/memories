import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { Download, ImagePlus, Loader2, RefreshCw, Send, Sparkles, Trash2, Upload } from 'lucide-react';
import { useApp } from '../store/AppContext';
import { useI18n } from '../i18n';
import { ScreenHeader } from '../components/ScreenHeader';
import { Sheet } from '../components/Sheet';
import { makeSticker, type StickerOptions, type StickerShape } from '../lib/pixelate';
import { cx, loadImage } from '../lib/utils';
import type { Sticker } from '../backend/types';

interface Props {
  onBell: () => void;
}

export function StickersScreen({ onBell }: Props) {
  const { t } = useI18n();
  const { user, db, saveSticker, deleteSticker, sendMessage, toast } = useApp();
  const inputRef = useRef<HTMLInputElement>(null);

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
  const [saving, setSaving] = useState(false);
  const [sending, setSending] = useState(false);
  const [actionSticker, setActionSticker] = useState<Sticker | null>(null);

  const myStickers = useMemo(
    () => (user ? db.stickers.filter((s) => s.ownerId === user.id).sort((a, b) => b.createdAt - a.createdAt) : []),
    [db.stickers, user]
  );

  // revoke object url on change/unmount
  useEffect(() => {
    return () => {
      if (photoUrl) URL.revokeObjectURL(photoUrl);
    };
  }, [photoUrl]);

  const onPick = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast(t('uploadFailed'), '⚠️');
      return;
    }
    if (file.size > 25 * 1024 * 1024) {
      toast(t('fileTooLarge', { n: 25 }), '⚠️');
      return;
    }
    try {
      const url = URL.createObjectURL(file);
      const img = await loadImage(url);
      setPhotoUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return url;
      });
      setImgEl(img);
      setPhotoName(file.name.replace(/\.[^.]+$/, ''));
      setResult(null);
      setErr(null);
    } catch {
      toast(t('imageLoadError'), '⚠️');
    }
  };

  const render = useCallback(async () => {
    if (!imgEl) return;
    setBusy(true);
    setErr(null);
    try {
      const opts: StickerOptions = { cells, shape, removeBg, tolerance, outputSize: 512 };
      const res = await makeSticker(imgEl, opts);
      setResult(res.dataUrl);
    } catch {
      setErr(t('stickersProcessing'));
      setResult(null);
    } finally {
      setBusy(false);
    }
  }, [imgEl, cells, shape, removeBg, tolerance, t]);

  // debounce re-render when options change
  useEffect(() => {
    if (!imgEl) return;
    const id = window.setTimeout(() => void render(), 90);
    return () => window.clearTimeout(id);
  }, [imgEl, cells, shape, removeBg, tolerance, render]);

  const doSave = async (): Promise<Sticker | null> => {
    if (!result || !user) return null;
    try {
      const st = await saveSticker(name.trim() || photoName || `Sticker ${myStickers.length + 1}`, result);
      toast(t('stickersSaved'), '💟');
      setName('');
      return st;
    } catch {
      toast(t('uploadFailed'), '⚠️');
      return null;
    }
  };

  const onSave = async () => {
    if (saving) return;
    setSaving(true);
    await doSave();
    setSaving(false);
  };

  const onSend = async () => {
    if (!result || sending) return;
    setSending(true);
    try {
      await sendMessage({ kind: 'sticker', media: result });
      toast(t('stickersSent'), '💟');
    } catch {
      toast(t('uploadFailed'), '⚠️');
    } finally {
      setSending(false);
    }
  };

  const download = (media: string, stickerName: string) => {
    const a = document.createElement('a');
    a.href = media;
    a.download = `${stickerName || 'sticker'}.png`;
    a.click();
  };

  const shapes: Array<{ id: StickerShape; label: string; glyph: string }> = [
    { id: 'square', label: t('stickersShapeSquare'), glyph: '■' },
    { id: 'circle', label: t('stickersShapeCircle'), glyph: '●' },
    { id: 'heart', label: t('stickersShapeHeart'), glyph: '❤' },
  ];

  return (
    <div className="page">
      <ScreenHeader title={t('stickersTitle')} sub={t('stickersSub')} emoji="💟" onBell={onBell} />

      <input ref={inputRef} type="file" accept="image/*" className="hidden" onChange={(e) => void onPick(e)} />

      {!photoUrl ? (
        <div className="mt-4 flex flex-col gap-4">
          <button className="dropzone" style={{ padding: '38px 18px' }} onClick={() => inputRef.current?.click()}>
            <div className="mx-auto w-16 h-16 rounded-[22px] grid place-items-center mb-3 text-white" style={{ background: 'linear-gradient(135deg,#a78bfa,#7c3aed)', boxShadow: '0 14px 30px rgba(124,58,237,.35)' }}>
              <ImagePlus size={28} />
            </div>
            <div className="font-extrabold text-[15.5px]">{t('stickersPick')}</div>
            <div className="text-[12.5px] muted leading-6 max-w-[340px] mx-auto mt-1.5">{t('stickersHint')}</div>
          </button>
          <div className="grid grid-cols-3 gap-2.5">
            {[
              { e: '❤️', k: 'stickersShapeHeart' as const },
              { e: '✨', k: 'stickersShapeCircle' as const },
              { e: '🎨', k: 'stickersRemoveBg' as const },
            ].map((x, i) => (
              <div key={i} className="card p-3.5 text-center">
                <div className="text-[26px]">{x.e}</div>
                <div className="text-[11.5px] font-bold sub mt-1">{t(x.k)}</div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="mt-4 grid lg:grid-cols-2 gap-4 items-start">
          {/* preview */}
          <div className="card p-4">
            <div className="flex items-center justify-between mb-3">
              <span className="eyebrow">{t('giftPreview')}</span>
              <button className="btn btn-ghost btn-sm" onClick={() => inputRef.current?.click()}>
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
              <input className="field" value={name} maxLength={30} onChange={(e) => setName(e.target.value)} placeholder={t('stickersNamePh')} />
              <div className="flex gap-2">
                <button className="btn btn-primary flex-1" onClick={() => void onSave()} disabled={!result || saving}>
                  {saving ? <Loader2 size={16} className="animate-spin-slow" /> : <Sparkles size={16} />} {t('stickersSave')}
                </button>
                <button className="btn btn-pink flex-1" onClick={() => void onSend()} disabled={!result || sending}>
                  {sending ? <Loader2 size={16} className="animate-spin-slow" /> : <Send size={16} className="rtl:-scale-x-100" />} {t('stickersSend')}
                </button>
              </div>
              <button
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  const st = myStickers.find((s) => s.media === result) ?? null;
                  void st;
                  if (result) download(result, name || photoName || 'sticker');
                }}
                disabled={!result}
              >
                <Download size={14} /> {t('stickersDownload')}
              </button>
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
                  <button key={s.id} className={shape === s.id ? 'active' : ''} onClick={() => setShape(s.id)}>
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
                <button className={cx('switch', removeBg && 'on')} onClick={() => setRemoveBg((v) => !v)} role="switch" aria-checked={removeBg} aria-label={t('stickersRemoveBg')} />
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

      {/* library */}
      <section className="mt-7">
        <div className="flex items-center justify-between mb-3">
          <h2 className="section-title">{t('stickersLibrary')}</h2>
          <span className="pill">{myStickers.length}</span>
        </div>
        {myStickers.length === 0 ? (
          <div className="card empty-state">
            <div className="empty-emoji">🧩</div>
            <div className="empty-title">{t('stickersEmpty')}</div>
            <div className="text-[12.5px] muted leading-6">{t('stickersEmptySub')}</div>
          </div>
        ) : (
          <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-2.5">
            {myStickers.map((st) => (
              <button
                key={st.id}
                className="checker rounded-[20px] aspect-square p-2 grid place-items-center transition-transform active:scale-95 relative overflow-hidden"
                style={{ border: '1px solid var(--line)' }}
                onClick={() => setActionSticker(st)}
              >
                <img src={st.media} alt={st.name} className="max-w-full max-h-full object-contain" style={{ filter: 'drop-shadow(0 4px 8px rgba(0,0,0,.18))' }} />
              </button>
            ))}
          </div>
        )}
      </section>

      {/* sticker actions */}
      <Sheet open={!!actionSticker} onClose={() => setActionSticker(null)} title={actionSticker?.name}>
        {actionSticker && (
          <div className="flex flex-col items-center gap-4 pb-2">
            <div className="checker rounded-[24px] w-full max-w-[240px] aspect-square grid place-items-center p-4" style={{ border: '1px solid var(--line)' }}>
              <img src={actionSticker.media} alt={actionSticker.name} className="max-w-full max-h-full object-contain" />
            </div>
            <div className="w-full flex flex-col gap-2">
              <button
                className="btn btn-pink w-full"
                onClick={async () => {
                  try {
                    await sendMessage({ kind: 'sticker', media: actionSticker.media });
                    toast(t('stickersSent'), '💟');
                    setActionSticker(null);
                  } catch {
                    toast(t('uploadFailed'), '⚠️');
                  }
                }}
              >
                <Send size={16} className="rtl:-scale-x-100" /> {t('stickersSend')}
              </button>
              <div className="flex gap-2">
                <button className="btn btn-ghost flex-1" onClick={() => download(actionSticker.media, actionSticker.name)}>
                  <Download size={15} /> {t('stickersDownload')}
                </button>
                <button
                  className="btn btn-danger flex-1"
                  onClick={async () => {
                    const id = actionSticker.id;
                    setActionSticker(null);
                    await deleteSticker(id);
                    toast(t('stickersDeleted'), '🗑️');
                  }}
                >
                  <Trash2 size={15} /> {t('delete')}
                </button>
              </div>
            </div>
          </div>
        )}
      </Sheet>
    </div>
  );
}
