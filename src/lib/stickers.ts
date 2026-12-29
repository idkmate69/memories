import type { Report, ReportReason, Sticker, StickerKind } from '../backend/types';

export const STICKER_REASONS: ReportReason[] = ['sexual', 'bullying', 'hate', 'violence', 'spam', 'other'];

export const STICKER_REASON_KEYS = {
  sexual: 'reportReasonSexual',
  bullying: 'reportReasonBullying',
  hate: 'reportReasonHate',
  violence: 'reportReasonViolence',
  spam: 'reportReasonSpam',
  other: 'reportReasonOther',
} as const;

/** Max GIF size accepted as-is in Studio / Saved upload. */
export const MAX_GIF_MB = 10;
/** Max raw video size accepted in Studio. */
export const MAX_VIDEO_MB = 80;
/** Max static photo accepted in Studio. */
export const MAX_PHOTO_MB = 25;
/** Longest clip a sticker video can contain. */
export const MAX_STICKER_SECONDS = 5;

export function stickerKindOf(s: { kind?: StickerKind; mime?: string }): StickerKind {
  if (s.kind === 'video' || s.kind === 'gif' || s.kind === 'image') return s.kind;
  if (s.mime?.startsWith('video/')) return 'video';
  if (s.mime === 'image/gif') return 'gif';
  return 'image';
}

export function stickerMimeOf(s: { kind: StickerKind; mime?: string }): string {
  if (s.mime) return s.mime;
  if (s.kind === 'video') return 'video/webm';
  if (s.kind === 'gif') return 'image/gif';
  return 'image/png';
}

export function stickerExtension(s: { kind: StickerKind; mime?: string }): string {
  const mime = stickerMimeOf(s);
  if (mime.includes('webm')) return 'webm';
  if (mime.includes('mp4')) return 'mp4';
  if (mime.includes('gif')) return 'gif';
  if (mime.includes('webp')) return 'webp';
  if (mime.includes('jpeg') || mime.includes('jpg')) return 'jpg';
  return 'png';
}

export function uploadKindForFile(file: { type: string; name?: string }): StickerKind {
  const type = (file.type || '').toLowerCase();
  if (type === 'image/gif' || /\.gif$/i.test(file.name || '')) return 'gif';
  if (type.startsWith('video/')) return 'video';
  return 'image';
}

export function isSavedUploadAllowed(file: { type: string; name?: string }): boolean {
  const type = (file.type || '').toLowerCase();
  if (type === 'image/gif') return true;
  if (['image/png', 'image/webp', 'image/jpeg', 'image/jpg'].includes(type)) return true;
  // Some Android pickers leave type empty; fall back to the extension for the allowed image types.
  if (!type) return /\.(png|webp|jpe?g|gif)$/i.test(file.name || '');
  return false;
}

/** My currently active (not dismissed) report on a sticker target. */
export function myActiveReport(
  reports: Report[],
  userId: string | null | undefined,
  targetType: Report['targetType'],
  targetId: string
): Report | undefined {
  if (!userId) return undefined;
  return reports
    .filter((r) => r.reporterId === userId && r.targetType === targetType && r.targetId === targetId && r.status === 'open')
    .sort((a, b) => b.createdAt - a.createdAt)[0];
}

/**
 * True when a reported sticker must be hidden for this viewer:
 * only the reporter, only after the random 3–5 minute grace period, and never after dismissal.
 * An admin takedown (`removed`) keeps the copy hidden for the reporter who flagged it.
 */
export function isReportHidden(
  reports: Report[],
  userId: string | null | undefined,
  targetId: string | undefined,
  now: number
): boolean {
  if (!userId || !targetId) return false;
  return reports.some(
    (r) =>
      r.reporterId === userId &&
      r.targetType === 'sticker' &&
      r.targetId === targetId &&
      r.hideAt <= now &&
      (r.status === 'open' || r.status === 'removed')
  );
}

/** Community feed visible to me at `now` (public stickers minus ones I reported and that are now hidden). */
export function visibleCommunityStickers(db: { stickers: Sticker[]; reports: Report[] }, userId: string | null | undefined, now: number): Sticker[] {
  return db.stickers
    .filter((s) => s.isPublic && !isReportHidden(db.reports, userId, s.id, now))
    .sort((a, b) => (b.publishedAt ?? b.createdAt) - (a.publishedAt ?? a.createdAt));
}

/** Saved copies visible to me: copies sourced from a sticker I reported are hidden once the timer elapses. */
export function visibleSavedStickers(
  db: { savedStickers: import('../backend/types').SavedSticker[]; reports: Report[] },
  userId: string | null | undefined,
  now: number
): import('../backend/types').SavedSticker[] {
  if (!userId) return [];
  return db.savedStickers
    .filter((s) => s.ownerId === userId && !isReportHidden(db.reports, userId, s.sourceStickerId, now))
    .sort((a, b) => b.createdAt - a.createdAt);
}
