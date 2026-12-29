import { useEffect, useState } from 'react';
import {
  Gift as GiftIcon,
  Heart,
  Home,
  Loader2,
  LogOut,
  MessageCircle,
  Settings as SettingsIcon,
  ShieldCheck,
  Sparkles,
  Sticker as StickerIcon,
} from 'lucide-react';
import { I18nProvider, useI18n, type TranslationKey } from './i18n';
import { AppProvider, useApp, type Tab } from './store/AppContext';
import { LoginScreen } from './screens/LoginScreen';
import { HomeScreen } from './screens/HomeScreen';
import { ChatScreen } from './screens/ChatScreen';
import { GiftsScreen } from './screens/GiftsScreen';
import { StickersScreen } from './screens/StickersScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { DashboardScreen } from './screens/DashboardScreen';
import { NotificationsScreen } from './screens/NotificationsScreen';
import { GiftViewScreen } from './screens/GiftViewScreen';
import { GiftComposer } from './screens/GiftComposer';
import type { Gift } from './backend/types';
import type { GitHubGift } from './lib/github';
import { Avatar } from './components/Avatar';
import { ChangePasswordPrompt } from './components/ChangePasswordPrompt';
import { cx } from './lib/utils';

type GiftTarget = { kind: 'local'; id: string } | { kind: 'github'; gh: GitHubGift };

const NAV: Array<{ tab: Tab; icon: typeof Home; label: TranslationKey }> = [
  { tab: 'home', icon: Home, label: 'navHome' },
  { tab: 'chat', icon: MessageCircle, label: 'navChat' },
  { tab: 'gifts', icon: GiftIcon, label: 'navGifts' },
  { tab: 'stickers', icon: StickerIcon, label: 'navStickers' },
  { tab: 'settings', icon: SettingsIcon, label: 'navSettings' },
];

function Splash() {
  const { t } = useI18n();
  return (
    <div className="login-wrap">
      <div className="flex flex-col items-center gap-4">
        <div className="brand-mark">
          <Heart size={30} fill="currentColor" strokeWidth={0} />
        </div>
        <div className="brand-word text-3xl">Memories</div>
        <div className="flex items-center gap-2 text-sm muted font-semibold">
          <Loader2 size={16} className="animate-spin-slow" />
          {t('loading')}
        </div>
      </div>
    </div>
  );
}

