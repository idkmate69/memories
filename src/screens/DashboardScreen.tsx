import { useMemo, useState } from 'react';
import { CheckCircle2, Flag, Globe2, Loader2, ShieldCheck, Trash2 } from 'lucide-react';
import { useApp } from '../store/AppContext';
import { useI18n, type TranslationKey } from '../i18n';
import { ScreenHeader } from '../components/ScreenHeader';
import { StickerMedia } from '../components/StickerMedia';
import { cx } from '../lib/utils';
import { formatRelative } from '../lib/format';
import { STICKER_REASON_KEYS } from '../lib/stickers';
import type { Report, ReportTargetType } from '../backend/types';

interface Props {
  onBell: () => void;
}

type Cat = 'stickers' | 'messages' | 'gifts' | 'accounts';

const CATS: Array<{ id: Cat; labelKey: TranslationKey }> = [
  { id: 'stickers', labelKey: 'dashTabStickers' },
  { id: 'messages', labelKey: 'dashTabMessages' },
  { id: 'gifts', labelKey: 'dashTabGifts' },
  { id: 'accounts', labelKey: 'dashTabAccounts' },
];

export function DashboardScreen({ onBell }: Props) {
  const { t, lang } = useI18n();
  const { user, db, now, dismissReport, removeReportedSticker, toast } = useApp();
  const [cat, setCat] = useState<Cat>('stickers');
  const [filter, setFilter] = useState<'open' | 'all'>('open');
  const [busyId, setBusyId] = useState<string | null>(null);

  const stickerReports = useMemo(() => {
    const all = db.reports.filter((r) => r.targetType === 'sticker');
    all.sort((a, b) => {
      const aOpen = a.status === 'open' ? 0 : 1;
      const bOpen = b.status === 'open' ? 0 : 1;
      if (aOpen !== bOpen) return aOpen - bOpen;
      return b.createdAt - a.createdAt;
    });
    return all;
  }, [db.reports]);

  const openCount = useMemo(() => stickerReports.filter((r) => r.status === 'open').length, [stickerReports]);
  const shown = useMemo(
    () => (filter === 'open' ? stickerReports.filter((r) => r.status === 'open') : stickerReports),
    [stickerReports, filter]
  );

  const userName = (id?: string) => {
    if (!id) return '—';
    const u = db.users.find((x) => x.id === id);
    return u ? `${u.nickname} (@${u.username})` : '—';
  };

  if (!user?.isAdmin) {
    return (
      <div className="page">
        <ScreenHeader title={t('dashTitle')} sub={t('dashSub')} emoji="🛡️" onBell={onBell} />
        <div className="card empty-state mt-4">
          <div className="empty-emoji">🔒</div>
          <div className="empty-title">{t('dashAdminOnly')}</div>
        </div>
      </div>
    );
  }

  const act = async (r: Report, kind: 'dismiss' | 'remove') => {
    if (busyId) return;
    setBusyId(r.id);
    try {
      if (kind === 'dismiss') {
        await dismissReport(r.id);
        toast(t('dashDismissedToast'), '✅');
      } else {
        await removeReportedSticker(r.id);
        toast(t('dashRemovedToast'), '🗑️');
      }
    } catch {
      toast(t('uploadFailed'), '⚠️');
    } finally {
      setBusyId(null);
    }
  };

  const soonCards: Array<{ key: TranslationKey; emoji: string }> = [
    { key: 'dashSoonMembers', emoji: '👥' },
    { key: 'dashSoonLog', emoji: '📜' },
    { key: 'dashSoonStats', emoji: '📊' },
  ];

  const tabLabel = (id: ReportTargetType | Cat) => {
    const found = CATS.find((c) => c.id === id);
    return found ? t(found.labelKey) : '';
  };

  return (
    <div className="page">
      <ScreenHeader title={t('dashTitle')} sub={t('dashSub')} emoji="🛡️" onBell={onBell} />

      <div className="mt-4 flex flex-col gap-4">
        {/* Reports */}
        <section className="card p-4 sm:p-5">
          <div className="flex items-center gap-2.5 mb-4 flex-wrap">
            <span className="row-icon" style={{ background: 'var(--accent-soft)', color: 'var(--accent-2)' }}>
              <ShieldCheck size={19} />
            </span>
            <h2 className="section-title flex-1">{t('dashReports')}</h2>
            <span className="pill" style={{ background: openCount > 0 ? 'var(--danger-soft)' : 'var(--surface-2)', color: openCount > 0 ? 'var(--danger)' : 'var(--ink-2)' }} data-testid="dash-open-count">
              {t('dashOpenCount', { n: openCount })}
            </span>
          </div>

          {/* category tabs */}
          <div className="flex gap-1.5 overflow-x-auto thin-scroll pb-1" role="tablist" aria-label={t('dashReports')}>
            {CATS.map((c) => (
              <button
                key={c.id}
                type="button"
                role="tab"
                aria-selected={cat === c.id}
                data-testid={`dash-cat-${c.id}`}
                className={cx('btn btn-sm shrink-0', cat === c.id ? 'btn-primary' : 'btn-ghost')}
                style={{ borderRadius: 14, padding: '8px 14px' }}
                onClick={() => setCat(c.id)}
              >
                {t(c.labelKey)}
              </button>
            ))}
          </div>

          {cat !== 'stickers' ? (
            <div className="empty-state mt-4 rounded-[22px] py-10" style={{ background: 'var(--surface-2)', border: '1px dashed var(--line-2)' }} data-testid="dash-soon-cat">
              <div className="empty-emoji">🚧</div>
              <div className="flex items-center gap-2 justify-center">
                <span className="pill pill-accent">{t('dashSoon')}</span>
              </div>
              <div className="empty-title mt-2">{tabLabel(cat)}</div>
              <div className="text-[12.5px] muted leading-6 max-w-[360px] mx-auto">{t('dashSoonReports', { name: tabLabel(cat) })}</div>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between gap-2 mt-3.5 mb-3">
                <div className="segmented" style={{ maxWidth: 240, flex: 1 }}>
                  <button type="button" className={filter === 'open' ? 'active' : ''} onClick={() => setFilter('open')}>
                    {t('dashFilterOpen')} ({openCount})
                  </button>
                  <button type="button" className={filter === 'all' ? 'active' : ''} onClick={() => setFilter('all')}>
                    {t('dashFilterAll')} ({stickerReports.length})
                  </button>
                </div>
              </div>

              {shown.length === 0 ? (
                <div className="empty-state rounded-[22px] py-10" style={{ background: 'var(--surface-2)' }} data-testid="dash-empty">
                  <div className="empty-emoji">🕊️</div>
                  <div className="empty-title">{t('dashEmpty')}</div>
                  <div className="text-[12.5px] muted leading-6 max-w-[360px] mx-auto">{t('dashEmptySub')}</div>
                </div>
              ) : (
                <div className="flex flex-col gap-3" data-testid="dash-report-list">
                  {shown.map((r) => {
                    const live = db.stickers.find((s) => s.id === r.targetId);
                    const snapMedia = r.stickerMedia || live?.media;
                    const snapKind = r.stickerKind || live?.kind || 'image';
                    const statusKey: TranslationKey = r.status === 'open' ? 'dashStatusOpen' : r.status === 'dismissed' ? 'dashStatusDismissed' : 'dashStatusRemoved';
                    const statusStyle =
                      r.status === 'open'
                        ? { background: 'var(--danger-soft)', color: 'var(--danger)' }
                        : r.status === 'dismissed'
                          ? { background: 'var(--surface-3)', color: 'var(--ink-2)' }
                          : { background: 'var(--surface-3)', color: 'var(--ink-2)' };
                    const remain = Math.ceil((r.hideAt - now) / 1000);
                    const isBusy = busyId === r.id;
                    return (
                      <article key={r.id} className="rounded-[22px] p-3.5" style={{ background: 'var(--surface-2)', border: '1px solid var(--line)' }} data-testid="dash-report" data-report-id={r.id}>
                        <div className="flex items-center gap-2 flex-wrap mb-3">
                          <span className="pill" style={statusStyle}>{t(statusKey)}</span>
                          <span className="pill">{t(STICKER_REASON_KEYS[r.reason])}</span>
                          <span className="text-[11.5px] muted font-semibold ms-auto">{formatRelative(r.createdAt, lang, now)}</span>
                        </div>

                        <div className="flex gap-3 items-start">
                          <div className="checker rounded-[16px] w-[72px] h-[72px] shrink-0 grid place-items-center p-1.5 overflow-hidden" style={{ border: '1px solid var(--line)' }}>
                            {snapMedia ? (
                              <StickerMedia media={snapMedia} kind={snapKind} mime={snapKind === 'video' ? 'video/webm' : snapKind === 'gif' ? 'image/gif' : 'image/png'} style={{ maxWidth: '100%', maxHeight: '100%' }} />
                            ) : (
                              <span className="text-[22px]">🖼️</span>
                            )}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="text-[14px] font-extrabold truncate">{r.stickerName || live?.name || '—'}</div>
                            <div className="text-[11.5px] muted font-semibold leading-5">
                              {t('dashOwner')}: {userName(r.targetOwnerId ?? live?.ownerId)}
                            </div>
                            <div className="text-[11.5px] muted font-semibold leading-5">
                              {t('dashReporter')}: {userName(r.reporterId)}
                            </div>
                            <div className="flex items-center gap-1.5 flex-wrap mt-1.5">
                              {live && live.isPublic ? (
                                <span className="pill pill-ok"><Globe2 size={11} /> {t('stkPublishedBadge')}</span>
                              ) : (
                                <span className="pill">{t('dashStickerGone')}</span>
                              )}
                              {r.status === 'open' && (
                                <span className="text-[11px] font-bold" style={{ color: remain > 0 ? 'var(--warn)' : 'var(--ink-2)' }}>
                                  {remain > 0 ? t('dashHideIn', { s: remain }) : t('dashHiddenFromReporter')}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        {r.details && (
                          <div className="mt-3 rounded-[14px] px-3 py-2 text-[12.5px] font-semibold leading-6" style={{ background: 'var(--surface)', border: '1px solid var(--line)' }}>
                            {r.details}
                          </div>
                        )}

                        {r.status === 'open' ? (
                          <div className="flex flex-col sm:flex-row gap-2 mt-3.5">
                            <button type="button" className="btn btn-ghost btn-sm flex-1" disabled={!!busyId} onClick={() => void act(r, 'dismiss')} data-testid="dash-dismiss">
                              {isBusy ? <Loader2 size={15} className="animate-spin-slow" /> : <CheckCircle2 size={15} />} {t('dashDismiss')}
                            </button>
                            <button type="button" className="btn btn-danger btn-sm flex-1" disabled={!!busyId} onClick={() => void act(r, 'remove')} data-testid="dash-remove">
                              {isBusy ? <Loader2 size={15} className="animate-spin-slow" /> : <Trash2 size={15} />} {t('dashRemove')}
                            </button>
                          </div>
                        ) : (
                          <div className="mt-3 flex items-center gap-1.5 text-[11.5px] muted font-semibold">
                            <Flag size={12} /> {t(statusKey)}
                            {r.resolvedAt ? ` · ${formatRelative(r.resolvedAt, lang, now)}` : ''}
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </section>

        {/* more sections — coming soon */}
        <section>
          <h2 className="section-title mb-3">{t('dashMore')}</h2>
          <div className="grid sm:grid-cols-3 gap-3">
            {soonCards.map((c) => (
              <div key={c.key} className="card p-4" style={{ opacity: 0.9 }} data-testid="dash-soon-card">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[24px]">{c.emoji}</span>
                  <span className="pill pill-accent">{t('dashSoon')}</span>
                </div>
                <div className="text-[13.5px] font-extrabold">{t(c.key)}</div>
                <div className="text-[11.5px] muted font-semibold leading-5 mt-1">{t('dashSoonBody', { name: t(c.key) })}</div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
