import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Eye, EyeOff, KeyRound, Loader2, Lock, ShieldCheck } from 'lucide-react';
import { useI18n } from '../i18n';
import { useApp } from '../store/AppContext';

/**
 * Friendly one-time prompt shown right after signing in with a temporary password
 * (Malak's first sign-in). She only types the new password twice — the temporary one
 * is not asked again — and can postpone it; Settings → Security works the same way.
 */
export function ChangePasswordPrompt() {
  const { t } = useI18n();
  const { user, changePassword, toast } = useApp();
  const [dismissed, setDismissed] = useState(false);
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const visible = !!user?.mustChangePassword && !dismissed;

  useEffect(() => {
    setDismissed(false);
    setNext('');
    setConfirm('');
    setShow(false);
    setError(null);
    setBusy(false);
  }, [user?.id]);

  useEffect(() => {
    if (!visible) return;
    const timer = window.setTimeout(() => inputRef.current?.focus(), 150);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) setDismissed(true);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', onKey);
    };
  }, [visible, busy]);

  if (!visible) return null;

  const submit = async (e?: FormEvent) => {
    e?.preventDefault();
    if (busy) return;
    setError(null);
    if (next.length < 6) {
      setError(t('settingsPwShort'));
      return;
    }
    if (next !== confirm) {
      setError(t('settingsPwMismatch'));
      return;
    }
    setBusy(true);
    try {
      const ok = await changePassword(null, next);
      if (!ok) {
        setError(t('settingsPwWrong'));
        return;
      }
      toast(t('settingsPwChanged'), '🔐');
    } catch {
      setError(t('settingsPwWrong'));
    } finally {
      setBusy(false);
    }
  };

  const inputStyle = { paddingInlineStart: 44, paddingInlineEnd: 46, height: 48 };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 75,
        display: 'grid',
        placeItems: 'center',
        padding: 18,
        background: 'rgba(7,14,28,.5)',
        backdropFilter: 'blur(6px)',
        WebkitBackdropFilter: 'blur(6px)',
      }}
    >
      <form
        onSubmit={(e) => void submit(e)}
        className="w-full max-w-[430px] thin-scroll"
        role="dialog"
        aria-modal="true"
        aria-labelledby="pw-prompt-title"
        style={{
          maxHeight: 'calc(100vh - 36px)',
          overflowY: 'auto',
          background: 'var(--surface)',
          border: '1px solid var(--line)',
          borderRadius: 28,
          padding: '26px 22px 20px',
          boxShadow: '0 30px 70px rgba(8, 20, 40, .28)',
        }}
      >
        <div className="flex flex-col items-center text-center">
          <div
            className="grid place-items-center text-white shrink-0"
            style={{
              width: 62,
              height: 62,
              borderRadius: 22,
              background: 'linear-gradient(135deg, var(--accent), var(--accent-2))',
              boxShadow: '0 12px 26px rgba(14,165,233,.35)',
            }}
          >
            <KeyRound size={28} />
          </div>
          <h2 id="pw-prompt-title" className="mt-4 text-[20px] font-extrabold leading-7">
            {t('pwPromptTitle')}
          </h2>
          <p className="mt-2 text-[12.5px] sub leading-6 max-w-[330px]">{t('pwPromptBody')}</p>
        </div>

        <div className="mt-5 flex flex-col gap-3.5">
          <div>
            <label className="label" htmlFor="pw-prompt-next">{t('settingsNewPassword')}</label>
            <div className="relative">
              <Lock size={17} style={{ position: 'absolute', insetInlineStart: 14, top: '50%', transform: 'translateY(-50%)', color: 'var(--ink-3)' }} />
              <input
                id="pw-prompt-next"
                ref={inputRef}
                className="field"
                style={inputStyle}
                value={next}
                onChange={(e) => { setNext(e.target.value); setError(null); }}
                type={show ? 'text' : 'password'}
                placeholder="••••••••••"
                autoComplete="new-password"
                autoCapitalize="none"
                spellCheck={false}
                dir="ltr"
              />
            </div>
          </div>
          <div>
            <label className="label" htmlFor="pw-prompt-confirm">{t('settingsConfirmPassword')}</label>
            <div className="relative">
              <Lock size={17} style={{ position: 'absolute', insetInlineStart: 14, top: '50%', transform: 'translateY(-50%)', color: 'var(--ink-3)' }} />
              <input
                id="pw-prompt-confirm"
                className="field"
                style={inputStyle}
                value={confirm}
                onChange={(e) => { setConfirm(e.target.value); setError(null); }}
                type={show ? 'text' : 'password'}
                placeholder="••••••••••"
                autoComplete="new-password"
                autoCapitalize="none"
                spellCheck={false}
                dir="ltr"
              />
              <button
                type="button"
                className="icon-btn"
                style={{ position: 'absolute', insetInlineEnd: 4, top: '50%', transform: 'translateY(-50%)', width: 38, height: 38 }}
                onClick={() => setShow((v) => !v)}
                aria-label={show ? t('hidePassword') : t('showPassword')}
              >
                {show ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </div>
            <div className="text-[11px] muted font-semibold mt-1.5 flex items-center gap-1.5">
              <ShieldCheck size={13} /> {t('pwPromptHint')}
            </div>
          </div>

          {error && (
            <div className="text-[12.5px] font-bold px-3.5 py-2.5 rounded-2xl" style={{ background: 'var(--danger-soft)', color: 'var(--danger)' }} role="alert">
              {error}
            </div>
          )}

          <button type="submit" className="btn btn-primary btn-lg w-full mt-1" disabled={busy}>
            {busy ? <Loader2 size={18} className="animate-spin-slow" /> : <ShieldCheck size={18} />}
            {busy ? t('pwPromptSaving') : t('pwPromptSave')}
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm mx-auto"
            disabled={busy}
            onClick={() => setDismissed(true)}
          >
            {t('pwPromptLater')}
          </button>
        </div>
      </form>
    </div>
  );
}
