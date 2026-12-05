<script lang="ts">
  import { gameState } from '../state/gameState.svelte';
  import { shareStreakCard } from '../utils/shareCard';
  import Icon from './Icon.svelte';
  import WeekCalendar from './WeekCalendar.svelte';

  let sharing = $state(false);
  async function share() {
    if (sharing) return;
    sharing = true;
    try {
      await shareStreakCard(streak);
    } catch {
      // share sheet dismissed — nothing to do
    } finally {
      sharing = false;
    }
  }

  let { streak, activeDays, milestone, freezeRefilled, earnBackRestored, onContinue } = $props<{
    streak: number;
    activeDays: string[];
    /** Set when this streak count is a milestone (7, 14, 30, ...): the celebration upgrades and a chest opens */
    milestone?: number;
    freezeRefilled?: boolean;
    earnBackRestored?: boolean;
    onContinue: () => void;
  }>();

  const message = $derived(
    earnBackRestored
      ? `Welcome back — your ${streak - 1} day streak was earned back. Keep it safe now!`
      : milestone
        ? `${milestone} days of steady practice — a real milestone! Abhyasa is how the mind is trained.`
        : streak === 1
          ? 'Every journey begins with a single step. Practice tomorrow to build your streak!'
          : "Practice each day so your streak won't reset!"
  );
  const perfect = $derived(gameState.perfectWeek);
</script>

<div class="w-full h-full flex flex-col bg-bg-base animate-[fade-in_0.3s_ease-out]">
  <div class="flex-1 flex flex-col items-center justify-center px-6 text-center">
    <div class="relative animate-lotus-bloom">
      {#if milestone || perfect}
        <!-- The prestige halo: milestone days and perfect weeks get the golden ring -->
        <div class="absolute -inset-3 rounded-full border-4 border-gold/70 animate-pulse"></div>
      {/if}
      <Icon name="flame" class="w-36 h-36 text-streak drop-shadow-lg" />
    </div>
    <p class="text-8xl font-black text-streak tabular-nums leading-none -mt-2">{streak}</p>
    <p class="text-3xl font-black text-streak mt-1">day streak!</p>
    {#if perfect}
      <p class="mt-2 text-sm font-black uppercase tracking-wider text-gold-dark dark:text-gold">Perfect week — every day kept alive</p>
    {/if}

    {#if milestone}
      <div class="card p-5 w-full mt-8 border-gold/60! bg-gold/5">
        <div class="flex items-center gap-3">
          <Icon name="chest-open" class="w-10 h-10 text-gold shrink-0" />
          <div class="text-left">
            <p class="font-black text-gold-dark dark:text-gold">Milestone chest · {milestone} days</p>
            <p class="text-sm font-bold text-text-muted">
              {#if freezeRefilled}
                +1 Streak Freeze refilled — it will protect your streak automatically on a missed day.
              {:else}
                Your freezes are already full. You're well protected!
              {/if}
            </p>
          </div>
        </div>
      </div>
    {/if}

    <div class="card p-5 w-full {milestone ? 'mt-4' : 'mt-10'}">
      <WeekCalendar {activeDays} freezeDays={gameState.freezeDays} />
      <p class="text-[15px] font-bold text-text-muted mt-5 leading-snug">{message}</p>
    </div>
  </div>

  <div class="lesson-footer flex flex-col gap-3">
    <button onclick={onContinue} class="btn btn-primary w-full">Continue</button>
    {#if milestone}
      <button onclick={() => void share()} class="btn btn-secondary w-full" disabled={sharing}>
        {sharing ? 'Preparing card…' : 'Share your streak'}
      </button>
    {/if}
  </div>
</div>
