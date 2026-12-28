import { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  BellRing,
  CheckCheck,
  ChevronRight,
  Gift,
  Image as ImageIcon,
  MessageCircle,
  Monitor,
  Smartphone,
  Sparkles,
  Trash2,
  Volume2,
  Wifi,
} from 'lucide-react';
import { useApp } from '../store/AppContext';
import { useI18n, type TranslationKey } from '../i18n';
import { describeNotification } from '../lib/notificationsText';
import { formatRelative } from '../lib/format';
import { cx } from '../lib/utils';
import type { NotificationKind, NotificationPrefs } from '../backend/types';

interface Props {
  onClose: () => void;
}

const PREFS: Array<{
  key: keyof NotificationPrefs;
  titleKey: TranslationKey;
  descKey: TranslationKey;
  icon: typeof Bell;
  color: string;
}> = [
  { key: 'message', titleKey: 'notifTypeMessage', descKey: 'notifTypeMessageDesc', icon: MessageCircle, color: '#0ea5e9' },
  { key: 'media', titleKey: 'notifTypeMedia', descKey: 'notifTypeMediaDesc', icon: ImageIcon, color: '#8b5cf6' },
  { key: 'gift', titleKey: 'notifTypeGift', descKey: 'notifTypeGiftDesc', icon: Gift, color: '#ec4899' },
  { key: 'surprise', titleKey: 'notifTypeSurprise', descKey: 'notifTypeSurpriseDesc', icon: Sparkles, color: '#f59e0b' },
  { key: 'online', titleKey: 'notifTypeOnline', descKey: 'notifTypeOnlineDesc', icon: Wifi, color: '#22c55e' },
];

function kindIcon(kind: NotificationKind) {
  switch (kind) {
    case 'message': return <MessageCircle size={17} />;
    case 'media': return <ImageIcon size={17} />;
    case 'gift': return <Gift size={17} />;
    case 'surprise': return <Sparkles size={17} />;
    case 'online': return <Wifi size={17} />;
    default: return <Bell size={17} />;
  }
}

function kindColor(kind: NotificationKind): string {
  switch (kind) {
    case 'message': return '#0ea5e9';
    case 'media': return '#8b5cf6';
    case 'gift': return '#ec4899';
    case 'surprise': return '#f59e0b';
    case 'online': return '#22c55e';
    default: return '#0ea5e9';
  }
}

