<script lang="ts">
  import { dateKey } from '../state/gameState.svelte';
  import Icon from './Icon.svelte';

  let { activeDays, freezeDays = [] } = $props<{ activeDays: string[]; freezeDays?: string[] }>();

  const DAY_LABELS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
  const today = new Date();
  const todayKey = dateKey(today);
  const week = DAY_LABELS.map((label, i) => {
    const d = new Date(today);
    d.setDate(today.getDate() - today.getDay() + i);
    const key = dateKey(d);
    return { label, key, isToday: key === todayKey, isFuture: d > today && key !== todayKey };
  });
</script>

<div class="flex justify-between gap-1 w-full">
  {#each week as day}
    {@const done = activeDays.includes(day.key)}
    {@const frozen = !done && freezeDays.includes(day.key)}
    <div class="flex flex-col items-center gap-1.5 flex-1">
      <span class="text-xs font-extrabold {day.isToday ? 'text-streak' : 'text-text-muted'}">{day.label}</span>
      <div
        class="w-8 h-8 rounded-full flex items-center justify-center
          {done
            ? 'bg-streak text-white animate-check-pop'
            : frozen
              ? 'bg-info/20 border-2 border-info text-info'
              : day.isToday
                ? 'border-2 border-streak-edge bg-streak-soft'
                : 'bg-border-warm'}"
        title={frozen ? 'Streak Freeze protected this day' : undefined}
      >
        {#if done}
          <Icon name="check" class="w-4 h-4" />
        {:else if frozen}
          <span class="text-sm leading-none" aria-label="Streak frozen">❄️</span>
        {/if}
      </div>
    </div>
  {/each}
</div>
