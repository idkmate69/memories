import { createClient, type SupabaseClient } from '@supabase/supabase-js';

/**
 * Browser/Electron renderer Supabase client for Memories.
 *
 * Only the project URL + anon (publishable) key are embedded in the app. Every table is
 * protected by Row Level Security (see supabase/schema.sql) so the anon key alone grants
 * nothing: a member must be signed in with one of the two provisioned accounts.
 */
export function createSupabaseClient(url: string, anonKey: string): SupabaseClient {
  return createClient(url, anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false,
      storageKey: 'memories-auth',
    },
    realtime: {
      params: { eventsPerSecond: 5 },
    },
  });
}
