// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MockBackend } from './mock';
import { SEED_PASSWORDS, SEED_USERNAMES } from './seed';
import { hashPassword } from '../lib/utils';

const HOZY = { username: SEED_USERNAMES.hozy, password: SEED_PASSWORDS.hozy };
const MALAK = { username: SEED_USERNAMES.malak, password: SEED_PASSWORDS.malak };

let backend: MockBackend;

beforeEach(async () => {
  vi.useFakeTimers();
  localStorage.clear();
  backend = new MockBackend();
  await backend.init();
});

afterEach(async () => {
  await backend.logout();
  backend.destroy();
  vi.useRealTimers();
});

describe('seed & accounts', () => {
  it('seeds exactly Hozy and Malak with friends gifting switched off', () => {
    const db = backend.getDb();
    expect(db.users.map((u) => u.id).sort()).toEqual(['hozy', 'malak']);
    expect(db.users.find((u) => u.id === 'hozy')?.username).toBe('hozy_501');
    expect(db.users.find((u) => u.id === 'hozy')?.nickname).toBe('Hozy');
    expect(db.users.find((u) => u.id === 'malak')?.username).toBe('6oo6il');
    expect(db.users.find((u) => u.id === 'malak')?.nickname).toBe('Malak');
    expect(db.devices.map((d) => d.name)).toEqual(expect.arrayContaining(['Memories for Windows', 'Redmi Note 14 Pro 5G']));
    expect(db.devices.find((d) => d.id === 'dev-hozy-pc')).toMatchObject({ userId: 'hozy', platform: 'Windows 10' });
    expect(db.devices.find((d) => d.id === 'dev-malak-phone')).toMatchObject({ userId: 'malak', platform: 'Android' });
    expect(db.meta.friendsGifting).toBe(false);
    expect(db.chats).toHaveLength(1);
    expect(db.chats[0].participants.sort()).toEqual(['hozy', 'malak']);
    expect(db.settings.hozy.notifications).toMatchObject({
      message: true,
      media: true,
      gift: true,
      surprise: true,
      online: true,
      sound: true,
    });
  });

  it('logs in with the right password (case-insensitive username) and rejects bad credentials', async () => {
    const u = await backend.login('  HOZY_501 ', HOZY.password);
    expect(u.id).toBe('hozy');
    await expect(backend.login('hozy_501', 'wrong')).rejects.toThrow('INVALID_CREDENTIALS');
    await expect(backend.login('nobody', HOZY.password)).rejects.toThrow('INVALID_CREDENTIALS');
    await backend.logout();
    const m = await backend.login(' 6OO6IL ', MALAK.password);
    expect(m.id).toBe('malak');
    await backend.logout();
    await expect(backend.login('malak', MALAK.password)).rejects.toThrow('INVALID_CREDENTIALS');
  });

  it('shows the partner online after login and clears presence on logout', async () => {
    await backend.login('hozy_501', HOZY.password);
    expect(backend.getPresence().hozy).toBeGreaterThan(0);
    vi.advanceTimersByTime(4000);
    expect(backend.getPresence().hozy).toBeGreaterThan(0);
    await backend.logout();
    expect(backend.getPresence().hozy).toBeUndefined();
  });

  it('restores a saved session on next launch (persisted in localStorage)', async () => {
    await backend.login(MALAK.username, MALAK.password);
    await backend.logout();
    await backend.login(MALAK.username, MALAK.password);
    const second = new MockBackend();
    await second.init();
    const session = await second.restoreSession();
    expect(session?.userId).toBe('malak');
    await second.logout();
    second.destroy();
  });

  it('changes password only with the correct current password', async () => {
    await backend.login(MALAK.username, MALAK.password);
    expect(await backend.changePassword('malak', 'nope', 'NewPass@123')).toBe(false);
    expect(await backend.changePassword('malak', MALAK.password, 'NewPass@123')).toBe(true);
    await backend.logout();
    await expect(backend.login(MALAK.username, MALAK.password)).rejects.toThrow('INVALID_CREDENTIALS');
    const u = await backend.login('6oo6il', 'NewPass@123');
    expect(u.id).toBe('malak');
    expect(u.mustChangePassword).toBe(false);
    expect(u.passwordChangedAt).toBeTypeOf('number');
  });

  it('lets Malak replace her one-time temporary password right after login, then requires the new one', async () => {
    const malak = backend.getDb().users.find((u) => u.id === 'malak')!;
    expect(malak.username).toBe('6oo6il');
    expect(malak.mustChangePassword).toBe(true);
    const u = await backend.login('6oo6il', MALAK.password);
    expect(u.mustChangePassword).toBe(true);

    // A wrong current password is still rejected when one is supplied.
    expect(await backend.changePassword('malak', 'wrong-current', 'MyOwnPass1')).toBe(false);
    // One-time replacement from the first-login prompt needs no current password.
    expect(await backend.changePassword('malak', null, 'MyOwnPass1')).toBe(true);
    const after = backend.getDb().users.find((x) => x.id === 'malak')!;
    expect(after.mustChangePassword).toBe(false);
    expect(after.passwordChangedAt).toBeTypeOf('number');

    // The shortcut is gone afterwards; the old/temp passwords no longer work.
    expect(await backend.changePassword('malak', null, 'Another1')).toBe(false);
    expect(await backend.changePassword('malak', MALAK.password, 'Another1')).toBe(false);
    await backend.logout();
    await expect(backend.login('6oo6il', MALAK.password)).rejects.toThrow('INVALID_CREDENTIALS');
    expect((await backend.login('6oo6il', 'MyOwnPass1')).id).toBe('malak');
  });

  it('does not force a password change on Hozy, and never lets him skip the current password', async () => {
    const hozy = await backend.login(HOZY.username, HOZY.password);
    expect(hozy.mustChangePassword).toBeFalsy();
    expect(await backend.changePassword('hozy', null, 'NewHozyPass1')).toBe(false);
    expect(await backend.changePassword('hozy', HOZY.password, 'NewHozyPass1')).toBe(true);
  });

  it('migrates an older local snapshot to the new username, temp password and real devices', async () => {
    const old = JSON.parse(JSON.stringify(backend.getDb())) as ReturnType<MockBackend['getDb']>;
    const m = old.users.find((u) => u.id === 'malak')!;
    m.username = 'malak';
    m.passwordHash = await hashPassword('Malak@Memories2026');
    delete m.mustChangePassword;
    delete m.passwordChangedAt;
    old.devices = [];
    localStorage.setItem('memories:db:v1', JSON.stringify(old));

    const migrated = new MockBackend();
    await migrated.init();
    const db = migrated.getDb();
    expect(db.users.find((u) => u.id === 'malak')?.username).toBe('6oo6il');
    expect(db.users.find((u) => u.id === 'malak')?.mustChangePassword).toBe(true);
    expect(db.devices.map((d) => d.name)).toEqual(expect.arrayContaining(['Memories for Windows', 'Redmi Note 14 Pro 5G']));
    await expect(migrated.login('malak', 'Malak@Memories2026')).rejects.toThrow('INVALID_CREDENTIALS');
    expect((await migrated.login('6oo6il', MALAK.password)).id).toBe('malak');
    await migrated.logout();
    migrated.destroy();
  });

  it('keeps a password Malak chose herself when an older snapshot is loaded again', async () => {
    await backend.login('6oo6il', MALAK.password);
    expect(await backend.changePassword('malak', null, 'HerOwnPass9')).toBe(true);
    const snapshot = JSON.parse(localStorage.getItem('memories:db:v1')!) as ReturnType<MockBackend['getDb']>;
    snapshot.users.find((u) => u.id === 'malak')!.username = 'malak';
    localStorage.setItem('memories:db:v1', JSON.stringify(snapshot));

    const reopened = new MockBackend();
    await reopened.init();
    const malak = reopened.getDb().users.find((u) => u.id === 'malak')!;
    expect(malak.username).toBe('6oo6il');
    expect(malak.passwordChangedAt).toBeTypeOf('number');
    expect(malak.mustChangePassword).toBe(false);
    expect((await reopened.login('6oo6il', 'HerOwnPass9')).id).toBe('malak');
    await reopened.logout();
    reopened.destroy();
  });

  it('updates nickname/avatar and settings', async () => {
    await backend.login('hozy_501', HOZY.password);
    await backend.updateProfile('hozy', { nickname: '  Hozy ❤️  ', avatar: '🌙' });
    await backend.updateSettings('hozy', (s) => ({ ...s, theme: 'dark', lang: 'en', chat: { ...s.chat, bgBlur: 60 } }));
    const db = backend.getDb();
    expect(db.users.find((u) => u.id === 'hozy')?.nickname).toBe('Hozy ❤️');
    expect(db.users.find((u) => u.id === 'hozy')?.avatar).toBe('🌙');
    expect(db.settings.hozy.theme).toBe('dark');
    expect(db.settings.hozy.lang).toBe('en');
    expect(db.settings.hozy.chat.bgBlur).toBe(60);
    // nickname cannot be blanked
    await backend.updateProfile('hozy', { nickname: '   ' });
    expect(backend.getDb().users.find((u) => u.id === 'hozy')?.nickname).toBe('Hozy ❤️');
  });
});

