import type {
  AppNotification,
  DBShape,
  Device,
  Gift,
  Message,
  NewGiftInput,
  NewMessageInput,
  NewReportInput,
  NewSavedStickerInput,
  Report,
  SavedSticker,
  Sticker,
  StickerOptions,
  User,
  UserSettings,
} from './types';
import { createSeedDb, SEED_PASSWORDS, SEED_USERNAMES, seedDevices } from './seed';
import { defaultSettings } from '../lib/format';
import { hashPassword, platformName, uid, isElectron } from '../lib/utils';

const DB_KEY = 'memories:db:v1';
const PRESENCE_KEY = 'memories:presence';
const SESSION_KEY = 'memories:session';
const DEVICE_KEY = 'memories:device-id';
const ONLINE_WINDOW = 12000;

export interface Session {
  userId: string;
  deviceId: string;
}

export interface Backend {
  mode: 'mock' | 'cloud';
  init(): Promise<void>;
  subscribe(cb: () => void): () => void;
  getDb(): DBShape;
  getPresence(): Record<string, number>;
  getDeviceId(): string;
  login(username: string, password: string): Promise<User>;
  logout(): Promise<void>;
  restoreSession(): Promise<Session | null>;
  updateProfile(userId: string, patch: { nickname?: string; avatar?: string }): Promise<void>;
  /** `current` may be null only for the one-time change from a temporary password (mustChangePassword). */
  changePassword(userId: string, current: string | null, next: string): Promise<boolean>;
  updateSettings(userId: string, updater: (s: UserSettings) => UserSettings): Promise<void>;
  sendMessage(senderId: string, input: NewMessageInput): Promise<Message>;
  markChatRead(chatId: string, userId: string): Promise<void>;
  setReaction(messageId: string, userId: string, emoji: string): Promise<void>;
  markNotificationRead(id: string, userId: string): Promise<void>;
  markAllNotificationsRead(userId: string): Promise<void>;
  clearNotifications(userId: string): Promise<void>;
  sendGift(fromId: string, input: NewGiftInput): Promise<Gift>;
  markGiftRead(giftId: string, userId: string): Promise<void>;
  markGithubRead(userId: string, remoteId: string): Promise<void>;
  notifyOnline(userId: string, actorId: string): Promise<void>;
  hideGithubGift(userId: string, remoteId: string): Promise<void>;
  saveSticker(ownerId: string, name: string, media: string, opts?: StickerOptions): Promise<Sticker>;
  updateStickerPublish(id: string, ownerId: string, publish: boolean): Promise<void>;
  deleteSticker(id: string, ownerId: string): Promise<void>;
  saveSavedSticker(ownerId: string, input: NewSavedStickerInput): Promise<SavedSticker>;
  deleteSavedSticker(id: string, ownerId: string): Promise<void>;
  createReport(reporterId: string, input: NewReportInput): Promise<Report>;
  dismissReport(reportId: string, adminId: string): Promise<void>;
  removeReportedSticker(reportId: string, adminId: string): Promise<void>;
  setDevicePush(userId: string, deviceId: string, push: boolean): Promise<void>;
  resetDemo(): Promise<void>;
  /** Resolve a stored media reference to something displayable (mock refs are local; cloud refs are signed). */
  resolveMediaUrl(ref: string): Promise<string | undefined>;
}

const AUTO_REPLIES: Record<string, { ar: string[]; en: string[] }> = {
  malak: {
    ar: [
      'وأنا بعد أشتاق لك ❤️',
      'قلبي… كلامك يفرحني 🥺',
      'دايم تفاجئني بشي حلو 🥰',
      'أحبك أكثر من أمس 💕',
      'خذني بحضنك من بعيد 🤗',
      'يا بعد قلبي أنت 🌸',
    ],
    en: [
      'I miss you too ❤️',
      'You always make me smile 🥺',
      'You keep surprising me 🥰',
      'I love you more than yesterday 💕',
      'Sending you the biggest hug 🤗',
      'You are my favourite person 🌸',
    ],
  },
  hozy: {
    ar: [
      'يا قلبي أنتِ 🌙',
      'أحبك يا ملاك ❤️',
      'تسلمين لي يا أحلى شي 🥰',
      'دايم أشتاق لك 💙',
      'أنتِ أجمل شي صار لي 🌸',
      'قلبي عندك 🤍',
    ],
    en: [
      'You are my whole heart 🌙',
      'I love you, Malak ❤️',
      'You are the sweetest 🥰',
      'Always missing you 💙',
      'You are my favourite thing 🌸',
      'My heart is yours 🤍',
    ],
  },
};

