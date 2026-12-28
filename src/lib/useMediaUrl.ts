import { useEffect, useState } from 'react';
import { getBlob, isMediaRef, keyOf } from './mediaStore';

/** Resolve any media reference (IndexedDB `media:*`, data URL or http URL) to a displayable URL. */
export function useMediaUrl(ref?: string | null): string | undefined {
  const [url, setUrl] = useState<string | undefined>(() => (ref && !isMediaRef(ref) ? ref : undefined));

  useEffect(() => {
    let alive = true;
    let objectUrl: string | undefined;
    if (!ref) {
      setUrl(undefined);
      return;
    }
    if (!isMediaRef(ref)) {
      setUrl(ref);
      return;
    }
    setUrl(undefined);
    getBlob(keyOf(ref))
      .then((blob) => {
        if (!alive) return;
        if (blob) {
          objectUrl = URL.createObjectURL(blob);
          setUrl(objectUrl);
        } else {
          setUrl(undefined);
        }
      })
      .catch(() => {
        if (alive) setUrl(undefined);
      });
    return () => {
      alive = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [ref]);

  return url;
}

/** Resolve a media ref to a Blob (works for media refs, data URLs and same-origin/blob/http URLs). */
export async function resolveRefToBlob(ref: string): Promise<Blob | undefined> {
  if (isMediaRef(ref)) {
    const blob = await getBlob(keyOf(ref));
    if (blob) return blob;
  }
  try {
    const res = await fetch(ref);
    if (res.ok) return await res.blob();
  } catch {
    /* ignore */
  }
  return undefined;
}

export async function resolveRefToUrl(ref: string): Promise<string | undefined> {
  if (!isMediaRef(ref)) return ref;
  const blob = await getBlob(keyOf(ref));
  return blob ? URL.createObjectURL(blob) : undefined;
}
