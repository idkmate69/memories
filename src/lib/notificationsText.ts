import type { AppNotification } from '../backend/types';
import type { TranslationKey } from '../i18n';

type T = (key: TranslationKey, vars?: Record<string, string | number>) => string;

export interface NotificationText {
  title: string;
  body: string;
  emoji: string;
}

const MEDIA_KEYS: Record<string, TranslationKey> = {
  image: 'msgImage',
  video: 'msgVideo',
  file: 'msgFile',
  voice: 'msgVoice',
  sticker: 'msgSticker',
};

export function describeNotification(
  n: AppNotification,
  actorName: string,
  t: T
): NotificationText {
  switch (n.kind) {
    case 'message':
      return {
        title: t('notifNewMessageTitle', { name: actorName }),
        body: n.preview || '',
        emoji: '💬',
      };
    case 'media': {
      const kindKey = MEDIA_KEYS[n.metaKind || 'image'] ?? 'msgImage';
      const body = n.preview || '';
      return {
        title: t('notifNewMediaTitle', { name: actorName, kind: t(kindKey) }),
        body,
        emoji: n.metaKind === 'voice' ? '🎙️' : n.metaKind === 'video' ? '🎬' : n.metaKind === 'file' ? '📎' : n.metaKind === 'sticker' ? '💟' : '🖼️',
      };
    }
    case 'gift':
      return {
        title: t('notifNewGiftTitle', { name: actorName }),
        body: n.preview || t('notifNewGiftBody'),
        emoji: '🎁',
      };
    case 'surprise':
      return {
        title: t('notifNewSurpriseTitle', { name: actorName }),
        body: n.preview || t('notifNewSurpriseBody'),
        emoji: '🎀',
      };
    case 'online':
      return {
        title: t('notifOnlineTitle', { name: actorName }),
        body: t('notifOnlineBody'),
        emoji: '🟢',
      };
    case 'system':
    default:
      return { title: n.title || 'Memories', body: n.body || '', emoji: '✨' };
  }
}
