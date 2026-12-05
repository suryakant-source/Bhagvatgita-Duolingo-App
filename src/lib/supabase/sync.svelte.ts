import { getSupabase } from './client';
import { onStateSaved } from '../state/saveBus';
import { gameState } from '../state/gameState.svelte';
import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * Offline-first cloud sync. localStorage stays the fast local copy; when a learner is
 * signed in, every save is debounce-pushed to the `progress` table and the newest copy
 * (by updated_at) wins on sign-in. Single-user prototype shape; the table and RLS are
 * already per-user so it scales to many users without a redesign.
 */
export const cloudSync = $state({
  configured: false,
  signedInEmail: null as string | null,
  syncing: false,
  lastSyncedAt: null as number | null,
  lastError: null as string | null
});

let userId: string | null = null;
let pushTimer: ReturnType<typeof setTimeout> | null = null;
let started = false;

export function initCloudSync() {
  const sb = getSupabase();
  if (!sb || started) return;
  started = true;
  cloudSync.configured = true;
  sb.auth.getSession().then(({ data }) => {
    void onSession(sb, data.session?.user.id ?? null, data.session?.user.email ?? null);
  });
  sb.auth.onAuthStateChange((_event, session) => {
    void onSession(sb, session?.user.id ?? null, session?.user.email ?? null);
  });
  onStateSaved(() => schedulePush());
}

async function onSession(sb: SupabaseClient, uid: string | null, email: string | null) {
  cloudSync.signedInEmail = email;
  if (uid && uid !== userId) {
    userId = uid;
    await pull(sb);
  } else if (!uid) {
    userId = null;
  }
}

/** Newest-wins merge: apply the remote copy only when it is newer than the local one, then push the result back up. */
async function pull(sb: SupabaseClient) {
  if (!userId) return;
  cloudSync.syncing = true;
  try {
    const { data, error } = await sb
      .from('progress')
      .select('state, updated_at')
      .eq('user_id', userId)
      .maybeSingle();
    if (error) throw error;
    if (data) {
      const remoteAt = new Date(data.updated_at as string).getTime();
      if (remoteAt > gameState.stateUpdatedAt) {
        gameState.applyRemoteState(data.state as Record<string, unknown>, remoteAt);
      }
    }
    cloudSync.lastSyncedAt = Date.now();
    cloudSync.lastError = null;
    schedulePush(0);
  } catch (e) {
    cloudSync.lastError = e instanceof Error ? e.message : String(e);
  } finally {
    cloudSync.syncing = false;
  }
}

function schedulePush(delay = 2000) {
  if (!userId) return;
  if (pushTimer) clearTimeout(pushTimer);
  pushTimer = setTimeout(() => void push(), delay);
}

async function push() {
  const sb = getSupabase();
  if (!sb || !userId) return;
  cloudSync.syncing = true;
  try {
    const { error } = await sb.from('progress').upsert({
      user_id: userId,
      state: gameState.serialize(),
      updated_at: new Date(gameState.stateUpdatedAt || Date.now()).toISOString()
    });
    if (error) throw error;
    cloudSync.lastSyncedAt = Date.now();
    cloudSync.lastError = null;
  } catch (e) {
    cloudSync.lastError = e instanceof Error ? e.message : String(e);
  } finally {
    cloudSync.syncing = false;
  }
}

/** Magic-link sign-in: Supabase emails a link that lands back on this origin with a session. */
export async function signInWithEmail(email: string): Promise<{ error: string | null }> {
  const sb = getSupabase();
  if (!sb) return { error: 'Cloud sync is not configured yet.' };
  const { error } = await sb.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: window.location.origin }
  });
  return { error: error?.message ?? null };
}

export async function signOutCloud(): Promise<void> {
  const sb = getSupabase();
  await sb?.auth.signOut();
}
