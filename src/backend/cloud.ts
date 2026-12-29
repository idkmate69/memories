import type { SupabaseClient } from '@supabase/supabase-js';
import type { Session } from './mock';
import type { Backend } from './mock';
import type {
  AppNotification,
  Chat,
  DBShape,
  Device,
  Gift,
  Lang,
  Message,
  NewGiftInput,
  NewMessageInput,
  NewReportInput,
  NewSavedStickerInput,
  Report,
  ReportReason,
  SavedSticker,
  Sticker,
  StickerKind,
  StickerOptions,
  User,
  UserSettings,
} from './types';
import { defaultSettings } from '../lib/format';
import { isElectron, platformName, uid } from '../lib/utils';

/** Auth e-mails are derived from the username with this internal domain (see scripts/supabase-setup.mjs). */
export const MEMORIES_EMAIL_DOMAIN = 'memories.local';
export const MEDIA_BUCKET = 'memories-media';
export const CLOUD_REF_PREFIX = 'sb:';

const DEVICE_KEY = 'memories:device-id';
const HEARTBEAT_MS = 5000;
const RELOAD_DEBOUNCE_MS = 180;

/** Tables whose changes require a full reload of the snapshot. */
const FULL_TABLES = ['messages', 'gifts', 'stickers', 'saved_stickers', 'reports', 'notifications', 'devices', 'github_state'] as const;
/** Tables that only affect profiles / settings (heartbeats, nickname, prefs). */
const LIGHT_TABLES = ['profiles', 'user_settings'] as const;

export type Row = Record<string, any>;

export function emailForUsername(username: string, domain = MEMORIES_EMAIL_DOMAIN): string {
  return `${username.trim().toLowerCase()}@${domain}`;
}

function toMs(v: unknown): number | undefined {
  if (v === null || v === undefined || v === '') return undefined;
  if (typeof v === 'number') return v;
  const t = new Date(String(v)).getTime();
  return Number.isFinite(t) ? t : undefined;
}

function toIso(ms: number): string {
  return new Date(ms).toISOString();
}

/* -------------------------------------------------------------------------- */
/* Row -> model mappers (pure, unit-tested in cloud.test.ts)                   */
/* -------------------------------------------------------------------------- */

export function profileToUser(r: Row): User {
  const u: User = {
    id: String(r.id),
    username: String(r.username ?? ''),
    nickname: String(r.nickname ?? ''),
    avatar: String(r.avatar ?? '💙'),
    accent: String(r.accent ?? '#0fb5d6'),
    createdAt: toMs(r.created_at) ?? Date.now(),
    mustChangePassword: !!r.must_change_password,
    isAdmin: !!r.is_admin,
  };
  const changed = toMs(r.password_changed_at);
  if (changed) u.passwordChangedAt = changed;
  return u;
}

export function rowToMessage(r: Row): Message {
  return {
    id: String(r.id),
    chatId: String(r.chat_id),
    senderId: String(r.sender_id),
    kind: r.kind ?? 'text',
    text: r.text ?? undefined,
    media: r.media ?? undefined,
    fileName: r.file_name ?? undefined,
    fileSize: r.file_size === null || r.file_size === undefined ? undefined : Number(r.file_size),
    mime: r.mime ?? undefined,
    duration: r.duration === null || r.duration === undefined ? undefined : Number(r.duration),
    bigEmoji: r.big_emoji ?? undefined,
    reactions: r.reactions && typeof r.reactions === 'object' ? (r.reactions as Record<string, string[]>) : {},
    createdAt: toMs(r.created_at) ?? 0,
    deliveredAt: toMs(r.delivered_at),
    readAt: r.read_at ? (toMs(r.read_at) ?? null) : null,
  };
}

export function rowToGift(r: Row): Gift {
  return {
    id: String(r.id),
    type: r.type,
    template: String(r.template ?? ''),
    fromId: String(r.from_id),
    toId: String(r.to_id),
    title: String(r.title ?? ''),
    message: String(r.message ?? ''),
    media: Array.isArray(r.media) ? (r.media as string[]) : [],
    createdAt: toMs(r.created_at) ?? 0,
    readAt: r.read_at ? (toMs(r.read_at) ?? null) : null,
  };
}

function stickerKind(v: unknown, mime?: string): StickerKind {
  if (v === 'video' || v === 'gif' || v === 'image') return v;
  if (mime?.startsWith('video/')) return 'video';
  if (mime === 'image/gif') return 'gif';
  return 'image';
}

export function rowToSticker(r: Row): Sticker {
  const mime = r.mime ? String(r.mime) : undefined;
  const kind = stickerKind(r.kind, mime);
  const st: Sticker = {
    id: String(r.id),
    ownerId: String(r.owner_id),
    name: String(r.name ?? 'Sticker'),
    media: String(r.media ?? ''),
    createdAt: toMs(r.created_at) ?? 0,
    kind,
    mime: mime ?? (kind === 'video' ? 'video/webm' : kind === 'gif' ? 'image/gif' : 'image/png'),
    isPublic: !!r.is_public,
  };
  const dur = r.duration === null || r.duration === undefined ? undefined : Number(r.duration);
  if (dur !== undefined && Number.isFinite(dur)) st.duration = dur;
  const pub = toMs(r.published_at);
  if (pub) st.publishedAt = pub;
  return st;
}