export class MockBackend implements Backend {
  readonly mode = 'mock' as const;
  private db: DBShape = emptyDb();
  private listeners = new Set<() => void>();
  private activeUserId: string | null = null;
  private heartbeat: ReturnType<typeof setInterval> | null = null;
  private autoTimers = new Map<string, ReturnType<typeof setTimeout>[]>();
  private storageHandler = (e: StorageEvent) => {
    if (e.key === DB_KEY && e.newValue) {
      try {
        this.db = JSON.parse(e.newValue) as DBShape;
        this.emit();
      } catch {
        /* ignore corrupt */
      }
    } else if (e.key === PRESENCE_KEY) {
      this.emit();
    }
  };
  private unloadHandler = () => {
    if (this.activeUserId) this.clearPresence(this.activeUserId);
  };

  async init(): Promise<void> {
    const raw = safeGet(DB_KEY);
    if (raw) {
      try {
        this.db = JSON.parse(raw) as DBShape;
        if (!this.db.meta) this.db.meta = { createdAt: Date.now(), friendsGifting: false };
        await this.migrate();
      } catch {
        this.db = await createSeedDb();
        this.persist();
      }
    } else {
      this.db = await createSeedDb();
      this.persist();
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('storage', this.storageHandler);
      window.addEventListener('beforeunload', this.unloadHandler);
    }
  }

  /** Bring older local snapshots in line with the current accounts and registered devices. */
  private async migrate(): Promise<void> {
    let changed = false;
    const malak = this.db.users.find((u) => u.id === 'malak');
    if (malak) {
      if (malak.username !== SEED_USERNAMES.malak) {
        malak.username = SEED_USERNAMES.malak;
        changed = true;
      }
      // Never override a password she chose herself.
      if (!malak.passwordChangedAt) {
        const seedHash = await hashPassword(SEED_PASSWORDS.malak);
        if (malak.passwordHash !== seedHash) {
          malak.passwordHash = seedHash;
          changed = true;
        }
        if (!malak.mustChangePassword) {
          malak.mustChangePassword = true;
          changed = true;
        }
      }
    }
    if (!Array.isArray(this.db.devices)) {
      this.db.devices = [];
      changed = true;
    }
    if (!Array.isArray(this.db.savedStickers)) {
      this.db.savedStickers = [];
      changed = true;
    }
    if (!Array.isArray(this.db.reports)) {
      this.db.reports = [];
      changed = true;
    }
    for (const u of this.db.users) {
      const admin = u.id === 'hozy';
      if (!!u.isAdmin !== admin) {
        u.isAdmin = admin;
        changed = true;
      }
    }
    for (const st of this.db.stickers) {
      if (!st.kind) {
        st.kind = 'image';
        changed = true;
      }
      if (typeof st.isPublic !== 'boolean') {
        st.isPublic = false;
        changed = true;
      }
      if (!st.mime) {
        st.mime = st.kind === 'video' ? 'video/webm' : st.kind === 'gif' ? 'image/gif' : 'image/png';
        changed = true;
      }
    }
    for (const d of seedDevices(Date.now())) {
      if (!this.db.devices.some((x) => x.id === d.id)) {
        this.db.devices.push(d);
        changed = true;
      }
    }
    if (changed) this.persist();
  }

  destroy(): void {
    if (typeof window !== 'undefined') {
      window.removeEventListener('storage', this.storageHandler);
      window.removeEventListener('beforeunload', this.unloadHandler);
    }
    this.stopHeartbeat();
  }

