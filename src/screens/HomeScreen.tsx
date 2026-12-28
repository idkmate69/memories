import { useMemo } from 'react';
import { Bell, ChevronLeft, Gift as GiftIcon, Heart, MessageCircle, Send, Sparkles, Sticker } from 'lucide-react';
import { useApp } from '../store/AppContext';
import { useI18n } from '../i18n';
import { Avatar } from '../components/Avatar';
import { templateMeta, templateName } from '../lib/templates';
import { formatRelative } from '../lib/format';
import type { Gift as GiftType } from '../backend/types';

interface Props {
  onBell: () => void;
  onOpenGift: (g: GiftType) => void;
  onGoGifts: () => void;
  onComposeGift: () => void;
}

export function HomeScreen({ onBell, onOpenGift, onGoGifts, onComposeGift }: Props) {
  const app = useApp();
  const { t, lang } = useI18n();
  const {
    user, partner, partnerName, partnerOnline, partnerLastSeen, now,
    messages, giftsReceived, giftsSent, db, settings, backendMode, setTab, notifUnread, sendMessage, toast,
  } = app;

  if (!user || !partner) return null;

  const hour = new Date(now).getHours();
  const greet = hour < 12 ? t('greetMorning') : hour < 17 ? t('greetAfternoon') : t('greetEvening');
  const quote = hour % 3 === 0 ? t('homeQuote1') : hour % 3 === 1 ? t('homeQuote2') : t('homeQuote3');
  const myStickers = db.stickers.filter((s) => s.ownerId === user.id).length;
  const latestGift = giftsReceived[0] ?? null;
  const latestMine = giftsSent[0] ?? null;
  const statusText = partnerOnline ? t('onlineNow') : formatRelative(partnerLastSeen, lang, now);

  const loveMessages = useMemo(
    () => [
      { emoji: '☀️', text: t('homeMorningMsg', { name: partner.nickname }) },
      { emoji: '❤️', text: t('homeLoveMsg', { name: partner.nickname }) },
      { emoji: '🌙', text: t('homeMissMsg', { name: partner.nickname }) },
    ],
    [partner.nickname, t]
  );

  const sendQuickLove = async (text: string, emoji: string) => {
    try {
      await sendMessage({ kind: 'text', text });
      toast(emoji, emoji);
      setTab('chat');
    } catch {
      toast(t('uploadFailed'), '⚠️');
    }
  };

  const PreviewGift = ({ gift, label }: { gift: GiftType; label: string }) => {
    const tpl = templateMeta(gift.type, gift.template);
    return (
      <button className="gift-card w-full text-start" onClick={() => onOpenGift(gift)}>
        <div className="gift-thumb" style={{ background: tpl.background, color: tpl.ink }}>
          <span className="gift-deco" style={{ top: 8, insetInlineEnd: 6, transform: 'rotate(12deg)' }}>{tpl.deco[1]}</span>
          <span className="gift-deco" style={{ bottom: 0, insetInlineStart: 4, fontSize: 66, transform: 'rotate(-10deg)' }}>{tpl.deco[2]}</span>
          <span className="gift-emoji">{tpl.emoji}</span>
          <div className="text-[11px] font-extrabold uppercase tracking-wider opacity-80 relative z-[1]">{label}</div>
        </div>
        <div className="gift-body">
          <div className="flex items-center gap-2">
            <div className="gift-title flex-1">{gift.title}</div>
            {!gift.readAt && gift.toId === user.id && <span className="badge-dot" style={{ background: 'var(--pink)' }} />}
          </div>
          <div className="gift-snippet">{gift.message}</div>
          <div className="flex items-center gap-2 mt-1.5">
            <span className="pill pill-accent" style={{ fontSize: 11 }}>{templateName(tpl, lang)}</span>
            <span className="text-[11px] muted font-semibold">{formatRelative(gift.createdAt, lang, now)}</span>
          </div>
        </div>
      </button>
    );
  };

  return (
    <div className="page">
      <div className="topbar" style={{ marginInline: -16, marginTop: -18, paddingInline: 16 }}>
        <div className="brand-mark" style={{ width: 38, height: 38, borderRadius: 14 }}>
          <Heart size={19} fill="currentColor" strokeWidth={0} />
        </div>
        <div className="flex-1 min-w-0">
          <div className="brand-word text-[22px] leading-none">Memories</div>
          <div className="text-[10.5px] font-bold tracking-[0.16em] uppercase muted mt-1">{t('tagline')}</div>
        </div>
        <button className="icon-btn bell-btn" onClick={onBell} aria-label={t('notifications')}>
          <Bell size={21} />
          {notifUnread > 0 && <span className="count">{notifUnread > 99 ? '99+' : notifUnread}</span>}
        </button>
      </div>

      {backendMode === 'mock' && (
        <div className="banner-demo mt-3 mb-3">
          <Sparkles size={14} className="shrink-0" />
          <span>{t('homeDemoBanner')}</span>
        </div>
      )}

      {/* Hero */}
      <section className="hero mt-2">
        <div className="relative z-[1] flex items-start gap-3.5">
          <div className="hero-avatar">
            {user.avatar.startsWith('data:') ? <img src={user.avatar} alt={user.nickname} /> : user.avatar}
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-[13px] font-semibold text-white/80">{greet}</div>
            <div className="text-[26px] font-extrabold leading-tight truncate">{user.nickname} <span className="text-white/80 text-[18px]">🤍</span></div>
            <div className="mt-2 inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-[12px] font-bold" style={{ background: 'rgba(255,255,255,.18)', backdropFilter: 'blur(8px)' }}>
              <Avatar avatar={partner.avatar} name={partner.nickname} size={20} showPresence online={partnerOnline} />
              <span className="truncate max-w-[190px]">
                {partnerOnline ? t('homePartnerOnline', { name: partnerName }) : `${partnerName} · ${statusText}`}
              </span>
            </div>
          </div>
        </div>

        <p className="relative z-[1] mt-5 text-[14.5px] leading-7 text-white/92 font-semibold max-w-[520px]">
          «{quote}»
        </p>

        <div className="relative z-[1] mt-4 flex flex-wrap gap-2">
          <button className="inline-flex items-center gap-2 px-3.5 py-2 rounded-2xl text-[12.5px] font-extrabold transition-transform active:scale-95" style={{ background: 'rgba(255,255,255,.94)', color: '#0b6e85' }} onClick={onComposeGift}>
            <GiftIcon size={15} /> {t('homeQuickGift')}
          </button>
          <button className="inline-flex items-center gap-2 px-3.5 py-2 rounded-2xl text-[12.5px] font-extrabold text-white transition-transform active:scale-95" style={{ background: 'rgba(255,255,255,.2)', border: '1px solid rgba(255,255,255,.35)' }} onClick={() => setTab('chat')}>
            <MessageCircle size={15} /> {t('homeQuickChat')}
          </button>
        </div>
      </section>

      {/* Quick actions */}
      <div className="grid grid-cols-3 gap-2.5 mt-4">
        <button className="quick-action" onClick={onComposeGift}>
          <span className="quick-icon" style={{ background: 'linear-gradient(135deg,#ff7aa2,#ec4899)' }}><GiftIcon size={22} /></span>
          {t('homeQuickGift')}
        </button>
        <button className="quick-action" onClick={() => setTab('stickers')}>
          <span className="quick-icon" style={{ background: 'linear-gradient(135deg,#a78bfa,#7c3aed)' }}><Sticker size={22} /></span>
          {t('homeQuickSticker')}
        </button>
        <button className="quick-action" onClick={() => setTab('chat')} style={{ position: 'relative' }}>
          <span className="quick-icon" style={{ background: 'linear-gradient(135deg,#22d3ee,#0ea5e9)' }}><MessageCircle size={22} /></span>
          {t('homeQuickChat')}
        </button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-3 gap-2.5 mt-3">
        <div className="stat-box">
          <div className="row-icon" style={{ background: 'var(--accent-soft)', color: 'var(--accent-2)', width: 36, height: 36, borderRadius: 12 }}><MessageCircle size={18} /></div>
          <div>
            <div className="stat-num">{messages.length}</div>
            <div className="stat-label">{t('homeStatsMessages')}</div>
          </div>
        </div>
        <div className="stat-box">
          <div className="row-icon" style={{ background: 'var(--pink-soft)', color: 'var(--pink)', width: 36, height: 36, borderRadius: 12 }}><GiftIcon size={18} /></div>
          <div>
            <div className="stat-num">{giftsReceived.length + giftsSent.length}</div>
            <div className="stat-label">{t('homeStatsGifts')}</div>
          </div>
        </div>
        <div className="stat-box">
          <div className="row-icon" style={{ background: 'rgba(124,58,237,.12)', color: '#8b5cf6', width: 36, height: 36, borderRadius: 12 }}><Sticker size={18} /></div>
          <div>
            <div className="stat-num">{myStickers}</div>
            <div className="stat-label">{t('homeStatsStickers')}</div>
          </div>
        </div>
      </div>

      {/* Send love quickies */}
      <section className="mt-6">
        <div className="flex items-center gap-2 mb-2.5">
          <Heart size={17} style={{ color: 'var(--pink)' }} fill="currentColor" strokeWidth={0} />
          <h2 className="section-title">{t('homeSendLove')}</h2>
        </div>
        <div className="flex flex-wrap gap-2">
          {loveMessages.map((m) => (
            <button
              key={m.emoji}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-2xl text-[13px] font-bold transition-transform active:scale-95"
              style={{ background: 'var(--surface)', border: '1px solid var(--line)', boxShadow: 'var(--shadow-sm)' }}
              onClick={() => void sendQuickLove(m.text, m.emoji)}
            >
              <span className="text-[17px]">{m.emoji}</span>
              <span>{m.text}</span>
              <Send size={13} style={{ color: 'var(--accent-2)' }} />
            </button>
          ))}
        </div>
      </section>

      {/* Latest gift */}
      <section className="mt-6">
        <div className="flex items-center justify-between mb-2.5">
          <h2 className="section-title">{latestGift ? t('homeLatestGift') : latestMine ? t('homeLatestGiftFromMe') : t('navGifts')}</h2>
          <button className="link-btn inline-flex items-center gap-1 text-[12.5px]" onClick={onGoGifts}>
            {t('homeViewAll')} <ChevronLeft size={14} className="rtl:rotate-0 ltr:rotate-180" />
          </button>
        </div>
        {latestGift ? (
          <div className="grid sm:grid-cols-2 gap-3">
            <PreviewGift gift={latestGift} label={t('giftsFrom', { name: latestGift.fromId === user.id ? t('homeYou') : partnerName })} />
            {latestMine && latestMine.id !== latestGift.id && <div className="hidden sm:block"><PreviewGift gift={latestMine} label={t('giftsFrom', { name: t('homeYou') })} /></div>}
          </div>
        ) : latestMine ? (
          <div className="grid sm:grid-cols-2 gap-3">
            <PreviewGift gift={latestMine} label={t('giftsFrom', { name: t('homeYou') })} />
          </div>
        ) : (
          <div className="card empty-state">
            <div className="empty-emoji">🎁</div>
            <div className="empty-title">{t('homeNoGifts')}</div>
            <button className="btn btn-pink btn-sm mt-2" onClick={onComposeGift}><GiftIcon size={15} /> {t('giftsNew')}</button>
          </div>
        )}
      </section>

      <div className="mt-8 flex items-center justify-center gap-1.5 text-[11.5px] muted font-semibold">
        <Sparkles size={13} style={{ color: 'var(--accent)' }} />
        Memories · {t('tagline')}
      </div>
    </div>
  );
}