describe('chat messages, receipts and auto-reply simulation', () => {
  it('sends a text message, notifies the partner, then simulates read receipt and reply', async () => {
    await backend.login('hozy_501', HOZY.password);
    const baseCount = backend.getDb().messages.length;
    const msg = await backend.sendMessage('hozy', { kind: 'text', text: 'مرحبا يا ملاك ❤️', bigEmoji: false });

    let db = backend.getDb();
    const stored = db.messages.find((m) => m.id === msg.id)!;
    expect(stored.chatId).toBe('dm:hozy:malak');
    expect(stored.senderId).toBe('hozy');
    expect(stored.readAt).toBeNull();
    expect(stored.deliveredAt).toBeTypeOf('number');

    const notif = db.notifications.find((n) => n.messageId === msg.id);
    expect(notif).toMatchObject({ userId: 'malak', kind: 'message', actorId: 'hozy', preview: 'مرحبا يا ملاك ❤️' });
    expect(notif?.readAt).toBeNull();

    // Before 900ms: still unread, no reply.
    await vi.advanceTimersByTimeAsync(500);
    expect(backend.getDb().messages.find((m) => m.id === msg.id)?.readAt).toBeNull();

    // After ~0.9s: simulated read receipt.
    await vi.advanceTimersByTimeAsync(450);
    db = backend.getDb();
    expect(db.messages.find((m) => m.id === msg.id)?.readAt).toBeTypeOf('number');
    expect(db.messages.length).toBe(baseCount + 1);

    // After ~1.7s: simulated reply in the partner's language (Arabic by default).
    await vi.advanceTimersByTimeAsync(800);
    db = backend.getDb();
    expect(db.messages.length).toBe(baseCount + 2);
    const reply = db.messages[db.messages.length - 1];
    expect(reply.senderId).toBe('malak');
    expect(reply.kind).toBe('text');
    expect(reply.readAt).toBeTypeOf('number');
    expect(reply.text).toMatch(/[\u0600-\u06FF]/);
    const replyNotif = db.notifications.find((n) => n.messageId === reply.id);
    expect(replyNotif).toMatchObject({ userId: 'hozy', kind: 'message', actorId: 'malak', preview: reply.text });
  });

  it('auto-replies in English when the partner uses the English UI', async () => {
    await backend.updateSettings('malak', (s) => ({ ...s, lang: 'en' }));
    await backend.login('hozy_501', HOZY.password);
    await backend.sendMessage('hozy', { kind: 'text', text: 'Hello' });
    await vi.advanceTimersByTimeAsync(1800);
    const db = backend.getDb();
    const reply = db.messages[db.messages.length - 1];
    expect(reply.senderId).toBe('malak');
    expect(reply.text).not.toMatch(/[\u0600-\u06FF]/);
    expect([
      'I miss you too ❤️',
      'You always make me smile 🥺',
      'You keep surprising me 🥰',
      'I love you more than yesterday 💕',
      'Sending you the biggest hug 🤗',
      'You are my favourite person 🌸',
      '❤️',
    ]).toContain(reply.text);
  });

  it('does not simulate a reply while the partner is really active in another tab', async () => {
    await backend.login('hozy_501', HOZY.password);
    const baseCount = backend.getDb().messages.length;
    localStorage.setItem('memories:presence', JSON.stringify({ malak: Date.now() }));
    const msg = await backend.sendMessage('hozy', { kind: 'text', text: 'Are you there?' });
    await vi.advanceTimersByTimeAsync(4000);
    const db = backend.getDb();
    expect(db.messages.find((m) => m.id === msg.id)?.readAt).toBeNull();
    expect(db.messages.length).toBe(baseCount + 1); // no simulated reply was added
  });

  it('handles media message kinds with the right notification metadata', async () => {
    await backend.login(MALAK.username, MALAK.password);
    const cases = [
      { input: { kind: 'image' as const, media: 'data:image/png;base64,AAA' }, meta: 'image' },
      { input: { kind: 'video' as const, media: 'data:video/mp4;base64,AAA', duration: 8 }, meta: 'video' },
      { input: { kind: 'file' as const, media: 'mem://abc', fileName: 'خطتنا.txt', fileSize: 190, mime: 'text/plain' }, meta: 'file' },
      { input: { kind: 'voice' as const, media: 'data:audio/webm;base64,AAA', duration: 7 }, meta: 'voice' },
      { input: { kind: 'sticker' as const, media: 'data:image/png;base64,BBB' }, meta: 'sticker' },
    ];
    const sent: Record<string, string> = {};
    for (const c of cases) {
      const msg = await backend.sendMessage('malak', c.input);
      sent[c.meta] = msg.id;
      const n = backend.getDb().notifications.find((x) => x.messageId === msg.id);
      expect(n).toMatchObject({ userId: 'hozy', kind: 'media', metaKind: c.meta, actorId: 'malak' });
    }
    const db = backend.getDb();
    expect(db.messages.find((m) => m.id === sent.file)?.fileName).toBe('خطتنا.txt');
    expect(db.messages.find((m) => m.id === sent.file)?.fileSize).toBe(190);
    expect(db.messages.find((m) => m.id === sent.voice)?.duration).toBe(7);
    expect(db.messages.find((m) => m.id === sent.video)?.duration).toBe(8);
    expect(db.messages.find((m) => m.id === sent.sticker)?.kind).toBe('sticker');
  });

  it('only marks messages from the other side as read', async () => {
    await backend.login('hozy_501', HOZY.password);
    localStorage.setItem('memories:presence', JSON.stringify({ malak: Date.now() }));
    const mine = await backend.sendMessage('hozy', { kind: 'text', text: 'mine' });
    await backend.markChatRead('dm:hozy:malak', 'hozy');
    // my own message must stay unread, while Malak's seeded messages become read
    let db = backend.getDb();
    expect(db.messages.find((m) => m.id === mine.id)?.readAt).toBeNull();
    expect(db.messages.filter((m) => m.senderId === 'malak').every((m) => !!m.readAt)).toBe(true);
    // when Malak reads the chat, my message becomes read
    await backend.markChatRead('dm:hozy:malak', 'malak');
    db = backend.getDb();
    expect(db.messages.find((m) => m.id === mine.id)?.readAt).toBeTypeOf('number');
  });

  it('toggles reactions per user and emoji', async () => {
    await backend.login('hozy_501', HOZY.password);
    const seeded = await backend.sendMessage('malak', { kind: 'text', text: 'reaction target' });
    let m = backend.getDb().messages.find((x) => x.id === seeded.id)!;
    expect(m.reactions).toEqual({});

    await backend.setReaction(seeded.id, 'hozy', '❤️');
    m = backend.getDb().messages.find((x) => x.id === seeded.id)!;
    expect(m.reactions['❤️']).toEqual(['hozy']);
    // another user can add the same emoji
    await backend.setReaction(seeded.id, 'malak', '❤️');
    m = backend.getDb().messages.find((x) => x.id === seeded.id)!;
    expect(m.reactions['❤️']).toEqual(['hozy', 'malak']);
    // same user, same emoji → toggled off for that user only
    await backend.setReaction(seeded.id, 'hozy', '❤️');
    m = backend.getDb().messages.find((x) => x.id === seeded.id)!;
    expect(m.reactions['❤️']).toEqual(['malak']);
    // the last user removing the reaction removes the empty emoji key
    await backend.setReaction(seeded.id, 'malak', '❤️');
    m = backend.getDb().messages.find((x) => x.id === seeded.id)!;
    expect(m.reactions['❤️']).toBeUndefined();
    // different emoji from the same user is allowed alongside
    await backend.setReaction(seeded.id, 'hozy', '😂');
    await backend.setReaction(seeded.id, 'hozy', '🔥');
    m = backend.getDb().messages.find((x) => x.id === seeded.id)!;
    expect(m.reactions['😂']).toEqual(['hozy']);
    expect(m.reactions['🔥']).toEqual(['hozy']);
  });

  it('honors per-user notification toggles for messages and media', async () => {
    await backend.updateSettings('malak', (s) => ({ ...s, notifications: { ...s.notifications, message: false } }));
    await backend.login('hozy_501', HOZY.password);
    const msg = await backend.sendMessage('hozy', { kind: 'text', text: 'silent please' });
    expect(backend.getDb().notifications.find((n) => n.messageId === msg.id)).toBeUndefined();

    await backend.updateSettings('malak', (s) => ({ ...s, notifications: { ...s.notifications, message: true, media: false } }));
    const img = await backend.sendMessage('hozy', { kind: 'image', media: 'data:image/png;base64,AAA' });
    expect(backend.getDb().notifications.find((n) => n.messageId === img.id)).toBeUndefined();
    expect(backend.getDb().messages.some((m) => m.id === img.id)).toBe(true);
  });
});

