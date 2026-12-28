import { describe, expect, it } from 'vitest';
import { bytes, clamp, hexToRgb, isBigEmoji, isLightColor, seconds, shade } from './utils';
import { describeNotification } from './notificationsText';
import { displayName, formatRelative, partnerNameFor, defaultSettings } from './format';
import { translate } from '../i18n';
import type { AppNotification, User } from '../backend/types';

describe('isBigEmoji', () => {
  it('accepts one to three standalone emoji', () => {
    expect(isBigEmoji('❤️')).toBe(true);
    expect(isBigEmoji('🥺😍')).toBe(true);
    expect(isBigEmoji(' ❤️ 🥺 😍 ')).toBe(true);
    expect(isBigEmoji('👨‍👩‍👧')).toBe(true);
    expect(isBigEmoji('1️⃣2️⃣3️⃣')).toBe(true);
  });

  it('rejects text, letters, digits and empty input', () => {
    expect(isBigEmoji('')).toBe(false);
    expect(isBigEmoji('   ')).toBe(false);
    expect(isBigEmoji('hello ❤️')).toBe(false);
    expect(isBigEmoji('مرحبا')).toBe(false);
    expect(isBigEmoji('❤️❤️❤️❤️')).toBe(false);
    expect(isBigEmoji('123')).toBe(false);
  });
});

describe('color helpers', () => {
  it('parses hex colors including short form', () => {
    expect(hexToRgb('#0fb5d6')).toEqual([15, 181, 214]);
    expect(hexToRgb('#fff')).toEqual([255, 255, 255]);
    expect(hexToRgb('zzz')).toEqual([15, 181, 214]);
  });

  it('detects light colors and shades them safely', () => {
    expect(isLightColor('#ffffff')).toBe(true);
    expect(isLightColor('#0fb5d6')).toBe(false);
    expect(shade('#000000', 16)).toBe('#101010');
    expect(shade('#ffffff', 50)).toBe('#ffffff');
  });
});

describe('misc formatting', () => {
  it('formats bytes and durations', () => {
    expect(bytes(0)).toBe('');
    expect(bytes(512)).toBe('512 B');
    expect(bytes(2048)).toBe('2.0 KB');
    expect(bytes(5 * 1024 * 1024)).toBe('5.0 MB');
    expect(seconds(65.4)).toBe('1:05');
    expect(seconds(-3)).toBe('0:00');
    expect(clamp(12, 0, 10)).toBe(10);
    expect(clamp(-1, 0, 10)).toBe(0);
  });

  it('picks partner display names with optional alias', () => {
    const malak = { id: 'malak', username: 'malak', nickname: 'Malak' } as User;
    expect(displayName(malak)).toBe('Malak');
    expect(displayName(malak, '  أميرتي ')).toBe('أميرتي');
    expect(displayName(malak, '   ')).toBe('Malak');
    expect(partnerNameFor(malak, defaultSettings('ar'))).toContain('Malak');
    expect(partnerNameFor(malak, { ...defaultSettings('en'), partnerNickname: 'My Love' })).toBe('From My Love');
  });
});

describe('describeNotification', () => {
  const base: Omit<AppNotification, 'kind'> = {
    id: 'n1',
    userId: 'hozy',
    actorId: 'malak',
    createdAt: 1,
    readAt: null,
  };
  const tAr = (key: Parameters<typeof translate>[1], vars?: Record<string, string | number>) => translate('ar', key, vars);

  it('describes text messages with sender and preview', () => {
    const n: AppNotification = { ...base, kind: 'message', preview: 'وحشتني' };
    const out = describeNotification(n, 'Malak', tAr);
    expect(out.title).toContain('Malak');
    expect(out.body).toBe('وحشتني');
    expect(out.emoji).toBe('💬');
  });

  it('describes media kinds with the right emoji and label', () => {
    const voice: AppNotification = { ...base, kind: 'media', metaKind: 'voice', preview: '0:07' };
    const out = describeNotification(voice, 'Malak', tAr);
    expect(out.emoji).toBe('🎙️');
    expect(out.title).toContain(translate('ar', 'msgVoice'));
    expect(out.title).toContain('Malak');

    const sticker: AppNotification = { ...base, kind: 'media', metaKind: 'sticker' };
    expect(describeNotification(sticker, 'Malak', tAr).emoji).toBe('💟');
    const video: AppNotification = { ...base, kind: 'media', metaKind: 'video', preview: 'clip.mp4' };
    expect(describeNotification(video, 'Malak', tAr).emoji).toBe('🎬');
    const file: AppNotification = { ...base, kind: 'media', metaKind: 'file', preview: 'a.pdf' };
    expect(describeNotification(file, 'Malak', tAr).emoji).toBe('📎');
    const image: AppNotification = { ...base, kind: 'media', metaKind: 'image' };
    expect(describeNotification(image, 'Malak', tAr).emoji).toBe('🖼️');
  });

  it('describes gifts, surprises, online and system events', () => {
    expect(describeNotification({ ...base, kind: 'gift', preview: 'وردة' }, 'Hozy', tAr).emoji).toBe('🎁');
    const surprise = describeNotification({ ...base, kind: 'surprise' }, 'Hozy', tAr);
    expect(surprise.emoji).toBe('🎀');
    expect(surprise.body.length).toBeGreaterThan(0);
    expect(describeNotification({ ...base, kind: 'online' }, 'Hozy', tAr).emoji).toBe('🟢');
    const sys = describeNotification({ ...base, kind: 'system', title: 'T', body: 'B' }, 'Hozy', tAr);
    expect(sys).toEqual({ title: 'T', body: 'B', emoji: '✨' });
  });

  it('localizes to English too', () => {
    const tEn = (key: Parameters<typeof translate>[1], vars?: Record<string, string | number>) => translate('en', key, vars);
    const out = describeNotification({ ...base, kind: 'message', preview: 'Miss you' }, 'Malak', tEn);
    expect(out.title).toContain('Malak');
    expect(out.body).toBe('Miss you');
  });
});

describe('formatRelative', () => {
  const now = Date.UTC(2026, 11, 28, 12, 0, 0);
  it('formats recent timestamps', () => {
    expect(formatRelative(now - 20_000, 'ar', now)).toBe(translate('ar', 'lastSeenJust'));
    expect(formatRelative(now - 5 * 60_000, 'en', now)).toBe(translate('en', 'lastSeenMin', { n: 5 }));
    expect(formatRelative(now - 3 * 3600_000, 'en', now)).toBe(translate('en', 'lastSeenHour', { n: 3 }));
    expect(formatRelative(null, 'en', now)).toContain('—');
  });
});
