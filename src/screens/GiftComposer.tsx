import { useMemo, useRef, useState, type ChangeEvent } from 'react';
import { ChevronRight, Loader2, Plus, Sparkles, X } from 'lucide-react';
import { useApp } from '../store/AppContext';
import { useI18n } from '../i18n';
import { useMediaUrl } from '../lib/useMediaUrl';
import { uploadBlob } from '../lib/mediaStore';
import { CARD_TEMPLATES, MEDIA_TEMPLATES, PAGE_TEMPLATES, SURPRISE_TEMPLATES, templateName, type GiftTemplate } from '../lib/templates';
import type { Gift, GiftType } from '../backend/types';
import { cx } from '../lib/utils';

interface Props {
  initial?: Gift | null;
  onClose: () => void;
  onSent: () => void;
}

type ComposableType = Exclude<GiftType, 'github'>;

const TYPES: Array<{ type: ComposableType; emoji: string; titleKey: 'giftsTypeCard' | 'giftsTypeSurprise' | 'giftsTypePage' | 'giftsTypeMedia'; descKey: 'giftsTypeCardDesc' | 'giftsTypeSurpriseDesc' | 'giftsTypePageDesc' | 'giftsTypeMediaDesc'; gradient: string }> = [
  { type: 'card', emoji: '💌', titleKey: 'giftsTypeCard', descKey: 'giftsTypeCardDesc', gradient: 'linear-gradient(135deg,#ff8fab,#ec4899)' },
  { type: 'surprise', emoji: '🎁', titleKey: 'giftsTypeSurprise', descKey: 'giftsTypeSurpriseDesc', gradient: 'linear-gradient(135deg,#8b5cf6,#6366f1)' },
  { type: 'page', emoji: '📖', titleKey: 'giftsTypePage', descKey: 'giftsTypePageDesc', gradient: 'linear-gradient(135deg,#38bdf8,#0ea5e9)' },
  { type: 'media', emoji: '🎬', titleKey: 'giftsTypeMedia', descKey: 'giftsTypeMediaDesc', gradient: 'linear-gradient(135deg,#f59e0b,#f97316)' },
];

function templatesOf(type: ComposableType): GiftTemplate[] {
  switch (type) {
    case 'card': return CARD_TEMPLATES;
    case 'surprise': return SURPRISE_TEMPLATES;
    case 'page': return PAGE_TEMPLATES;
    case 'media': return MEDIA_TEMPLATES;
  }
}

function maxMedia(type: ComposableType): number {
  return type === 'card' ? 4 : type === 'surprise' ? 3 : type === 'page' ? 6 : 1;
}

interface MediaItem {
  ref: string;
  mime: string;
  name: string;
}