describe('gifts', () => {
  it('sends surprises and cards to the partner with notifications and read tracking', async () => {
    await backend.login('hozy_501', HOZY.password);
    const beforeCount = backend.getDb().gifts.length;

    const surprise = await backend.sendGift('hozy', {
      type: 'surprise',
      template: 'gift-box',
      title: '  مفاجأة لك  ',
      message: '  افتحي الصندوق 💝  ',
    });
    expect(surprise.fromId).toBe('hozy');
    expect(surprise.toId).toBe('malak');
    expect(surprise.title).toBe('مفاجأة لك');
    expect(surprise.message).toBe('افتحي الصندوق 💝');
    expect(surprise.readAt).toBeNull();
    let db = backend.getDb();
    expect(db.gifts.length).toBe(beforeCount + 1);
    let n = db.notifications.find((x) => x.giftId === surprise.id);
    expect(n).toMatchObject({ userId: 'malak', kind: 'surprise', actorId: 'hozy', preview: 'مفاجأة لك' });

    // Only the recipient can mark it read, and that also reads its notification.
    await backend.markGiftRead(surprise.id, 'hozy');
    expect(backend.getDb().gifts.find((g) => g.id === surprise.id)?.readAt).toBeNull();
    await backend.markGiftRead(surprise.id, 'malak');
    db = backend.getDb();
    expect(db.gifts.find((g) => g.id === surprise.id)?.readAt).toBeTypeOf('number');
    expect(db.notifications.find((x) => x.id === n!.id)?.readAt).toBeTypeOf('number');
  });

  it('lets Malak send page/media gifts with photos and videos back to Hozy', async () => {
    await backend.login(MALAK.username, MALAK.password);
    const page = await backend.sendGift('malak', {
      type: 'page',
      template: 'letter-page',
      title: 'رسالة طويلة لهوزي',
      message: 'أحبك…\nكل يوم أكثر.',
      media: ['data:image/png;base64,AAA', 'data:video/mp4;base64,BBB'],
    });
    expect(page.fromId).toBe('malak');
    expect(page.toId).toBe('hozy');
    expect(page.media).toHaveLength(2);
    const n = backend.getDb().notifications.find((x) => x.giftId === page.id);
    expect(n).toMatchObject({ userId: 'hozy', kind: 'gift', actorId: 'malak', preview: 'رسالة طويلة لهوزي' });

    const mediaGift = await backend.sendGift('malak', {
      type: 'media',
      template: 'polaroid',
      title: 'صورتنا',
      message: '',
      media: ['data:image/png;base64,AAA'],
    });
    expect(backend.getDb().notifications.find((x) => x.giftId === mediaGift.id)?.kind).toBe('gift');
  });

  it('honors gift/surprise notification toggles', async () => {
    await backend.updateSettings('malak', (s) => ({ ...s, notifications: { ...s.notifications, surprise: false } }));
    await backend.login('hozy_501', HOZY.password);
    const g = await backend.sendGift('hozy', { type: 'surprise', template: 'box', title: 'هادئة', message: '' });
    expect(backend.getDb().notifications.find((x) => x.giftId === g.id)).toBeUndefined();
  });
});

