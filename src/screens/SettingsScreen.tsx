import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  Bell,
  Camera,
  Check,
  ChevronLeft,
  Eye,
  EyeOff,
  Heart,
  ImagePlus,
  Info,
  KeyRound,
  Languages,
  Loader2,
  Lock,
  LogOut,
  Moon,
  Monitor,
  Palette,
  RotateCcw,
  Save,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Sun,
  UserRound,
  Users,
} from 'lucide-react';
import { useApp } from '../store/AppContext';
import { useI18n, type TranslationKey } from '../i18n';
import { ScreenHeader } from '../components/ScreenHeader';
import { Sheet, ConfirmDialog } from '../components/Sheet';
import { Avatar } from '../components/Avatar';
import { fileToSmallDataUrl } from '../lib/utils';
import type { ThemePref } from '../backend/types';

const EMOJIS = ['🌙', '🌸', '💙', '🦋', '🌷', '✨', '🌹', '🍓', '🧸', '🐱', '🕊️', '💎', '🌊', '☕', '🎧', '🍫'];
const APP_VERSION = '1.2.0';

interface Props {
  onBell: () => void;
}

export function SettingsScreen({ onBell }: Props) {
  const { t, lang } = useI18n();
  const app = useApp();
  const {
    user, partner, partnerName, settings, updateSettings, updateProfile, changePassword,
    logout, resetDemo, backendMode, toast, setTab, notifications, notifUnread, githubGifts,
  } = app;

  const [nickname, setNickname] = useState(user?.nickname ?? '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [avatarSheet, setAvatarSheet] = useState(false);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const avatarFileRef = useRef<HTMLInputElement>(null);

  const [partnerAlias, setPartnerAlias] = useState(settings.partnerNickname ?? '');
  const [savingAlias, setSavingAlias] = useState(false);

  const [curPw, setCurPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [pwErr, setPwErr] = useState<string | null>(null);
  const [pwBusy, setPwBusy] = useState(false);
  const [showPw, setShowPw] = useState(false);

  const [confirmLogout, setConfirmLogout] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [autoLaunch, setAutoLaunch] = useState(false);
  const [desktopVersion, setDesktopVersion] = useState('');
  const desktop = typeof window !== 'undefined' ? window.memoriesDesktop : undefined;

  useEffect(() => {
    if (!desktop) return;
    void desktop.getVersion().then(setDesktopVersion).catch(() => {});
    void desktop.getAutoLaunch().then(setAutoLaunch).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (user) setNickname(user.nickname);
  }, [user?.nickname, user?.id]);

  useEffect(() => {
    setPartnerAlias(settings.partnerNickname ?? '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  if (!user || !partner) return null;

  const profileDirty = nickname.trim() !== user.nickname;
  const aliasDirty = (settings.partnerNickname ?? '') !== partnerAlias.trim();

  const saveProfile = async () => {
    const v = nickname.trim();
    if (!v || savingProfile) return;
    setSavingProfile(true);
    try {
      await updateProfile({ nickname: v });
      toast(t('settingsProfileSaved'), '✅');
    } catch {
      toast(t('uploadFailed'), '⚠️');
    } finally {
      setSavingProfile(false);
    }
  };

  const saveAlias = async () => {
    if (savingAlias) return;
    setSavingAlias(true);
    try {
      await updateSettings((s) => ({ ...s, partnerNickname: partnerAlias.trim() || undefined }));
      toast(t('settingsSaved'), '✅');
    } finally {
      setSavingAlias(false);
    }
  };

  const onAvatarFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !file.type.startsWith('image/')) return;
    setAvatarBusy(true);
    try {
      const dataUrl = await fileToSmallDataUrl(file, 256, 0.85);
      await updateProfile({ avatar: dataUrl });
      setAvatarSheet(false);
      toast(t('settingsProfileSaved'), '✅');
    } catch {
      toast(t('uploadFailed'), '⚠️');
    } finally {
      setAvatarBusy(false);
    }
  };

  const pickEmoji = async (emoji: string) => {
    try {
      await updateProfile({ avatar: emoji });
      setAvatarSheet(false);
      toast(t('settingsProfileSaved'), '✅');
    } catch {
      toast(t('uploadFailed'), '⚠️');
    }
  };

  const submitPassword = async () => {
    setPwErr(null);
    if (newPw.length < 6) {
      setPwErr(t('settingsPwShort'));
      return;
    }
    if (newPw !== confirmPw) {
      setPwErr(t('settingsPwMismatch'));
      return;
    }
    // While the account still uses its temporary password, the current one is optional here.
    const replaceTemp = !!user?.mustChangePassword && !curPw;
    if (!curPw && !replaceTemp) {
      setPwErr(t('settingsPwWrong'));
      return;
    }
    setPwBusy(true);
    try {
      const ok = await changePassword(replaceTemp ? null : curPw, newPw);
      if (!ok) {
        setPwErr(t('settingsPwWrong'));
        return;
      }
      setCurPw('');
      setNewPw('');
      setConfirmPw('');
      setPwErr(null);
      setShowPw(false);
      toast(t('settingsPwChanged'), '🔐');
    } catch {
      setPwErr(t('settingsPwWrong'));
    } finally {
      setPwBusy(false);
    }
  };

  const themes: Array<{ id: ThemePref; labelKey: TranslationKey; icon: typeof Sun }> = [
    { id: 'light', labelKey: 'settingsThemeLight', icon: Sun },
    { id: 'dark', labelKey: 'settingsThemeDark', icon: Moon },
    { id: 'system', labelKey: 'settingsThemeSystem', icon: Palette },
  ];

  const pushOn = typeof Notification !== 'undefined' && Notification.permission === 'granted';

  return (
    <div className="page">
      <ScreenHeader title={t('settingsTitle')} sub={t('settingsSub')} emoji="⚙️" onBell={onBell} />

      <div className="mt-4 flex flex-col gap-4">
        {/* ---------------- Admin: control panel (admin only) ---------------- */}
        {user.isAdmin && (
          <button
            type="button"
            className="card w-full p-4 flex items-center gap-3.5 text-start"
            onClick={() => setTab('dashboard')}
            data-testid="settings-dashboard-card"
            style={{ background: 'linear-gradient(135deg, rgba(15,181,214,.14), rgba(124,58,237,.14))', border: '1px solid var(--line-2)' }}
          >
            <span className="row-icon shrink-0" style={{ background: 'linear-gradient(135deg, var(--accent), #7c3aed)', color: '#fff' }}>
              <ShieldCheck size={20} />
            </span>
            <span className="flex-1 min-w-0">
              <span className="block text-[14.5px] font-extrabold">{t('dashCardTitle')}</span>
              <span className="block text-[11.5px] muted font-semibold leading-5 mt-0.5">{t('dashCardBody')}</span>
            </span>
            <span className="pill pill-accent shrink-0">{t('dashCardOpen')}</span>
          </button>
        )}

        {/* ---------------- Profile ---------------- */}
        <section className="card p-4 sm:p-5">
          <div className="flex items-center gap-2 mb-4">
            <span className="row-icon" style={{ background: 'var(--accent-soft)', color: 'var(--accent-2)' }}><UserRound size={19} /></span>
            <h2 className="section-title">{t('settingsProfile')}</h2>
          </div>

          <div className="flex items-center gap-4">
            <div className="relative shrink-0">
              <Avatar avatar={user.avatar} name={user.nickname} size={76} fontSize={38} />
              <button
                className="absolute bottom-[-4px] w-8 h-8 rounded-full grid place-items-center text-white"
                style={{ background: 'linear-gradient(135deg,var(--accent),var(--accent-2))', boxShadow: '0 6px 14px rgba(14,165,233,.4)', insetInlineEnd: -4, bottom: -4, position: 'absolute' }}
                onClick={() => setAvatarSheet(true)}
                aria-label={t('settingsAvatar')}
              >
                <Camera size={15} />
              </button>
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-[11.5px] muted font-semibold">{t('settingsAvatarHint')}</div>
              <div className="flex gap-2 mt-2">
                <button className="btn btn-soft btn-sm" onClick={() => setAvatarSheet(true)}><Sparkles size={14} /> {t('settingsAvatar')}</button>
                <button className="btn btn-ghost btn-sm" onClick={() => avatarFileRef.current?.click()} disabled={avatarBusy}>
                  {avatarBusy ? <Loader2 size={14} className="animate-spin-slow" /> : <ImagePlus size={14} />} {t('settingsAvatarUpload')}
                </button>
              </div>
            </div>
          </div>
          <input ref={avatarFileRef} type="file" accept="image/*" className="hidden" onChange={(e) => void onAvatarFile(e)} />

          <div className="grid sm:grid-cols-2 gap-3.5 mt-4">
            <div>
              <label className="label">{t('settingsNickname')}</label>
              <input className="field" value={nickname} maxLength={40} onChange={(e) => setNickname(e.target.value)} placeholder={t('settingsNickname')} />
              <div className="text-[11px] muted font-semibold mt-1.5">{t('settingsNicknameHint')}</div>
            </div>
            <div>
              <label className="label">{t('settingsUsername')}</label>
              <input className="field" value={user.username} readOnly dir="ltr" style={{ opacity: 0.7, cursor: 'default' }} />
              <div className="text-[11px] muted font-semibold mt-1.5">ID: {user.id}</div>
            </div>
          </div>
          {profileDirty && (
            <div className="flex justify-end mt-3">
              <button className="btn btn-primary btn-sm" onClick={() => void saveProfile()} disabled={!nickname.trim() || savingProfile}>
                {savingProfile ? <Loader2 size={14} className="animate-spin-slow" /> : <Save size={14} />} {t('settingsSaveProfile')}
              </button>
            </div>
          )}
        </section>

        {/* ---------------- Security ---------------- */}
        <section className="card p-4 sm:p-5">
          <div className="flex items-center gap-2 mb-1">
            <span className="row-icon" style={{ background: 'rgba(239,68,68,.12)', color: 'var(--danger)' }}><ShieldCheck size={19} /></span>
            <h2 className="section-title">{t('settingsSecurity')}</h2>
          </div>
          <p className="text-[12.5px] muted font-semibold leading-6 mb-4">{lang === 'ar' ? 'غيّر كلمة المرور بعد أول دخول حتى تبقى خاصة بك وحدك.' : 'Change your password after your first sign-in so it stays yours alone.'}</p>
          {user.mustChangePassword && (
            <div className="mb-4 flex items-start gap-2.5 text-[12.5px] font-bold px-3.5 py-3 rounded-2xl" style={{ background: 'rgba(245,158,11,.14)', border: '1px solid rgba(245,158,11,.3)' }}>
              <KeyRound size={16} style={{ color: '#f59e0b', marginTop: 2, flexShrink: 0 }} />
              <span className="leading-6">{t('settingsPwTempNote')}</span>
            </div>
          )}
          <div className="grid sm:grid-cols-3 gap-3">
            <div>
              <label className="label" htmlFor="set-pw-current">{t('settingsCurrentPassword')}{user.mustChangePassword ? ` (${t('optional')})` : ''}</label>
              <input id="set-pw-current" type={showPw ? 'text' : 'password'} className="field" value={curPw} onChange={(e) => setCurPw(e.target.value)} autoComplete="current-password" dir="ltr" />
            </div>
            <div>
              <label className="label" htmlFor="set-pw-new">{t('settingsNewPassword')}</label>
              <input id="set-pw-new" type={showPw ? 'text' : 'password'} className="field" value={newPw} onChange={(e) => setNewPw(e.target.value)} autoComplete="new-password" dir="ltr" />
            </div>
            <div>
              <label className="label" htmlFor="set-pw-confirm">{t('settingsConfirmPassword')}</label>
              <div className="relative">
                <input id="set-pw-confirm" type={showPw ? 'text' : 'password'} className="field" style={{ paddingInlineEnd: 44 }} value={confirmPw} onChange={(e) => setConfirmPw(e.target.value)} autoComplete="new-password" dir="ltr" />
                <button
                  type="button"
                  className="icon-btn"
                  style={{ position: 'absolute', insetInlineEnd: 4, top: '50%', transform: 'translateY(-50%)', width: 36, height: 36 }}
                  onClick={() => setShowPw((v) => !v)}
                  aria-label={showPw ? t('hidePassword') : t('showPassword')}
                >
                  {showPw ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>
          </div>
          {pwErr && (
            <div className="mt-3 text-[12.5px] font-bold px-3.5 py-2.5 rounded-2xl" style={{ background: 'var(--danger-soft)', color: 'var(--danger)' }} role="alert">{pwErr}</div>
          )}
          <div className="flex items-center justify-between gap-3 mt-4 flex-wrap">
            <div className="text-[11px] muted font-semibold flex items-center gap-1.5"><KeyRound size={13} /> 6+ {lang === 'ar' ? 'أحرف' : 'characters'}</div>
            <button className="btn btn-primary btn-sm" onClick={() => void submitPassword()} disabled={pwBusy || (!curPw && !user.mustChangePassword) || !newPw || !confirmPw}>
              {pwBusy ? <Loader2 size={14} className="animate-spin-slow" /> : <ShieldCheck size={14} />} {t('settingsChangePassword')}
            </button>
          </div>
        </section>

        {/* ---------------- Appearance ---------------- */}
        <section className="card p-4 sm:p-5">
          <div className="flex items-center gap-2 mb-4">
            <span className="row-icon" style={{ background: 'rgba(139,92,246,.14)', color: '#8b5cf6' }}><Palette size={19} /></span>
            <h2 className="section-title">{t('settingsAppearance')}</h2>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <div className="label flex items-center gap-1.5"><Languages size={14} /> {t('settingsLanguage')}</div>
              <div className="segmented">
                <button className={settings.lang === 'ar' ? 'active' : ''} onClick={() => void updateSettings((s) => ({ ...s, lang: 'ar' }))}>{t('settingsLangAr')}</button>
                <button className={settings.lang === 'en' ? 'active' : ''} onClick={() => void updateSettings((s) => ({ ...s, lang: 'en' }))}>{t('settingsLangEn')}</button>
              </div>
            </div>
            <div>
              <div className="label">{t('settingsTheme')}</div>
              <div className="segmented">
                {themes.map(({ id, labelKey, icon: Icon }) => (
                  <button key={id} className={settings.theme === id ? 'active' : ''} onClick={() => void updateSettings((s) => ({ ...s, theme: id }))}>
                    <Icon size={14} className="inline me-0.5 -mt-0.5" />{t(labelKey)}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="divider" />

          <div>
            <div className="label">{t('settingsPartnerNickname')}</div>
            <div className="flex gap-2">
              <input
                className="field"
                value={partnerAlias}
                maxLength={40}
                onChange={(e) => setPartnerAlias(e.target.value)}
                placeholder={partner.nickname}
              />
              <button className="btn btn-soft" onClick={() => void saveAlias()} disabled={!aliasDirty || savingAlias}>
                {savingAlias ? <Loader2 size={15} className="animate-spin-slow" /> : <Check size={15} />} {t('save')}
              </button>
            </div>
            <div className="text-[11px] muted font-semibold mt-1.5">{t('settingsPartnerNicknameHint')}</div>
          </div>

          <div className="divider" />

          <button
            className="w-full flex items-center gap-3 p-3.5 rounded-[20px] text-start transition-transform active:scale-[.99]"
            style={{ background: 'var(--surface-2)', border: '1px solid var(--line)' }}
            onClick={() => setTab('chat')}
          >
            <span className="row-icon" style={{ background: 'var(--pink-soft)', color: 'var(--pink)' }}><Palette size={19} /></span>
            <span className="flex-1 min-w-0">
              <span className="block text-[13.5px] font-extrabold">{t('settingsChatStyle')}</span>
              <span className="block text-[11.5px] muted font-semibold leading-5">{t('chatSettingsSub')} · {t('chatBgColor')} / {t('chatBubbleColor')} / {t('chatBlur')}</span>
            </span>
            <ChevronLeft size={18} className="muted ltr:rotate-180" />
          </button>
        </section>

        {/* ---------------- Notifications shortcut ---------------- */}
        <section className="card p-4 sm:p-5">
          <div className="flex items-center gap-2 mb-3">
            <span className="row-icon" style={{ background: 'rgba(245,158,11,.14)', color: '#f59e0b' }}><Bell size={19} /></span>
            <h2 className="section-title">{t('notifSettings')}</h2>
            {notifUnread > 0 && <span className="pill pill-pink">{notifUnread}</span>}
          </div>
          <div className="flex flex-wrap gap-2">
            {([
              ['message', 'notifTypeMessage', settings.notifications.message],
              ['media', 'notifTypeMedia', settings.notifications.media],
              ['gift', 'notifTypeGift', settings.notifications.gift],
              ['surprise', 'notifTypeSurprise', settings.notifications.surprise],
              ['online', 'notifTypeOnline', settings.notifications.online],
            ] as Array<[string, TranslationKey, boolean]>).map(([k, key, on]) => (
              <span key={k} className={on ? 'pill pill-ok' : 'pill'} style={{ opacity: on ? 1 : 0.65 }}>
                {on ? '✓' : '—'} {t(key, { name: partnerName })}
              </span>
            ))}
          </div>
          <div className="flex flex-wrap gap-2 mt-3.5">
            <button className="btn btn-ghost btn-sm" onClick={onBell}><Bell size={14} /> {t('notifTitle')} {notifications.length > 0 ? `(${notifications.length})` : ''}</button>
            <span className={pushOn ? 'pill pill-ok' : 'pill'}>{pushOn ? <Check size={12} /> : <Lock size={12} />}{pushOn ? t('notifDevicePushOn') : t('notifDevicePushOff')}</span>
          </div>
        </section>

        {/* ---------------- Friends (off) ---------------- */}
        <section className="card p-4 sm:p-5" style={{ opacity: 0.82 }}>
          <div className="flex items-center gap-2 mb-2">
            <span className="row-icon" style={{ background: 'var(--surface-3)', color: 'var(--ink-3)' }}><Users size={19} /></span>
            <h2 className="section-title flex-1">{t('settingsFriends')}</h2>
            <span className="pill">{t('settingsFriendsSoon')}</span>
          </div>
          <p className="text-[12.5px] sub font-semibold leading-6">{t('settingsFriendsDesc')}</p>
          <div className="mt-3 flex items-center gap-2 text-[11.5px] muted font-semibold">
            <Smartphone size={14} /> {lang === 'ar' ? 'الدردشة حالياً بين Hozy و Malak فقط.' : 'Chat is currently between Hozy and Malak only.'}
          </div>
        </section>

        {/* ---------------- Desktop shell (Electron only) ---------------- */}
        {desktop && (
          <section className="card p-4 sm:p-5">
            <div className="flex items-center gap-2 mb-3">
              <span className="row-icon" style={{ background: 'rgba(14,165,233,.14)', color: 'var(--accent-2)' }}><Monitor size={19} /></span>
              <h2 className="section-title flex-1">{t('settingsDesktop')}</h2>
              {desktopVersion && <span className="pill">{t('settingsDesktopVersion', { v: desktopVersion })}</span>}
            </div>
            <div className="flex items-center gap-3">
              <div className="flex-1 min-w-0">
                <div className="text-[13.5px] font-extrabold">{t('settingsDesktopAutoLaunch')}</div>
                <div className="text-[11.5px] muted font-semibold leading-5 mt-0.5">{t('settingsDesktopAutoLaunchHint')}</div>
              </div>
              <button
                className={autoLaunch ? 'switch on' : 'switch'}
                role="switch"
                aria-checked={autoLaunch}
                aria-label={t('settingsDesktopAutoLaunch')}
                onClick={async () => {
                  const next = !autoLaunch;
                  setAutoLaunch(next);
                  try {
                    const saved = await desktop.setAutoLaunch(next);
                    setAutoLaunch(saved);
                  } catch {
                    setAutoLaunch(!next);
                  }
                }}
              />
            </div>
            <div className="text-[11.5px] muted font-semibold leading-5 mt-3.5 pt-3" style={{ borderTop: '1px solid var(--line)' }}>
              {t('settingsDesktopTrayNote')}
            </div>
          </section>
        )}

        {/* ---------------- About ---------------- */}
        <section className="card p-4 sm:p-5">
          <div className="flex items-center gap-2 mb-3">
            <span className="row-icon" style={{ background: 'var(--accent-soft)', color: 'var(--accent-2)' }}><Info size={19} /></span>
            <h2 className="section-title">{t('settingsAbout')}</h2>
          </div>
          <div className="flex items-start gap-3">
            <div className="brand-mark" style={{ width: 46, height: 46, borderRadius: 16 }}><Heart size={22} fill="currentColor" strokeWidth={0} /></div>
            <div className="flex-1 min-w-0">
              <div className="font-extrabold text-[15px]">Memories · <span className="muted font-semibold text-[12px]">{t('tagline')}</span></div>
              <p className="text-[12.5px] sub leading-6 mt-1">{t('settingsAboutText')}</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2 mt-3.5">
            <span className="pill">{t('settingsVersion', { v: APP_VERSION })}</span>
            <span className="pill pill-accent">{t('settingsMode')}: {backendMode === 'mock' ? t('settingsModeMock') : t('settingsModeCloud')}</span>
            <span className="pill">{t('giftsGithubBadge')}: {githubGifts.length}</span>
          </div>
        </section>

        {/* ---------------- Danger / logout ---------------- */}
        <section className="card p-4 sm:p-5">
          <div className="flex flex-col sm:flex-row gap-2.5">
            <button className="btn btn-ghost flex-1" onClick={() => setConfirmLogout(true)}>
              <LogOut size={16} /> {t('settingsLogout')}
            </button>
            {backendMode === 'mock' && (
              <button className="btn btn-danger flex-1" onClick={() => setConfirmReset(true)}>
                <RotateCcw size={16} /> {t('settingsResetDemo')}
              </button>
            )}
          </div>
          <div className="text-center text-[11px] muted font-semibold mt-4">Made with 💙 for Hozy &amp; Malak</div>
        </section>
      </div>

      {/* ---------------- Avatar sheet ---------------- */}
      <Sheet open={avatarSheet} onClose={() => setAvatarSheet(false)} title={t('settingsAvatar')} sub={t('settingsAvatarHint')}>
        <div className="flex flex-col gap-4 pb-2">
          <div className="flex items-center justify-center">
            <Avatar avatar={user.avatar} name={user.nickname} size={92} fontSize={44} />
          </div>
          <div>
            <div className="label">{t('settingsAvatarEmoji')}</div>
            <div className="grid grid-cols-8 gap-2">
              {EMOJIS.map((e) => (
                <button
                  key={e}
                  className="aspect-square rounded-[16px] grid place-items-center text-[24px] transition-transform active:scale-90"
                  style={{ background: 'var(--surface-2)', border: user.avatar === e ? '2px solid var(--accent)' : '1px solid var(--line)' }}
                  onClick={() => void pickEmoji(e)}
                >
                  {e}
                </button>
              ))}
            </div>
          </div>
          <button className="btn btn-soft w-full" onClick={() => avatarFileRef.current?.click()} disabled={avatarBusy}>
            {avatarBusy ? <Loader2 size={16} className="animate-spin-slow" /> : <ImagePlus size={16} />} {t('settingsAvatarUpload')}
          </button>
          <div className="text-[11.5px] muted font-semibold text-center leading-5">
            {lang === 'ar' ? 'الصورة تُضغط تلقائياً لحجم صغير.' : 'The photo is resized automatically to a small size.'}
          </div>
        </div>
      </Sheet>

      <ConfirmDialog
        open={confirmLogout}
        onClose={() => setConfirmLogout(false)}
        title={t('settingsLogoutConfirm')}
        body={t('settingsLogoutConfirmBody')}
        confirmLabel={t('settingsLogout')}
        cancelLabel={t('cancel')}
        onConfirm={() => { void logout(); }}
      />
      <ConfirmDialog
        open={confirmReset}
        onClose={() => setConfirmReset(false)}
        title={t('settingsResetDemo')}
        body={t('settingsResetDemoBody')}
        confirmLabel={t('settingsResetDemo')}
        cancelLabel={t('cancel')}
        danger
        onConfirm={() => { void resetDemo().then(() => toast(t('settingsResetDone'), '♻️')); }}
      />
    </div>
  );
}
