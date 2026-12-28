import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronRight, ExternalLink, Gift, Heart, Loader2, MessageCircle, Sparkles } from 'lucide-react';
import { GithubMark } from '../components/GithubMark';
import { useApp } from '../store/AppContext';
import { useI18n } from '../i18n';
import { templateMeta, templateName } from '../lib/templates';
import { resolveRefToBlob } from '../lib/useMediaUrl';
import { formatDate, formatTime } from '../lib/format';
import type { Gift as GiftType } from '../backend/types';
import type { GitHubGift } from '../lib/github';

interface Props {
  giftId?: string;
  githubGift?: GitHubGift;
  onClose: () => void;
  onComposeSimilar?: (g: GiftType) => void;
}

export function GiftViewScreen({ giftId, githubGift, onClose, onComposeSimilar }: Props) {
  if (githubGift) return <GitHubGiftView g={githubGift} onClose={onClose} />;
  return <LocalGiftView giftId={giftId!} onClose={onClose} onComposeSimilar={onComposeSimilar} />;
}

/* ------------------------------------------------------------------ */
/* Local gift                                                          */
/* ------------------------------------------------------------------ */
function LocalGiftView({ giftId, onClose, onComposeSimilar }: { giftId: string; onClose: () => void; onComposeSimilar?: (g: GiftType) => void }) {
  const { t, lang } = useI18n();
  const app = useApp();
  const { db, user, partner, partnerName, now, markGiftRead, sendMessage, toast, setTab } = app;
  const gift = db.gifts.find((g) => g.id === giftId);
  const hadReadOnMount = useRef<boolean>(gift ? gift.readAt != null : true).current;
  const [opened, setOpened] = useState<boolean>(() => (gift ? gift.type !== 'surprise' || hadReadOnMount : true));
  const [sharing, setSharing] = useState(false);
  const [confettiKey, setConfettiKey] = useState(0);
  const markedRef = useRef(false);

  useEffect(() => {
    if (!gift || !user) return;
    if (gift.toId !== user.id) return;
    if (gift.type === 'surprise') return; // marked read when opened
    if (!markedRef.current) {
      markedRef.current = true;
      void markGiftRead(gift.id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [giftId, user?.id]);

  useEffect(() => {
    if (!gift) onClose();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gift]);

  if (!gift || !user || !partner) return null;

  const tpl = templateMeta(gift.type, gift.template);
  const mine = gift.fromId === user.id;
  const isRecipient = gift.toId === user.id;
  const fromUser = gift.fromId === user.id ? user : partner;
  const fromName = mine ? t('homeYou') : partnerName;
  const media = gift.media ?? [];

  const openSurprise = () => {
    if (opened) return;
    setOpened(true);
    setConfettiKey((k) => k + 1);
    if (isRecipient && !markedRef.current) {
      markedRef.current = true;
      void markGiftRead(gift.id);
    }
  };

  const shareFeeling = async () => {
    if (sharing) return;
    setSharing(true);
    try {
      await sendMessage({ kind: 'text', text: lang === 'ar' ? 'أحببت هديتك! 💝' : 'I loved your gift! 💝' });
      toast(t('giftSent'), '💌');
      onClose();
      setTab('chat');
    } catch {
      toast(t('uploadFailed'), '⚠️');
    } finally {
      setSharing(false);
    }
  };

  const isCard = gift.type === 'card';
  const isPage = gift.type === 'page';
  const isMediaOnly = gift.type === 'media';
  const isSurprise = gift.type === 'surprise';

  return (
    <div className="overlay-page" style={{ zIndex: 58, background: tpl.background, color: tpl.ink }}>
      <div className="gift-view" style={{ minHeight: '100dvh' }}>
        {/* floating decorations */}
        <div className="gift-view-pattern">
          {[
            { e: tpl.deco[0], top: '6%', left: '6%', size: 46, dur: '8s' },
            { e: tpl.deco[1], top: '14%', right: '8%', size: 58, dur: '9s', delay: '-2s' },
            { e: tpl.deco[2], top: '48%', left: '4%', size: 40, dur: '10s', delay: '-4s' },
            { e: tpl.deco[3], top: '62%', right: '6%', size: 52, dur: '8.5s', delay: '-3s' },
            { e: tpl.deco[0], bottom: '8%', left: '14%', size: 36, dur: '9.5s', delay: '-5s' },
            { e: tpl.deco[1], bottom: '14%', right: '15%', size: 44, dur: '8s', delay: '-1s' },
          ].map((p, i) => (
            <span key={i} style={{ top: p.top, bottom: p.bottom, left: p.left, right: p.right, fontSize: p.size, animationDuration: p.dur, animationDelay: p.delay }}>{p.e}</span>
          ))}
        </div>

        <div className="gift-view-content">
          {/* top bar */}
          <div className="flex items-center gap-2">
            <button className="icon-btn" onClick={onClose} aria-label={t('close')} style={{ background: 'rgba(255,255,255,.22)', color: tpl.ink, backdropFilter: 'blur(8px)' }}>
              <ChevronRight size={22} className="ltr:rotate-180" />
            </button>
            <span className="pill" style={{ background: 'rgba(255,255,255,.22)', color: tpl.ink, border: 0, backdropFilter: 'blur(8px)' }}>
              {tpl.emoji} {templateName(tpl, lang)}
            </span>
            {!gift.readAt && isRecipient && (
              <span className="pill" style={{ background: '#fff', color: '#e11d5f', border: 0, fontWeight: 800 }}>{t('giftsUnread')}</span>
            )}
            <div className="flex-1" />
            {isRecipient && (
              <span className="text-[11.5px] font-bold opacity-75">{mine ? '' : `${fromName}`}</span>
            )}
          </div>

          {/* hero header */}
          <div className="mt-7 text-center">
            <div className="text-[64px] leading-none mb-3" style={{ filter: 'drop-shadow(0 10px 18px rgba(0,0,0,.18))' }}>{tpl.emoji}</div>
            <div className="text-[11.5px] font-extrabold uppercase tracking-[0.16em] opacity-70">
              {isSurprise ? t('giftTapOpen') : t('giftsFrom', { name: fromName })}
            </div>
            <h1 className="mt-2 text-[28px] font-extrabold leading-snug px-2" style={{ textWrap: 'balance' }}>{gift.title}</h1>
            <div className="mt-2 text-[11.5px] font-semibold opacity-65">
              {formatDate(gift.createdAt, lang)} · {formatTime(gift.createdAt, lang)}
            </div>
          </div>

          {/* surprise closed */}
          {isSurprise && !opened && (
            <button className="surprise-box" onClick={openSurprise} aria-label={t('giftTapOpen')}>
              <span className="surprise-lid" style={{ color: tpl.ink }}>🎀</span>
              <span className="surprise-box-body" style={{ color: '#0f172a' }}>{tpl.emoji}</span>
            </button>
          )}

          {isSurprise && !opened && (
            <div className="text-center -mt-2 mb-4">
              <div className="text-[15px] font-extrabold">{t('giftTapOpen')}</div>
              <div className="text-[12px] font-semibold opacity-70 mt-1">{t('giftOpenHint')}</div>
            </div>
          )}

          {/* confetti */}
          {isSurprise && opened && <Confetti key={confettiKey} />}

          {/* content revealed for surprise or always for others */}
          {(!isSurprise || opened) && (
            <div className="mt-6 flex flex-col gap-5" style={{ animation: 'fadeUp .5s ease both' }}>
              {isSurprise && (
                <div className="text-center">
                  <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-[12px] font-extrabold" style={{ background: 'rgba(255,255,255,.25)', backdropFilter: 'blur(8px)' }}>
                    <Sparkles size={14} /> {t('giftOpened')}
                  </span>
                </div>
              )}

              {/* media first for media gifts or page */}
              {(isMediaOnly || isPage) && media.length > 0 && (
                <GiftMediaGallery refs={media} templateId={gift.template} layout={isPage ? 'grid' : 'single'} ink={tpl.ink} />
              )}

              {/* message */}
              {gift.message && (
                <div
                  className="rounded-[26px] p-5 sm:p-6"
                  style={{
                    background: 'rgba(255,255,255,.72)',
                    color: tpl.ink,
                    backdropFilter: 'blur(14px)',
                    WebkitBackdropFilter: 'blur(14px)',
                    border: '1px solid rgba(255,255,255,.55)',
                    boxShadow: '0 16px 40px rgba(0,0,0,.1)',
                    direction: lang === 'ar' ? 'rtl' : 'ltr',
                  }}
                >
                  <div className="gift-letter font-semibold text-[calc(15px+0.1vw)]">{gift.message}</div>
                  {isPage && (
                    <div className="mt-4 pt-3 flex items-center justify-end gap-2 text-[12px] font-extrabold opacity-70" style={{ borderTop: '1px solid rgba(0,0,0,.08)' }}>
                      <span>— {mine ? user.nickname : fromName}</span>
                      <Heart size={13} fill="currentColor" />
                    </div>
                  )}
                </div>
              )}

              {/* media after message for card/surprise */}
              {!isMediaOnly && !isPage && media.length > 0 && (
                <GiftMediaGallery refs={media} templateId={gift.template} layout="single" ink={tpl.ink} />
              )}

              {media.length === 0 && (isMediaOnly || isPage) && (
                <div className="text-center text-[13px] font-semibold opacity-70 py-4">🖼️</div>
              )}

              {/* actions */}
              <div className="flex flex-col sm:flex-row gap-2.5 mt-2">
                {isRecipient && (
                  <button className="btn btn-lg flex-1" style={{ background: 'rgba(255,255,255,.94)', color: tpl.ink === '#ffffff' ? '#0f172a' : tpl.ink }} onClick={() => void shareFeeling()} disabled={sharing}>
                    {sharing ? <Loader2 size={18} className="animate-spin-slow" /> : <MessageCircle size={18} />}
                    {t('giftShare', { name: fromName })}
                  </button>
                )}
                {mine && onComposeSimilar && (
                  <button className="btn btn-lg flex-1" style={{ background: 'rgba(255,255,255,.94)', color: tpl.ink === '#ffffff' ? '#0f172a' : tpl.ink }} onClick={() => onComposeSimilar(gift)}>
                    <Gift size={18} /> {t('giftsNew')}
                  </button>
                )}
              </div>

              <div className="text-center text-[11px] font-semibold opacity-60">
                Memories · {t('tagline')} · {formatDate(now, lang)}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Media resolving inside gifts                                        */
/* ------------------------------------------------------------------ */
function GiftMediaItem({ refStr, rounded = 20, ink }: { refStr: string; rounded?: number; ink: string }) {
  const [state, setState] = useState<{ url?: string; video?: boolean }>({});
  useEffect(() => {
    let alive = true;
    let objectUrl: string | undefined;
    (async () => {
      const isVideoHint = refStr.startsWith('data:video') || /\.(mp4|webm|mov|m4v|ogv)(\?|$)/i.test(refStr);
      // Local IndexedDB refs (`media:*`) and private cloud refs (`sb:*`) are resolved to Blobs;
      // data URLs / http(s) URLs can be used directly.
      if (!refStr.startsWith('media:') && !refStr.startsWith('sb:')) {
        setState({ url: refStr, video: isVideoHint });
        return;
      }
      const blob = await resolveRefToBlob(refStr);
      if (!alive || !blob) return;
      objectUrl = URL.createObjectURL(blob);
      setState({ url: objectUrl, video: blob.type.startsWith('video') });
    })();
    return () => {
      alive = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [refStr]);

  if (!state.url) {
    return <div className="rounded-[20px] grid place-items-center h-[220px]" style={{ background: 'rgba(255,255,255,.25)', color: ink }}><Loader2 size={22} className="animate-spin-slow" /></div>;
  }
  if (state.video) {
    return (
      <div className="rounded-[22px] overflow-hidden shadow-xl mx-auto w-full" style={{ maxWidth: 460, background: '#000', borderRadius: rounded }}>
        <video src={state.url} controls playsInline className="w-full block" style={{ maxHeight: 460 }} />
      </div>
    );
  }
  return <img src={state.url} alt="" className="rounded-[22px] w-full block shadow-xl mx-auto" style={{ maxWidth: 460, borderRadius: rounded, maxHeight: 520, objectFit: 'cover' }} />;
}

function GiftMediaGallery({ refs, templateId, layout, ink }: { refs: string[]; templateId: string; layout: 'single' | 'grid'; ink: string }) {
  const { t } = useI18n();
  if (layout === 'single') {
    if (templateId === 'polaroid' || templateId === 'cinema') {
      return (
        <div className="flex flex-col sm:flex-row flex-wrap justify-center gap-4">
          {refs.map((ref, i) => (
            <div key={ref + i} className={templateId === 'polaroid' ? 'polaroid' : 'rounded-[24px] overflow-hidden p-2 shadow-2xl w-full'} style={templateId === 'cinema' ? { background: 'rgba(0,0,0,.55)', maxWidth: 480, margin: '0 auto', border: '1px solid rgba(255,255,255,.18)' } : undefined}>
              <GiftMediaItem refStr={ref} ink={ink} rounded={templateId === 'cinema' ? 16 : 6} />
              {templateId === 'polaroid' && (
                <div className="caption" style={{ fontSize: 13 }}>Memories · {new Date().getFullYear()}</div>
              )}
            </div>
          ))}
        </div>
      );
    }
    return (
      <div className="flex flex-col gap-3.5">
        {refs.map((ref, i) => (
          <GiftMediaItem key={ref + i} refStr={ref} ink={ink} rounded={22} />
        ))}
      </div>
    );
  }
  // grid (page gift album)
  return (
    <div>
      <div className="text-center text-[11.5px] font-extrabold uppercase tracking-[0.16em] opacity-70 mb-3">✦ {t('giftPageGallery')} ✦</div>
      <div className={`grid gap-3 ${refs.length === 1 ? 'grid-cols-1' : 'grid-cols-2'}`}>
        {refs.map((ref, i) => (
          <div key={ref + i} style={{ transform: `rotate(${i % 2 === 0 ? -1.6 : 1.4}deg)` }}>
            <GiftMediaItem refStr={ref} ink={ink} rounded={18} />
          </div>
        ))}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Confetti                                                            */
/* ------------------------------------------------------------------ */
function Confetti() {
  const pieces = useMemo(() => {
    const colors = ['#ff5c8d', '#ffd166', '#06d6a0', '#4cc9f0', '#b388ff', '#ff9f1c', '#ffffff', '#f72585'];
    return Array.from({ length: 64 }, (_, i) => ({
      left: Math.random() * 100,
      bg: colors[i % colors.length],
      delay: Math.random() * 0.5,
      dur: 2.2 + Math.random() * 2.2,
      dx: `${(Math.random() - 0.5) * 260}px`,
      rot: `${(Math.random() > 0.5 ? 1 : -1) * (360 + Math.random() * 720)}deg`,
      w: 6 + Math.random() * 7,
      h: 9 + Math.random() * 12,
      radius: Math.random() > 0.6 ? '50%' : '2px',
    }));
  }, []);
  return (
    <div className="absolute inset-0 pointer-events-none overflow-hidden" style={{ zIndex: 5 }}>
      {pieces.map((p, i) => (
        <span
          key={i}
          className="confetti-piece"
          style={{
            left: `${p.left}%`,
            width: p.w,
            height: p.h,
            background: p.bg,
            borderRadius: p.radius,
            animationDelay: `${p.delay}s`,
            animationDuration: `${p.dur}s`,
            ['--dx' as string]: p.dx,
            ['--rot' as string]: p.rot,
          }}
        />
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* GitHub Pages gift                                                   */
/* ------------------------------------------------------------------ */
function GitHubGiftView({ g, onClose }: { g: GitHubGift; onClose: () => void }) {
  const { t, lang } = useI18n();
  const [loading, setLoading] = useState(true);
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    const id = window.setTimeout(() => setSlow(true), 5000);
    return () => window.clearTimeout(id);
  }, []);

  const openExternal = () => {
    try {
      window.open(g.homepage, '_blank', 'noopener,noreferrer');
    } catch {
      /* ignore */
    }
  };

  return (
    <div className="overlay-page" style={{ zIndex: 58, background: 'linear-gradient(170deg,#070c18 0%, #0f172a 45%, #1e1b4b 100%)', color: '#fff' }}>
      <div className="overlay-inner" style={{ maxWidth: 880, paddingBottom: 28 }}>
        <div className="flex items-center gap-2.5 px-4 pt-4 pb-3">
          <button className="icon-btn" onClick={onClose} aria-label={t('close')} style={{ background: 'rgba(255,255,255,.1)', color: '#fff' }}>
            <ChevronRight size={22} className="ltr:rotate-180" />
          </button>
          <span className="w-9 h-9 rounded-[13px] grid place-items-center" style={{ background: 'rgba(255,255,255,.12)' }}><GithubMark size={19} /></span>
          <div className="flex-1 min-w-0">
            <div className="text-[15px] font-extrabold truncate">{g.title}</div>
            <div className="text-[11px] font-semibold text-white/55 truncate" dir="ltr">{g.repo}</div>
          </div>
          <span className="pill" style={{ background: 'rgba(255,255,255,.1)', color: '#fff', border: 0 }}>{t('giftsGithubBadge')}</span>
        </div>

        <div className="px-4">
          {g.description && <p className="text-[13.5px] text-white/75 font-semibold leading-7 mb-4">{g.description}</p>}

          <div className="gh-frame-wrap" style={{ border: '1px solid rgba(255,255,255,.12)', background: '#0b1220' }}>
            {loading && (
              <div className="absolute inset-0 grid place-items-center">
                <div className="flex flex-col items-center gap-2 text-white/70 text-[12.5px] font-semibold">
                  <Loader2 size={22} className="animate-spin-slow" />
                  {t('loading')}
                </div>
              </div>
            )}
            <iframe
              className="gh-frame"
              src={g.homepage}
              title={g.title}
              onLoad={() => setLoading(false)}
              sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-modals"
              referrerPolicy="no-referrer"
            />
          </div>

          <div className="mt-3 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <button className="btn btn-lg flex-1" style={{ background: '#fff', color: '#0f172a' }} onClick={openExternal}>
              <ExternalLink size={17} /> {t('giftsGithubOpenExternal')}
            </button>
            <span className="text-[11.5px] text-white/50 font-semibold text-center leading-5 sm:max-w-[300px]">
              {slow ? t('giftGithubIframeBlocked') : g.homepage.replace(/^https?:\/\//, '')}
            </span>
          </div>

          <div className="mt-5 text-[11px] text-white/40 font-semibold text-center">
            Memories · {t('giftsGithubBadge')} · {t('tagline')}
          </div>
        </div>
      </div>
    </div>
  );
}