describe('notifications inbox', () => {
  it('marks one, marks all and clears only the current user inbox', async () => {
    await backend.login('hozy_501', HOZY.password);
    localStorage.setItem('memories:presence', JSON.stringify({ malak: Date.now() }));
    for (let i = 0; i < 3; i++) await backend.sendMessage('hozy', { kind: 'text', text: `msg ${i}` });
    await backend.sendGift('hozy', { type: 'card', template: 'rose', title: 'وردة', message: '' });

    // Notifications generated belong to Malak; clear hers and verify Hozy's stay untouched.
    const hozyBefore = backend.getDb().notifications.filter((n) => n.userId === 'hozy').length;
    await backend.clearNotifications('malak');
    expect(backend.getDb().notifications.filter((n) => n.userId === 'malak')).toHaveLength(0);
    expect(backend.getDb().notifications.filter((n) => n.userId === 'hozy')).toHaveLength(hozyBefore);

    // Create two notifications for Hozy by sending from Malak.
    await backend.sendMessage('malak', { kind: 'text', text: 'first' });
    await backend.sendMessage('malak', { kind: 'text', text: 'second' });
    const hozyUnread = backend.getDb().notifications.filter((n) => n.userId === 'hozy' && !n.readAt);
    expect(hozyUnread.length).toBeGreaterThanOrEqual(2);

    await backend.markNotificationRead(hozyUnread[0].id, 'hozy');
    expect(backend.getDb().notifications.find((n) => n.id === hozyUnread[0].id)?.readAt).toBeTypeOf('number');
    // another user cannot mark Hozy's notification
    const target = backend.getDb().notifications.find((n) => n.userId === 'hozy' && !n.readAt)!;
    await backend.markNotificationRead(target.id, 'malak');
    expect(backend.getDb().notifications.find((n) => n.id === target.id)?.readAt).toBeNull();

    await backend.markAllNotificationsRead('hozy');
    expect(backend.getDb().notifications.filter((n) => n.userId === 'hozy' && !n.readAt)).toHaveLength(0);

    await backend.clearNotifications('hozy');
    expect(backend.getDb().notifications.filter((n) => n.userId === 'hozy')).toHaveLength(0);
  });

  it('creates a single online notification per minute and respects the toggle', async () => {
    await backend.login('hozy_501', HOZY.password);
    await backend.notifyOnline('hozy', 'malak');
    await backend.notifyOnline('hozy', 'malak');
    expect(backend.getDb().notifications.filter((n) => n.kind === 'online' && n.userId === 'hozy')).toHaveLength(1);
    vi.advanceTimersByTime(61000);
    await backend.notifyOnline('hozy', 'malak');
    expect(backend.getDb().notifications.filter((n) => n.kind === 'online' && n.userId === 'hozy')).toHaveLength(2);

    await backend.updateSettings('hozy', (s) => ({ ...s, notifications: { ...s.notifications, online: false } }));
    vi.advanceTimersByTime(61000);
    await backend.notifyOnline('hozy', 'malak');
    expect(backend.getDb().notifications.filter((n) => n.kind === 'online' && n.userId === 'hozy')).toHaveLength(2);
  });
});

