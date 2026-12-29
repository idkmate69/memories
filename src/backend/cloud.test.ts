// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  CloudBackend,
  emailForUsername,
  normalizeSettings,
  profileToUser,
  rowToDevice,
  rowToGift,
  rowToMessage,
  rowToNotification,
  rowToReport,
  rowToSavedSticker,
  rowToSticker,
  type Row,
} from './cloud';

/* -------------------------------------------------------------------------- */
/* Pure mappers                                                               */
/* -------------------------------------------------------------------------- */

describe('cloud mappers', () => {
  it('maps usernames to the internal auth e-mail', () => {
    expect(emailForUsername('  Hozy_501 ')).toBe('hozy_501@memories.local');
    expect(emailForUsername('6oo6il', 'example.org')).toBe('6oo6il@example.org');
  });

  it('maps a profile row to a User (camelCase, timestamps, optional password state)', () => {
    const u = profileToUser({
      id: 'u1',
      username: '6oo6il',
      nickname: 'Malak',
      avatar: '🌸',
      accent: '#ec4899',
      created_at: '2026-12-28T10:00:00.000Z',
      must_change_password: true,
      password_changed_at: null,
    });
    expect(u).toMatchObject({ id: 'u1', username: '6oo6il', nickname: 'Malak', avatar: '🌸', accent: '#ec4899', mustChangePassword: true });
    expect(u.createdAt).toBe(Date.parse('2026-12-28T10:00:00.000Z'));
    expect(u.passwordChangedAt).toBeUndefined();
    expect('passwordHash' in u).toBe(false);

    const changed = profileToUser({ id: 'u2', username: 'hozy_501', nickname: 'Hozy', must_change_password: false, password_changed_at: '2026-12-28T11:00:00.000Z' });
    expect(changed.mustChangePassword).toBe(false);
    expect(changed.passwordChangedAt).toBe(Date.parse('2026-12-28T11:00:00.000Z'));
    expect(changed.avatar).toBe('💙');
  });

  it('maps a message row including bigint-as-string sizes, reactions and null read_at', () => {
    const m = rowToMessage({
      id: 'msg-1',
      chat_id: 'dm:a:b',
      sender_id: 'u1',
      kind: 'voice',
      text: null,
      media: 'sb:u1/m-1',
      file_size: '2048',
      duration: 3.5,
      reactions: { '❤️': ['u2'] },
      created_at: '2026-12-28T10:00:00.000Z',
      delivered_at: '2026-12-28T10:00:01.000Z',
      read_at: null,
    });
    expect(m).toMatchObject({ id: 'msg-1', kind: 'voice', media: 'sb:u1/m-1', fileSize: 2048, duration: 3.5, reactions: { '❤️': ['u2'] }, readAt: null });
    expect(m.text).toBeUndefined();
    expect(m.createdAt).toBe(Date.parse('2026-12-28T10:00:00.000Z'));
    expect(m.deliveredAt).toBe(Date.parse('2026-12-28T10:00:01.000Z'));

    const bad = rowToMessage({ id: 'x', chat_id: 'c', sender_id: 'u', kind: 'text', reactions: null, created_at: '2026-01-01T00:00:00Z' });
    expect(bad.reactions).toEqual({});
  });

  it('maps gifts, stickers, notifications and devices', () => {
    const g = rowToGift({
      id: 'g1',
      type: 'media',
      template: 'polaroid',
      from_id: 'u1',
      to_id: 'u2',
      title: 'Surprise',
      message: 'For you',
      media: ['sb:u1/a', 'sb:u1/b'],
      created_at: '2026-12-28T10:00:00.000Z',
      read_at: '2026-12-28T12:00:00.000Z',
    });
    expect(g).toMatchObject({ id: 'g1', type: 'media', template: 'polaroid', fromId: 'u1', toId: 'u2', title: 'Surprise', message: 'For you', media: ['sb:u1/a', 'sb:u1/b'] });
    expect(g.readAt).toBe(Date.parse('2026-12-28T12:00:00.000Z'));
    expect(rowToGift({ id: 'g2', type: 'card', template: 't', from_id: 'a', to_id: 'b', media: null }).media).toEqual([]);

    const s = rowToSticker({ id: 's1', owner_id: 'u1', name: 'Cat', media: 'sb:u1/x', created_at: '2026-12-28T10:00:00.000Z' });
    expect(s).toEqual({
      id: 's1', ownerId: 'u1', name: 'Cat', media: 'sb:u1/x', createdAt: Date.parse('2026-12-28T10:00:00.000Z'),
      kind: 'image', mime: 'image/png', isPublic: false,
    });
    const video = rowToSticker({
      id: 's2', owner_id: 'u1', name: 'Loop', media: 'sb:u1/v', created_at: '2026-12-28T10:00:00.000Z',
      kind: 'video', mime: 'video/webm', duration: 4.2, is_public: true, published_at: '2026-12-28T11:00:00.000Z',
    });
    expect(video).toMatchObject({ kind: 'video', mime: 'video/webm', duration: 4.2, isPublic: true, publishedAt: Date.parse('2026-12-28T11:00:00.000Z') });
    const gifSticker = rowToSticker({ id: 's3', owner_id: 'u1', name: 'GIF', media: 'sb:u1/g', kind: 'gif', is_public: true });
    expect(gifSticker).toMatchObject({ kind: 'gif', mime: 'image/gif', isPublic: true });

    const saved = rowToSavedSticker({
      id: 'sv1', owner_id: 'u1', name: 'Cat copy', media: 'sb:u2/x', kind: 'gif', mime: 'image/gif',
      source_sticker_id: 's1', source_owner_id: 'u2', created_at: '2026-12-28T10:00:00.000Z',
    });
    expect(saved).toMatchObject({ id: 'sv1', ownerId: 'u1', media: 'sb:u2/x', kind: 'gif', sourceStickerId: 's1', sourceOwnerId: 'u2' });

    const report = rowToReport({
      id: 'r1', reporter_id: 'u1', target_type: 'sticker', target_id: 's1', target_owner_id: 'u2',
      reason: 'spam', details: 'noise', sticker_name: 'Cat', sticker_media: 'sb:u2/x', sticker_kind: 'image',
      created_at: '2026-12-28T10:00:00.000Z', hide_at: '2026-12-28T10:04:00.000Z', status: 'open', resolved_at: null, resolved_by: null,
    });
    expect(report).toMatchObject({
      id: 'r1', reporterId: 'u1', targetType: 'sticker', targetId: 's1', targetOwnerId: 'u2', reason: 'spam', details: 'noise',
      stickerName: 'Cat', stickerMedia: 'sb:u2/x', stickerKind: 'image', status: 'open',
    });
    expect(report.hideAt - report.createdAt).toBe(240000);

    const n = rowToNotification({
      id: 'n1',
      user_id: 'u2',
      kind: 'media',
      created_at: '2026-12-28T10:00:00.000Z',
      read_at: null,
      actor_id: 'u1',
      meta_kind: 'voice',
      preview: 'hi',
      message_id: 'm1',
      gift_id: null,
      title: null,
      body: null,
    });
    expect(n).toMatchObject({ id: 'n1', userId: 'u2', kind: 'media', actorId: 'u1', metaKind: 'voice', preview: 'hi', messageId: 'm1', readAt: null });
    expect(n.giftId).toBeUndefined();
    expect(n.title).toBeUndefined();

    const d = rowToDevice({ id: 'd1', user_id: 'u1', name: 'Redmi Note 14 Pro 5G', platform: 'Android', last_seen_at: '2026-12-28T10:00:00.000Z', push: true });
    expect(d).toEqual({ id: 'd1', userId: 'u1', name: 'Redmi Note 14 Pro 5G', platform: 'Android', lastSeenAt: Date.parse('2026-12-28T10:00:00.000Z'), push: true });
  });

  it('normalizes settings: defaults fill missing keys, unknown enum values fall back', () => {
    const empty = normalizeSettings(null);
    expect(empty.lang).toBe('ar');
    expect(empty.theme).toBe('light');
    expect(empty.notifications.message).toBe(true);

    const partial = normalizeSettings({ lang: 'en', theme: 'neon', notifications: { sound: false }, chat: { bgBlur: 60 } });
    expect(partial.lang).toBe('en');
    expect(partial.theme).toBe('light');
    expect(partial.notifications).toMatchObject({ message: true, sound: false });
    expect(partial.chat).toMatchObject({ bgBlur: 60, bubbleColor: '#0fb5d6' });

    expect(normalizeSettings({ lang: 'xx', theme: 'dark', partnerNickname: 'قلبي' })).toMatchObject({ lang: 'ar', theme: 'dark', partnerNickname: 'قلبي' });
  });
});

