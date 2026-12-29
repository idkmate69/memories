import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { getBackend } from '../backend';
import type { Backend } from '../backend';
import type {
  AppNotification,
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
} from '../backend/types';
import { defaultSettings, displayName } from '../lib/format';
import { defaultNotificationPrefs } from '../lib/format';
import { describeNotification } from '../lib/notificationsText';
import { fetchGitHubGifts, type GitHubGift } from '../lib/github';
import { GITHUB_GIFTS_ACCOUNT, SEED_USERNAMES } from '../backend/seed';
import { useI18n } from '../i18n';
import { playChime } from '../lib/sound';
import { platformName } from '../lib/utils';

export type Tab = 'home' | 'chat' | 'gifts' | 'stickers' | 'settings' | 'dashboard';

export interface Toast {
  id: number;
  text: string;
  emoji?: string;
}

interface AppContextValue {
  ready: boolean;
  user: User | null;
  partner: User | null;
  settings: UserSettings;
  partnerName: string;
  partnerOnline: boolean;
  partnerLastSeen: number | null;
  now: number;
  db: ReturnType<Backend['getDb']>;
  messages: Message[];
  chatId: string | null;
  chatUnread: number;
  giftsReceived: Gift[];
  giftsSent: Gift[];
  githubGifts: GitHubGift[];
  githubLoading: boolean;
  githubError: string | null;
  refreshGithub: () => void;
  unreadGh: number;
  giftsUnread: number;
  notifications: AppNotification[];
  notifUnread: number;
  tab: Tab;
  setTab: (t: Tab) => void;
  toast: (text: string, emoji?: string) => void;
  toasts: Toast[];
  dismissToast: (id: number) => void;
  backendMode: 'mock' | 'cloud';
  deviceId: string;
  // actions
  login: (username: string, password: string) => Promise<User>;
  logout: () => Promise<void>;
  updateSettings: (updater: (s: UserSettings) => UserSettings) => Promise<void>;
  updateProfile: (patch: { nickname?: string; avatar?: string }) => Promise<void>;
  changePassword: (current: string | null, next: string) => Promise<boolean>;
  sendMessage: (input: NewMessageInput) => Promise<Message>;
  markChatRead: () => Promise<void>;
  setReaction: (messageId: string, emoji: string) => Promise<void>;
  sendGift: (input: NewGiftInput) => Promise<Gift>;
  markGiftRead: (giftId: string) => Promise<void>;
  markGithubRead: (remoteId: string) => Promise<void>;
  markNotificationRead: (id: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  clearNotifications: () => Promise<void>;
  saveSticker: (name: string, media: string, opts?: StickerOptions) => Promise<Sticker>;
  updateStickerPublish: (id: string, publish: boolean) => Promise<void>;
  deleteSticker: (id: string) => Promise<void>;
  saveSavedSticker: (input: NewSavedStickerInput) => Promise<SavedSticker>;
  deleteSavedSticker: (id: string) => Promise<void>;
  createReport: (input: NewReportInput) => Promise<Report>;
  dismissReport: (id: string) => Promise<void>;
  removeReportedSticker: (id: string) => Promise<void>;
  setDevicePush: (push: boolean) => Promise<void>;
  resetDemo: () => Promise<void>;
  playTestNotification: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

const NOTIFIED_KEY = 'memories:notified';

function loadNotified(): Set<string> {
  try {
    const raw = localStorage.getItem(NOTIFIED_KEY);
    if (raw) return new Set(JSON.parse(raw) as string[]);
  } catch {
    /* ignore */
  }
  return new Set();
}

function saveNotified(set: Set<string>): void {
  try {
    const arr = Array.from(set).slice(-250);
    localStorage.setItem(NOTIFIED_KEY, JSON.stringify(arr));
  } catch {
    /* ignore */
  }
}

export function AppProvider({ children }: { children: ReactNode }) {
  const backend = useMemo<Backend>(() => getBackend(), []);
  const { t, lang, setLang } = useI18n();

  const [ready, setReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [db, setDb] = useState(() => backend.getDb());
  const [presence, setPresence] = useState<Record<string, number>>({});
  const [now, setNow] = useState(Date.now());
  const [tab, setTabState] = useState<Tab>('home');
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [githubGifts, setGithubGifts] = useState<GitHubGift[]>([]);
  const [githubLoading, setGithubLoading] = useState(false);
  const [githubError, setGithubError] = useState<string | null>(null);
  const [deviceId, setDeviceId] = useState('');

  const notifiedRef = useRef<Set<string>>(loadNotified());
  const toastSeq = useRef(0);
  const prevOnlineRef = useRef<boolean | null>(null);
  const toast = useCallback((text: string, emoji?: string) => {
    const id = ++toastSeq.current;
    setToasts((list) => [...list.slice(-2), { id, text, emoji }]);
    window.setTimeout(() => setToasts((list) => list.filter((x) => x.id !== id)), 3600);
  }, []);
  const dismissToast = useCallback((id: number) => setToasts((list) => list.filter((x) => x.id !== id)), []);

  const setTab = useCallback((next: Tab) => {
    setTabState(next);
    try {
      window.scrollTo({ top: 0 });
    } catch {
      /* ignore */
    }
  }, []);

  // ---- boot ----
  useEffect(() => {
    let unsub = () => {};
    let cancelled = false;
    (async () => {
      await backend.init();
      if (cancelled) return;
      unsub = backend.subscribe(() => {
        setDb(backend.getDb());
        setPresence(backend.getPresence());
      });
      setDeviceId(backend.getDeviceId());
      setDb(backend.getDb());
      setPresence(backend.getPresence());
      const session = await backend.restoreSession();
      if (cancelled) return;
      if (session) {
        const u = backend.getDb().users.find((x) => x.id === session.userId) ?? null;
        if (u) {
          notifiedRef.current = new Set(
            backend
              .getDb()
              .notifications.filter((n) => n.userId === u.id)
              .map((n) => n.id)
          );
          saveNotified(notifiedRef.current);
          setUser(u);
        }
      }
      setReady(true);
    })();
    const tick = window.setInterval(() => {
      setNow(Date.now());
      setPresence(backend.getPresence());
    }, 5000);
    return () => {
      cancelled = true;
      unsub();
      window.clearInterval(tick);
    };
  }, [backend]);

  // keep `user` object fresh when db changes (nickname/avatar edits)
  const freshUser = useMemo(() => (user ? db.users.find((u) => u.id === user.id) ?? user : null), [db.users, user]);
  const partner = useMemo(() => (freshUser ? db.users.find((u) => u.id !== freshUser.id) ?? null : null), [db.users, freshUser]);
  const settings: UserSettings = useMemo(
    () => (freshUser ? db.settings[freshUser.id] ?? defaultSettings() : defaultSettings(lang)),
    [db.settings, freshUser, lang]
  );
  const partnerName = displayName(partner, settings.partnerNickname);
  const partnerOnline = !!(partner && now - (presence[partner.id] ?? 0) < 12000);
  const partnerLastSeen = partner ? presence[partner.id] ?? null : null;

  // language follows the logged-in user's setting
  useEffect(() => {
    if (freshUser) {
      const s = db.settings[freshUser.id];
      if (s && s.lang !== lang) setLang(s.lang);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [freshUser?.id, db.settings[freshUser?.id ?? '']?.lang]);

  // theme
  useEffect(() => {
    const pref = settings.theme;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const dark = pref === 'dark' || (pref === 'system' && mq.matches);
      document.documentElement.dataset.theme = dark ? 'dark' : 'light';
      const meta = document.querySelector('meta[name="theme-color"]');
      if (meta) meta.setAttribute('content', dark ? '#0b1320' : '#0fb5d6');
    };
    apply();
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [settings.theme]);

  // ---- github gifts ----
  const refreshGithub = useCallback(async () => {
    setGithubLoading(true);
    setGithubError(null);
    try {
      const list = await fetchGitHubGifts(GITHUB_GIFTS_ACCOUNT);
      setGithubGifts(list);
    } catch (err) {
      setGithubError(err instanceof Error ? err.message : 'error');
    } finally {
      setGithubLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!freshUser) {
      setGithubGifts([]);
      return;
    }
    void refreshGithub();
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') void refreshGithub();
    }, 180000);
    const onFocus = () => void refreshGithub();
    window.addEventListener('focus', onFocus);
    return () => {
      window.clearInterval(id);
      window.removeEventListener('focus', onFocus);
    };
  }, [freshUser?.id, refreshGithub]);

  // ---- derived lists ----
  const chatId = useMemo(() => {
    if (!freshUser || !partner) return null;
    const existing = db.chats.find((c) => c.participants.includes(freshUser.id) && c.participants.includes(partner.id));
    return existing?.id ?? `dm:${[freshUser.id, partner.id].sort().join(':')}`;
  }, [db.chats, freshUser, partner]);

  const messages = useMemo(
    () => (chatId ? db.messages.filter((m) => m.chatId === chatId).sort((a, b) => a.createdAt - b.createdAt) : []),
    [db.messages, chatId]
  );
  const chatUnread = useMemo(
    () => (freshUser && partner ? messages.filter((m) => m.senderId === partner.id && !m.readAt).length : 0),
    [messages, freshUser, partner]
  );
  const giftsReceived = useMemo(
    () => (freshUser ? db.gifts.filter((g) => g.toId === freshUser.id).sort((a, b) => b.createdAt - a.createdAt) : []),
    [db.gifts, freshUser]
  );
  const giftsSent = useMemo(
    () => (freshUser ? db.gifts.filter((g) => g.fromId === freshUser.id).sort((a, b) => b.createdAt - a.createdAt) : []),
    [db.gifts, freshUser]
  );
  const notifications = useMemo(
    () => (freshUser ? db.notifications.filter((n) => n.userId === freshUser.id).sort((a, b) => b.createdAt - a.createdAt) : []),
    [db.notifications, freshUser]
  );
  const notifUnread = notifications.filter((n) => !n.readAt).length;
  const unreadGh = useMemo(() => {
    if (!freshUser || freshUser.username === SEED_USERNAMES.hozy) return 0;
    return githubGifts.filter((g) => !db.githubRead[`${freshUser.id}::${g.id}`]).length;
  }, [githubGifts, db.githubRead, freshUser]);
  const giftsUnread = giftsReceived.filter((g) => !g.readAt).length + unreadGh;

  // ---- desktop shell: clicking a Windows notification opens the chat ----
  useEffect(() => {
    const desktop = typeof window !== 'undefined' ? window.memoriesDesktop : undefined;
    if (!desktop) return;
    return desktop.onNotificationClick(() => setTab('chat'));
  }, [setTab]);

  // ---- baseline notifications on login + online transition ----
  useEffect(() => {
    prevOnlineRef.current = null;
    if (!freshUser) return;
    // mark every notification that already exists at login as "already seen"
    const existing = db.notifications.filter((n) => n.userId === freshUser.id);
    for (const n of existing) notifiedRef.current.add(n.id);
    saveNotified(notifiedRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [freshUser?.id]);

  useEffect(() => {
    const prev = prevOnlineRef.current;
    prevOnlineRef.current = partnerOnline;
    if (prev === null) return; // first evaluation after login
    if (partnerOnline && !prev && freshUser && partner) {
      void backend.notifyOnline(freshUser.id, partner.id);
    }
  }, [partnerOnline, freshUser, partner, backend]);

  // ---- deliver new notifications (toast + OS popup + sound) ----
  useEffect(() => {
    if (!freshUser) return;
    const fresh = db.notifications.filter((n) => n.userId === freshUser.id && !notifiedRef.current.has(n.id));
    if (!fresh.length) return;
    for (const n of fresh) notifiedRef.current.add(n.id);
    saveNotified(notifiedRef.current);

    const s = db.settings[freshUser.id] ?? defaultSettings();
    // honor the current preference even if the notification was queued earlier
    const allowed = fresh.filter((n) => {
      if (n.kind === 'message') return s.notifications.message;
      if (n.kind === 'media') return s.notifications.media;
      if (n.kind === 'gift') return s.notifications.gift;
      if (n.kind === 'surprise') return s.notifications.surprise;
      if (n.kind === 'online') return s.notifications.online;
      return true;
    });
    if (!allowed.length) return;
    let sound = false;
    for (const n of allowed.slice(-3)) {
      const actor = db.users.find((u) => u.id === n.actorId);
      const actorName = actor ? displayName(actor) : 'Memories';
      const txt = describeNotification(n, actorName, t);
      toast(txt.body ? `${txt.title} — ${txt.body}` : txt.title, txt.emoji);
      sound = sound || s.notifications.sound;
      try {
        const desktop = typeof window !== 'undefined' ? window.memoriesDesktop : undefined;
        if (desktop) {
          // Windows native toast via Electron main process (sound comes from our own chime).
          desktop.notify({ title: `${txt.emoji} ${txt.title}`, body: txt.body, tag: n.id });
        } else if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
          const opts: NotificationOptions = { body: txt.body, tag: n.id, icon: new URL('./icons/icon-192.png', location.href).href };
          new Notification(`${txt.emoji} ${txt.title}`, opts);
        }
      } catch {
        /* notification not available */
      }
    }
    if (sound) playChime();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db.notifications, freshUser?.id]);

  // ---- actions ----
  const login = useCallback(
    async (username: string, password: string) => {
      const u = await backend.login(username, password);
      const freshDb = backend.getDb();
      notifiedRef.current = new Set(freshDb.notifications.filter((n) => n.userId === u.id).map((n) => n.id));
      saveNotified(notifiedRef.current);
      setDb(freshDb);
      setPresence(backend.getPresence());
      setUser(u);
      setTabState('home');
      return u;
    },
    [backend]
  );

  const logout = useCallback(async () => {
    await backend.logout();
    setUser(null);
    setGithubGifts([]);
    setTabState('home');
  }, [backend]);

  const updateSettings = useCallback(
    async (updater: (s: UserSettings) => UserSettings) => {
      if (!freshUser) return;
      await backend.updateSettings(freshUser.id, updater);
    },
    [backend, freshUser]
  );

  const updateProfile = useCallback(
    async (patch: { nickname?: string; avatar?: string }) => {
      if (!freshUser) return;
      await backend.updateProfile(freshUser.id, patch);
    },
    [backend, freshUser]
  );

  const changePassword = useCallback(
    async (current: string | null, next: string) => {
      if (!freshUser) return false;
      return backend.changePassword(freshUser.id, current, next);
    },
    [backend, freshUser]
  );

  const sendMessage = useCallback(
    async (input: NewMessageInput) => {
      if (!freshUser) throw new Error('NOT_LOGGED_IN');
      return backend.sendMessage(freshUser.id, input);
    },
    [backend, freshUser]
  );

  const markChatRead = useCallback(async () => {
    if (!freshUser || !chatId) return;
    await backend.markChatRead(chatId, freshUser.id);
  }, [backend, freshUser, chatId]);

  const setReaction = useCallback(
    async (messageId: string, emoji: string) => {
      if (!freshUser) return;
      await backend.setReaction(messageId, freshUser.id, emoji);
    },
    [backend, freshUser]
  );

  const sendGift = useCallback(
    async (input: NewGiftInput) => {
      if (!freshUser) throw new Error('NOT_LOGGED_IN');
      return backend.sendGift(freshUser.id, input);
    },
    [backend, freshUser]
  );

  const markGiftRead = useCallback(
    async (giftId: string) => {
      if (!freshUser) return;
      await backend.markGiftRead(giftId, freshUser.id);
    },
    [backend, freshUser]
  );

  const markGithubRead = useCallback(
    async (remoteId: string) => {
      if (!freshUser) return;
      await backend.markGithubRead(freshUser.id, remoteId);
    },
    [backend, freshUser]
  );

  const markNotificationRead = useCallback(
    async (id: string) => {
      if (!freshUser) return;
      await backend.markNotificationRead(id, freshUser.id);
    },
    [backend, freshUser]
  );

  const markAllNotificationsRead = useCallback(async () => {
    if (!freshUser) return;
    await backend.markAllNotificationsRead(freshUser.id);
  }, [backend, freshUser]);

  const clearNotifications = useCallback(async () => {
    if (!freshUser) return;
    await backend.clearNotifications(freshUser.id);
  }, [backend, freshUser]);

  const saveSticker = useCallback(
    async (name: string, media: string, opts?: StickerOptions) => {
      if (!freshUser) throw new Error('NOT_LOGGED_IN');
      return backend.saveSticker(freshUser.id, name, media, opts);
    },
    [backend, freshUser]
  );

  const updateStickerPublish = useCallback(
    async (id: string, publish: boolean) => {
      if (!freshUser) return;
      await backend.updateStickerPublish(id, freshUser.id, publish);
    },
    [backend, freshUser]
  );

  const deleteSticker = useCallback(
    async (id: string) => {
      if (!freshUser) return;
      await backend.deleteSticker(id, freshUser.id);
    },
    [backend, freshUser]
  );

  const saveSavedSticker = useCallback(
    async (input: NewSavedStickerInput) => {
      if (!freshUser) throw new Error('NOT_LOGGED_IN');
      return backend.saveSavedSticker(freshUser.id, input);
    },
    [backend, freshUser]
  );

  const deleteSavedSticker = useCallback(
    async (id: string) => {
      if (!freshUser) return;
      await backend.deleteSavedSticker(id, freshUser.id);
    },
    [backend, freshUser]
  );

  const createReport = useCallback(
    async (input: NewReportInput) => {
      if (!freshUser) throw new Error('NOT_LOGGED_IN');
      return backend.createReport(freshUser.id, input);
    },
    [backend, freshUser]
  );

  const dismissReport = useCallback(
    async (id: string) => {
      if (!freshUser) throw new Error('NOT_LOGGED_IN');
      await backend.dismissReport(id, freshUser.id);
    },
    [backend, freshUser]
  );

  const removeReportedSticker = useCallback(
    async (id: string) => {
      if (!freshUser) throw new Error('NOT_LOGGED_IN');
      await backend.removeReportedSticker(id, freshUser.id);
    },
    [backend, freshUser]
  );

  const setDevicePush = useCallback(
    async (push: boolean) => {
      if (!freshUser) return;
      await backend.setDevicePush(freshUser.id, backend.getDeviceId(), push);
    },
    [backend, freshUser]
  );

  const resetDemo = useCallback(async () => {
    await backend.resetDemo();
    setUser(null);
    setGithubGifts([]);
    setTabState('home');
  }, [backend]);

  const playTestNotification = useCallback(() => {
    try {
      if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        new Notification('✨ Memories', { body: t('notifTestBody'), icon: new URL('./icons/icon-192.png', location.href).href });
      }
    } catch {
      /* ignore */
    }
    if (settings.notifications.sound) playChime();
    toast(t('notifTestBody'), '✨');
  }, [settings.notifications.sound, t, toast]);

  const value: AppContextValue = {
    ready,
    user: freshUser,
    partner,
    settings,
    partnerName,
    partnerOnline,
    partnerLastSeen,
    now,
    db,
    messages,
    chatId,
    chatUnread,
    giftsReceived,
    giftsSent,
    githubGifts,
    githubLoading,
    githubError,
    refreshGithub: () => void refreshGithub(),
    unreadGh,
    giftsUnread,
    notifications,
    notifUnread,
    tab,
    setTab,
    toast,
    toasts,
    dismissToast,
    backendMode: backend.mode,
    deviceId,
    login,
    logout,
    updateSettings,
    updateProfile,
    changePassword,
    sendMessage,
    markChatRead,
    setReaction,
    sendGift,
    markGiftRead,
    markGithubRead,
    markNotificationRead,
    markAllNotificationsRead,
    clearNotifications,
    saveSticker,
    updateStickerPublish,
    deleteSticker,
    saveSavedSticker,
    deleteSavedSticker,
    createReport,
    dismissReport,
    removeReportedSticker,
    setDevicePush,
    resetDemo,
    playTestNotification,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}

export { platformName };
