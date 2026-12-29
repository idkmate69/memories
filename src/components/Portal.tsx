import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';

/**
 * Render overlays (full-screen editors, sheets, dialogs) at the document root.
 * Pages use an entrance animation whose retained `transform` would otherwise turn the
 * page into the containing block for `position: fixed` children — clamping overlays to
 * the page box and stacking them below the bottom navigation bar.
 */
export function Portal({ children }: { children: ReactNode }) {
  if (typeof document === 'undefined') return null;
  return createPortal(children, document.body);
}