/* -------------------------------------------------------------------------- */
/* In-memory fake Supabase client                                             */
/* -------------------------------------------------------------------------- */

interface FakeUser {
  id: string;
  email: string;
  password: string;
  user_metadata?: Row;
}

interface FakeResult {
  data: any;
  error: { message: string } | null;
}

type ChangeHandler = (payload: unknown) => void;

class FakeDb {
  tables: Record<string, Row[]> = {
    profiles: [],
    user_settings: [],
    messages: [],
    gifts: [],
    stickers: [],
    saved_stickers: [],
    reports: [],
    notifications: [],
    devices: [],
    github_state: [],
  };
  users: FakeUser[] = [];
  handlers: Array<{ table: string; cb: ChangeHandler }> = [];
  uploads: Array<{ bucket: string; path: string; contentType?: string }> = [];

  rows(table: string): Row[] {
    return this.tables[table];
  }

  /** Simulate a Realtime postgres_changes event for a table. */
  emit(table: string): void {
    for (const h of this.handlers.filter((x) => x.table === table)) h.cb({ eventType: '*', table });
  }

  client(): FakeClient {
    return new FakeClient(this);
  }
}

class FakeQuery implements PromiseLike<FakeResult> {
  private op: 'select' | 'insert' | 'update' | 'upsert' | 'delete' = 'select';
  private payload: any = null;
  private filters: Array<(r: Row) => boolean> = [];
  private selectCols: string | null = null;
  private returning = false;
  private conflict = 'id';

  constructor(private db: FakeDb, private table: string) {}

