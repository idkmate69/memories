import { useEffect, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { cx } from '../lib/utils';
import { Portal } from './Portal';

interface SheetProps {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  sub?: ReactNode;
  children: ReactNode;
  /** hide the default header (for custom layouts) */
  bare?: boolean;
  wide?: boolean;
}

export function Sheet({ open, onClose, title, sub, children, bare, wide }: SheetProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <Portal>
      <div className="scrim" onClick={onClose} />
      <div className="sheet-wrap" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
        <div className={cx('sheet thin-scroll', wide && 'max-w-[720px]')} role="dialog" aria-modal="true">
          <div className="sheet-handle" />
          {!bare && (
            <div className="sheet-head">
              <div className="flex-1 min-w-0">
                {title && <div className="sheet-title">{title}</div>}
                {sub && <div className="text-xs muted font-semibold mt-0.5">{sub}</div>}
              </div>
              <button className="icon-btn" onClick={onClose} aria-label="close">
                <X size={19} />
              </button>
            </div>
          )}
          {children}
        </div>
      </div>
    </Portal>
  );
}

interface ConfirmProps {
  open: boolean;
  title: string;
  body?: string;
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void;
  onClose: () => void;
  danger?: boolean;
}

export function ConfirmDialog({ open, title, body, confirmLabel, cancelLabel, onConfirm, onClose, danger }: ConfirmProps) {
  return (
    <Sheet open={open} onClose={onClose} title={title}>
      {body && <p className="text-sm sub leading-7 mb-5">{body}</p>}
      <div className="flex gap-2 justify-end">
        <button className="btn btn-ghost" onClick={onClose}>{cancelLabel}</button>
        <button
          className={cx('btn', danger ? 'btn-danger' : 'btn-primary')}
          onClick={() => {
            onConfirm();
            onClose();
          }}
        >
          {confirmLabel}
        </button>
      </div>
    </Sheet>
  );
}
