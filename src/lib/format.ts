import { translate, type TranslationKey } from '../i18n';
import type { Lang, User, UserSettings, NotificationPrefs, ChatPrefs } from '../backend/types';

export const DEFAULT_BUBBLE = '#0fb5d6';

export function defaultChatPrefs(): ChatPrefs {
  return { bgColor: '', bubbleColor: DEFAULT_BUBBLE, bgBlur: 35 };
}

export function defaultNotificationPrefs(): NotificationPrefs {
  return { message: true, media: true, gift: true, surprise: true, online: true, sound: true };
}

export function defaultSettings(lang: Lang = 'ar'): UserSettings {
  return {
    lang,
    theme: 'light',
    chat: defaultChatPrefs(),
    notifications: defaultNotificationPrefs(),
  };
}

export function formatRelative(ts: number | null | undefined, lang: Lang, now = Date.now()): string {
  if (!ts) return translate(lang, 'lastSeenDate', { date: '—' });
  const diff = Math.max(0, now - ts);
  const min = Math.floor(diff / 60000);
  if (min < 1) return translate(lang, 'lastSeenJust');
  if (min < 60) return translate(lang, 'lastSeenMin', { n: min });
  const hours = Math.floor(min / 60);
  if (hours < 24) return translate(lang, 'lastSeenHour', { n: hours });
  const days = Math.floor(hours / 24);
  if (days < 7) return translate(lang, 'lastSeenDay', { n: days });
  return translate(lang, 'lastSeenDate', { date: formatDate(ts, lang) });
}

export function formatTime(ts: number, lang: Lang): string {
  try {
    return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-SA-u-nu-latn' : 'en-US', {
      hour: 'numeric',
      minute: '2-digit',
    }).format(new Date(ts));
  } catch {
    const d = new Date(ts);
    return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
  }
}

export function formatDate(ts: number, lang: Lang): string {
  try {
    return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-SA-u-nu-latn-ca-gregory' : 'en-US', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(new Date(ts));
  } catch {
    return new Date(ts).toLocaleDateString();
  }
}

export function formatDayLabel(ts: number, lang: Lang, now = Date.now()): string {
  const a = new Date(ts);
  const b = new Date(now);
  const sameDay = a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  if (sameDay) return translate(lang, 'msgToday');
  const y = new Date(now - 86400000);
  if (a.getFullYear() === y.getFullYear() && a.getMonth() === y.getMonth() && a.getDate() === y.getDate()) {
    return translate(lang, 'msgYesterday');
  }
  return formatDate(ts, lang);
}

export function displayName(user: User | undefined | null, override?: string): string {
  if (!user) return '';
  return override?.trim() || user.nickname || user.username;
}

export function partnerNameFor(
  partner: User | undefined | null,
  settings: UserSettings | undefined,
  me?: User | undefined | null,
  key: TranslationKey = 'giftsFromPartner'
): string {
  // If `me` is provided, `partner` is from my perspective, so my own settings govern the override.
  const name = displayName(partner, settings?.partnerNickname);
  return translate(settings?.lang ?? 'ar', key, { name });
}

/** Keys that describe notification types, used by the settings screen. */
export const NOTIFICATION_KINDS = ['message', 'media', 'gift', 'surprise', 'online'] as const;
