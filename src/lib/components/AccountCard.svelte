<script lang="ts">
  import { cloudSync, signInWithEmail, signOutCloud } from '../supabase/sync.svelte';
  import Icon from './Icon.svelte';

  let email = $state('');
  let sending = $state(false);
  let sentTo = $state<string | null>(null);
  let error = $state<string | null>(null);

  async function sendLink() {
    const trimmed = email.trim();
    if (!trimmed || sending) return;
    sending = true;
    error = null;
    const res = await signInWithEmail(trimmed);
    sending = false;
    if (res.error) error = res.error;
    else sentTo = trimmed;
  }
</script>

{#if !cloudSync.configured}
  <div class="card p-5">
    <p class="text-xs font-extrabold uppercase tracking-wider text-text-muted">Cloud sync</p>
    <p class="text-sm font-bold text-text-muted mt-2">Not connected yet — progress is stored on this device. Once Supabase is set up (see DEPLOY.md), sign in here to back up your streak and progress.</p>
  </div>
{:else}
  <div class="card p-5">
    <p class="text-xs font-extrabold uppercase tracking-wider text-text-muted">Cloud sync</p>
    {#if cloudSync.signedInEmail}
      <div class="flex items-center gap-3 mt-3">
        <div class="w-10 h-10 rounded-full bg-primary-soft border-2 border-primary-edge flex items-center justify-center">
          <Icon name="user" class="w-5 h-5 text-primary" />
        </div>
        <div class="flex-1 min-w-0">
          <p class="font-black truncate">{cloudSync.signedInEmail}</p>
          <p class="text-xs font-bold text-text-muted">
            {#if cloudSync.syncing}
              Syncing…
            {:else if cloudSync.lastError}
              <span class="text-error">Sync paused: {cloudSync.lastError}</span>
            {:else if cloudSync.lastSyncedAt}
              Progress backed up · {new Date(cloudSync.lastSyncedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}
            {:else}
              Progress backed up
            {/if}
          </p>
        </div>
      </div>
      <button type="button" class="btn btn-ghost w-full mt-4" onclick={() => void signOutCloud()}>Sign out</button>
    {:else if sentTo}
      <div class="flex flex-col items-center text-center mt-3 gap-2">
        <Icon name="check" class="w-10 h-10 text-success" />
        <p class="font-black">Check your email</p>
        <p class="text-sm font-bold text-text-muted">We sent a sign-in link to {sentTo}. Open it on this device and your progress will follow you anywhere.</p>
        <button type="button" class="btn btn-ghost w-full mt-2" onclick={() => (sentTo = null)}>Use a different email</button>
      </div>
    {:else}
      <p class="text-sm font-bold text-text-muted mt-2">Sign in to back up your streak and progress, and pick up on any device.</p>
      <div class="flex gap-2 mt-3">
        <input
          type="email"
          bind:value={email}
          placeholder="you@example.com"
          class="flex-1 min-w-0 rounded-xl border-2 border-border-warm bg-bg-surface px-3 py-2.5 font-bold text-sm outline-none focus:border-primary"
          onkeydown={(e) => e.key === 'Enter' && sendLink()}
        />
        <button type="button" class="btn btn-primary shrink-0" disabled={!email.trim() || sending} onclick={() => void sendLink()}>
          {sending ? 'Sending…' : 'Email me a link'}
        </button>
      </div>
      {#if error}<p class="text-sm font-bold text-error mt-2">{error}</p>{/if}
    {/if}
  </div>
{/if}