export function rowToSavedSticker(r: Row): SavedSticker {
  const mime = r.mime ? String(r.mime) : undefined;
  const kind = stickerKind(r.kind, mime);
  const saved: SavedSticker = {
    id: String(r.id),
    ownerId: String(r.owner_id),
    name: String(r.name ?? 'Sticker'),
    media: String(r.media ?? ''),
    kind,
    mime: mime ?? (kind === 'video' ? 'video/webm' : kind === 'gif' ? 'image/gif' : 'image/png'),
    createdAt: toMs(r.created_at) ?? 0,
  };
  const dur = r.duration === null || r.duration === undefined ? undefined : Number(r.duration);
  if (dur !== undefined && Number.isFinite(dur)) saved.duration = dur;
  if (r.source_sticker_id) saved.sourceStickerId = String(r.source_sticker_id);
  if (r.source_owner_id) saved.sourceOwnerId = String(r.source_owner_id);
  return saved;
}

export function rowToReport(r: Row): Report {
  const report: Report = {
    id: String(r.id),
    reporterId: String(r.reporter_id),
    targetType: r.target_type,
    targetId: String(r.target_id),
    targetOwnerId: r.target_owner_id ? String(r.target_owner_id) : undefined,
    reason: (r.reason ?? 'other') as ReportReason,
    details: r.details ?? undefined,
    stickerName: r.sticker_name ?? undefined,
    stickerMedia: r.sticker_media ?? undefined,
    stickerKind: r.sticker_kind ? stickerKind(r.sticker_kind) : undefined,
    createdAt: toMs(r.created_at) ?? 0,
    hideAt: toMs(r.hide_at) ?? 0,
    status: r.status ?? 'open',
  };
  const resolved = toMs(r.resolved_at);
  if (resolved) report.resolvedAt = resolved;
  if (r.resolved_by) report.resolvedBy = String(r.resolved_by);
  return report;
}

export function rowToNotification(r: Row): AppNotification {
  return {
    id: String(r.id),
    userId: String(r.user_id),
    kind: r.kind,
    createdAt: toMs(r.created_at) ?? 0,
    readAt: r.read_at ? (toMs(r.read_at) ?? null) : null,
    actorId: r.actor_id ?? undefined,
    metaKind: r.meta_kind ?? undefined,
    preview: r.preview ?? undefined,
    giftId: r.gift_id ?? undefined,
    messageId: r.message_id ?? undefined,
    title: r.title ?? undefined,
    body: r.body ?? undefined,
  };
}

export function rowToDevice(r: Row): Device {
  return {
    id: String(r.id),
    userId: String(r.user_id),
    name: String(r.name ?? 'Device'),
    platform: String(r.platform ?? ''),
    lastSeenAt: toMs(r.last_seen_at) ?? 0,
    push: !!r.push,
  };
}

export function normalizeSettings(raw: unknown, fallbackLang: Lang = 'ar'): UserSettings {
  const base = defaultSettings(fallbackLang);
  if (!raw || typeof raw !== 'object') return base;
  const r = raw as Partial<UserSettings>;
  return {
    lang: r.lang === 'en' || r.lang === 'ar' ? r.lang : base.lang,
    theme: r.theme === 'dark' || r.theme === 'light' || r.theme === 'system' ? r.theme : base.theme,
    chat: { ...base.chat, ...(r.chat && typeof r.chat === 'object' ? r.chat : {}) },
    notifications: { ...base.notifications, ...(r.notifications && typeof r.notifications === 'object' ? r.notifications : {}) },
    partnerNickname: typeof r.partnerNickname === 'string' ? r.partnerNickname : undefined,
  };
}