  select(cols = '*') {
    this.selectCols = cols;
    if (this.op !== 'select') this.returning = true;
    return this;
  }
  insert(payload: any) {
    this.op = 'insert';
    this.payload = payload;
    return this;
  }
  update(payload: any) {
    this.op = 'update';
    this.payload = payload;
    return this;
  }
  upsert(payload: any, opts?: { onConflict?: string }) {
    this.op = 'upsert';
    this.payload = payload;
    this.conflict = opts?.onConflict ?? 'id';
    return this;
  }
  delete() {
    this.op = 'delete';
    return this;
  }
  eq(col: string, val: any) {
    this.filters.push((r) => r[col] === val);
    return this;
  }
  neq(col: string, val: any) {
    this.filters.push((r) => r[col] !== val);
    return this;
  }
  is(col: string, val: any) {
    this.filters.push((r) => (r[col] ?? null) === val);
    return this;
  }

  async maybeSingle(): Promise<FakeResult> {
    const res = this.run();
    const rows = Array.isArray(res.data) ? res.data : [];
    return { data: rows[0] ?? null, error: null };
  }

  private match(r: Row): boolean {
    return this.filters.every((f) => f(r));
  }

  private project(r: Row): Row {
    if (!this.selectCols || this.selectCols === '*') return { ...r };
    const out: Row = {};
    for (const c of this.selectCols.split(',').map((x) => x.trim())) out[c] = r[c];
    return out;
  }

  private run(): FakeResult {
    const rows = this.db.rows(this.table);
    if (this.op === 'select') {
      return { data: rows.filter((r) => this.match(r)).map((r) => this.project(r)), error: null };
    }
    if (this.op === 'insert') {
      const items: Row[] = Array.isArray(this.payload) ? this.payload : [this.payload];
      for (const it of items) rows.push({ ...it });
      return { data: this.returning ? items.map((i) => this.project(i)) : null, error: null };
    }
    if (this.op === 'update') {
      const hit = rows.filter((r) => this.match(r));
      for (const r of hit) Object.assign(r, this.payload);
      return { data: this.returning ? hit.map((r) => this.project(r)) : null, error: null };
    }
    if (this.op === 'upsert') {
      const keys = this.conflict.split(',').map((k) => k.trim());
      const items: Row[] = Array.isArray(this.payload) ? this.payload : [this.payload];
      for (const it of items) {
        const existing = rows.find((r) => keys.every((k) => r[k] === it[k]));
        if (existing) Object.assign(existing, it);
        else rows.push({ ...it });
      }
      return { data: null, error: null };
    }
    // delete
    this.db.tables[this.table] = rows.filter((r) => !this.match(r));
    return { data: null, error: null };
  }

  then<TResult1 = FakeResult, TResult2 = never>(
    onfulfilled?: ((value: FakeResult) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: any) => TResult2 | PromiseLike<TResult2>) | null
  ): PromiseLike<TResult1 | TResult2> {
    return Promise.resolve(this.run()).then(onfulfilled, onrejected);
  }
}

class FakeClient {
  private session: { user: { id: string; email?: string; user_metadata?: Row } } | null = null;
  private channels: Array<{ handlers: Array<{ table: string; cb: ChangeHandler }> }> = [];

  readonly auth = {
    signInWithPassword: async ({ email, password }: { email: string; password: string }) => {
      const u = this.db.users.find((x) => x.email === email && x.password === password);
      if (!u) return { data: { user: null, session: null }, error: { message: 'Invalid login credentials' } };
      this.session = { user: { id: u.id, email: u.email, user_metadata: u.user_metadata } };
      return { data: { user: this.session.user, session: this.session }, error: null };
    },
    signOut: async () => {
      this.session = null;
      return { error: null };
    },
    getSession: async () => ({ data: { session: this.session }, error: null }),
    updateUser: async ({ password }: { password: string }) => {
      const cur = this.db.users.find((x) => x.id === this.session?.user.id);
      if (!cur) return { data: { user: null }, error: { message: 'Not signed in' } };
      cur.password = password;
      return { data: { user: this.session!.user }, error: null };
    },
  };

  readonly realtime = { setAuth: async () => {} };

  constructor(private db: FakeDb) {}

  from(table: string): FakeQuery {
    return new FakeQuery(this.db, table);
  }

