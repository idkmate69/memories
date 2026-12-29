import { useState } from 'react';
import { Flag, Loader2 } from 'lucide-react';
import { useApp } from '../store/AppContext';
import { useI18n } from '../i18n';
import { Sheet } from './Sheet';
import { StickerMedia } from './StickerMedia';
import { STICKER_REASONS, STICKER_REASON_KEYS } from '../lib/stickers';
import { cx } from '../lib/utils';
import type { ReportReason, Sticker } from '../backend/types';

interface Props {
  sticker: Sticker;
  onClose: () => void;
}

export function ReportDialog({ sticker, onClose }: Props) {
  const { t } = useI18n();
  const { createReport, toast } = useApp();
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (busy) return;
    if (!reason) {
      toast(t('rpPickReason'), '⚠️');
      return;
    }
    setBusy(true);
    try {
      await createReport({ targetType: 'sticker', targetId: sticker.id, reason, details: details.trim() || undefined });
      toast(t('rpSubmitted'), '🚩');
      onClose();
    } catch (e) {
      const msg = (e as Error)?.message || '';
      if (msg.includes('DUPLICATE_REPORT')) toast(t('rpDuplicate'), '⚠️');
      else if (msg.includes('CANNOT_REPORT_OWN')) toast(t('uploadFailed'), '⚠️');
      else toast(t('uploadFailed'), '⚠️');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet open onClose={() => { if (!busy) onClose(); }} title={t('rpTitle')} sub={t('rpSub')}>
      <div className="flex flex-col gap-3.5 pb-2">
        <div className="flex items-center gap-3">
          <div className="checker rounded-[18px] w-[64px] h-[64px] shrink-0 grid place-items-center p-1.5" style={{ border: '1px solid var(--line)' }}>
            <StickerMedia media={sticker.media} kind={sticker.kind} mime={sticker.mime} style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }} />
          </div>
          <div className="min-w-0">
            <div className="text-[14px] font-extrabold truncate">{sticker.name}</div>
            <div className="text-[11.5px] muted font-semibold">{t('rpTitle')}</div>
          </div>
        </div>

        <div>
          <div className="label">{t('rpReason')}</div>
          <div className="flex flex-col gap-2" role="radiogroup" aria-label={t('rpReason')}>
            {STICKER_REASONS.map((r) => {
              const active = reason === r;
              return (
                <button
                  key={r}
                  type="button"
                  role="radio"
                  data-testid={`rp-reason-${r}`}
                  aria-checked={active}
                  className={cx('flex items-center gap-3 rounded-[16px] px-3.5 py-3 text-start transition-all')}
                  style={{
                    background: active ? 'var(--accent-soft)' : 'var(--surface-2)',
                    border: `1.5px solid ${active ? 'var(--accent)' : 'var(--line)'}`,
                    color: active ? 'var(--accent-2)' : 'var(--ink)',
                    fontWeight: 700,
                    fontSize: 13.5,
                  }}
                  onClick={() => setReason(r)}
                >
                  <span
                    className="w-[18px] h-[18px] rounded-full grid place-items-center shrink-0"
                    style={{ border: `2px solid ${active ? 'var(--accent)' : 'var(--line-2)'}`, background: 'var(--surface)' }}
                  >
                    {active && <span className="w-[8px] h-[8px] rounded-full" style={{ background: 'var(--accent)' }} />}
                  </span>
                  {t(STICKER_REASON_KEYS[r])}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label className="label" htmlFor="report-details">{t('rpDetails')}</label>
          <textarea
            id="report-details"
            className="field min-h-[84px] resize-none"
            maxLength={500}
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            placeholder={t('rpDetailsPh')}
          />
        </div>

        <div className="flex gap-2 justify-end pt-1">
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>{t('cancel')}</button>
          <button type="button" className="btn btn-danger" data-testid="rp-submit" onClick={() => void submit()} disabled={busy || !reason}>
            {busy ? <Loader2 size={16} className="animate-spin-slow" /> : <Flag size={15} />} {t('rpSubmit')}
          </button>
        </div>
      </div>
    </Sheet>
  );
}
