import { useEffect, useState } from 'react';
import { getBlob, isMediaRef, keyOf } from './mediaStore';
import { getBackend } from '../backend';

const CLOUD_PREFIX = 'sb:';

function isCloudRef(ref: string): boolean {
  return ref.startsWith(CLOUD_PREFIX);
}

/** `sb:<uid>/<key>` — the local IndexedDB cache uses the same `<key>`. */
function cloudKey(ref: string): string {
  const path = ref.slice(CLOUD_PREFIX.length);
  const i = path.lastIndexOf('/');
  return i >= 0 ? path.slice(i + 1) : path;
}

/**
 * Resolve any media reference to a displayable URL:
 * - `media:*` IndexedDB cache (mock mode, or this device's own cloud uploads)
 * - `sb:*` private Supabase Storage object (local cache first, then a short-lived signed URL)
 * - data URLs / http(s) URLs pass through unchanged
 */
export function useMediaUrl(ref?: string | null): string | undefined {
  const [url, setUrl] = useState<string | undefined>(() => (ref && !isMediaRef(ref) && !isCloudRef(ref) ? ref : undefined));

  useEffect(() => {
    let alive = true;
    let objectUrl: string | undefined;
    if (!ref) {
      setUrl(undefined);
      return;
    }
    if (!isMediaRef(ref) && !isCloudRef(ref)) {
      setUrl(ref);
      return;
    }
    setUrl(undefined);
    (async () => {
      try {
        const blob = await getBlob(isCloudRef(ref) ? cloudKey(ref) : keyOf(ref));
        if (!alive) return;
        if (blob) {
          objectUrl = URL.createObjectURL(blob);
          setUrl(objectUrl);
          return;
        }
        if (isCloudRef(ref)) {
          const signed = await getBackend().resolveMediaUrl(ref);
          if (alive) setUrl(signed);
        } else {
          setUrl(undefined);
        }
      } catch {
        if (alive) setUrl(undefined);
      }
    })();
    return () => {
      alive = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [ref]);

  return url;
}

/** Resolve a media ref to a Blob (works for media refs, cloud refs, data URLs and http(s) URLs). */
export async function resolveRefToBlob(ref: string): Promise<Blob | undefined> {
  if (isMediaRef(ref) || isCloudRef(ref)) {
    const blob = await getBlob(isCloudRef(ref) ? cloudKey(ref) : keyOf(ref)).catch(() => undefined);
    if (blob) return blob;
  }
  try {
    const target = isCloudRef(ref) ? await getBackend().resolveMediaUrl(ref) : ref;
    if (!target) return undefined;
    const res = await fetch(target);
    if (res.ok) return await res.blob();
  } catch {
    /* ignore */
  }
  return undefined;
}

export async function resolveRefToUrl(ref: string): Promise<string | undefined> {
  if (isCloudRef(ref)) {
    const blob = await resolveRefToBlob(ref);
    return blob ? URL.createObjectURL(blob) : undefined;
  }
  if (!isMediaRef(ref)) return ref;
  const blob = await getBlob(keyOf(ref));
  return blob ? URL.createObjectURL(blob) : undefined;
}