  async rpc(fn: string, args?: Row): Promise<FakeResult> {
    if (fn === 'mark_password_changed' && this.session) {
      const p = this.db.tables.profiles.find((x) => x.id === this.session!.user.id);
      if (p) {
        p.must_change_password = false;
        p.password_changed_at = new Date().toISOString();
      }
    }
    if (fn === 'toggle_reaction' && this.session && args) {
      const msg = this.db.tables.messages.find((x) => x.id === args.p_message_id);
      if (!msg) return { data: null, error: null };
      const me = this.session.user.id;
      const reactions: Record<string, string[]> = { ...(msg.reactions ?? {}) };
      const emoji = String(args.p_emoji);
      const list = reactions[emoji] ?? [];
      if (list.includes(me)) {
        const next = list.filter((x) => x !== me);
        if (next.length) reactions[emoji] = next;
        else delete reactions[emoji];
      } else {
        reactions[emoji] = [...list, me];
      }
      msg.reactions = reactions;
      return { data: reactions, error: null };
    }
    if (fn === 'create_sticker_report' && this.session && args) {
      const me = this.session.user.id;
      const st = this.db.tables.stickers.find((x) => x.id === args.p_target_id);
      if (!st || !st.is_public) return { data: null, error: { message: 'STICKER_NOT_FOUND' } };
      if (st.owner_id === me) return { data: null, error: { message: 'CANNOT_REPORT_OWN' } };
      if (this.db.tables.reports.some((r) => r.reporter_id === me && r.target_type === 'sticker' && r.target_id === st.id && r.status === 'open')) {
        return { data: null, error: { message: 'DUPLICATE_REPORT' } };
      }
      const now = Date.now();
      const row: Row = {
        id: `rep-fake-${this.db.tables.reports.length}`,
        reporter_id: me,
        target_type: 'sticker',
        target_id: st.id,
        target_owner_id: st.owner_id,
        reason: args.p_reason,
        details: args.p_details ?? null,
        sticker_name: st.name,
        sticker_media: st.media,
        sticker_kind: st.kind ?? 'image',
        created_at: new Date(now).toISOString(),
        hide_at: new Date(now + 240000).toISOString(),
        status: 'open',
        resolved_at: null,
        resolved_by: null,
      };
      this.db.tables.reports.push(row);
      return { data: row, error: null };
    }
    if (fn === 'admin_dismiss_report' && this.session && args) {
      const p = this.db.tables.profiles.find((x) => x.id === this.session!.user.id);
      if (!p?.is_admin) return { data: null, error: { message: 'FORBIDDEN' } };
      const rep = this.db.tables.reports.find((r) => r.id === args.p_report_id && r.status === 'open');
      if (rep) {
        rep.status = 'dismissed';
        rep.resolved_at = new Date().toISOString();
        rep.resolved_by = this.session.user.id;
      }
      return { data: null, error: null };
    }
    if (fn === 'admin_remove_reported_sticker' && this.session && args) {
      const p = this.db.tables.profiles.find((x) => x.id === this.session!.user.id);
      if (!p?.is_admin) return { data: null, error: { message: 'FORBIDDEN' } };
      const rep = this.db.tables.reports.find((r) => r.id === args.p_report_id);
      if (rep) {
        const st = this.db.tables.stickers.find((x) => x.id === rep.target_id);
        if (st) {
          st.is_public = false;
          st.published_at = null;
        }
        for (const r of this.db.tables.reports) {
          if (r.target_type === rep.target_type && r.target_id === rep.target_id && r.status === 'open') {
            r.status = 'removed';
            r.resolved_at = new Date().toISOString();
            r.resolved_by = this.session.user.id;
          }
        }
      }
      return { data: null, error: null };
    }
    if (fn === 'notify_partner_online' && this.session) {
      const me = this.session.user.id;
      const other = this.db.tables.profiles.find((p) => p.id !== me);
      const settings = this.db.tables.user_settings.find((s) => s.user_id === me);
      if (other && settings?.data?.notifications?.online !== false) {
        const recent = this.db.tables.notifications.find(
          (n) => n.user_id === me && n.kind === 'online' && n.actor_id === other.id && Date.now() - Date.parse(n.created_at) < 60000
        );
        if (!recent) {
          this.db.tables.notifications.push({
            id: `ntf-fake-${this.db.tables.notifications.length}`,
            user_id: me,
            kind: 'online',
            actor_id: other.id,
            created_at: new Date().toISOString(),
            read_at: null,
          });
        }
      }
      return { data: null, error: null };
    }
    return { data: null, error: null };
  }

  readonly storage = {
    from: (bucket: string) => ({
      upload: async (path: string, _blob: Blob, opts?: { upsert?: boolean; contentType?: string }) => {
        this.db.uploads.push({ bucket, path, contentType: opts?.contentType });
        return { data: { path }, error: null };
      },
      createSignedUrl: async (path: string, expires: number) => ({
        data: { signedUrl: `https://signed.test/${bucket}/${path}?exp=${expires}` },
        error: null,
      }),
    }),
  };

  channel(_name: string) {
    const ch = {
      handlers: [] as Array<{ table: string; cb: ChangeHandler }>,
      on(_type: string, filter: { table: string }, cb: ChangeHandler) {
        ch.handlers.push({ table: filter.table, cb });
        return ch;
      },
      subscribe(cb?: (status: string) => void) {
        cb?.('SUBSCRIBED');
        return ch;
      },
    };
    this.channels.push(ch);
    return ch;
  }

  async removeChannel(ch: { handlers: Array<{ table: string; cb: ChangeHandler }> }): Promise<string> {
    this.db.handlers = this.db.handlers.filter((h) => !ch.handlers.includes(h));
    this.channels = this.channels.filter((c) => c !== ch);
    return 'ok';
  }

  registerHandlers(): void {
    for (const ch of this.channels) {
      for (const h of ch.handlers) this.db.handlers.push(h);
    }
  }
}

