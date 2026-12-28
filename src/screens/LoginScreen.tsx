import { useState, type FormEvent } from 'react';
import { Eye, EyeOff, Heart, Loader2, Lock, Sparkles, User as UserIcon, MessageCircle, Gift, Sticker } from 'lucide-react';
import { useI18n } from '../i18n';
import { useApp } from '../store/AppContext';
import { SEED_PASSWORDS, SEED_USERNAMES } from '../backend/seed';

const QUICK_ACCOUNTS = [
  { id: 'hozy', emoji: '🌙', nickname: 'Hozy' },
  { id: 'malak', emoji: '🌸', nickname: 'Malak' },
] as const;

export function LoginScreen() {
  const { t, lang, setLang } = useI18n();
  const { login, backendMode, toast, db } = useApp();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const submit = async (e?: FormEvent) => {
    e?.preventDefault();
    if (busy) return;
    if (!username.trim() || !password) {
      setError(t('loginMissing'));
      return;
    }
    setBusy('form');
    setError(null);
    try {
      const u = await login(username, password);
      toast(t('loginWelcome') + ' ' + u.nickname + ' 💙', '👋');
    } catch {
      setError(t('loginWrong'));
    } finally {
      setBusy(null);
    }
  };

  const quickLogin = async (who: 'hozy' | 'malak') => {
    if (busy) return;
    setBusy(who);
    setError(null);
    try {
      const u = await login(SEED_USERNAMES[who], SEED_PASSWORDS[who]);
      toast(t('loginWelcome') + ' ' + u.nickname + ' 💙', '👋');
    } catch {
      setError(t('loginWrong'));
    } finally {
      setBusy(null);
    }
  };

  // One-tap demo buttons only work while the account still uses its seeded password.
  const quickAccounts = QUICK_ACCOUNTS.filter((a) => {
    const u = db.users.find((x) => x.id === a.id);
    return !u || !u.passwordChangedAt;
  });

  return (
    <div className="login-wrap">
      <div className="login-orb" style={{ width: 360, height: 360, background: '#38bdf8', top: '-120px', insetInlineStart: '-90px' }} />
      <div className="login-orb" style={{ width: 320, height: 320, background: '#fb7185', bottom: '-100px', insetInlineEnd: '-80px', animationDelay: '-4s' }} />
      <div className="login-orb" style={{ width: 240, height: 240, background: '#a78bfa', top: '40%', insetInlineStart: '55%', animationDelay: '-8s', opacity: 0.35 }} />

      <div className="absolute top-4 z-10" style={{ position: 'absolute', top: 18, insetInlineEnd: 18 }}>
        <div className="segmented" style={{ padding: 3 }}>
          <button className={lang === 'ar' ? 'active' : ''} onClick={() => setLang('ar')} style={{ padding: '5px 12px' }}>العربية</button>
          <button className={lang === 'en' ? 'active' : ''} onClick={() => setLang('en')} style={{ padding: '5px 12px' }}>EN</button>
        </div>
      </div>

      <div className="login-card">
        <div className="flex flex-col items-center text-center">
          <div className="brand-mark">
            <Heart size={32} fill="currentColor" strokeWidth={0} style={{ position: 'relative', zIndex: 1 }} />
          </div>
          <div className="mt-4 brand-word text-[36px] leading-none">Memories</div>
          <div className="mt-1.5 text-[13px] font-bold tracking-[0.18em] uppercase" style={{ color: 'var(--accent-2)' }}>
            {t('tagline')}
          </div>
          <h1 className="mt-6 text-[22px] font-extrabold">{t('loginWelcome')}</h1>
          <p className="mt-1 text-[13.5px] sub leading-6 max-w-[320px]">{t('loginSub')}</p>
        </div>

        <form onSubmit={submit} className="mt-6 flex flex-col gap-3.5">
          <div>
            <label className="label">{t('username')}</label>
            <div className="relative">
              <UserIcon size={17} className="absolute inset-inline-start-4 top-1/2 -translate-y-1/2 muted pointer-events-none" style={{ position: 'absolute', insetInlineStart: 14, top: '50%', transform: 'translateY(-50%)', color: 'var(--ink-3)' }} />
              <input
                className="field"
                style={{ paddingInlineStart: 40, height: 48 }}
                value={username}
                onChange={(e) => { setUsername(e.target.value); setError(null); }}
                placeholder="hozy_501"
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                dir="ltr"
              />
            </div>
          </div>
          <div>
            <label className="label">{t('password')}</label>
            <div className="relative">
              <Lock size={17} style={{ position: 'absolute', insetInlineStart: 14, top: '50%', transform: 'translateY(-50%)', color: 'var(--ink-3)' }} />
              <input
                className="field"
                style={{ paddingInlineStart: 40, paddingInlineEnd: 46, height: 48 }}
                value={password}
                onChange={(e) => { setPassword(e.target.value); setError(null); }}
                type={showPw ? 'text' : 'password'}
                placeholder="••••••••••"
                autoComplete="current-password"
                dir="ltr"
              />
              <button
                type="button"
                className="icon-btn"
                style={{ position: 'absolute', insetInlineEnd: 4, top: '50%', transform: 'translateY(-50%)', width: 38, height: 38 }}
                onClick={() => setShowPw((v) => !v)}
                aria-label={showPw ? t('hidePassword') : t('showPassword')}
              >
                {showPw ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </div>
          </div>

          {error && (
            <div className="text-[13px] font-bold px-3.5 py-2.5 rounded-2xl" style={{ background: 'var(--danger-soft)', color: 'var(--danger)' }}>
              {error}
            </div>
          )}

          <button type="submit" className="btn btn-primary btn-lg w-full mt-1" disabled={!!busy}>
            {busy === 'form' ? <Loader2 size={18} className="animate-spin-slow" /> : <Heart size={18} fill="currentColor" />}
            {busy === 'form' ? t('loggingIn') : t('loginBtn')}
          </button>
        </form>

        {backendMode === 'mock' && quickAccounts.length > 0 && (
          <div className="mt-5 rounded-[20px] p-3.5" style={{ background: 'var(--surface-2)', border: '1px dashed var(--line-2)' }}>
            <div className="flex items-center gap-2 text-[12.5px] font-extrabold">
              <Sparkles size={15} style={{ color: 'var(--warn)' }} />
              {t('loginDemoTitle')}
            </div>
            <p className="text-[11.5px] muted leading-5 mt-1 mb-2.5">{t('loginDemoHint')}</p>
            <div className="grid grid-cols-2 gap-2">
              {quickAccounts.map((a) => (
                <button key={a.id} type="button" className="btn btn-ghost btn-sm" onClick={() => quickLogin(a.id)} disabled={!!busy} style={{ justifyContent: 'flex-start', gap: 8, padding: '8px 10px' }}>
                  <span className="text-[19px] leading-none">{a.emoji}</span>
                  <span className="flex flex-col items-start leading-tight">
                    <span className="text-[10px] muted font-semibold">{t('loginAs', { name: a.nickname })}</span>
                    <span className="text-[12.5px] font-extrabold" dir="ltr">{SEED_USERNAMES[a.id]}</span>
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="mt-5 grid gap-2">
          {[
            { icon: <MessageCircle size={15} />, text: t('loginFeature1'), color: '#0ea5e9' },
            { icon: <Gift size={15} />, text: t('loginFeature2'), color: '#ec4899' },
            { icon: <Sticker size={15} />, text: t('loginFeature3'), color: '#8b5cf6' },
          ].map((f, i) => (
            <div key={i} className="flex items-center gap-2.5 text-[12.5px] font-semibold sub">
              <span className="grid place-items-center w-7 h-7 rounded-[10px]" style={{ background: `${f.color}1c`, color: f.color }}>{f.icon}</span>
              {f.text}
            </div>
          ))}
        </div>

        <div className="mt-6 pt-4 text-center text-[11.5px] muted font-semibold" style={{ borderTop: '1px solid var(--line)' }}>
          {t('loginFooter')}
        </div>
      </div>
    </div>
  );
}
