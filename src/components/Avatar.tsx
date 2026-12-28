import { cx } from '../lib/utils';

interface AvatarProps {
  avatar: string;
  name?: string;
  size?: number;
  online?: boolean;
  showPresence?: boolean;
  className?: string;
  fontSize?: number;
}

export function Avatar({ avatar, name, size = 40, online, showPresence, className, fontSize }: AvatarProps) {
  const isImage = avatar && (avatar.startsWith('data:') || avatar.startsWith('http') || avatar.startsWith('media:') || avatar.startsWith('blob:') || avatar.startsWith('/'));
  return (
    <span
      className={cx('avatar', className)}
      style={{ width: size, height: size, fontSize: fontSize ?? Math.round(size * 0.5) }}
      aria-label={name}
      title={name}
    >
      <span className="avatar-inner">
        {isImage ? <img src={avatar} alt={name || ''} /> : <span>{avatar || '🙂'}</span>}
      </span>
      {showPresence && <span className={cx('presence', online && 'online')} />}
    </span>
  );
}

export function PresenceDot({ online, size = 8 }: { online: boolean; size?: number }) {
  return <span className={cx('badge-dot', online && 'online')} style={{ width: size, height: size }} />;
}
