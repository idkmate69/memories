import type { ReactNode } from 'react';
import { Bell } from 'lucide-react';
import { useApp } from '../store/AppContext';

interface ScreenHeaderProps {
  title: string;
  sub?: string;
  emoji?: string;
  onBell: () => void;
  actions?: ReactNode;
}

export function ScreenHeader({ title, sub, emoji, onBell, actions }: ScreenHeaderProps) {
  const { notifUnread } = useApp();
  return (
    <div className="topbar" style={{ marginInline: -16, marginTop: -18, paddingInline: 16 }}>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <h1 className="topbar-title truncate">{emoji && <span className="me-1">{emoji}</span>}{title}</h1>
        </div>
        {sub && <div className="topbar-sub truncate">{sub}</div>}
      </div>
      {actions}
      <button className="icon-btn bell-btn" onClick={onBell} aria-label="notifications">
        <Bell size={21} />
        {notifUnread > 0 && <span className="count">{notifUnread > 99 ? '99+' : notifUnread}</span>}
      </button>
    </div>
  );
}
