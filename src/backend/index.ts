import { getMockBackend, type Backend } from './mock';

/**
 * Single entry point for data access. Today the only implementation is the local
 * demo backend (localStorage + IndexedDB). Once Supabase credentials are provided,
 * a cloud adapter implementing the same `Backend` interface plugs in here based on
 * VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY.
 */
export function getBackend(): Backend {
  return getMockBackend();
}

export function backendMode(): 'mock' | 'cloud' {
  const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
  return url && key ? 'cloud' : 'mock';
}

export type { Backend } from './mock';
