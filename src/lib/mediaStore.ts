import { backendMode, cloudUploadMedia } from '../backend';

const DB_NAME = 'memories-media';
const STORE = 'blobs';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export function newId(prefix = 'id'): string {
  const rand =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

export async function putBlob(blob: Blob, key = newId('media')): Promise<string> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(blob, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
  return `media:${key}`;
}

export async function getBlob(key: string): Promise<Blob | undefined> {
  const db = await openDb();
  const blob = await new Promise<Blob | undefined>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readonly');
    const req = tx.objectStore(STORE).get(key);
    req.onsuccess = () => resolve(req.result as Blob | undefined);
    req.onerror = () => reject(req.error);
  });
  db.close();
  return blob;
}

export async function deleteBlob(key: string): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
  db.close();
}

/**
 * Store a Blob and return a media ref.
 * - Mock mode: kept in IndexedDB, ref is `media:<key>`.
 * - Cloud mode: cached in IndexedDB for instant display on this device and uploaded to the
 *   private Supabase Storage bucket, ref is `sb:<uid>/<key>` (resolved to signed URLs on demand).
 */
export async function uploadBlob(blob: Blob): Promise<string> {
  const key = newId('m');
  if (backendMode() === 'cloud') {
    try {
      await putBlob(blob, key);
    } catch {
      /* local cache is a bonus, not required */
    }
    return cloudUploadMedia(blob, key);
  }
  return putBlob(blob, key);
}

export function isMediaRef(ref?: string | null): boolean {
  return !!ref && ref.startsWith('media:');
}

export function keyOf(ref: string): string {
  return ref.startsWith('media:') ? ref.slice(6) : ref;
}

export async function dataUrlToBlob(dataUrl: string): Promise<Blob> {
  const res = await fetch(dataUrl);
  return res.blob();
}

export async function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(String(fr.result));
    fr.onerror = () => reject(fr.error);
    fr.readAsDataURL(blob);
  });
}

/** Load any media ref (or passthrough data/http url) into a Blob. */
export async function refToBlob(ref: string): Promise<Blob | undefined> {
  if (isMediaRef(ref)) return getBlob(keyOf(ref));
  if (ref.startsWith('data:')) return dataUrlToBlob(ref).catch(() => undefined);
  return undefined;
}