function emptyCloudDb(): DBShape {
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

/* -------------------------------------------------------------------------- */
/* CloudBackend                                                                */
/* -------------------------------------------------------------------------- */

/**
 * Supabase implementation of the `Backend` interface.
 *
 * - Auth: Supabase Auth (username mapped to `<username>@memories.local`).
 * - Data: Postgres tables under RLS; a full snapshot is kept in `db` for the synchronous
 *   `getDb()` API the React app relies on, refreshed after every mutation and pushed live
 *   through Realtime `postgres_changes`.
 * - Media: private Storage bucket; refs look like `sb:<uid>/<key>` and are resolved to
 *   short-lived signed URLs on demand.
 */
export class CloudBackend implements Backend {
  readonly mode = 'cloud' as const;
  private db: DBShape = emptyCloudDb();
  private listeners = new Set<() => void>();
  private presence: Record<string, number> = {};
  private activeUserId: string | null = null;
  private heartbeat: ReturnType<typeof setInterval> | null = null;
  private channel: ReturnType<SupabaseClient['channel']> | null = null;
  private reloadTimer: ReturnType<typeof setTimeout> | null = null;
  private pendingScope: 'all' | 'light' | null = null;
  private urlCache = new Map<string, { url: string; exp: number }>();

  constructor(
    private supa: SupabaseClient,
    private emailDomain: string = MEMORIES_EMAIL_DOMAIN
  ) {}

  /* ------------------------------ plumbing ------------------------------ */

  async init(): Promise<void> {
    // AppContext calls restoreSession() right after init(); the snapshot is loaded there.
    this.db = emptyCloudDb();
  }

  subscribe(cb: () => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  private emit(): void {
    for (const cb of Array.from(this.listeners)) cb();
  }

  getDb(): DBShape {
    return this.db;
  }

  getPresence(): Record<string, number> {
    return this.presence;
  }

  getDeviceId(): string {
    let id = safeGet(DEVICE_KEY);
    if (!id) {
      id = uid('dev');
      safeSet(DEVICE_KEY, id);
    }
    return id;
  }

  private me(): User | null {
    return this.activeUserId ? this.db.users.find((u) => u.id === this.activeUserId) ?? null : null;
  }

  private chatIdFor(a: string, b: string): string {
    return `dm:${[a, b].sort().join(':')}`;
  }

  private partnerIdOf(userId: string): string | null {
    const chat = this.db.chats.find((c) => c.participants.includes(userId));
    if (chat) return chat.participants.find((p) => p !== userId) ?? null;
    return this.db.users.find((u) => u.id !== userId)?.id ?? null;
  }

  private async selectRows(table: string): Promise<Row[]> {
    const { data, error } = await this.supa.from(table).select('*');
    if (error) throw new Error(`${table}: ${error.message}`);
    return (data ?? []) as Row[];
  }

  /* ------------------------------ loading ------------------------------ */

  private async loadAll(selfId: string): Promise<void> {
    this.activeUserId = selfId;
    const [profiles, settings, messages, gifts, stickers, savedStickers, reports, notifications, devices, github] = await Promise.all([
      this.selectRows('profiles'),
      this.selectRows('user_settings'),
      this.selectRows('messages'),
      this.selectRows('gifts'),
      this.selectRows('stickers'),
      this.selectRows('saved_stickers'),
      this.selectRows('reports'),
      this.selectRows('notifications'),
      this.selectRows('devices'),
      this.selectRows('github_state'),
    ]);
    this.applyAll({ profiles, settings, messages, gifts, stickers, savedStickers, reports, notifications, devices, github });
    this.emit();
  }

  private applyAll(rows: {
    profiles: Row[];
    settings: Row[];
    messages: Row[];
    gifts: Row[];
    stickers: Row[];
    savedStickers: Row[];
    reports: Row[];
    notifications: Row[];
    devices: Row[];
    github: Row[];
  }): void {
    const users = rows.profiles.map(profileToUser).sort((a, b) => a.createdAt - b.createdAt);
    const settings: Record<string, UserSettings> = {};
    for (const r of rows.settings) settings[String(r.user_id)] = normalizeSettings(r.data);

    const chats: Chat[] = [];
    if (users.length >= 2) chats.push({ id: this.chatIdFor(users[0].id, users[1].id), participants: [users[0].id, users[1].id] });

    const githubRead: Record<string, number> = {};
    const githubHidden: string[] = [];
    for (const r of rows.github) {
      const key = `${r.user_id}::${r.remote_id}`;
      if (r.read_at) githubRead[key] = toMs(r.read_at) ?? 0;
      if (r.hidden) githubHidden.push(key);
    }

    const presence: Record<string, number> = {};
    for (const p of rows.profiles) {
      const t = toMs(p.last_seen_at);
      if (t) presence[String(p.id)] = t;
    }
    this.presence = presence;

    this.db = {
      users,
      chats,
      messages: rows.messages.map(rowToMessage).sort((a, b) => a.createdAt - b.createdAt),
      gifts: rows.gifts.map(rowToGift).sort((a, b) => b.createdAt - a.createdAt),
      stickers: rows.stickers.map(rowToSticker),
      savedStickers: rows.savedStickers.map(rowToSavedSticker).sort((a, b) => b.createdAt - a.createdAt),
      reports: rows.reports.map(rowToReport).sort((a, b) => b.createdAt - a.createdAt),
      notifications: rows.notifications.map(rowToNotification).sort((a, b) => a.createdAt - b.createdAt),
      devices: rows.devices.map(rowToDevice),
      invites: [],
      settings,
      githubRead,
      githubHidden,
      meta: { createdAt: this.db.meta.createdAt, friendsGifting: false },
    };
  }

  /** Light refresh used for presence heartbeats and partner profile / settings changes. */
  private async reloadLight(): Promise<void> {
    if (!this.activeUserId) return;
    const [profiles, settings] = await Promise.all([this.selectRows('profiles'), this.selectRows('user_settings')]);
    const settingsMap: Record<string, UserSettings> = {};
    for (const r of settings) settingsMap[String(r.user_id)] = normalizeSettings(r.data);
    const presence = { ...this.presence };
    for (const p of profiles) {
      const t = toMs(p.last_seen_at);
      if (t) presence[String(p.id)] = t;
      else delete presence[String(p.id)];
    }
    this.presence = presence;
    this.db = {
      ...this.db,
      users: profiles.map(profileToUser).sort((a, b) => a.createdAt - b.createdAt),
      settings: settingsMap,
    };
    this.emit();
  }

  private async reloadOrWarn(): Promise<void> {
    if (!this.activeUserId) return;
    try {
      await this.loadAll(this.activeUserId);
    } catch (err) {
      console.warn('[memories] reload failed', err);
    }
  }

  /* ------------------------------ realtime ------------------------------ */

  private subscribeRealtime(): void {
    this.unsubscribeRealtime();
    const selfId = this.activeUserId;
    void (async () => {
      // Hand the signed-in user's JWT to the Realtime socket *before* joining the channel;
      // otherwise postgres_changes is authorized as anon and RLS silently filters every event.
      try {
        const { data } = await this.supa.auth.getSession();
        const token = data.session?.access_token;
        if (token) await this.supa.realtime.setAuth(token);
      } catch {
        /* older clients: auth is applied automatically on join */
      }
      if (!selfId || this.activeUserId !== selfId) return; // signed out while waiting
      let ch = this.supa.channel('memories-cloud');
      for (const table of FULL_TABLES) {
        ch = ch.on('postgres_changes', { event: '*', schema: 'public', table }, () => this.scheduleReload('all'));
      }
      for (const table of LIGHT_TABLES) {
        ch = ch.on('postgres_changes', { event: '*', schema: 'public', table }, () => this.scheduleReload('light'));
      }
      this.channel = ch.subscribe((status: string) => {
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') console.warn('[memories] realtime:', status);
      });
    })();
  }

  private unsubscribeRealtime(): void {
    if (this.channel) {
      void this.supa.removeChannel(this.channel);
      this.channel = null;
    }
    if (this.reloadTimer) {
      clearTimeout(this.reloadTimer);
      this.reloadTimer = null;
    }
    this.pendingScope = null;
  }

  private scheduleReload(scope: 'all' | 'light'): void {
    if (this.pendingScope !== 'all') this.pendingScope = scope;
    if (this.reloadTimer) clearTimeout(this.reloadTimer);
    this.reloadTimer = setTimeout(() => {
      this.reloadTimer = null;
      const run = this.pendingScope ?? scope;
      this.pendingScope = null;
      if (!this.activeUserId) return;
      const task = run === 'all' ? this.loadAll(this.activeUserId) : this.reloadLight();
      task.catch((err) => console.warn('[memories] realtime reload failed', err));
    }, RELOAD_DEBOUNCE_MS);
  }

  /* ------------------------------ presence ------------------------------ */

  private startHeartbeat(userId: string): void {
    this.stopHeartbeat();
    this.activeUserId = userId;
    const beat = () => {
      if (!this.activeUserId) return;
      const now = Date.now();
      this.presence = { ...this.presence, [this.activeUserId]: now };
      void this.supa
        .from('profiles')
        .update({ last_seen_at: toIso(now) })
        .eq('id', this.activeUserId)
        .then(({ error }: { error: { message: string } | null }) => {
          if (error) console.warn('[memories] heartbeat:', error.message);
        });
    };
    beat();
    this.heartbeat = setInterval(beat, HEARTBEAT_MS);
  }

  private stopHeartbeat(): void {
    if (this.heartbeat) clearInterval(this.heartbeat);
    this.heartbeat = null;
  }

  private async touchDevice(userId: string): Promise<void> {
    const known = this.db.devices.find((d) => d.id === this.getDeviceId());
    const platform = platformName();
    const hintName = platform === 'Windows' && isElectron() ? 'Memories for Windows' : `${platform} device`;
    const makeRow = (id: string): Row => ({
      id,
      user_id: userId,
      name: known?.name ?? hintName,
      platform: known?.platform ?? platform,
      last_seen_at: toIso(Date.now()),
      push: known?.push ?? false,
    });
    let id = this.getDeviceId();
    let { error } = await this.supa.from('devices').upsert(makeRow(id), { onConflict: 'id' });
    if (error) {
      // The local device id belongs to the other account on this browser: allocate a fresh one.
      id = uid('dev');
      safeSet(DEVICE_KEY, id);
      ({ error } = await this.supa.from('devices').upsert(makeRow(id), { onConflict: 'id' }));
    }
    if (error) console.warn('[memories] device:', error.message);
  }

  /* ------------------------------ auth ------------------------------ */

  async login(username: string, password: string): Promise<User> {
    const uname = username.trim().toLowerCase();
    if (!uname || !password) throw new Error('INVALID_CREDENTIALS');
    const email = emailForUsername(uname, this.emailDomain);
    const { data, error } = await this.supa.auth.signInWithPassword({ email, password });
    if (error || !data.session || !data.user) throw new Error('INVALID_CREDENTIALS');
    const selfId = data.user.id;
    try {
      await this.loadAll(selfId);
      if (!this.me()) {
        // Authenticated but no profile row: not one of the provisioned members.
        await this.supa.auth.signOut();
        this.activeUserId = null;
        this.db = emptyCloudDb();
        throw new Error('INVALID_CREDENTIALS');
      }
      await this.touchDevice(selfId);
      await this.loadAll(selfId);
    } catch (err) {
      if (err instanceof Error && err.message === 'INVALID_CREDENTIALS') throw err;
      console.warn('[memories] login load failed', err);
      // Stay signed in; the app can still retry on next launch.
      this.activeUserId = selfId;
      this.startHeartbeat(selfId);
      this.subscribeRealtime();
      const fallback: User = {
        id: selfId,
        username: uname,
        nickname: data.user.user_metadata?.nickname ?? uname,
        avatar: '💙',
        accent: '#0fb5d6',
        createdAt: Date.now(),
      };
      this.db = { ...emptyCloudDb(), users: [fallback] };
      this.emit();
      return fallback;
    }
    this.startHeartbeat(selfId);
    this.subscribeRealtime();
    return this.me()!;
  }

  async logout(): Promise<void> {
    const selfId = this.activeUserId;
    this.stopHeartbeat();
    this.unsubscribeRealtime();
    this.activeUserId = null;
    if (selfId) {
      try {
        await this.supa.from('profiles').update({ last_seen_at: null }).eq('id', selfId);
      } catch {
        /* best effort */
      }
    }
    try {
      await this.supa.auth.signOut();
    } catch {
      /* best effort */
    }
    this.presence = {};
    this.urlCache.clear();
    this.db = emptyCloudDb();
    this.emit();
  }

  async restoreSession(): Promise<Session | null> {
    try {
      const { data, error } = await this.supa.auth.getSession();
      if (error || !data.session?.user) return null;
      const selfId = data.session.user.id;
      await this.loadAll(selfId);
      if (!this.me()) return null;
      await this.touchDevice(selfId);
      await this.loadAll(selfId);
      this.startHeartbeat(selfId);
      this.subscribeRealtime();
      return { userId: selfId, deviceId: this.getDeviceId() };
    } catch (err) {
      console.warn('[memories] restoreSession failed', err);
      return null;
    }
  }

  async updateProfile(userId: string, patch: { nickname?: string; avatar?: string }): Promise<void> {
    const row: Row = {};
    if (patch.nickname !== undefined && patch.nickname.trim()) row.nickname = patch.nickname.trim().slice(0, 40);
    if (patch.avatar !== undefined) row.avatar = patch.avatar;
    if (!Object.keys(row).length) return;
    const { error } = await this.supa.from('profiles').update(row).eq('id', userId);
    if (error) throw new Error(error.message);
    await this.reloadOrWarn();
  }

  async changePassword(userId: string, current: string | null, next: string): Promise<boolean> {
    const me = this.me();
    if (!me || me.id !== userId) return false;
    // Changing without the current password is only allowed for the forced first-login change.
    if (current === null && !me.mustChangePassword) return false;
    try {
      if (current !== null) {
        const { error } = await this.supa.auth.signInWithPassword({
          email: emailForUsername(me.username, this.emailDomain),
          password: current,
        });
        if (error) return false;
      }
      const { error: updErr } = await this.supa.auth.updateUser({ password: next });
      if (updErr) return false;
      const { error: rpcErr } = await this.supa.rpc('mark_password_changed');
      if (rpcErr) console.warn('[memories] mark_password_changed:', rpcErr.message);
    } catch (err) {
      console.warn('[memories] changePassword failed', err);
      return false;
    }
    await this.reloadOrWarn();
    return true;
  }

  async updateSettings(userId: string, updater: (s: UserSettings) => UserSettings): Promise<void> {
    const cur = this.db.settings[userId] ?? defaultSettings();
    const next = updater(cur);
    const { error } = await this.supa
      .from('user_settings')
      .upsert({ user_id: userId, data: next, updated_at: toIso(Date.now()) }, { onConflict: 'user_id' });
    if (error) throw new Error(error.message);
    await this.reloadOrWarn();
  }

  /* ------------------------------ notifications ------------------------------ */

  private async notifyIncoming(
    recipientId: string,
    senderId: string,
    input: { kind: 'message' | 'media' | 'gift' | 'surprise'; metaKind?: AppNotification['metaKind']; preview?: string; giftId?: string; messageId?: string }
  ): Promise<void> {
    // Always ask the server for the recipient's current notification toggles, so a pref
    // changed on their phone a second ago is honoured even before Realtime catches up.
    let recipientSettings = this.db.settings[recipientId];
    try {
      const { data } = await this.supa.from('user_settings').select('data').eq('user_id', recipientId).maybeSingle();
      if (data && (data as Row).data) recipientSettings = normalizeSettings((data as Row).data);
    } catch {
      /* fall back to the snapshot */
    }
    const prefs = (recipientSettings ?? defaultSettings()).notifications;
    const allowed =
      input.kind === 'message'
        ? prefs.message
        : input.kind === 'media'
          ? prefs.media
          : input.kind === 'gift'
            ? prefs.gift
            : prefs.surprise;
    if (!allowed) return;
    try {
      const { error } = await this.supa.from('notifications').insert({
        id: uid('ntf'),
        user_id: recipientId,
        kind: input.kind,
        actor_id: senderId,
        meta_kind: input.metaKind ?? null,
        preview: input.preview ?? null,
        gift_id: input.giftId ?? null,
        message_id: input.messageId ?? null,
        created_at: toIso(Date.now()),
        read_at: null,
      });
      if (error) console.warn('[memories] notify:', error.message);
    } catch (err) {
      console.warn('[memories] notify failed', err);
    }
  }

  /* ------------------------------ messages ------------------------------ */

  async sendMessage(senderId: string, input: NewMessageInput): Promise<Message> {
    const partnerId = this.partnerIdOf(senderId);
    if (!partnerId) throw new Error('NO_PARTNER');
    const chatId = this.chatIdFor(senderId, partnerId);
    const id = uid('msg');
    const now = Date.now();
    const row: Row = {
      id,
      chat_id: chatId,
      sender_id: senderId,
      kind: input.kind,
      text: input.text ?? null,
      media: input.media ?? null,
      file_name: input.fileName ?? null,
      file_size: input.fileSize ?? null,
      mime: input.mime ?? null,
      duration: input.duration ?? null,
      big_emoji: input.bigEmoji ?? null,
      reactions: {},
      created_at: toIso(now),
      delivered_at: toIso(now),
      read_at: null,
    };
    const { error } = await this.supa.from('messages').insert(row);
    if (error) throw new Error(error.message);

    if (input.kind === 'text') {
      await this.notifyIncoming(partnerId, senderId, { kind: 'message', preview: (input.text || '').slice(0, 80), messageId: id });
    } else {
      await this.notifyIncoming(partnerId, senderId, {
        kind: 'media',
        metaKind: input.kind,
        preview: input.text?.slice(0, 80) || input.fileName || '',
        messageId: id,
      });
    }

    await this.reloadOrWarn();
    return this.db.messages.find((m) => m.id === id) ?? rowToMessage(row);
  }

  async markChatRead(chatId: string, userId: string): Promise<void> {
    const { data, error } = await this.supa
      .from('messages')
      .update({ read_at: toIso(Date.now()) })
      .eq('chat_id', chatId)
      .neq('sender_id', userId)
      .is('read_at', null)
      .select('id');
    if (error) {
      console.warn('[memories] markChatRead:', error.message);
      return;
    }
    if (data && data.length) await this.reloadOrWarn();
  }

  async setReaction(messageId: string, _userId: string, emoji: string): Promise<void> {
    // Server-side atomic toggle (row-locked) so the two phones can never overwrite each other.
    const { error } = await this.supa.rpc('toggle_reaction', { p_message_id: messageId, p_emoji: emoji });
    if (error) {
      console.warn('[memories] setReaction:', error.message);
      return;
    }
    await this.reloadOrWarn();
  }

  /* ------------------------------ notifications (writes) ------------------------------ */

  async markNotificationRead(id: string, userId: string): Promise<void> {
    const n = this.db.notifications.find((x) => x.id === id && x.userId === userId);
    if (!n || n.readAt) return;
    const { error } = await this.supa
      .from('notifications')
      .update({ read_at: toIso(Date.now()) })
      .eq('id', id)
      .eq('user_id', userId)
      .is('read_at', null);
    if (!error) await this.reloadOrWarn();
  }

  async markAllNotificationsRead(userId: string): Promise<void> {
    // No local short-circuit: the snapshot may lag behind the server by a Realtime tick.
    const { error } = await this.supa
      .from('notifications')
      .update({ read_at: toIso(Date.now()) })
      .eq('user_id', userId)
      .is('read_at', null);
    if (!error) await this.reloadOrWarn();
  }

  async clearNotifications(userId: string): Promise<void> {
    const { error } = await this.supa.from('notifications').delete().eq('user_id', userId);
    if (!error) await this.reloadOrWarn();
  }

  async notifyOnline(userId: string, actorId: string): Promise<void> {
    // "Your partner just came online": the recipient is always the signed-in member and the
    // actor is the partner. The row is created by the notify_partner_online() definer RPC so
    // direct inserts can keep requiring actor_id = auth.uid() (no forged notifications).
    if (!userId || !actorId || userId !== this.activeUserId) return;
    const prefs = (this.db.settings[userId] ?? defaultSettings()).notifications;
    if (!prefs.online) return;
    const recent = this.db.notifications.find(
      (n) => n.userId === userId && n.kind === 'online' && n.actorId === actorId && Date.now() - n.createdAt < 60000
    );
    if (recent) return;
    const { error } = await this.supa.rpc('notify_partner_online');
    if (error) {
      console.warn('[memories] notifyOnline:', error.message);
      return;
    }
    await this.reloadOrWarn();
  }

  /* ------------------------------ gifts ------------------------------ */

  async sendGift(fromId: string, input: NewGiftInput): Promise<Gift> {
    const toId = this.partnerIdOf(fromId);
    if (!toId) throw new Error('NO_PARTNER');
    const id = uid('gift');
    const title = input.title.trim();
    const row: Row = {
      id,
      type: input.type,
      template: input.template,
      from_id: fromId,
      to_id: toId,
      title,
      message: input.message.trim(),
      media: input.media ?? [],
      created_at: toIso(Date.now()),
      read_at: null,
    };
    const { error } = await this.supa.from('gifts').insert(row);
    if (error) throw new Error(error.message);
    await this.notifyIncoming(toId, fromId, {
      kind: input.type === 'surprise' ? 'surprise' : 'gift',
      giftId: id,
      preview: title,
    });
    await this.reloadOrWarn();
    return this.db.gifts.find((g) => g.id === id) ?? rowToGift(row);
  }

  async markGiftRead(giftId: string, userId: string): Promise<void> {
    const gift = this.db.gifts.find((g) => g.id === giftId);
    if (!gift || gift.toId !== userId || gift.readAt) return;
    const now = toIso(Date.now());
    const { error } = await this.supa.from('gifts').update({ read_at: now }).eq('id', giftId).eq('to_id', userId).is('read_at', null);
    if (error) {
      console.warn('[memories] markGiftRead:', error.message);
      return;
    }
    await this.supa
      .from('notifications')
      .update({ read_at: now })
      .eq('user_id', userId)
      .eq('gift_id', giftId)
      .is('read_at', null);
    await this.reloadOrWarn();
  }

  async markGithubRead(userId: string, remoteId: string): Promise<void> {
    const key = `${userId}::${remoteId}`;
    if (this.db.githubRead[key]) return;
    const now = toIso(Date.now());
    const { error } = await this.supa
      .from('github_state')
      .upsert({ user_id: userId, remote_id: remoteId, read_at: now }, { onConflict: 'user_id,remote_id' });
    if (error) {
      console.warn('[memories] markGithubRead:', error.message);
      return;
    }
    await this.supa
      .from('notifications')
      .update({ read_at: now })
      .eq('user_id', userId)
      .eq('gift_id', remoteId)
      .is('read_at', null);
    await this.reloadOrWarn();
  }

  async hideGithubGift(userId: string, remoteId: string): Promise<void> {
    const key = `${userId}::${remoteId}`;
    if (this.db.githubHidden.includes(key)) return;
    const { error } = await this.supa
      .from('github_state')
      .upsert({ user_id: userId, remote_id: remoteId, hidden: true }, { onConflict: 'user_id,remote_id' });
    if (error) {
      console.warn('[memories] hideGithubGift:', error.message);
      return;
    }
    await this.reloadOrWarn();
  }

  /* ------------------------------ stickers ------------------------------ */

  async saveSticker(ownerId: string, name: string, media: string, opts: StickerOptions = {}): Promise<Sticker> {
    const now = Date.now();
    const kind = opts.kind ?? 'image';
    const publish = opts.publish === true;
    const row: Row = {
      id: uid('stk'),
      owner_id: ownerId,
      name: name.trim() || 'Sticker',
      media,
      kind,
      mime: opts.mime ?? (kind === 'video' ? 'video/webm' : kind === 'gif' ? 'image/gif' : 'image/png'),
      duration: opts.duration ?? null,
      is_public: publish,
      published_at: publish ? toIso(now) : null,
      created_at: toIso(now),
    };
    const { error } = await this.supa.from('stickers').insert(row);
    if (error) throw new Error(error.message);
    await this.reloadOrWarn();
    return this.db.stickers.find((s) => s.id === row.id) ?? rowToSticker(row);
  }

  async updateStickerPublish(id: string, ownerId: string, publish: boolean): Promise<void> {
    const row: Row = publish
      ? { is_public: true, published_at: toIso(Date.now()) }
      : { is_public: false, published_at: null };
    const { error } = await this.supa.from('stickers').update(row).eq('id', id).eq('owner_id', ownerId);
    if (error) {
      console.warn('[memories] updateStickerPublish:', error.message);
      return;
    }
    await this.reloadOrWarn();
  }

  async deleteSticker(id: string, ownerId: string): Promise<void> {
    const { error } = await this.supa.from('stickers').delete().eq('id', id).eq('owner_id', ownerId);
    if (error) {
      console.warn('[memories] deleteSticker:', error.message);
      return;
    }
    await this.reloadOrWarn();
  }

  /* ------------------------------ saved stickers & reports ------------------------------ */

  async saveSavedSticker(ownerId: string, input: NewSavedStickerInput): Promise<SavedSticker> {
    const kind = input.kind ?? 'image';
    const row: Row = {
      id: uid('sav'),
      owner_id: ownerId,
      name: input.name.trim() || 'Sticker',
      media: input.media,
      kind,
      mime: input.mime ?? (kind === 'video' ? 'video/webm' : kind === 'gif' ? 'image/gif' : 'image/png'),
      duration: input.duration ?? null,
      source_sticker_id: input.sourceStickerId ?? null,
      source_owner_id: input.sourceOwnerId ?? null,
      created_at: toIso(Date.now()),
    };
    const { error } = await this.supa.from('saved_stickers').insert(row);
    if (error) throw new Error(error.message);
    await this.reloadOrWarn();
    return this.db.savedStickers.find((s) => s.id === row.id) ?? rowToSavedSticker(row);
  }

  async deleteSavedSticker(id: string, ownerId: string): Promise<void> {
    const { error } = await this.supa.from('saved_stickers').delete().eq('id', id).eq('owner_id', ownerId);
    if (error) {
      console.warn('[memories] deleteSavedSticker:', error.message);
      return;
    }
    await this.reloadOrWarn();
  }

  async createReport(reporterId: string, input: NewReportInput): Promise<Report> {
    if (input.targetType !== 'sticker') throw new Error('UNSUPPORTED_REPORT');
    const { error } = await this.supa.rpc('create_sticker_report', {
      p_target_id: input.targetId,
      p_reason: input.reason,
      p_details: input.details?.trim().slice(0, 500) ?? null,
    });
    if (error) {
      const msg = error.message || '';
      for (const code of ['DUPLICATE_REPORT', 'STICKER_NOT_FOUND', 'CANNOT_REPORT_OWN', 'INVALID_REASON']) {
        if (msg.includes(code)) throw new Error(code);
      }
      throw new Error(msg);
    }
    await this.reloadOrWarn();
    const found = this.db.reports.find((r) => r.reporterId === reporterId && r.targetId === input.targetId && r.status === 'open');
    if (found) return found;
    return {
      id: '',
      reporterId,
      targetType: 'sticker',
      targetId: input.targetId,
      reason: input.reason,
      createdAt: Date.now(),
      hideAt: Date.now() + 180000,
      status: 'open',
    };
  }

  async dismissReport(reportId: string, adminId: string): Promise<void> {
    void adminId;
    const { error } = await this.supa.rpc('admin_dismiss_report', { p_report_id: reportId });
    if (error) throw new Error(error.message);
    await this.reloadOrWarn();
  }

  async removeReportedSticker(reportId: string, adminId: string): Promise<void> {
    void adminId;
    const { error } = await this.supa.rpc('admin_remove_reported_sticker', { p_report_id: reportId });
    if (error) throw new Error(error.message);
    await this.reloadOrWarn();
  }

  /* ------------------------------ devices ------------------------------ */

  async setDevicePush(userId: string, deviceId: string, push: boolean): Promise<void> {
    const dev = this.db.devices.find((d) => d.id === deviceId);
    if (!dev || dev.userId !== userId || dev.push === push) return;
    const { error } = await this.supa.from('devices').update({ push }).eq('id', deviceId).eq('user_id', userId);
    if (error) {
      console.warn('[memories] setDevicePush:', error.message);
      return;
    }
    await this.reloadOrWarn();
  }

  /** Cloud data is real and shared — there is no demo state to wipe; just sign out. */
  async resetDemo(): Promise<void> {
    await this.logout();
  }

  /* ------------------------------ media ------------------------------ */

  async uploadMedia(blob: Blob, key: string): Promise<string> {
    if (!this.activeUserId) throw new Error('NOT_LOGGED_IN');
    const path = `${this.activeUserId}/${key}`;
    const { error } = await this.supa.storage.from(MEDIA_BUCKET).upload(path, blob, {
      upsert: false,
      contentType: blob.type || 'application/octet-stream',
    });
    if (error) throw new Error(error.message);
    return `${CLOUD_REF_PREFIX}${path}`;
  }

  async resolveMediaUrl(ref: string): Promise<string | undefined> {
    if (!ref) return undefined;
    if (!ref.startsWith(CLOUD_REF_PREFIX)) return ref;
    const path = ref.slice(CLOUD_REF_PREFIX.length);
    const hit = this.urlCache.get(path);
    if (hit && hit.exp - 60000 > Date.now()) return hit.url;
    try {
      const { data, error } = await this.supa.storage.from(MEDIA_BUCKET).createSignedUrl(path, 3600);
      if (error || !data) return undefined;
      const url = (data as { signedUrl?: string; signedURL?: string }).signedUrl ?? (data as { signedURL?: string }).signedURL;
      if (!url) return undefined;
      this.urlCache.set(path, { url, exp: Date.now() + 3600_000 });
      return url;
    } catch {
      return undefined;
    }
  }
}
