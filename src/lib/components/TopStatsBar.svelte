<script lang="ts">
  import { gameState, dateKey } from '../state/gameState.svelte';
  import { PRELUDE_ID, pathChaptersFor } from '../data/philosophy';
  import Icon from './Icon.svelte';
  import WeekCalendar from './WeekCalendar.svelte';

  type Panel = 'course' | 'streak' | 'xp' | 'hearts';
  let open = $state<Panel | null>(null);

  const toggle = (p: Panel) => (open = open === p ? null : p);

  const streakActiveToday = $derived(gameState.lastActiveDate === dateKey());
  // The course is the mode's own path; the philosophy story page isn't a verse
  const isVerse = (id: string) => id !== PRELUDE_ID;
  const totalLessons = $derived(
    pathChaptersFor(gameState.learningMode).flatMap((c) => c.sections.flatMap((s) => s.lessons)).filter((l) => isVerse(l.id)).length
  );
  const learned = $derived(gameState.completedInMode.filter(isVerse).length);
  const goalPct = $derived(Math.min(100, Math.round((gameState.today.xp / gameState.dailyGoal) * 100)));
</script>

<header class="relative z-40 shrink-0 bg-bg-base border-b-2 border-border-warm">
  <div class="flex items-center justify-between px-4 h-14">
    <button
      type="button"
      onclick={() => toggle('course')}
      aria-label="Course"
      class="w-9 h-9 rounded-xl border-2 border-border-warm bg-bg-surface flex items-center justify-center text-lg font-deva text-primary
        {open === 'course' ? 'border-primary-edge bg-primary-soft' : ''}"
    >
      ॐ
    </button>

    <button type="button" onclick={() => toggle('streak')} aria-label="Streak"
      class="flex items-center gap-1.5 px-2 py-1 rounded-xl {open === 'streak' ? 'bg-bg-surface-alt' : ''}">
      <Icon name="flame" class="w-6 h-6 {streakActiveToday ? 'text-streak' : 'text-node-locked-edge'}" />
      <span class="font-black text-base tabular-nums {streakActiveToday ? 'text-streak' : 'text-text-muted'}">{gameState.streak}</span>
    </button>

    <button type="button" onclick={() => toggle('xp')} aria-label="Experience points"
      class="flex items-center gap-1.5 px-2 py-1 rounded-xl {open === 'xp' ? 'bg-bg-surface-alt' : ''}">
      <!-- Daily-goal ring around the bolt, visible at a glance like Duolingo's -->
      <span class="relative w-7 h-7 flex items-center justify-center">
        <svg viewBox="0 0 32 32" class="absolute inset-0 w-full h-full -rotate-90" aria-hidden="true">
          <circle cx="16" cy="16" r="13.5" fill="none" stroke="var(--color-border-warm)" stroke-width="3.5" />
          <circle cx="16" cy="16" r="13.5" fill="none" stroke="var(--color-gold)" stroke-width="3.5"
            stroke-linecap="round" stroke-dasharray="84.8" stroke-dashoffset={84.8 - (84.8 * goalPct) / 100}
            class="transition-[stroke-dashoffset] duration-500" />
        </svg>
        {#if goalPct >= 100}
          <Icon name="check" class="w-4 h-4 text-gold relative" />
        {:else}
          <Icon name="bolt" class="w-4 h-4 text-gold relative" />
        {/if}
      </span>
      <span class="font-black text-base tabular-nums text-gold-dark dark:text-gold">{gameState.xp}</span>
    </button>

    <button type="button" onclick={() => toggle('hearts')} aria-label="Hearts"
      class="flex items-center gap-1.5 px-2 py-1 rounded-xl {open === 'hearts' ? 'bg-bg-surface-alt' : ''}">
      <Icon name="heart" class="w-6 h-6 text-error" />
      <span class="font-black text-base tabular-nums text-error">{gameState.hearts}</span>
    </button>
  </div>

  {#if open}
    <button
      type="button"
      aria-label="Close panel"
      class="absolute left-0 right-0 top-full h-[100dvh] bg-black/30 animate-[fade-in_0.15s_ease-out]"
      onclick={() => (open = null)}
    ></button>
    <div class="absolute left-0 right-0 top-full bg-bg-base border-b-2 border-border-warm px-5 py-5 animate-[fade-in_0.15s_ease-out]">
      {#if open === 'course'}
        <p class="text-xs font-extrabold uppercase tracking-wider text-text-muted">My course</p>
        <div class="mt-3 flex items-center gap-3">
          <div class="w-14 h-14 rounded-2xl bg-primary-soft border-2 border-primary-edge flex items-center justify-center text-3xl font-deva text-primary">ॐ</div>
          <div class="flex-1">
            <p class="text-lg font-black">Bhagavad Gita</p>
            <p class="text-sm text-text-muted">{learned} of {totalLessons} verses learned</p>
          </div>
        </div>
      {:else if open === 'streak'}
        <div class="flex items-center gap-4">
          <div class="flex-1">
            <p class="text-2xl font-black text-streak">{gameState.streak} day streak</p>
            <p class="text-sm text-text-muted mt-0.5">
              {streakActiveToday ? "You've practiced today. See you tomorrow!" : 'Do a lesson today to extend your streak!'}
            </p>
            {#if gameState.streakGoal && gameState.streak < gameState.streakGoal}
              <p class="text-xs font-extrabold text-streak mt-1">{gameState.streakGoal - gameState.streak} days to your {gameState.streakGoal}-day goal</p>
            {:else if gameState.nextMilestone}
              <p class="text-xs font-extrabold text-text-muted mt-1">{gameState.nextMilestone - gameState.streak} days to the {gameState.nextMilestone}-day milestone</p>
            {/if}
          </div>
          <Icon name="flame" class="w-14 h-14 {streakActiveToday ? 'text-streak' : 'text-node-locked-edge'}" />
        </div>
        <div class="card p-4 mt-4">
          <WeekCalendar activeDays={gameState.activeDays} freezeDays={gameState.freezeDays} />
        </div>
        <div class="card p-4 mt-3 flex items-center gap-3">
          <span class="text-2xl leading-none">❄️</span>
          <div class="flex-1">
            <p class="font-black text-sm">Streak Freezes · {gameState.streakFreezes} of 2</p>
            <p class="text-xs font-bold text-text-muted">
              {gameState.streakFreezes > 0
                ? 'A freeze automatically protects your streak if you miss a day. Milestones refill them.'
                : 'None left — reach a streak milestone to refill.'}
            </p>
          </div>
        </div>
      {:else if open === 'xp'}
        <p class="text-xs font-extrabold uppercase tracking-wider text-text-muted">Daily goal</p>
        <div class="mt-3 flex items-center gap-3">
          <Icon name="bolt" class="w-10 h-10 text-gold" />
          <div class="flex-1">
            <div class="progress-track" style="--fill: var(--color-gold)">
              <div class="progress-fill" style="width: {goalPct}%"></div>
            </div>
            <p class="text-sm text-text-muted mt-1.5 font-bold">{gameState.today.xp} / {gameState.dailyGoal} XP today · {gameState.xp} total</p>
          </div>
        </div>
      {:else if open === 'hearts'}
        <p class="text-xl font-black text-center">Hearts</p>
        <div class="flex justify-center gap-2 mt-3">
          {#each Array(5) as _, i}
            <Icon name="heart" class="w-9 h-9 {i < gameState.hearts ? 'text-error' : 'text-node-locked'}" />
          {/each}
        </div>
        <p class="text-sm text-text-muted text-center mt-2">
          {gameState.hearts >= 5 ? 'You have full hearts. Keep on learning!' : 'You lose a heart for each mistake in a lesson.'}
        </p>
        {#if gameState.hearts < 5 && gameState.nextHeartInMs > 0}
          <p class="text-xs font-extrabold text-center mt-1 text-info">
            Next heart in {Math.floor(gameState.nextHeartInMs / 3600000)}h {String(Math.floor((gameState.nextHeartInMs % 3600000) / 60000)).padStart(2, '0')}m
          </p>
        {/if}
        <button
          type="button"
          class="btn btn-secondary w-full mt-4"
          disabled={gameState.hearts >= 5}
          onclick={() => { gameState.refillHearts(); open = null; }}
        >
          <Icon name="heart" class="w-5 h-5 text-error" />
          {gameState.hearts >= 5 ? 'Full hearts' : 'Refill hearts'}
        </button>
      {/if}
    </div>
  {/if}
</header>
