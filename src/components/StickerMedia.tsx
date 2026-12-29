import type { CSSProperties } from 'react';
import { useMediaUrl } from '../lib/useMediaUrl';
import type { StickerKind } from '../backend/types';
import { cx } from '../lib/utils';

interface Props {
  media?: string;
  kind?: StickerKind;
  mime?: string;
  className?: string;
  style?: CSSProperties;
  alt?: string;
  controls?: boolean;
}

/** Renders a sticker media ref: images and GIFs as <img>, video stickers as silent looping <video>. */
export function StickerMedia({ media, kind, mime, className, style, alt, controls }: Props) {
  const url = useMediaUrl(media);
  const isVideo = kind === 'video' || !!mime?.startsWith('video/');
  if (!url) {
    return <span className={cx('sticker-media-pending', className)} style={style} aria-label={alt} />;
  }
  if (isVideo) {
    return (
      <video
        key={url}
        src={url}
        className={cx('sticker-media', className)}
        style={{ objectFit: 'contain', ...style }}
        autoPlay
        loop
        muted
        playsInline
        controls={!!controls}
        preload="auto"
        draggable={false}
      />
    );
  }
  return <img src={url} alt={alt || ''} className={cx('sticker-media', className)} style={style} draggable={false} />;
}