describe('stickers, github gifts & demo reset', () => {
  it('saves stickers to the personal library and deletes only own stickers', async () => {
    await backend.login('hozy_501', HOZY.password);
    const st = await backend.saveSticker('hozy', '  قطتي  ', 'data:image/png;base64,AAA');
    expect(st).toMatchObject({ ownerId: 'hozy', name: 'قطتي', media: 'data:image/png;base64,AAA' });
    const unnamed = await backend.saveSticker('hozy', '   ', 'data:image/png;base64,BBB');
    expect(unnamed.name).toBe('Sticker');
    expect(backend.getDb().stickers.some((s) => s.id === st.id)).toBe(true);

    // Malak cannot delete Hozy's sticker.
    await backend.deleteSticker(st.id, 'malak');
    expect(backend.getDb().stickers.some((s) => s.id === st.id)).toBe(true);
    await backend.deleteSticker(st.id, 'hozy');
    expect(backend.getDb().stickers.some((s) => s.id === st.id)).toBe(false);
  });

  it('tracks read/hidden state for GitHub page gifts per user', async () => {
    await backend.markGithubRead('malak', 'gh-55');
    expect(backend.getDb().githubRead['malak::gh-55']).toBeTypeOf('number');
    const first = backend.getDb().githubRead['malak::gh-55'];
    await backend.markGithubRead('malak', 'gh-55');
    expect(backend.getDb().githubRead['malak::gh-55']).toBe(first);
    await backend.hideGithubGift('malak', 'gh-55');
    await backend.hideGithubGift('malak', 'gh-55');
    expect(backend.getDb().githubHidden.filter((k) => k === 'malak::gh-55')).toHaveLength(1);
    expect(backend.getDb().githubRead['hozy::gh-55']).toBeUndefined();
  });

  it('persists data across backend instances and resetDemo restores the seed', async () => {
    await backend.login('hozy_501', HOZY.password);
    localStorage.setItem('memories:presence', JSON.stringify({ malak: Date.now() }));
    await backend.sendMessage('hozy', { kind: 'text', text: 'persisted message' });
    expect(localStorage.getItem('memories:db:v1')).toContain('persisted message');

    const second = new MockBackend();
    await second.init();
    expect(second.getDb().messages.some((m) => m.text === 'persisted message')).toBe(true);
    second.destroy();

    await backend.resetDemo();
    const db = backend.getDb();
    expect(db.messages.some((m) => m.text === 'persisted message')).toBe(false);
    expect(db.users).toHaveLength(2);
    expect(localStorage.getItem('memories:session')).toBeNull();
    expect(localStorage.getItem('memories:notified')).toBeNull();
  });

  it('publishes studio stickers, keeps saved copies and removes saved copies after unpublish', async () => {
    await backend.login('hozy_501', HOZY.password);
    const st = await backend.saveSticker('hozy', 'حلقة', 'media:x', { kind: 'video', mime: 'video/webm', duration: 4.5 });
    expect(st).toMatchObject({ kind: 'video', mime: 'video/webm', duration: 4.5, isPublic: false });
    await backend.saveSticker('hozy', 'منشور', 'media:y', { publish: true });
    let db = backend.getDb();
    expect(db.stickers.filter((s) => s.isPublic).length).toBeGreaterThanOrEqual(3);
    const pub = db.stickers.find((s) => s.name === 'منشور')!;
    expect(pub.publishedAt).toBeTypeOf('number');

    // non-owner cannot unpublish
    await backend.updateStickerPublish(pub.id, 'malak', false);
    expect(backend.getDb().stickers.find((s) => s.id === pub.id)?.isPublic).toBe(true);
    await backend.updateStickerPublish(pub.id, 'hozy', false);
    db = backend.getDb();
    expect(db.stickers.find((s) => s.id === pub.id)).toMatchObject({ isPublic: false });
    expect(db.stickers.find((s) => s.id === pub.id)?.publishedAt).toBeUndefined();
    await backend.updateStickerPublish(pub.id, 'hozy', true);
    expect(backend.getDb().stickers.find((s) => s.id === pub.id)?.isPublic).toBe(true);

    const saved = await backend.saveSavedSticker('malak', {
      name: 'نسخة', media: 'media:y', sourceStickerId: pub.id, sourceOwnerId: 'hozy', kind: 'image', mime: 'image/png',
    });
    expect(saved).toMatchObject({ ownerId: 'malak', sourceStickerId: pub.id, sourceOwnerId: 'hozy' });
    // original deleted → saved copy stays
    await backend.deleteSticker(pub.id, 'hozy');
    expect(backend.getDb().stickers.some((s) => s.id === pub.id)).toBe(false);
    expect(backend.getDb().savedStickers.some((s) => s.id === saved.id)).toBe(true);
    // another user cannot delete Malak's saved copy
    await backend.deleteSavedSticker(saved.id, 'hozy');
    expect(backend.getDb().savedStickers.some((s) => s.id === saved.id)).toBe(true);
    await backend.deleteSavedSticker(saved.id, 'malak');
    expect(backend.getDb().savedStickers.some((s) => s.id === saved.id)).toBe(false);
  });

  it('creates reports with a 3–5 minute grace timer and restricts admin actions to Hozy', async () => {
    await backend.login(MALAK.username, MALAK.password);
    // Malak's seeded sparkle sticker is public; Hozy's seeded heart is public too.
    const hozySticker = backend.getDb().stickers.find((s) => s.ownerId === 'hozy' && s.isPublic)!;
    await expect(backend.createReport('hozy', { targetType: 'sticker', targetId: hozySticker.id, reason: 'spam' })).rejects.toThrow('CANNOT_REPORT_OWN');
    const rep = await backend.createReport('malak', { targetType: 'sticker', targetId: hozySticker.id, reason: 'bullying', details: '  كلام جارح  ' });
    expect(rep).toMatchObject({ reporterId: 'malak', targetId: hozySticker.id, targetOwnerId: 'hozy', reason: 'bullying', details: 'كلام جارح', status: 'open' });
    expect(rep.hideAt - rep.createdAt).toBeGreaterThanOrEqual(180000);
    expect(rep.hideAt - rep.createdAt).toBeLessThanOrEqual(300000);
    await expect(backend.createReport('malak', { targetType: 'sticker', targetId: hozySticker.id, reason: 'spam' })).rejects.toThrow('DUPLICATE_REPORT');

    // Malak is not admin
    await expect(backend.dismissReport(rep.id, 'malak')).rejects.toThrow('FORBIDDEN');
    await expect(backend.removeReportedSticker(rep.id, 'malak')).rejects.toThrow('FORBIDDEN');

    // Hozy dismisses → report closed, sticker stays public
    await backend.dismissReport(rep.id, 'hozy');
    expect(backend.getDb().reports.find((r) => r.id === rep.id)).toMatchObject({ status: 'dismissed', resolvedBy: 'hozy' });
    expect(backend.getDb().stickers.find((s) => s.id === hozySticker.id)?.isPublic).toBe(true);

    // A new report can be opened after dismissal; admin takedown unpublishes and resolves all open reports.
    const rep2 = await backend.createReport('malak', { targetType: 'sticker', targetId: hozySticker.id, reason: 'violence' });
    await backend.removeReportedSticker(rep2.id, 'hozy');
    const db = backend.getDb();
    expect(db.stickers.find((s) => s.id === hozySticker.id)).toMatchObject({ isPublic: false });
    expect(db.reports.find((r) => r.id === rep2.id)).toMatchObject({ status: 'removed', resolvedBy: 'hozy' });
    await expect(backend.createReport('malak', { targetType: 'sticker', targetId: hozySticker.id, reason: 'spam' })).rejects.toThrow('STICKER_NOT_FOUND');
  });

  it('notifies subscribers when data changes and stops after unsubscribe', async () => {
    const cb = vi.fn();
    const unsub = backend.subscribe(cb);
    await backend.login('hozy_501', HOZY.password);
    const callsAfterLogin = cb.mock.calls.length;
    expect(callsAfterLogin).toBeGreaterThan(0);
    await backend.sendMessage('hozy', { kind: 'text', text: 'ping' });
    expect(cb.mock.calls.length).toBeGreaterThan(callsAfterLogin);
    unsub();
    const afterUnsub = cb.mock.calls.length;
    await backend.sendMessage('hozy', { kind: 'text', text: 'pong' });
    expect(cb.mock.calls.length).toBe(afterUnsub);
  });
});
