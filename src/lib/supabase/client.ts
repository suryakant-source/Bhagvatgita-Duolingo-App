import { browser } from '$app/environment';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

/**
 * The Supabase client, built from public env vars. When the vars are absent the app
 * runs local-only (progress in localStorage) and every cloud feature stays inert —
 * this keeps the prototype runnable with zero backend setup.
 */
let cached: SupabaseClient | null | undefined;

export function getSupabase(): SupabaseClient | null {
  if (!browser) return null;
  if (cached !== undefined) return cached;
  const url = import.meta.env.PUBLIC_SUPABASE_URL as string | undefined;
  const key = import.meta.env.PUBLIC_SUPABASE_ANON_KEY as string | undefined;
  cached =
    url && key
      ? createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true } })
      : null;
  return cached;
}

export function supabaseConfigured(): boolean {
  return getSupabase() !== null;
}
