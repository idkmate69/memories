import { getMockBackend, type Backend } from './mock';
import { CloudBackend } from './cloud';
import { createSupabaseClient } from './supabaseClient';

function cloudConfig(): { url: string; key: string } | null {
  const url = String(import.meta.env.VITE_SUPABASE_URL ?? '').trim();
  const key = String(import.meta.env.VITE_SUPABASE_ANON_KEY ?? '').trim();
  return url && key ? { url, key } : null;
}

/**
 * Single entry point for data access.
 *
 * - No Supabase env → local demo backend (localStorage + IndexedDB, per device).
 * - VITE_SUPABASE_URL + VITE_SUPABASE_ANON_KEY present → CloudBackend (Supabase Auth,
 *   Postgres with RLS, Realtime, private Storage). See README "Going live with Supabase".
 */
export function getBackend(): Backend {
  const cfg = cloudConfig();
  if (!cfg) return getMockBackend();
  if (!cloud) cloud = new CloudBackend(createSupabaseClient(cfg.url, cfg.key));
  return cloud;
}

export function backendMode(): 'mock' | 'cloud' {
  return cloudConfig() ? 'cloud' : 'mock';
}

/** Upload a blob to Supabase Storage (cloud mode only) and return its `sb:<path>` reference. */
export async function cloudUploadMedia(blob: Blob, key: string): Promise<string> {
  const b = getBackend();
  if (b instanceof CloudBackend) return b.uploadMedia(blob, key);
  throw new Error('NOT_CLOUD');
}

let cloud: CloudBackend | null = null;

export type { Backend } from './mock';