  subscribe(cb: () => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  private emit(): void {
    for (const cb of Array.from(this.listeners)) cb();
  }

  private persist(): void {
    try {
      const json = JSON.stringify(this.db);
      localStorage.setItem(DB_KEY, json);
      // Swap in a fresh snapshot so React consumers always receive a new reference
      // (in-place mutation would be swallowed by Object.is bailouts and stale memos).
      this.db = JSON.parse(json) as DBShape;
    } catch (err) {
      console.error('persist failed', err);
    }
    this.emit();
  }

  getDb(): DBShape {
    return this.db;
  }

  getPresence(): Record<string, number> {
    try {
      return JSON.parse(safeGet(PRESENCE_KEY) || '{}') as Record<string, number>;
    } catch {
      return {};
    }
  }

  private writePresence(userId: string, ts: number): void {
    const map = this.getPresence();
    if (ts > 0) map[userId] = ts;
    else delete map[userId];
    try {
      localStorage.setItem(PRESENCE_KEY, JSON.stringify(map));
    } catch {
      /* ignore */
    }
    this.emit();
  }

  private clearPresence(userId: string): void {
    this.writePresence(userId, 0);
  }

  private isUserActive(userId: string): boolean {
    const pres = this.getPresence();
    return Date.now() - (pres[userId] ?? 0) < ONLINE_WINDOW;
  }

  private startHeartbeat(userId: string): void {
    this.stopHeartbeat();
    this.activeUserId = userId;
    this.writePresence(userId, Date.now());
    this.heartbeat = setInterval(() => {
      if (this.activeUserId) this.writePresence(this.activeUserId, Date.now());
    }, 4000);
  }

  private stopHeartbeat(): void {
    if (this.heartbeat) clearInterval(this.heartbeat);
    this.heartbeat = null;
  }

  getDeviceId(): string {
    let id = safeGet(DEVICE_KEY);
    if (!id) {
      id = uid('dev');
      try {
        localStorage.setItem(DEVICE_KEY, id);
      } catch {
        /* ignore */
      }
    }
    return id;
  }

  private touchDevice(userId: string): Device {
    const deviceId = this.getDeviceId();
    let dev = this.db.devices.find((d) => d.id === deviceId);
    if (!dev) {
      const platform = platformName();
      dev = {
        id: deviceId,
        userId,
        name: platform === 'Windows' && isElectron() ? 'Memories for Windows' : `${platform} device`,
        platform,
        lastSeenAt: Date.now(),
        push: false,
      };
      this.db.devices.push(dev);
    } else {
      dev.userId = userId;
      dev.lastSeenAt = Date.now();
    }
    return dev;
  }

  async login(username: string, password: string): Promise<User> {
    const uname = username.trim().toLowerCase();
    const user = this.db.users.find((u) => u.username.toLowerCase() === uname);
    if (!user) throw new Error('INVALID_CREDENTIALS');
    const hash = await hashPassword(password);
    if (hash !== user.passwordHash) throw new Error('INVALID_CREDENTIALS');
    const dev = this.touchDevice(user.id);
    safeSet(SESSION_KEY, JSON.stringify({ userId: user.id, deviceId: dev.id }));
    this.persist();
    this.startHeartbeat(user.id);
    return user;
  }

  async logout(): Promise<void> {
    if (this.activeUserId) {
      this.clearPresence(this.activeUserId);
      this.activeUserId = null;
    }
    this.stopHeartbeat();
    this.autoTimers.forEach((timers) => timers.forEach((t) => clearTimeout(t)));
    this.autoTimers.clear();
    try {
      localStorage.removeItem(SESSION_KEY);
    } catch {
      /* ignore */
    }
    this.emit();
  }

  async restoreSession(): Promise<Session | null> {
    const raw = safeGet(SESSION_KEY);
    if (!raw) return null;
    try {
      const s = JSON.parse(raw) as Session;
      const user = this.db.users.find((u) => u.id === s.userId);
      if (!user) return null;
      this.touchDevice(user.id);
      this.persist();
      this.startHeartbeat(user.id);
      return s;
    } catch {
      return null;
    }
  }

  async updateProfile(userId: string, patch: { nickname?: string; avatar?: string }): Promise<void> {
    const user = this.db.users.find((u) => u.id === userId);
    if (!user) return;
    if (patch.nickname !== undefined && patch.nickname.trim()) user.nickname = patch.nickname.trim().slice(0, 40);
    if (patch.avatar !== undefined) user.avatar = patch.avatar;
    this.persist();
  }

  async changePassword(userId: string, current: string | null, next: string): Promise<boolean> {
    const user = this.db.users.find((u) => u.id === userId);
    if (!user) return false;
    // The temporary password may be replaced right after login without retyping it.
    const fromTemp = current === null && user.mustChangePassword === true;
    if (!fromTemp) {
      const cur = await hashPassword(current ?? '');
      if (cur !== user.passwordHash) return false;
    }
    user.passwordHash = await hashPassword(next);
    user.mustChangePassword = false;
    user.passwordChangedAt = Date.now();
    this.persist();
    return true;
  }

  async updateSettings(userId: string, updater: (s: UserSettings) => UserSettings): Promise<void> {
    const cur = this.db.settings[userId] ?? defaultSettings();
    this.db.settings[userId] = updater(cur);
    this.persist();
  }

  private partnerIdOf(userId: string): string | null {
    const chat = this.db.chats.find((c) => c.participants.includes(userId));
    if (chat) return chat.participants.find((p) => p !== userId) ?? null;
    const other = this.db.users.find((u) => u.id !== userId);
    return other?.id ?? null;
  }

  private chatIdFor(a: string, b: string): string {
    return `dm:${[a, b].sort().join(':')}`;
  }

  private ensureChat(a: string, b: string): string {
    const id = this.chatIdFor(a, b);
    if (!this.db.chats.some((c) => c.id === id)) this.db.chats.push({ id, participants: [a, b] });
    return id;
  }

  private pushNotification(n: Omit<AppNotification, 'id' | 'createdAt' | 'readAt'>): void {
    this.db.notifications.push({ ...n, id: uid('ntf'), createdAt: Date.now(), readAt: null });
  }

  private notifyIncoming(
    recipientId: string,
    senderId: string,
    input: { kind: 'message' | 'media' | 'gift' | 'surprise'; metaKind?: AppNotification['metaKind']; preview?: string; giftId?: string; messageId?: string }
  ): void {
    const prefs = (this.db.settings[recipientId] ?? defaultSettings()).notifications;
    const allowed =
      input.kind === 'message'
        ? prefs.message
        : input.kind === 'media'
          ? prefs.media
          : input.kind === 'gift'
            ? prefs.gift
            : prefs.surprise;
    if (!allowed) return;
    this.pushNotification({
      userId: recipientId,
      kind: input.kind,
      actorId: senderId,
      metaKind: input.metaKind,
      preview: input.preview,
      giftId: input.giftId,
      messageId: input.messageId,
    });
  }

  async sendMessage(senderId: string, input: NewMessageInput): Promise<Message> {
    const partnerId = this.partnerIdOf(senderId);
    if (!partnerId) throw new Error('NO_PARTNER');
    const chatId = this.ensureChat(senderId, partnerId);
    const now = Date.now();
    const msg: Message = {
      id: uid('msg'),
      chatId,
      senderId,
      kind: input.kind,
      text: input.text,
      media: input.media,
      fileName: input.fileName,
      fileSize: input.fileSize,
      mime: input.mime,
      duration: input.duration,
      bigEmoji: input.bigEmoji,
      reactions: {},
      createdAt: now,
      deliveredAt: now,
      readAt: null,
    };
    this.db.messages.push(msg);

    if (input.kind === 'text') {
      this.notifyIncoming(partnerId, senderId, { kind: 'message', preview: (input.text || '').slice(0, 80), messageId: msg.id });
    } else {
      this.notifyIncoming(partnerId, senderId, {
        kind: 'media',
        metaKind: input.kind,
        preview: input.text?.slice(0, 80) || input.fileName || '',
        messageId: msg.id,
      });
    }
    this.persist();
    this.scheduleAutoReply(chatId, senderId, partnerId);
    return msg;
  }

  private scheduleAutoReply(chatId: string, fromId: string, partnerId: string): void {
    const existing = this.autoTimers.get(partnerId);
    if (existing) existing.forEach((t) => clearTimeout(t));
    const timers: ReturnType<typeof setTimeout>[] = [];
    // Simulated read receipt
    timers.push(
      setTimeout(() => {
        if (this.activeUserId !== fromId) return; // only for the live tab
        if (this.isUserActive(partnerId)) return; // real partner is online in another tab
        const changed = this.markReadSync(chatId, partnerId);
        if (changed) this.persist();
      }, 900)
    );
    // Simulated reply
    timers.push(
      setTimeout(() => {
        if (this.activeUserId !== fromId) return;
        if (this.isUserActive(partnerId)) return;
        const partner = this.db.users.find((u) => u.id === partnerId);
        if (!partner) return;
        const lang = (this.db.settings[partnerId] ?? defaultSettings()).lang;
        const pool = AUTO_REPLIES[partnerId]?.[lang] ?? AUTO_REPLIES[partnerId]?.ar ?? ['❤️'];
        const fromCount = this.db.messages.filter((m) => m.chatId === chatId && m.senderId === partnerId).length;
        const text = pool[fromCount % pool.length];
        const now = Date.now();
        const reply: Message = {
          id: uid('msg'),
          chatId,
          senderId: partnerId,
          kind: 'text',
          text,
          reactions: {},
          createdAt: now,
          deliveredAt: now,
          readAt: Date.now(), // sender is "looking at" the chat in this simulation
        };
        this.db.messages.push(reply);
        this.notifyIncoming(fromId, partnerId, { kind: 'message', preview: text, messageId: reply.id });
        this.persist();
      }, 1700)
    );
    this.autoTimers.set(partnerId, timers);
  }

  private markReadSync(chatId: string, readerId: string): boolean {
    let changed = false;
    const now = Date.now();
    for (const m of this.db.messages) {
      if (m.chatId === chatId && m.senderId !== readerId && !m.readAt) {
        m.readAt = now;
        changed = true;
      }
    }
    return changed;
  }

  async markChatRead(chatId: string, userId: string): Promise<void> {
    if (this.markReadSync(chatId, userId)) this.persist();
  }

  async setReaction(messageId: string, userId: string, emoji: string): Promise<void> {
    const msg = this.db.messages.find((m) => m.id === messageId);
    if (!msg) return;
    msg.reactions = msg.reactions || {};
    const list = msg.reactions[emoji] ?? [];
    if (list.includes(userId)) {
      const next = list.filter((x) => x !== userId);
      if (next.length) msg.reactions[emoji] = next;
      else delete msg.reactions[emoji];
    } else {
      // one reaction of the same emoji per user; allow multiple emojis per user
      msg.reactions[emoji] = [...list, userId];
    }
    this.persist();
  }

  async markNotificationRead(id: string, userId: string): Promise<void> {
    const n = this.db.notifications.find((x) => x.id === id && x.userId === userId);
    if (n && !n.readAt) {
      n.readAt = Date.now();
      this.persist();
    }
  }

  async markAllNotificationsRead(userId: string): Promise<void> {
    const now = Date.now();
    let changed = false;
    for (const n of this.db.notifications) {
      if (n.userId === userId && !n.readAt) {
        n.readAt = now;
        changed = true;
      }
    }
    if (changed) this.persist();
  }

  async clearNotifications(userId: string): Promise<void> {
    const before = this.db.notifications.length;
    this.db.notifications = this.db.notifications.filter((n) => n.userId !== userId);
    if (before !== this.db.notifications.length) this.persist();
  }

  async sendGift(fromId: string, input: NewGiftInput): Promise<Gift> {
    const toId = this.partnerIdOf(fromId);
    if (!toId) throw new Error('NO_PARTNER');
    const gift: Gift = {
      id: uid('gift'),
      type: input.type,
      template: input.template,
      fromId,
      toId,
      title: input.title.trim(),
      message: input.message.trim(),
      media: input.media ?? [],
      createdAt: Date.now(),
      readAt: null,
    };
    this.db.gifts.push(gift);
    this.notifyIncoming(toId, fromId, {
      kind: input.type === 'surprise' ? 'surprise' : 'gift',
      giftId: gift.id,
      preview: gift.title,
    });
    this.persist();
    return gift;
  }

  async markGiftRead(giftId: string, userId: string): Promise<void> {
    const gift = this.db.gifts.find((g) => g.id === giftId);
    if (!gift || gift.toId !== userId || gift.readAt) return;
    const now = Date.now();
    gift.readAt = now;
    for (const n of this.db.notifications) {
      if (n.userId === userId && n.giftId === giftId && !n.readAt) n.readAt = now;
    }
    this.persist();
  }

  async markGithubRead(userId: string, remoteId: string): Promise<void> {
    const key = `${userId}::${remoteId}`;
    if (this.db.githubRead[key]) return;
    this.db.githubRead[key] = Date.now();
    // Mark any matching gift notifications as read
    for (const n of this.db.notifications) {
      if (n.userId === userId && n.giftId === remoteId && !n.readAt) n.readAt = Date.now();
    }
    this.persist();
  }

  async notifyOnline(userId: string, actorId: string): Promise<void> {
    const prefs = (this.db.settings[userId] ?? defaultSettings()).notifications;
    if (!prefs.online) return;
    // avoid stacking duplicate online notifications within a minute
    const recent = this.db.notifications.find(
      (n) => n.userId === userId && n.kind === 'online' && n.actorId === actorId && Date.now() - n.createdAt < 60000
    );
    if (recent) return;
    this.pushNotification({ userId, kind: 'online', actorId });
    this.persist();
  }

  async hideGithubGift(userId: string, remoteId: string): Promise<void> {
    const key = `${userId}::${remoteId}`;
    if (this.db.githubHidden.includes(key)) return;
    this.db.githubHidden.push(key);
    this.persist();
  }

  async saveSticker(ownerId: string, name: string, media: string, opts: StickerOptions = {}): Promise<Sticker> {
    const now = Date.now();
    const kind = opts.kind ?? 'image';
    const publish = opts.publish === true;
    const st: Sticker = {
      id: uid('stk'),
      ownerId,
      name: name.trim() || 'Sticker',
      media,
      createdAt: now,
      kind,
      mime: opts.mime ?? (kind === 'video' ? 'video/webm' : kind === 'gif' ? 'image/gif' : 'image/png'),
      duration: opts.duration,
      isPublic: publish,
      publishedAt: publish ? now : undefined,
    };
    this.db.stickers.push(st);
    this.persist();
    return this.db.stickers.find((s) => s.id === st.id) ?? st;
  }

  async updateStickerPublish(id: string, ownerId: string, publish: boolean): Promise<void> {
    const st = this.db.stickers.find((s) => s.id === id && s.ownerId === ownerId);
    if (!st) return;
    if (publish) {
      if (st.isPublic && st.publishedAt) return;
      st.isPublic = true;
      st.publishedAt = Date.now();
    } else {
      if (!st.isPublic) return;
      st.isPublic = false;
      delete st.publishedAt;
    }
    this.persist();
  }

  async deleteSticker(id: string, ownerId: string): Promise<void> {
    const before = this.db.stickers.length;
    this.db.stickers = this.db.stickers.filter((s) => !(s.id === id && s.ownerId === ownerId));
    if (before !== this.db.stickers.length) this.persist();
  }

  async saveSavedSticker(ownerId: string, input: NewSavedStickerInput): Promise<SavedSticker> {
    const kind = input.kind ?? 'image';
    const saved: SavedSticker = {
      id: uid('sav'),
      ownerId,
      name: input.name.trim() || 'Sticker',
      media: input.media,
      kind,
      mime: input.mime ?? (kind === 'video' ? 'video/webm' : kind === 'gif' ? 'image/gif' : 'image/png'),
      duration: input.duration,
      createdAt: Date.now(),
      sourceStickerId: input.sourceStickerId,
      sourceOwnerId: input.sourceOwnerId,
    };
    this.db.savedStickers.push(saved);
    this.persist();
    return this.db.savedStickers.find((s) => s.id === saved.id) ?? saved;
  }

  async deleteSavedSticker(id: string, ownerId: string): Promise<void> {
    const before = this.db.savedStickers.length;
    this.db.savedStickers = this.db.savedStickers.filter((s) => !(s.id === id && s.ownerId === ownerId));
    if (before !== this.db.savedStickers.length) this.persist();
  }

  private requireAdmin(adminId: string): void {
    const u = this.db.users.find((x) => x.id === adminId);
    if (!u?.isAdmin) throw new Error('FORBIDDEN');
  }

  async createReport(reporterId: string, input: NewReportInput): Promise<Report> {
    if (input.targetType !== 'sticker') throw new Error('UNSUPPORTED_REPORT');
    const target = this.db.stickers.find((s) => s.id === input.targetId);
    if (!target || !target.isPublic) throw new Error('STICKER_NOT_FOUND');
    if (target.ownerId === reporterId) throw new Error('CANNOT_REPORT_OWN');
    const existing = this.db.reports.find(
      (r) => r.reporterId === reporterId && r.targetType === input.targetType && r.targetId === input.targetId && r.status === 'open'
    );
    if (existing) throw new Error('DUPLICATE_REPORT');
    const now = Date.now();
    const hideAt = now + (180 + Math.floor(Math.random() * 121)) * 1000;
    const report: Report = {
      id: uid('rep'),
      reporterId,
      targetType: 'sticker',
      targetId: target.id,
      targetOwnerId: target.ownerId,
      reason: input.reason,
      details: input.details?.trim().slice(0, 500) || undefined,
      stickerName: target.name,
      stickerMedia: target.media,
      stickerKind: target.kind,
      createdAt: now,
      hideAt,
      status: 'open',
    };
    this.db.reports.push(report);
    this.persist();
    return this.db.reports.find((r) => r.id === report.id) ?? report;
  }

  async dismissReport(reportId: string, adminId: string): Promise<void> {
    this.requireAdmin(adminId);
    const report = this.db.reports.find((r) => r.id === reportId);
    if (!report || report.status !== 'open') return;
    report.status = 'dismissed';
    report.resolvedAt = Date.now();
    report.resolvedBy = adminId;
    this.persist();
  }

  async removeReportedSticker(reportId: string, adminId: string): Promise<void> {
    this.requireAdmin(adminId);
    const report = this.db.reports.find((r) => r.id === reportId);
    if (!report) return;
    const now = Date.now();
    const target = this.db.stickers.find((s) => s.id === report.targetId);
    if (target) {
      target.isPublic = false;
      delete target.publishedAt;
    }
    for (const r of this.db.reports) {
      if (r.targetType === report.targetType && r.targetId === report.targetId && r.status === 'open') {
        r.status = 'removed';
        r.resolvedAt = now;
        r.resolvedBy = adminId;
      }
    }
    this.persist();
  }

  async setDevicePush(userId: string, deviceId: string, push: boolean): Promise<void> {
    const dev = this.db.devices.find((d) => d.id === deviceId);
    if (!dev) return;
    dev.userId = userId;
    if (dev.push !== push) {
      dev.push = push;
      this.persist();
    }
  }

  async resolveMediaUrl(ref: string): Promise<string | undefined> {
    // Mock media lives in IndexedDB (`media:*`) or inline data URLs; nothing remote to sign.
    return ref || undefined;
  }

  async resetDemo(): Promise<void> {
    this.autoTimers.forEach((timers) => timers.forEach((t) => clearTimeout(t)));
    this.autoTimers.clear();
    if (this.activeUserId) this.clearPresence(this.activeUserId);
    this.stopHeartbeat();
    this.activeUserId = null;
    try {
      localStorage.removeItem(SESSION_KEY);
      localStorage.removeItem(DB_KEY);
      localStorage.removeItem('memories:notified');
    } catch {
      /* ignore */
    }
    this.db = await createSeedDb();
    this.persist();
  }
}

function emptyDb(): DBShape {
  return {
    users: [],
    chats: [],
    messages: [],
    gifts: [],
    stickers: [],
    savedStickers: [],
    reports: [],
    notifications: [],
    devices: [],
    invites: [],
    settings: {},
    githubRead: {},
    githubHidden: [],
    meta: { createdAt: Date.now(), friendsGifting: false },
  };
}

function safeGet(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSet(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* ignore */
  }
}

let singleton: MockBackend | null = null;
export function getMockBackend(): MockBackend {
  if (!singleton) singleton = new MockBackend();
  return singleton;
}