const HOZY_ID = '11111111-1111-4111-8111-111111111111';
const MALAK_ID = '22222222-2222-4222-8222-222222222222';

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe('CloudBackend against an in-memory fake', () => {
  let db: FakeDb;
  let hozy: CloudBackend;
  let malak: CloudBackend;

  beforeEach(() => {
    localStorage.clear();
    db = new FakeDb();
    db.users = [
      { id: HOZY_ID, email: 'hozy_501@memories.local', password: 'Hozy@Memories2026', user_metadata: { nickname: 'Hozy' } },
      { id: MALAK_ID, email: '6oo6il@memories.local', password: 'Malak@2026', user_metadata: { nickname: 'Malak' } },
    ];
    db.tables.profiles = [
      { id: HOZY_ID, username: 'hozy_501', nickname: 'Hozy', avatar: '🌙', accent: '#0ea5e9', created_at: '2026-12-28T09:00:00.000Z', must_change_password: false, password_changed_at: '2026-12-28T09:00:00.000Z', last_seen_at: null, is_admin: true },
      { id: MALAK_ID, username: '6oo6il', nickname: 'Malak', avatar: '🌸', accent: '#ec4899', created_at: '2026-12-28T09:05:00.000Z', must_change_password: true, password_changed_at: null, last_seen_at: null, is_admin: false },
    ];
    db.tables.user_settings = [
      { user_id: HOZY_ID, data: { lang: 'ar', theme: 'light', chat: { bgColor: '', bubbleColor: '#0fb5d6', bgBlur: 35 }, notifications: { message: true, media: true, gift: true, surprise: true, online: true, sound: true } } },
      { user_id: MALAK_ID, data: { lang: 'ar', theme: 'light', chat: { bgColor: '', bubbleColor: '#0fb5d6', bgBlur: 35 }, notifications: { message: true, media: true, gift: true, surprise: true, online: true, sound: true } } },
    ];
    hozy = new CloudBackend(new FakeClient(db) as unknown as SupabaseClient);
    malak = new CloudBackend(new FakeClient(db) as unknown as SupabaseClient);
  });

  afterEach(async () => {
    await hozy.logout();
    await malak.logout();
    await wait(10);
  });

  function connect(client: CloudBackend, fake: FakeClient): void {
    // `registerHandlers` is called after login; find the client that owns this backend via channels.
    for (const c of [fake]) c.registerHandlers();
  }

  it('starts empty, rejects bad credentials and signs in with username + password', async () => {
    await hozy.init();
    expect(hozy.mode).toBe('cloud');
    expect(hozy.getDb().users).toEqual([]);
    await expect(hozy.login('hozy_501', 'wrong')).rejects.toThrow('INVALID_CREDENTIALS');
    await expect(hozy.login('nobody', 'Hozy@Memories2026')).rejects.toThrow('INVALID_CREDENTIALS');

    const me = await hozy.login('  HOZY_501 ', 'Hozy@Memories2026');
    expect(me).toMatchObject({ id: HOZY_ID, username: 'hozy_501', nickname: 'Hozy', avatar: '🌙', accent: '#0ea5e9', mustChangePassword: false });
    const snap = hozy.getDb();
    expect(snap.users.map((u) => u.username).sort()).toEqual(['6oo6il', 'hozy_501']);
    expect(snap.chats).toEqual([{ id: `dm:${[HOZY_ID, MALAK_ID].sort().join(':')}`, participants: [HOZY_ID, MALAK_ID] }]);
    expect(snap.settings[MALAK_ID].lang).toBe('ar');
    // device registered on first login
    const dev = snap.devices.find((d) => d.userId === HOZY_ID);
    expect(dev).toBeTruthy();
    expect(dev!.push).toBe(false);
    expect(hozy.getPresence()[HOZY_ID]).toBeGreaterThan(0);
    expect(await hozy.restoreSession()).toEqual({ userId: HOZY_ID, deviceId: hozy.getDeviceId() });
  });

  it('delivers messages, notifications, read receipts and reactions live between the two accounts', async () => {
    const hozyClient = new FakeClient(db);
    const malakClient = new FakeClient(db);
    const h = new CloudBackend(hozyClient as unknown as SupabaseClient);
    const m = new CloudBackend(malakClient as unknown as SupabaseClient);
    await h.login('hozy_501', 'Hozy@Memories2026');
    await m.login('6oo6il', 'Malak@2026');
    await wait(20); // subscribeRealtime awaits the session token before joining the channel
    connect(h, hozyClient);
    connect(m, malakClient);

    const chatId = m.getDb().chats[0].id;
    const sent = await h.sendMessage(HOZY_ID, { kind: 'text', text: 'صباح الخير يا قلبي', bigEmoji: false });
    expect(sent).toMatchObject({ senderId: HOZY_ID, chatId, kind: 'text', text: 'صباح الخير يا قلبي', reactions: {}, readAt: null });
    expect(sent.deliveredAt).toBeGreaterThan(0);

    // server rows + notification for the recipient (respecting her prefs)
    expect(db.tables.messages).toHaveLength(1);
    expect(db.tables.notifications).toHaveLength(1);
    expect(db.tables.notifications[0]).toMatchObject({ user_id: MALAK_ID, kind: 'message', actor_id: HOZY_ID, preview: 'صباح الخير يا قلبي', message_id: sent.id, read_at: null });

    // Malak's open app gets the changes through Realtime → debounced reload
    db.emit('messages');
    db.emit('notifications');
    await wait(320);
    expect(m.getDb().messages.map((x) => x.id)).toEqual([sent.id]);
    expect(m.getDb().notifications).toHaveLength(1);
    expect(m.getDb().notifications[0]).toMatchObject({ userId: MALAK_ID, kind: 'message', actorId: HOZY_ID, readAt: null });

    // read receipt from Malak
    await m.markChatRead(chatId, MALAK_ID);
    expect(db.tables.messages[0].read_at).toBeTruthy();
    db.emit('messages');
    await wait(320);
    expect(h.getDb().messages[0].readAt).toBeGreaterThan(0);

    // reactions toggle per user + emoji
    await m.setReaction(sent.id, MALAK_ID, '❤️');
    await h.setReaction(sent.id, HOZY_ID, '❤️');
    await m.setReaction(sent.id, MALAK_ID, '😂');
    expect(db.tables.messages[0].reactions).toEqual({ '❤️': [MALAK_ID, HOZY_ID], '😂': [MALAK_ID] });
    await m.setReaction(sent.id, MALAK_ID, '😂');
    expect(db.tables.messages[0].reactions).toEqual({ '❤️': [MALAK_ID, HOZY_ID] });

    // Malak mutes message notifications → next text creates no notification
    await m.updateSettings(MALAK_ID, (s) => ({ ...s, notifications: { ...s.notifications, message: false } }));
    await h.sendMessage(HOZY_ID, { kind: 'text', text: 'ثاني رسالة' });
    expect(db.tables.notifications).toHaveLength(1);

    // media message → notification kind "media" with metaKind (prefs.media still on)
    const mediaMsg = await h.sendMessage(HOZY_ID, { kind: 'voice', media: 'sb:x/y', duration: 4, mime: 'audio/webm', fileName: 'voice.webm', fileSize: 1200 });
    const last = db.tables.notifications[db.tables.notifications.length - 1];
    expect(last).toMatchObject({ user_id: MALAK_ID, kind: 'media', meta_kind: 'voice', message_id: mediaMsg.id });

    await h.logout();
    await m.logout();
  });

  it('handles gifts, gift/surprise notifications, stickers and github state', async () => {
    await hozy.login('hozy_501', 'Hozy@Memories2026');
    await malak.login('6oo6il', 'Malak@2026');
    const chatId = hozy.getDb().chats[0].id;
    expect(chatId).toContain(HOZY_ID);

    const gift = await hozy.sendGift(HOZY_ID, { type: 'media', template: 'polaroid', title: ' ليلة جميلة ', message: ' أحبك ', media: ['sb:u/a'] });
    expect(gift).toMatchObject({ fromId: HOZY_ID, toId: MALAK_ID, title: 'ليلة جميلة', message: 'أحبك', media: ['sb:u/a'], readAt: null });
    expect(db.tables.gifts).toHaveLength(1);
    expect(db.tables.notifications[0]).toMatchObject({ user_id: MALAK_ID, kind: 'gift', gift_id: gift.id, preview: 'ليلة جميلة' });

    const surprise = await malak.sendGift(MALAK_ID, { type: 'surprise', template: 'magic', title: 'مفاجأة', message: '' });
    expect(surprise.toId).toBe(HOZY_ID);
    expect(db.tables.notifications[1]).toMatchObject({ user_id: HOZY_ID, kind: 'surprise', gift_id: surprise.id });

    // Malak opens the gift → gift + its notification become read
    await malak.markGiftRead(gift.id, MALAK_ID);
    expect(db.tables.gifts[0].read_at).toBeTruthy();
    expect(db.tables.notifications[0].read_at).toBeTruthy();
    expect(db.tables.notifications[1].read_at).toBeNull();
    // someone else's gift is left alone
    await malak.markGiftRead(surprise.id, MALAK_ID);
    expect(db.tables.gifts[1].read_at).toBeNull();

    // notifications: mark one / all / clear
    await malak.markNotificationRead(String(db.tables.notifications[0].id), MALAK_ID);
    expect(db.tables.notifications[0].read_at).toBeTruthy();
    await hozy.markAllNotificationsRead(HOZY_ID);
    expect(db.tables.notifications[1].read_at).toBeTruthy();
    await malak.clearNotifications(MALAK_ID);
    expect(db.tables.notifications.filter((n) => n.user_id === MALAK_ID)).toHaveLength(0);
    expect(db.tables.notifications.filter((n) => n.user_id === HOZY_ID)).toHaveLength(1);

    // stickers are personal
    const st = await malak.saveSticker(MALAK_ID, ' قطة ', 'sb:u/p');
    expect(st).toMatchObject({ ownerId: MALAK_ID, name: 'قطة', media: 'sb:u/p' });
    expect(malak.getDb().stickers).toHaveLength(1);
    await hozy.deleteSticker(st.id, HOZY_ID); // not the owner → no-op
    expect(db.tables.stickers).toHaveLength(1);
    await malak.deleteSticker(st.id, MALAK_ID);
    expect(db.tables.stickers).toHaveLength(0);

    // GitHub Pages gifts read/hidden flags
    await malak.markGithubRead(MALAK_ID, 'repo-1');
    expect(malak.getDb().githubRead[`${MALAK_ID}::repo-1`]).toBeGreaterThan(0);
    await malak.markGithubRead(MALAK_ID, 'repo-1'); // idempotent
    await malak.hideGithubGift(MALAK_ID, 'repo-2');
    expect(malak.getDb().githubHidden).toContain(`${MALAK_ID}::repo-2`);
    expect(db.tables.github_state).toHaveLength(2);

    // online ping for self, de-duplicated within a minute (definer RPC: recipient = me, actor = partner)
    await hozy.notifyOnline(HOZY_ID, MALAK_ID);
    await hozy.notifyOnline(HOZY_ID, MALAK_ID);
    const onlineN = db.tables.notifications.filter((n) => n.user_id === HOZY_ID && n.kind === 'online');
    expect(onlineN).toHaveLength(1);
    expect(onlineN[0].actor_id).toBe(MALAK_ID);
    // cannot be used to drop an online notification into the partner's inbox
    await hozy.notifyOnline(MALAK_ID, HOZY_ID);
    expect(db.tables.notifications.filter((n) => n.user_id === MALAK_ID && n.kind === 'online')).toHaveLength(0);
    // the recipient's own "partner online" toggle turns it off
    await hozy.updateSettings(HOZY_ID, (s) => ({ ...s, notifications: { ...s.notifications, online: false } }));
    await hozy.notifyOnline(HOZY_ID, MALAK_ID); // still within the minute? no row regardless
    expect(db.tables.notifications.filter((n) => n.user_id === HOZY_ID && n.kind === 'online')).toHaveLength(1);
  });

  it('changes passwords: forced first-login change for Malak, current-password check afterwards', async () => {
    const me = await malak.login('6oo6il', 'Malak@2026');
    expect(me.mustChangePassword).toBe(true);
    // cannot skip the current password once the temp password was replaced
    await malak.changePassword(MALAK_ID, null, 'NewPass@2026');
    expect(malak.getDb().users.find((u) => u.id === MALAK_ID)?.mustChangePassword).toBe(false);
    expect(db.users.find((u) => u.id === MALAK_ID)?.password).toBe('NewPass@2026');
    expect(db.tables.profiles[1].password_changed_at).toBeTruthy();

    await malak.logout();
    await expect(malak.login('6oo6il', 'Malak@2026')).rejects.toThrow('INVALID_CREDENTIALS');
    const again = await malak.login('6oo6il', 'NewPass@2026');
    expect(again.mustChangePassword).toBe(false);
    expect(again.passwordChangedAt).toBeGreaterThan(0);

    // null current is no longer accepted
    expect(await malak.changePassword(MALAK_ID, null, 'Another@2026')).toBe(false);
    // wrong current rejected
    expect(await malak.changePassword(MALAK_ID, 'WrongPass@1', 'Another@2026')).toBe(false);
    expect(db.users.find((u) => u.id === MALAK_ID)?.password).toBe('NewPass@2026');
    // right current works
    expect(await malak.changePassword(MALAK_ID, 'NewPass@2026', 'Third@2026')).toBe(true);
    expect(db.users.find((u) => u.id === MALAK_ID)?.password).toBe('Third@2026');
    // other user's id is refused
    expect(await malak.changePassword(HOZY_ID, 'x', 'y')).toBe(false);
  });

  it('updates profile/settings, device push toggle and signs out cleanly', async () => {
    await hozy.login('hozy_501', 'Hozy@Memories2026');
    await hozy.updateProfile(HOZY_ID, { nickname: '  هوزي ', avatar: 'data:image/png;base64,AAA' });
    expect(hozy.getDb().users.find((u) => u.id === HOZY_ID)).toMatchObject({ nickname: 'هوزي', avatar: 'data:image/png;base64,AAA' });

    await hozy.updateSettings(HOZY_ID, (s) => ({ ...s, lang: 'en', theme: 'dark', partnerNickname: 'ملاَك' }));
    expect(hozy.getDb().settings[HOZY_ID]).toMatchObject({ lang: 'en', theme: 'dark', partnerNickname: 'ملاَك' });
    // upsert, not duplicate row
    await hozy.updateSettings(HOZY_ID, (s) => ({ ...s, theme: 'light' }));
    expect(db.tables.user_settings.filter((r) => r.user_id === HOZY_ID)).toHaveLength(1);
    expect(hozy.getDb().settings[HOZY_ID].theme).toBe('light');

    const deviceId = hozy.getDeviceId();
    await hozy.setDevicePush(HOZY_ID, deviceId, true);
    expect(db.tables.devices.find((d) => d.id === deviceId)?.push).toBe(true);
    expect(hozy.getDb().devices.find((d) => d.id === deviceId)?.push).toBe(true);

    await hozy.logout();
    expect(hozy.getDb().users).toEqual([]);
    expect(hozy.getPresence()).toEqual({});
    expect(await hozy.restoreSession()).toBeNull();
    expect(db.tables.profiles.find((p) => p.id === HOZY_ID)?.last_seen_at).toBeNull();
  });

  it('uploads media to the private bucket and resolves sb: refs to signed URLs', async () => {
    await malak.login('6oo6il', 'Malak@2026');
    const blob = new Blob(['hello'], { type: 'image/png' });
    const ref = await malak.uploadMedia(blob, 'm-abc');
    expect(ref).toBe(`sb:${MALAK_ID}/m-abc`);
    expect(db.uploads).toEqual([{ bucket: 'memories-media', path: `${MALAK_ID}/m-abc`, contentType: 'image/png' }]);

    const signed = await malak.resolveMediaUrl(ref);
    expect(signed).toContain(`https://signed.test/memories-media/${MALAK_ID}/m-abc`);
    // cached on second call
    expect(await malak.resolveMediaUrl(ref)).toBe(signed);
    // plain / local refs pass through
    expect(await malak.resolveMediaUrl('data:image/png;base64,AAA')).toBe('data:image/png;base64,AAA');
    expect(await malak.resolveMediaUrl('media:m-1')).toBe('media:m-1');
  });

  it('publishes stickers, keeps saved copies and runs the report moderation flow', async () => {
    await hozy.login('hozy_501', 'Hozy@Memories2026');
    await malak.login('6oo6il', 'Malak@2026');
    expect(hozy.getDb().users.find((u) => u.id === HOZY_ID)?.isAdmin).toBe(true);
    expect(malak.getDb().users.find((u) => u.id === MALAK_ID)?.isAdmin).toBe(false);

    const st = await malak.saveSticker(MALAK_ID, 'Loop', 'sb:u/v', { kind: 'video', mime: 'video/webm', duration: 3.2 });
    expect(st).toMatchObject({ kind: 'video', mime: 'video/webm', duration: 3.2, isPublic: false });
    expect(st.publishedAt).toBeUndefined();
    await malak.updateStickerPublish(st.id, MALAK_ID, true);
    expect(db.tables.stickers[0]).toMatchObject({ is_public: true, kind: 'video' });
    expect(malak.getDb().stickers.find((s) => s.id === st.id)?.publishedAt).toBeGreaterThan(0);
    // someone else cannot unpublish it
    await hozy.updateStickerPublish(st.id, HOZY_ID, false);
    expect(db.tables.stickers[0].is_public).toBe(true);

    // Hozy saves a copy to his Saved list
    await hozy.updateSettings(HOZY_ID, (s) => s); // refresh snapshot
    expect(hozy.getDb().stickers.find((s) => s.id === st.id)?.isPublic).toBe(true);
    const saved = await hozy.saveSavedSticker(HOZY_ID, {
      name: 'Saved loop', media: st.media, kind: 'video', mime: 'video/webm', duration: 3.2,
      sourceStickerId: st.id, sourceOwnerId: MALAK_ID,
    });
    expect(saved).toMatchObject({ ownerId: HOZY_ID, sourceStickerId: st.id, sourceOwnerId: MALAK_ID, kind: 'video', duration: 3.2 });
    expect(malak.getDb().savedStickers).toHaveLength(0); // RLS: Malak does not see Hozy's saved copy
    await malak.deleteSavedSticker(saved.id, MALAK_ID); // not owner → no-op
    expect(db.tables.saved_stickers).toHaveLength(1);

    // Malak cannot report her own sticker; Hozy reports it and duplicate is blocked
    await expect(malak.createReport(MALAK_ID, { targetType: 'sticker', targetId: st.id, reason: 'spam' })).rejects.toThrow('CANNOT_REPORT_OWN');
    const rep = await hozy.createReport(HOZY_ID, { targetType: 'sticker', targetId: st.id, reason: 'spam', details: '  noisy  ' });
    expect(rep).toMatchObject({ reporterId: HOZY_ID, targetId: st.id, targetOwnerId: MALAK_ID, reason: 'spam', details: 'noisy', stickerName: 'Loop', stickerKind: 'video', status: 'open' });
    expect(rep.hideAt - rep.createdAt).toBeGreaterThanOrEqual(180000);
    expect(rep.hideAt - rep.createdAt).toBeLessThanOrEqual(300000);
    await expect(hozy.createReport(HOZY_ID, { targetType: 'sticker', targetId: st.id, reason: 'spam' })).rejects.toThrow('DUPLICATE_REPORT');

    // Only the admin can dismiss; after dismissal Hozy can report again
    await expect(malak.dismissReport(rep.id, MALAK_ID)).rejects.toThrow('FORBIDDEN');
    await hozy.dismissReport(rep.id, HOZY_ID);
    expect(db.tables.reports[0]).toMatchObject({ status: 'dismissed', resolved_by: HOZY_ID });
    const rep2 = await hozy.createReport(HOZY_ID, { targetType: 'sticker', targetId: st.id, reason: 'violence' });
    expect(rep2.id).not.toBe(rep.id);

    // Admin removes the sticker from the community for everyone; saved copy rows survive
    await expect(malak.removeReportedSticker(rep2.id, MALAK_ID)).rejects.toThrow('FORBIDDEN');
    await hozy.removeReportedSticker(rep2.id, HOZY_ID);
    expect(db.tables.stickers[0]).toMatchObject({ is_public: false, published_at: null });
    expect(db.tables.reports.find((r) => r.id === rep2.id)).toMatchObject({ status: 'removed' });
    expect(db.tables.saved_stickers).toHaveLength(1);
    // unknown sticker cannot be reported
    await expect(hozy.createReport(HOZY_ID, { targetType: 'sticker', targetId: 'missing', reason: 'spam' })).rejects.toThrow('STICKER_NOT_FOUND');

    // remove own saved copy works
    await hozy.deleteSavedSticker(saved.id, HOZY_ID);
    expect(db.tables.saved_stickers).toHaveLength(0);
  });
});