export function NotificationsScreen({ onClose }: Props) {
  const { t, lang } = useI18n();
  const app = useApp();
  const {
    user, partner, partnerName, settings, updateSettings, notifications, db, now, deviceId,
    markNotificationRead, markAllNotificationsRead, clearNotifications,
    setDevicePush, playTestNotification, setTab, toast,
  } = app;

  const [permission, setPermission] = useState<NotificationPermission | 'unsupported'>(() => {
    if (typeof Notification === 'undefined') return 'unsupported';
    return Notification.permission;
  });
  const [pushBusy, setPushBusy] = useState(false);
  const [tab, setTabState] = useState<'list' | 'settings'>('list');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = ''; };
  }, []);

  const myDevices = useMemo(
    () => db.devices.filter((d) => d.userId === user?.id).sort((a, b) => Number(b.id === deviceId) - Number(a.id === deviceId)),
    [db.devices, user?.id, deviceId]
  );

  if (!user) return null;

  const unread = notifications.filter((n) => !n.readAt).length;
  const actorName = (actorId?: string) => {
    if (!actorId) return 'Memories';
    if (actorId === user.id) return user.nickname;
    return partnerName;
  };

  const setPref = (key: keyof NotificationPrefs, value: boolean) => {
    void updateSettings((s) => ({ ...s, notifications: { ...s.notifications, [key]: value } }));
  };

  const enableBrowser = async () => {
    if (typeof Notification === 'undefined') {
      toast(t('notifBrowserUnsupported'), '🔔');
      return;
    }
    setPushBusy(true);
    try {
      const res = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
      setPermission(res);
      if (res === 'granted') {
        await setDevicePush(true);
        toast(t('notifBrowserEnabled'), '🔔');
      } else {
        await setDevicePush(false);
        toast(t('notifBrowserDenied'), '🔕');
      }
    } catch {
      toast(t('notifBrowserUnsupported'), '🔕');
    } finally {
      setPushBusy(false);
    }
  };

  const openNotification = async (id: string, kind: NotificationKind, read: boolean) => {
    if (!read) await markNotificationRead(id);
    if (kind === 'gift' || kind === 'surprise') {
      onClose();
      setTab('gifts');
    } else if (kind === 'message' || kind === 'media') {
      onClose();
      setTab('chat');
    }
  };

  return (
    <div className="overlay-page" style={{ zIndex: 56 }}>
      <div className="overlay-inner">
        <div className="topbar" style={{ paddingInline: 16 }}>
          <button className="icon-btn" onClick={onClose} aria-label={t('close')}>
            <ChevronRight size={23} className="ltr:rotate-180" />
          </button>
          <div className="flex-1 min-w-0">
            <div className="topbar-title flex items-center gap-2">
              <Bell size={19} style={{ color: 'var(--accent-2)' }} />
              {t('notifTitle')}
            </div>
            <div className="topbar-sub">{unread > 0 ? `${unread} ${lang === 'ar' ? 'غير مقروء' : 'unread'}` : t('notifSettingsSub')}</div>
          </div>
          {unread > 0 && (
            <button className="btn btn-soft btn-sm" onClick={() => void markAllNotificationsRead()}>
              <CheckCheck size={15} /> {t('notifMarkAll')}
            </button>
          )}
        </div>

        <div className="px-4 pt-3">
          <div className="segmented">
            <button className={tab === 'list' ? 'active' : ''} onClick={() => setTabState('list')}>
              {t('notifTitle')}{unread > 0 ? ` (${unread})` : ''}
            </button>
            <button className={tab === 'settings' ? 'active' : ''} onClick={() => setTabState('settings')}>
              {t('notifSettings')}
            </button>
          </div>
        </div>

        {tab === 'list' ? (
          <div className="px-4 pt-4 pb-4">
            {notifications.length === 0 ? (
              <div className="card empty-state">
                <div className="empty-emoji">🔔</div>
                <div className="empty-title">{t('notifEmpty')}</div>
                <div className="text-[12.5px] muted leading-6 max-w-[280px]">{t('notifEmptySub')}</div>
              </div>
            ) : (
              <>
                <div className="flex flex-col gap-2">
                  {notifications.map((n) => {
                    const txt = describeNotification(n, actorName(n.actorId), t);
                    const color = kindColor(n.kind);
                    return (
                      <button
                        key={n.id}
                        className={cx('w-full text-start flex items-start gap-3 p-3.5 rounded-[22px] transition-transform active:scale-[.99]')}
                        style={{
                          background: n.readAt ? 'var(--surface)' : 'color-mix(in srgb, var(--accent-soft) 60%, var(--surface))',
                          border: `1px solid ${n.readAt ? 'var(--line)' : 'color-mix(in srgb, var(--accent) 35%, transparent)'}`,
                          boxShadow: 'var(--shadow-sm)',
                        }}
                        onClick={() => void openNotification(n.id, n.kind, !!n.readAt)}
                      >
                        <span
                          className="row-icon shrink-0"
                          style={{ background: `${color}1c`, color }}
                        >
                          {kindIcon(n.kind)}
                        </span>
                        <span className="flex-1 min-w-0">
                          <span className="flex items-center gap-2">
                            <span className="text-[13.5px] font-extrabold leading-5 truncate flex-1">{txt.emoji} {txt.title}</span>
                            {!n.readAt && <span className="w-2 h-2 rounded-full shrink-0" style={{ background: 'var(--pink)' }} />}
                          </span>
                          {txt.body && <span className="block text-[12.5px] sub leading-5 mt-0.5 break-words" style={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{txt.body}</span>}
                          <span className="block text-[10.5px] muted font-semibold mt-1">{formatRelative(n.createdAt, lang, now)}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
                <button
                  className="btn btn-ghost btn-sm mt-4 mx-auto flex"
                  onClick={async () => {
                    await clearNotifications();
                    toast(t('notifTitle'), '🧹');
                  }}
                >
                  <Trash2 size={14} /> {t('clearAll')}
                </button>
              </>
            )}
          </div>
        ) : (
          <div className="px-4 pt-4 pb-8 flex flex-col gap-4">
            {/* device notifications */}
            <section className="card p-4">
              <div className="eyebrow mb-2">{t('notifDevices')}</div>

              <div className="flex items-center gap-3">
                <span className="w-11 h-11 rounded-[16px] grid place-items-center text-white shrink-0" style={{ background: 'linear-gradient(135deg,#0ea5e9,#6366f1)' }}>
                  <BellRing size={21} />
                </span>
                <div className="flex-1 min-w-0">
                  <div className="text-[14px] font-extrabold">{t('notifThisDevice')}</div>
                  <div className="text-[11.5px] muted font-semibold">
                    {permission === 'granted' && settings.notifications && myDevices.find((d) => d.id === deviceId && d.push)
                      ? t('notifDevicePushOn')
                      : t('notifDevicePushOff')}
                  </div>
                </div>
                <button
                  className="btn btn-primary btn-sm"
                  onClick={() => void enableBrowser()}
                  disabled={pushBusy || permission === 'granted' || permission === 'unsupported'}
                >
                  {permission === 'granted' ? '✓' : t('notifEnableBrowser')}
                </button>
              </div>

              {permission === 'denied' && (
                <div className="mt-3 text-[12px] font-bold px-3 py-2.5 rounded-2xl" style={{ background: 'var(--danger-soft)', color: 'var(--danger)' }}>
                  {t('notifBrowserDenied')}
                </div>
              )}
              {permission === 'unsupported' && (
                <div className="mt-3 text-[12px] font-bold px-3 py-2.5 rounded-2xl" style={{ background: 'var(--surface-2)', color: 'var(--ink-2)' }}>
                  {t('notifBrowserUnsupported')}
                </div>
              )}

              <button className="btn btn-ghost w-full mt-3.5" onClick={playTestNotification}>
                <Bell size={16} /> {t('notifTest')}
              </button>

              <div className="mt-3 text-[11.5px] muted font-semibold leading-5 rounded-2xl px-3.5 py-3" style={{ background: 'var(--surface-2)', border: '1px dashed var(--line-2)' }}>
                {t('notifPushNote')}
              </div>

              {myDevices.length > 0 && (
                <div className="mt-4">
                  <div className="label">{t('notifDevices')}</div>
                  <div className="flex flex-col gap-2">
                    {myDevices.map((d) => (
                      <div key={d.id} className="flex items-center gap-3 px-3.5 py-2.5 rounded-[16px]" style={{ background: 'var(--surface-2)', border: '1px solid var(--line)' }}>
                        <span className="muted">{/phone|android|ios/i.test(d.platform + d.name) ? <Smartphone size={18} /> : <Monitor size={18} />}</span>
                        <div className="flex-1 min-w-0">
                          <div className="text-[13px] font-bold truncate">{d.name}{d.id === deviceId ? ` · ${t('notifThisDevice')}` : ''}</div>
                          <div className="text-[10.5px] muted font-semibold">{d.platform} · {formatRelative(d.lastSeenAt, lang, now)}</div>
                        </div>
                        <span className={cx('pill', d.push && 'pill-ok')} style={{ fontSize: 10.5 }}>{d.push ? 'On' : 'Off'}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>

            {/* per type toggles */}
            <section className="card p-4">
              <div className="eyebrow mb-1">{t('notifSettings')}</div>
              <div className="text-[12px] sub font-semibold leading-5 mb-2">{t('notifSettingsSub')}</div>
              {PREFS.map((p) => {
                const Icon = p.icon;
                const on = !!settings.notifications[p.key];
                return (
                  <div key={p.key} className="toggle-row">
                    <span className="row-icon" style={{ background: `${p.color}1c`, color: p.color }}><Icon size={19} /></span>
                    <div className="flex-1 min-w-0">
                      <div className="text-[13.5px] font-extrabold leading-5">{t(p.titleKey, { name: partnerName })}</div>
                      <div className="text-[11.5px] muted font-semibold leading-5">{t(p.descKey, { name: partnerName })}</div>
                    </div>
                    <button
                      className={cx('switch', on && 'on')}
                      role="switch"
                      aria-checked={on}
                      aria-label={t(p.titleKey, { name: partnerName })}
                      onClick={() => setPref(p.key, !on)}
                    />
                  </div>
                );
              })}
              <div className="toggle-row">
                <span className="row-icon" style={{ background: 'rgba(245,158,11,.14)', color: '#f59e0b' }}><Volume2 size={19} /></span>
                <div className="flex-1 min-w-0">
                  <div className="text-[13.5px] font-extrabold leading-5">{t('notifSound')}</div>
                  <div className="text-[11.5px] muted font-semibold leading-5">{t('notifSoundDesc')}</div>
                </div>
                <button
                  className={cx('switch', settings.notifications.sound && 'on')}
                  role="switch"
                  aria-checked={settings.notifications.sound}
                  aria-label={t('notifSound')}
                  onClick={() => setPref('sound', !settings.notifications.sound)}
                />
              </div>
            </section>
            <div className="text-center text-[11.5px] muted font-semibold">{partner ? `${partner.avatar.startsWith('data:') || partner.avatar.startsWith('http') ? '' : partner.avatar} ${partnerName}` : ''}</div>
          </div>
        )}
      </div>
    </div>
  );
}