function AppShell() {
  const app = useApp();
  const { t } = useI18n();
  const { tab, setTab, user, partner, user: me, chatUnread, giftsUnread, logout, backendMode } = app;
  const [notifOpen, setNotifOpen] = useState(false);
  const [composeOpen, setComposeOpen] = useState(false);
  const [giftTarget, setGiftTarget] = useState<GiftTarget | null>(null);
  const [prefillGift, setPrefillGift] = useState<Gift | null>(null);

  // close overlays when the account changes
  useEffect(() => {
    setNotifOpen(false);
    setComposeOpen(false);
    setGiftTarget(null);
    setPrefillGift(null);
  }, [me?.id]);

  // the control panel is admin-only: leave it if the account is not an admin
  useEffect(() => {
    if (tab === 'dashboard' && !user?.isAdmin) setTab('home');
  }, [tab, user?.isAdmin, setTab]);

  if (!user) return <LoginScreen />;

  const openGift = (kind: 'local' | 'github', gift: Gift | GitHubGift) => {
    if (kind === 'local') setGiftTarget({ kind: 'local', id: (gift as Gift).id });
    else setGiftTarget({ kind: 'github', gh: gift as GitHubGift });
  };

  const renderScreen = () => {
    switch (tab) {
      case 'home':
        return (
          <HomeScreen
            onBell={() => setNotifOpen(true)}
            onOpenGift={(g) => openGift('local', g)}
            onGoGifts={() => setTab('gifts')}
            onComposeGift={() => { setPrefillGift(null); setComposeOpen(true); }}
          />
        );
      case 'chat':
        return <ChatScreen />;
      case 'gifts':
        return (
          <GiftsScreen
            onBell={() => setNotifOpen(true)}
            onCompose={() => { setPrefillGift(null); setComposeOpen(true); }}
            onOpenGift={(g) => setGiftTarget({ kind: 'local', id: g.id })}
            onOpenGithubGift={(g) => setGiftTarget({ kind: 'github', gh: g })}
          />
        );
      case 'stickers':
        return <StickersScreen onBell={() => setNotifOpen(true)} />;
      case 'settings':
        return <SettingsScreen onBell={() => setNotifOpen(true)} />;
      case 'dashboard':
        return <DashboardScreen onBell={() => setNotifOpen(true)} />;
    }
  };

  const countFor = (tabKey: Tab) => (tabKey === 'chat' ? chatUnread : tabKey === 'gifts' ? giftsUnread : 0);

  return (
    <>
      <div className="app-bg" />
      <div className="app-shell">
        <aside className="sidebar">
          <div className="flex items-center gap-3 px-2">
            <div className="brand-mark" style={{ width: 44, height: 44, borderRadius: 16 }}>
              <Heart size={22} fill="currentColor" strokeWidth={0} />
            </div>
            <div>
              <div className="brand-word text-[24px] leading-none">Memories</div>
              <div className="text-[10.5px] font-bold tracking-[0.14em] uppercase muted mt-1">{t('tagline')}</div>
            </div>
          </div>

          <nav className="mt-7 flex flex-col gap-1.5">
            {NAV.map(({ tab: key, icon: Icon, label }) => {
              const count = countFor(key);
              return (
                <button key={key} className={cx('side-link', tab === key && 'active')} onClick={() => setTab(key)}>
                  <Icon size={19} />
                  <span>{t(label)}</span>
                  {count > 0 && <span className="side-count">{count > 99 ? '99+' : count}</span>}
                </button>
              );
            })}
            {user.isAdmin && (
              <button className={cx('side-link', tab === 'dashboard' && 'active')} onClick={() => setTab('dashboard')} data-testid="nav-dashboard">
                <ShieldCheck size={19} />
                <span>{t('dashNav')}</span>
              </button>
            )}
          </nav>

          <div className="mt-5 rounded-[22px] p-3.5 relative overflow-hidden" style={{ background: 'linear-gradient(140deg, rgba(15,181,214,.12), rgba(255,92,141,.12))', border: '1px solid var(--line)' }}>
            <div className="flex items-center gap-1.5 text-[12px] font-extrabold">
              <Sparkles size={14} style={{ color: 'var(--pink)' }} />
              Hozy <Heart size={11} fill="currentColor" strokeWidth={0} style={{ color: 'var(--pink)' }} /> Malak
            </div>
            <p className="text-[11.5px] sub leading-5 mt-1.5">{t('homeHeroSub')}</p>
          </div>

          <div className="flex-1" />

          {backendMode === 'mock' && (
            <div className="banner-demo mb-3 text-[10.5px] leading-4" style={{ padding: '6px 9px' }}>
              {t('homeDemoBanner')}
            </div>
          )}

          <div className="flex items-center gap-2.5 p-2.5 rounded-[20px]" style={{ background: 'var(--surface-2)', border: '1px solid var(--line)' }}>
            <Avatar avatar={user.avatar} name={user.nickname} size={40} showPresence online />
            <div className="min-w-0 flex-1">
              <div className="text-[13.5px] font-extrabold truncate">{user.nickname}</div>
              <div className="text-[11px] muted truncate" dir="ltr">@{user.username}</div>
            </div>
            <button className="icon-btn" onClick={() => void logout()} aria-label={t('settingsLogout')} title={t('settingsLogout')}>
              <LogOut size={17} />
            </button>
          </div>
        </aside>

        <main className="app-main">
          {renderScreen()}

          <nav className="bottom-nav">
            {NAV.map(({ tab: key, icon: Icon, label }) => {
              const count = countFor(key);
              return (
                <button key={key} className={cx('nav-item', tab === key && 'active')} onClick={() => setTab(key)}>
                  <Icon size={21} strokeWidth={tab === key ? 2.4 : 2} />
                  <span>{t(label)}</span>
                  {count > 0 && <span className="nav-badge">{count > 99 ? '99+' : count}</span>}
                </button>
              );
            })}
          </nav>
        </main>
      </div>

      <ChangePasswordPrompt />

      {notifOpen && <NotificationsScreen onClose={() => setNotifOpen(false)} />}

      {composeOpen && (
        <GiftComposer
          initial={prefillGift}
          onClose={() => setComposeOpen(false)}
          onSent={() => { setComposeOpen(false); setTab('gifts'); }}
        />
      )}

      {giftTarget?.kind === 'local' && (
        <GiftViewScreen
          giftId={giftTarget.id}
          onClose={() => setGiftTarget(null)}
          onComposeSimilar={(g) => { setGiftTarget(null); setPrefillGift(g); setComposeOpen(true); }}
        />
      )}
      {giftTarget?.kind === 'github' && (
        <GiftViewScreen
          githubGift={giftTarget.gh}
          onClose={() => setGiftTarget(null)}
        />
      )}
    </>
  );
}

function Root() {
  const { ready, user } = useApp();
  if (!ready) return <Splash />;
  if (!user) return <LoginScreen />;
  return <AppShell />;
}

export default function App() {
  return (
    <I18nProvider>
      <AppProvider>
        <Root />
        <ToastHost />
      </AppProvider>
    </I18nProvider>
  );
}

function ToastHost() {
  const { toasts, dismissToast } = useApp();
  if (!toasts.length) return null;
  return (
    <div className="toast-stack" role="status" aria-live="polite">
      {toasts.map((x) => (
        <div key={x.id} className="toast" onClick={() => dismissToast(x.id)}>
          {x.emoji && <span className="toast-emoji">{x.emoji}</span>}
          <span className="flex-1 min-w-0 leading-5">{x.text}</span>
        </div>
      ))}
    </div>
  );
}
