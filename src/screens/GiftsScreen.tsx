import { useMemo, useState } from 'react';
import { ExternalLink, Gift, Loader2, Plus, RefreshCw, Sparkles } from 'lucide-react';
import { GithubMark } from '../components/GithubMark';
import { useApp } from '../store/AppContext';
import { useI18n } from '../i18n';
import { ScreenHeader } from '../components/ScreenHeader';
import { templateMeta, templateName } from '../lib/templates';
import { formatRelative } from '../lib/format';
import type { Gift as GiftType } from '../backend/types';
import type { GitHubGift } from '../lib/github';
import { cx } from '../lib/utils';
import { SEED_USERNAMES } from '../backend/seed';

interface Props {
  onBell: () => void;
  onCompose: () => void;
  onOpenGift: (g: GiftType) => void;
  onOpenGithubGift: (g: GitHubGift) => void;
}

export function GiftsScreen({ onBell, onCompose, onOpenGift, onOpenGithubGift }: Props) {
  const { t, lang } = useI18n();
  const app = useApp();
  const {
    user, partner, partnerName, now, giftsReceived, giftsSent, githubGifts, githubLoading, githubError,
    refreshGithub, db, markGithubRead, unreadGh,
  } = app;
  const [tab, setTab] = useState<'mine' | 'received'>('received');

  // GitHub Pages gifts are prepared by Hozy (the idkmate69 account): he curates them in "Mine",
  // Malak discovers them in "Received". Match by username so it works for cloud (uuid) accounts too.
  const ghForMe = user?.username === SEED_USERNAMES.hozy;
  const ghVisible = ghForMe ? tab === 'mine' : tab === 'received';

  if (!user || !partner) return null;

  const ghIsRead = (id: string) => !!db.githubRead[`${user.id}::${id}`];
  const list = tab === 'mine' ? giftsSent : giftsReceived;
  const unreadLocal = giftsReceived.filter((g) => !g.readAt).length;

  return (
    <div className="page" style={{ paddingBottom: 110 }}>
      <ScreenHeader title={t('giftsTitle')} sub={t('giftsSub')} onBell={onBell} emoji="🎁" />

      <div className="segmented seg-accent mt-3">
        <button className={tab === 'received' ? 'active' : ''} onClick={() => setTab('received')}>
          {t('giftsFromPartner', { name: partnerName })}
          {unreadLocal + unreadGh > 0 && tab !== 'received' && <span className="ms-1.5 text-[11px] opacity-80">({unreadLocal + unreadGh})</span>}
          {tab === 'received' && unreadLocal + unreadGh > 0 && (
            <span className="ms-1.5 inline-grid place-items-center min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-extrabold" style={{ background: 'rgba(255,255,255,.28)' }}>
              {unreadLocal + unreadGh}
            </span>
          )}
        </button>
        <button className={tab === 'mine' ? 'active' : ''} onClick={() => setTab('mine')}>
          {t('giftsMine')}
          {giftsSent.length > 0 && (
            <span className="ms-1.5 text-[11px] opacity-80">({giftsSent.length})</span>
          )}
        </button>
      </div>

      {/* GitHub gifts */}
      {ghVisible && (
        <section className="mt-5">
          <div className="card p-4" style={{ background: 'linear-gradient(160deg, #0f172a 0%, #1e293b 60%, #312e81 130%)', border: '1px solid rgba(255,255,255,.1)', color: '#fff' }}>
            <div className="flex items-center gap-2.5">
              <span className="w-10 h-10 rounded-[14px] grid place-items-center" style={{ background: 'rgba(255,255,255,.12)' }}>
                <GithubMark size={21} />
              </span>
              <div className="flex-1 min-w-0">
                <div className="font-extrabold text-[15px] leading-tight">{t('giftsGithubTitle')}</div>
                <div className="text-[11.5px] text-white/60 font-semibold mt-0.5 leading-5">{t('giftsGithubHint')}</div>
              </div>
              <button
                className="icon-btn"
                style={{ color: '#fff', background: 'rgba(255,255,255,.1)' }}
                onClick={refreshGithub}
                aria-label={t('giftsGithubRefresh')}
                title={t('giftsGithubRefresh')}
              >
                <RefreshCw size={17} className={githubLoading ? 'animate-spin-slow' : ''} />
              </button>
            </div>

            <div className="mt-3.5">
              {githubLoading && githubGifts.length === 0 && (
                <div className="flex items-center gap-2 text-[12.5px] text-white/70 font-semibold py-2">
                  <Loader2 size={15} className="animate-spin-slow" /> {t('giftsGithubLoading')}
                </div>
              )}
              {githubError && githubGifts.length === 0 && !githubLoading && (
                <div className="text-[12px] font-semibold text-rose-200 bg-rose-500/15 rounded-xl px-3 py-2">{t('giftsGithubError')}</div>
              )}
              {!githubLoading && !githubError && githubGifts.length === 0 && (
                <div className="text-[12.5px] text-white/65 font-semibold py-1 leading-6">✨ {t('giftsGithubNone')}</div>
              )}
              {githubGifts.length > 0 && (
                <div className="flex flex-col gap-2.5">
                  {githubGifts.map((g) => {
                    const unread = user.username !== SEED_USERNAMES.hozy && !ghIsRead(g.id);
                    return (
                      <button
                        key={g.id}
                        className="w-full text-start rounded-[20px] p-3.5 transition-transform active:scale-[.98] relative overflow-hidden"
                        style={{ background: 'rgba(255,255,255,.94)', color: '#0f172a', border: 0, boxShadow: '0 10px 26px rgba(0,0,0,.25)' }}
                        onClick={() => {
                          void markGithubRead(g.id);
                          onOpenGithubGift(g);
                        }}
                      >
                        <div className="flex items-center gap-3">
                          <span className="w-12 h-12 rounded-2xl grid place-items-center text-[24px] shrink-0" style={{ background: 'linear-gradient(140deg,#e0f2fe,#ede9fe)' }}>
                            {tplEmojiForRepo(g)}
                          </span>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="font-extrabold text-[14.5px] truncate">{g.title}</span>
                              {unread && <span className="shrink-0 px-2 py-0.5 rounded-full text-[10px] font-extrabold" style={{ background: '#ffe4ec', color: '#e11d5f' }}>{t('giftsUnread')}</span>}
                            </div>
                            <div className="text-[12px] text-slate-500 font-semibold line-clamp-2 leading-5 mt-0.5" style={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                              {g.description || g.repo}
                            </div>
                            <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                              <span className="text-[10.5px] font-extrabold px-2 py-0.5 rounded-full" style={{ background: '#eef2ff', color: '#4338ca' }}>{t('giftsGithubBadge')}</span>
                              <span className="text-[10.5px] font-bold text-slate-400" dir="ltr">{g.repo}</span>
                              <span className="text-[10.5px] font-semibold text-slate-400">{formatRelative(Date.parse(g.pushedAt), lang, now)}</span>
                            </div>
                          </div>
                          <span className="w-9 h-9 rounded-full grid place-items-center shrink-0" style={{ background: '#0f172a', color: '#fff' }}>
                            <ExternalLink size={15} />
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Local gifts */}
      <section className="mt-5">
        {list.length === 0 && (!ghVisible || githubGifts.length === 0) ? (
          <div className="card empty-state">
            <div className="empty-emoji">{tab === 'mine' ? '💝' : '💌'}</div>
            <div className="empty-title">{tab === 'mine' ? t('giftsEmptyMine') : t('giftsEmptyReceived')}</div>
            <div className="text-[12.5px] muted leading-6 max-w-[300px]">{tab === 'mine' ? t('giftsEmptyMineSub') : t('giftsEmptyReceivedSub')}</div>
            {tab === 'mine' && (
              <button className="btn btn-pink btn-sm mt-2.5" onClick={onCompose}><Gift size={15} /> {t('giftsNew')}</button>
            )}
          </div>
        ) : (
          list.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3.5">
              {list.map((g, i) => (
                <GiftCard key={g.id} g={g} index={i} meId={user.id} fromName={g.fromId === user.id ? t('homeYou') : partnerName} toName={g.toId === user.id ? t('homeYou') : partnerName} />
              ))}
            </div>
          )
        )}
      </section>

      <button className="fab" onClick={onCompose}>
        <Plus size={20} /> {t('giftsNew')}
      </button>
    </div>
  );

  function GiftCard({ g, index, meId, fromName, toName }: { g: GiftType; index: number; meId: string; fromName: string; toName: string }) {
    const tpl = templateMeta(g.type, g.template);
    const unread = g.toId === meId && !g.readAt;
    const mineSent = g.fromId === meId;
    return (
      <button className="gift-card text-start" style={{ animationDelay: `${Math.min(index, 8) * 45}ms` }} onClick={() => onOpenGift(g)}>
        <div className="gift-thumb" style={{ background: tpl.background, color: tpl.ink }}>
          {unread && <span className="gift-unread-dot">{t('giftsUnread')}</span>}
          <span className="gift-deco" style={{ top: -4, insetInlineEnd: 10, transform: 'rotate(14deg)', fontSize: 64 }}>{tpl.deco[1]}</span>
          <span className="gift-deco" style={{ bottom: -10, insetInlineStart: -6, transform: 'rotate(-14deg)', fontSize: 84 }}>{tpl.deco[2]}</span>
          <span className="gift-deco" style={{ top: 40, insetInlineStart: 18, fontSize: 30, transform: 'rotate(8deg)' }}>{tpl.deco[3]}</span>
          <span className="gift-emoji">{tpl.emoji}</span>
          <div className="flex items-center gap-2 relative z-[1]">
            <span className="text-[10.5px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full" style={{ background: 'rgba(255,255,255,.22)', backdropFilter: 'blur(6px)' }}>
              {templateName(tpl, lang)}
            </span>
            {g.media && g.media.length > 0 && (
              <span className="text-[10.5px] font-extrabold px-2 py-0.5 rounded-full" style={{ background: 'rgba(0,0,0,.16)' }}>
                {g.media.length} 📎
              </span>
            )}
          </div>
        </div>
        <div className="gift-body">
          <div className="gift-title">{g.title}</div>
          <div className="gift-snippet">{g.message}</div>
          <div className="flex items-center justify-between gap-2 mt-2 pt-2" style={{ borderTop: '1px solid var(--line)' }}>
            <span className="text-[11px] font-bold sub truncate">
              {t('giftsFrom', { name: fromName })} <span className="muted">→</span> {t('giftsTo', { name: toName })}
            </span>
            <span className="text-[10.5px] muted font-semibold shrink-0">{formatRelative(g.createdAt, lang, now)}</span>
          </div>
          {mineSent && (
            <div className="flex items-center gap-1.5 text-[10.5px] font-extrabold" style={{ color: g.readAt ? 'var(--accent-2)' : 'var(--ink-3)' }}>
              <Sparkles size={11} /> {g.readAt ? t('msgRead') : t('msgSent')}
            </div>
          )}
        </div>
      </button>
    );
  }
}

function tplEmojiForRepo(g: GitHubGift): string {
  const s = `${g.title} ${g.description}`.toLowerCase();
  if (/love|heart|قلب|حب/.test(s)) return '💖';
  if (/birthday|cake|عيد|ميلاد/.test(s)) return '🎂';
  if (/rose|flower|ورد|زهر/.test(s)) return '🌹';
  if (/star|moon|نجم|قمر/.test(s)) return '🌟';
  if (/surprise|mystery|مفاجأ/.test(s)) return '🎀';
  return '🎁';
}