export function GiftComposer({ initial, onClose, onSent }: Props) {
  const { t, lang } = useI18n();
  const { partner, partnerName, user, sendGift, toast, now } = useApp();

  const initType: ComposableType = initial && initial.type !== 'github' ? initial.type : 'card';
  const initTpl = initial ? templatesOf(initType).find((x) => x.id === initial.template) ?? templatesOf(initType)[0] : templatesOf(initType)[0];

  const [type, setType] = useState<ComposableType>(initType);
  const [template, setTemplate] = useState<GiftTemplate>(initTpl);
  const [title, setTitle] = useState(initial?.title ?? '');
  const [message, setMessage] = useState(initial?.message ?? '');
  const [media, setMedia] = useState<MediaItem[]>(() => (initial?.media ?? []).map((ref) => ({ ref, mime: ref.startsWith('data:image') ? 'image/svg+xml' : '', name: '' })));
  const [uploading, setUploading] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const tpls = useMemo(() => templatesOf(type), [type]);
  const partnerNickname = partner?.nickname ?? partnerName;

  if (!user || !partner) return null;

  const pickType = (next: ComposableType) => {
    setType(next);
    setTemplate(templatesOf(next)[0]);
    setError(null);
  };

  const onPickMedia = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (!files.length) return;
    const room = maxMedia(type) - media.length;
    if (room <= 0) {
      toast(t('giftMediaHint', { n: 80 }), '📎');
      return;
    }
    setUploading(true);
    const added: MediaItem[] = [];
    for (const f of files.slice(0, room)) {
      const isVideo = f.type.startsWith('video/');
      const isImage = f.type.startsWith('image/');
      if (!isVideo && !isImage) continue;
      const limit = isVideo ? 80 : 20;
      if (f.size > limit * 1024 * 1024) {
        toast(t('fileTooLarge', { n: limit }), '⚠️');
        continue;
      }
      try {
        const ref = await uploadBlob(f);
        added.push({ ref, mime: f.type, name: f.name });
      } catch {
        toast(t('uploadFailed'), '⚠️');
      }
    }
    setMedia((prev) => [...prev, ...added].slice(0, maxMedia(type)));
    setUploading(false);
  };

  const submit = async () => {
    if (sending) return;
    const finalTitle = title.trim() || templateName(template, lang);
    const finalMessage = message.trim();
    if (!finalMessage && type !== 'media') {
      setError(t('giftRequiredMsg'));
      return;
    }
    if (type === 'media' && media.length === 0) {
      setError(t('giftAddMedia'));
      return;
    }
    setError(null);
    setSending(true);
    try {
      await sendGift({
        type,
        template: template.id,
        title: finalTitle,
        message: finalMessage || templateName(template, lang),
        media: media.map((m) => m.ref),
      });
      toast(t('giftSent'), '💝');
      onSent();
    } catch {
      setError(t('uploadFailed'));
    } finally {
      setSending(false);
    }
  };

  const previewInk = template.ink;

  return (
    <div className="overlay-page" style={{ zIndex: 57 }}>
      <div className="overlay-inner">
        {/* header */}
        <div className="topbar" style={{ paddingInline: 16 }}>
          <button className="icon-btn" onClick={onClose} aria-label={t('back')}>
            <ChevronRight size={23} className="ltr:rotate-180" />
          </button>
          <div className="flex-1 min-w-0">
            <div className="topbar-title">{t('giftCompose')}</div>
            <div className="topbar-sub">{t('giftComposeSub')}</div>
          </div>
          <span className="pill pill-pink">{t('giftFor', { name: partnerNickname })}</span>
        </div>

        <div className="px-4 pt-4 pb-10 flex flex-col gap-5">
          {/* type */}
          <section>
            <div className="eyebrow mb-2">1 · {t('giftStepType')}</div>
            <div className="grid grid-cols-2 gap-2.5">
              {TYPES.map((ty) => (
                <button
                  key={ty.type}
                  className={cx('text-start rounded-[22px] p-3.5 transition-all relative overflow-hidden', type === ty.type ? 'ring-2' : '')}
                  style={{
                    background: 'var(--surface)',
                    border: '1px solid var(--line)',
                    boxShadow: type === ty.type ? 'var(--shadow-md)' : 'var(--shadow-sm)',
                    outline: type === ty.type ? '2px solid var(--accent)' : 'none',
                    outlineOffset: -1,
                  }}
                  onClick={() => pickType(ty.type)}
                >
                  <span className="w-10 h-10 rounded-[14px] grid place-items-center text-[21px] mb-2" style={{ background: ty.gradient }}>{ty.emoji}</span>
                  <div className="font-extrabold text-[13.5px] leading-tight">{t(ty.titleKey)}</div>
                  <div className="text-[11px] muted font-semibold leading-4 mt-1">{t(ty.descKey)}</div>
                </button>
              ))}
            </div>
          </section>

          {/* template */}
          <section>
            <div className="eyebrow mb-2">2 · {t('giftStepTemplate')}</div>
            <div className="flex gap-2.5 overflow-x-auto scrollbar-none pb-1.5 pt-1 px-0.5" style={{ scrollSnapType: 'x mandatory' }}>
              {tpls.map((tpl) => (
                <button
                  key={tpl.id}
                  className="shrink-0 w-[136px] rounded-[22px] overflow-hidden text-start transition-transform active:scale-95"
                  style={{
                    scrollSnapAlign: 'start',
                    border: 1.5 + 'px solid transparent',
                    outline: template.id === tpl.id ? '2.5px solid var(--accent)' : '1px solid var(--line)',
                    outlineOffset: template.id === tpl.id ? 1 : -1,
                    boxShadow: 'var(--shadow-sm)',
                    background: 'var(--surface)',
                  }}
                  onClick={() => setTemplate(tpl)}
                >
                  <div className="h-[86px] relative flex items-center justify-center overflow-hidden" style={{ background: tpl.background, color: tpl.ink }}>
                    <span className="absolute text-[46px] opacity-20" style={{ top: -6, insetInlineEnd: -4, transform: 'rotate(18deg)' }}>{tpl.deco[1]}</span>
                    <span className="absolute text-[54px] opacity-20" style={{ bottom: -12, insetInlineStart: -6, transform: 'rotate(-14deg)' }}>{tpl.deco[2]}</span>
                    <span className="text-[34px] relative" style={{ filter: 'drop-shadow(0 6px 10px rgba(0,0,0,.2))' }}>{tpl.emoji}</span>
                  </div>
                  <div className="px-3 py-2.5">
                    <div className="text-[12.5px] font-extrabold leading-tight truncate">{templateName(tpl, lang)}</div>
                    {template.id === tpl.id && <div className="text-[10.5px] font-extrabold mt-0.5" style={{ color: 'var(--accent-2)' }}>✓ {t('giftTemplate')}</div>}
                  </div>
                </button>
              ))}
            </div>
          </section>

          {/* details */}
          <section>
            <div className="eyebrow mb-2">3 · {t('giftStepDetails')}</div>

            {/* live preview */}
            <div className="rounded-[26px] overflow-hidden relative mb-3.5" style={{ background: template.background, color: previewInk }}>
              <span className="absolute text-[88px] opacity-20 pointer-events-none" style={{ top: -22, insetInlineEnd: -10, transform: 'rotate(14deg)' }}>{template.deco[1]}</span>
              <span className="absolute text-[110px] opacity-20 pointer-events-none" style={{ bottom: -38, insetInlineStart: -16, transform: 'rotate(-12deg)' }}>{template.deco[2]}</span>
              <div className="relative z-[1] p-5 min-h-[150px] flex flex-col justify-between gap-3">
                <div className="flex items-center justify-between">
                  <span className="text-[34px]">{template.emoji}</span>
                  <span className="pill" style={{ background: 'rgba(255,255,255,.22)', color: previewInk, border: 0, backdropFilter: 'blur(6px)' }}>{t('giftPreview')}</span>
                </div>
                <div>
                  <div className="font-extrabold text-[19px] leading-snug" style={{ textShadow: '0 2px 10px rgba(0,0,0,.08)' }}>{title.trim() || templateName(template, lang)}</div>
                  <div className="text-[12.5px] font-semibold leading-6 mt-1 opacity-85 line-clamp-2" style={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                    {message.trim() || t('giftMessagePh')}
                  </div>
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-3.5">
              <div>
                <label className="label">{t('giftTitle')} <span className="muted font-medium">({t('optional')})</span></label>
                <input className="field" value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} placeholder={t('giftTitlePh')} />
              </div>
              <div>
                <label className="label">{t('giftMessage')}</label>
                <textarea className="field" rows={5} value={message} maxLength={2000} onChange={(e) => setMessage(e.target.value)} placeholder={t('giftMessagePh')} />
              </div>
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="label mb-0">{t('giftAddMedia')}</label>
                  <span className="text-[11px] muted font-semibold">{t('giftMediaHint', { n: 80 })}</span>
                </div>
                {media.length > 0 && (
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 mb-2.5">
                    {media.map((m, i) => (
                      <MediaThumb key={m.ref} item={m} onRemove={() => setMedia((prev) => prev.filter((_, idx) => idx !== i))} />
                    ))}
                  </div>
                )}
                {media.length < maxMedia(type) && (
                  <button className="dropzone" style={{ padding: '16px 12px' }} onClick={() => fileRef.current?.click()} disabled={uploading}>
                    <div className="flex items-center justify-center gap-2 text-[13px] font-extrabold" style={{ color: 'var(--accent-2)' }}>
                      {uploading ? <Loader2 size={17} className="animate-spin-slow" /> : <Plus size={18} />}
                      {t('giftAddMedia')}
                    </div>
                    <div className="text-[11px] muted font-semibold mt-1">{lang === 'ar' ? 'صور أو فيديو' : 'Photos or video'} · {media.length}/{maxMedia(type)}</div>
                  </button>
                )}
                <input ref={fileRef} type="file" accept="image/*,video/*" multiple className="hidden" onChange={(e) => void onPickMedia(e)} />
              </div>
            </div>
          </section>

          {error && (
            <div className="text-[13px] font-bold px-3.5 py-2.5 rounded-2xl" style={{ background: 'var(--danger-soft)', color: 'var(--danger)' }}>
              {error}
            </div>
          )}

          <div className="flex items-center gap-2.5 mt-1">
            <button className="btn btn-primary btn-lg flex-1" onClick={() => void submit()} disabled={sending || uploading}>
              {sending ? <Loader2 size={18} className="animate-spin-slow" /> : <Sparkles size={18} />}
              {sending ? t('giftSending') : t('giftSend')}
            </button>
            <button className="btn btn-ghost btn-lg" onClick={onClose}>{t('cancel')}</button>
          </div>
        </div>
      </div>
    </div>
  );
}

function MediaThumb({ item, onRemove }: { item: MediaItem; onRemove: () => void }) {
  const url = useMediaUrl(item.ref);
  const isVideo = item.mime.startsWith('video/');
  return (
    <div className="relative rounded-2xl overflow-hidden aspect-square" style={{ background: 'var(--surface-2)', border: '1px solid var(--line)' }}>
      {url ? (
        isVideo ? (
          <video src={url} className="w-full h-full object-cover" muted playsInline />
        ) : (
          <img src={url} alt="" className="w-full h-full object-cover" />
        )
      ) : (
        <div className="w-full h-full grid place-items-center text-[20px]">🖼️</div>
      )}
      {isVideo && <span className="absolute bottom-1.5 text-[10px] font-extrabold px-1.5 py-0.5 rounded-md bg-black/60 text-white" style={{ insetInlineStart: 6 }}>▶</span>}
      <button
        className="absolute top-1.5 w-7 h-7 rounded-full grid place-items-center"
        style={{ background: 'rgba(0,0,0,.6)', color: '#fff', insetInlineEnd: 6 }}
        onClick={onRemove}
        aria-label="remove"
        type="button"
      >
        <X size={14} />
      </button>
    </div>
  );
}
