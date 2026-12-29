import { resolveRefToUrl } from './useMediaUrl';

/** Download any media ref (data URL, media:* IndexedDB, sb:* storage or http URL) with a filename. */
export async function downloadMediaRef(ref: string, baseName: string, ext: string): Promise<boolean> {
  const url = await resolveRefToUrl(ref);
  if (!url) return false;
  const a = document.createElement('a');
  const blobUrl = url.startsWith('blob:');
  a.href = url;
  const safe = (baseName || 'sticker').replace(/[\\/:*?"<>|]+/g, '_').slice(0, 60) || 'sticker';
  a.download = `${safe}.${ext}`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  if (blobUrl) {
    // give the browser a moment to start the download before releasing the object URL
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  }
  return true;
}
