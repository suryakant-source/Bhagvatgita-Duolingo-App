<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { goto } from '$app/navigation';
  import { gameState, dateKey, VERSE_XP, REPLAY_XP, PHILOSOPHY_XP, PHILOSOPHY_REPLAY_XP } from '$lib/state/gameState.svelte';
  import { PRELUDE_ID, isPhilosophyOnlySection, pathChaptersFor, philosophySummary } from '$lib/data/philosophy';
  import { JOURNEY_PAGES, JOURNEY_PAGE_COUNT } from '$lib/data/journey';
  import type { Lesson, Section } from '$lib/data/gitaData';
  import { practiceStatus } from '$lib/data/practice';
  import { planById } from '$lib/data/onboarding';
  import { learningConfig, newContentAdvice, goalGreeting } from '$lib/data/learningConfig';
  import Mascot from '$lib/components/Mascot.svelte';
  import Icon from '$lib/components/Icon.svelte';
  import TopStatsBar from '$lib/components/TopStatsBar.svelte';
  import StoryReward from '$lib/components/StoryReward.svelte';
  import { storyForSection, type UnitStory } from '$lib/data/stories';

  const cfg = $derived(learningConfig(gameState.profile));
  // Each mode has its own path: philosophy mode opens with Chapter 1, which the normal mode doesn't teach
  const chapters = $derived(pathChaptersFor(gameState.learningMode));
  const allLessons = $derived(chapters.flatMap((c) => c.sections.flatMap((s) => s.lessons)));
  const practice = $derived(practiceStatus());
  // The path shows the mode being played: its own progress, page counts and XP
  const philosophyMode = $derived(gameState.learningMode === 'philosophy');
  // Jump tests check words, which philosophy mode doesn't teach, so there the path stays sequential
  const pathAccess = $derived(philosophyMode && cfg.pathAccess === 'jump' ? 'sequential' : cfg.pathAccess);
  const startXP = $derived(philosophyMode ? PHILOSOPHY_XP : VERSE_XP);
  const replayXP = $derived(philosophyMode ? PHILOSOPHY_REPLAY_XP : REPLAY_XP);

  function isLessonUnlocked(lessonId: string): boolean {
    if (pathAccess === 'open') return true;
    const i = allLessons.findIndex((l) => l.id === lessonId);
    return i <= 0 || gameState.isVerseDone(allLessons[i - 1].id);
  }

  const isDone = (id: string) => gameState.isVerseDone(id);

  const nextLesson = $derived(allLessons.find((l) => !isDone(l.id) && isLessonUnlocked(l.id)) ?? null);
  const firstLockedId = $derived(allLessons.find((l) => !isDone(l.id) && !isLessonUnlocked(l.id))?.id ?? null);

  // The plan's new-content rule, surfaced as a suggestion on the current lesson's popover
  const advice = $derived(
    nextLesson && practice.available && !philosophyMode ? newContentAdvice(cfg, practice.dueCount, gameState.today.newLessons) : null
  );
  const planName = $derived(gameState.profile ? planById(gameState.profile.plan).name : '');

  // ─── Path geometry: an organic, non-repeating wander like Duolingo's ──────
  // A plain sine zigzag repeats its exact shape every ~8 nodes, so any two units
  // with the same lesson count looked identical. Instead each unit gets its own
  // wavelength/amplitude/phase (seeded from its section id, so it's stable across
  // reloads without being stored), and the node index runs continuously across
  // unit boundaries instead of resetting to 0, so units flow into each other
  // rather than each restarting the same curve from center.
  function seedFor(str: string): number {
    let h = 0;
    for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) >>> 0;
    return h;
  }

  function pathOffset(sectionId: string, globalIndex: number): number {
    const seed = seedFor(sectionId);
    // A short wavelength relative to a unit's ~4-5 nodes so an actual bend is
    // visible within one unit, not just a near-monotonic drift to one side.
    const period = 5.5 + (seed % 5) * 0.5; // ~5.5–7.5 nodes per full cycle
    const phase = (seed % 1000) / 1000 * Math.PI * 2;
    const amplitude = 65 + (seed % 4) * 10; // 65–95px swing
    return Math.round(Math.sin((globalIndex / period) * Math.PI * 2 + phase) * amplitude);
  }

  const UNIT_COLORS = [
    { unit: 'var(--color-primary)', dark: 'var(--color-primary-dark)' },
    { unit: 'var(--color-accent)', dark: 'var(--color-accent-dark)' },
    { unit: 'var(--color-success)', dark: 'var(--color-success-dark)' }
  ];

  // Unit numbering runs across chapters, so each unit keeps its own color.
  // startIndex is the running node count (lessons + trophy) before this unit,
  // so pathOffset() can treat the whole path as one continuous line.
  const units = $derived.by(() => {
    let runningNodeCount = 0;
    return chapters.flatMap((chapter) =>
      chapter.sections.map((section, sIdx) => {
        const startIndex = runningNodeCount;
        runningNodeCount += section.lessons.length + 1;
        return { chapter, section, unitNumber: sIdx + 1, startIndex };
      })
    );
  });

  let selected = $state<string | null>(null);
  let replayStory = $state<UnitStory | null>(null);

  function toggleNode(id: string) {
    selected = selected === id ? null : id;
  }

  const unitComplete = (section: Section) => section.lessons.every((l) => isDone(l.id));

  const lessonsSkippedBy = (target: Lesson) =>
    allLessons.slice(0, allLessons.findIndex((l) => l.id === target.id)).filter((l) => !isDone(l.id)).length;

  // Keep the popover on screen when it opens near the bottom
  function reveal(node: HTMLElement) {
    tick().then(() => node.scrollIntoView({ block: 'nearest', behavior: 'smooth' }));
  }

  onMount(() => {
    // Open the path at the learner's current lesson, like Duolingo does
    if (nextLesson) document.getElementById(`node-${nextLesson.id}`)?.scrollIntoView({ block: 'center' });
  });
</script>

<TopStatsBar />

{#if gameState.freezeNotice}
  <!-- A Streak Freeze fired while the learner was away — told once, retroactively -->
  <div class="mx-4 mt-3 card p-4 border-info/50! bg-info/5 flex items-center gap-3 animate-pop-in">
    <span class="text-2xl shrink-0">❄️</span>
    <p class="flex-1 text-sm font-black">
      A Streak Freeze protected your {gameState.streak} day streak
      {gameState.freezeNotice.length > 1 ? `over ${gameState.freezeNotice.length} missed days` : 'yesterday'}.
      <span class="block text-xs font-bold text-text-muted mt-0.5">
        {gameState.streakFreezes > 0 ? `${gameState.streakFreezes} freeze${gameState.streakFreezes > 1 ? 's' : ''} left.` : 'No freezes left. Milestones and daily quests refill them.'}
      </span>
    </p>
    <button type="button" class="btn btn-ghost px-3! min-h-9! text-sm!" onclick={() => gameState.dismissFreezeNotice()}>OK</button>
  </div>
{/if}

{#if gameState.streak > 0 && gameState.lastActiveDate !== dateKey() && !gameState.freezeNotice}
  <!-- Streak-at-risk nudge: loss aversion is the strongest pull in Duolingo's habit loop -->
  <div class="mx-4 mt-3 card p-3 flex items-center gap-3 border-streak/50! bg-streak/5" data-testid="streak-risk">
    <Icon name="flame" class="w-7 h-7 text-streak shrink-0" />
    <p class="flex-1 text-sm font-black">
      Your {gameState.streak} day streak is waiting.
      <span class="block text-xs font-bold text-text-muted mt-0.5">Finish one verse today to keep it going.</span>
    </p>
  </div>
{/if}

<div class="flex-1 overflow-y-auto scrollbar-none relative">
  {#if selected}
    <button type="button" aria-label="Close" class="fixed inset-0 z-20 cursor-default" onclick={() => (selected = null)}></button>
  {/if}

  {#each units as { chapter, section, unitNumber, startIndex }, uIdx}
    {@const color = UNIT_COLORS[uIdx % UNIT_COLORS.length]}
    {@const trophyId = `trophy-${section.id}`}
    {@const trophyOpen = selected === trophyId}
    {@const trophyReady = unitComplete(section) && practice.available}
    {@const trophyOffset = pathOffset(section.id, startIndex + section.lessons.length)}
    <section style="--unit: {color.unit}; --unit-dark: {color.dark}">
      <!-- ─── Unit banner (sticks while its unit scrolls by) ─── -->
      <div class="sticky top-0 z-10 px-4 pt-4 pb-2 bg-bg-base">
        <div class="rounded-2xl text-white px-4 py-3.5 flex items-center justify-between gap-3" style="background: var(--unit); box-shadow: 0 4px 0 var(--unit-dark)">
          <div class="min-w-0">
            <p class="text-[13px] font-extrabold uppercase tracking-wide opacity-80">Chapter {chapter.number}, Unit {unitNumber}</p>
            <h2 class="text-xl font-black leading-tight">{section.title}</h2>
          </div>
          <!-- Philosophy mode's Chapter 1 teaches no words, so it has no guidebook -->
          {#if !isPhilosophyOnlySection(section.id)}
            <a
              href="/guidebook/{section.id}"
              aria-label="Guidebook"
              class="shrink-0 w-12 h-12 flex items-center justify-center rounded-xl border-2 border-white/40 hover:bg-white/10"
              style="box-shadow: 0 3px 0 rgba(0,0,0,0.15)"
            >
              <Icon name="notebook" class="w-6 h-6" />
            </a>
          {/if}
        </div>
      </div>

      <!-- ─── Path ─── -->
      <div class="relative flex flex-col items-center pt-[72px] pb-6">
        {#if section.lessons.length >= 3}
          {@const mascotNodeOffset = pathOffset(section.id, startIndex + 2)}
          <div
            class="absolute pointer-events-none"
            style="{mascotNodeOffset >= 0 ? 'left' : 'right'}: 8%; top: {2 * 124 + 72}px"
          >
            <Mascot size="lg" animate={true} />
          </div>
        {/if}

        {#each section.lessons as lesson, idx}
          {@const offset = pathOffset(section.id, startIndex + idx)}
          {@const done = isDone(lesson.id)}
          {@const unlocked = isLessonUnlocked(lesson.id)}
          {@const current = lesson.id === nextLesson?.id}
          {@const canJump = !unlocked && pathAccess === 'jump'}
          {@const isOpen = selected === lesson.id}
          {@const lessonNumber = idx + 1}
          {@const checkpoint = done || philosophyMode ? undefined : gameState.checkpointFor(lesson.id)}

          <div class="relative w-full flex justify-center items-start h-[124px] {isOpen ? 'z-30' : ''}">
            <div class="relative" style="transform: translateX({offset}px)" id="node-{lesson.id}">
              <!-- Floating label above the node -->
              {#if current && !isOpen}
                <div class="absolute left-1/2 -top-12 z-10 animate-start-bob pointer-events-none">
                  <div class="relative bg-bg-surface border-2 border-border-warm rounded-xl px-3 py-2 text-[15px] font-black uppercase tracking-wide whitespace-nowrap" style="color: var(--unit)">
                    Start
                    <span class="absolute left-1/2 -bottom-[9px] -translate-x-1/2 w-3.5 h-3.5 rotate-45 bg-bg-surface border-r-2 border-b-2 border-border-warm"></span>
                  </div>
                </div>
              {:else if canJump && lesson.id === firstLockedId && !selected}
                <div class="absolute left-1/2 -top-12 z-10 animate-start-bob pointer-events-none">
                  <div class="relative bg-bg-surface border-2 border-border-warm rounded-xl px-3 py-2 text-[13px] font-black uppercase tracking-wide whitespace-nowrap text-accent">
                    Jump here?
                    <span class="absolute left-1/2 -bottom-[9px] -translate-x-1/2 w-3.5 h-3.5 rotate-45 bg-bg-surface border-r-2 border-b-2 border-border-warm"></span>
                  </div>
                </div>
              {/if}

              <button
                type="button"
                onclick={() => toggleNode(lesson.id)}
                aria-label="{lesson.verseRef}: {lesson.title}"
                class="path-node relative {unlocked || done ? '' : 'path-node-locked'}"
              >
                {#if done}
                  <Icon name="check" class="w-8 h-8" />
                {:else if lesson.id === PRELUDE_ID}
                  <Icon name="book" class="w-8 h-8" />
                {:else}
                  <Icon name="star" class="w-8 h-8" />
                {/if}
              </button>
              <!-- A verse left part-way shows how far the learner got -->
              {#if checkpoint && unlocked}
                <span
                  class="absolute left-1/2 -bottom-1 -translate-x-1/2 px-2 py-0.5 rounded-full bg-bg-surface border-2 text-[11px] font-black tabular-nums whitespace-nowrap pointer-events-none"
                  style="border-color: var(--unit); color: var(--unit)"
                >{checkpoint.page}/{JOURNEY_PAGE_COUNT}</span>
              {/if}
            </div>

            <!-- Popover card -->
            {#if isOpen}
              {@const locked = !unlocked && !done}
              <div
                use:reveal
                class="absolute top-[86px] left-1/2 -translate-x-1/2 w-[calc(100%-32px)] max-w-[330px] z-30 animate-pop-in"
              >
                <span
                  class="absolute -top-2 w-4 h-4 rotate-45 {locked ? 'bg-bg-surface border-l-2 border-t-2 border-border-warm' : ''}"
                  style="left: calc(50% + {offset}px - 8px); {locked ? '' : 'background: var(--unit)'}"
                ></span>
                <div
                  class="relative rounded-2xl p-4 flex flex-col gap-3
                    {locked ? 'bg-bg-surface border-2 border-border-warm' : 'text-white'}"
                  style={locked ? '' : 'background: var(--unit)'}
                >
                  <div>
                    <p class="text-lg font-black leading-tight {locked ? 'text-text-muted' : ''}">{lesson.title}</p>
                    <p class="text-sm font-bold {locked ? 'text-text-muted' : 'opacity-85'}">
                      {#if locked && canJump}
                        Know the earlier verses? Pass a test on the {lessonsSkippedBy(lesson)} before this to jump ahead.
                      {:else if locked}
                        Complete the verse above to unlock this!
                      {:else}
                        Lesson {lessonNumber} of {section.lessons.length} · {lesson.verseRef}
                      {/if}
                    </p>
                    {#if !locked && !done}
                      <p class="text-sm font-extrabold mt-1">
                        {#if philosophyMode}
                          {philosophySummary(lesson.id)}
                        {:else if checkpoint}
                          Page {checkpoint.page + 1} of {JOURNEY_PAGE_COUNT} · {JOURNEY_PAGES[checkpoint.page].title}
                        {:else}
                          {JOURNEY_PAGE_COUNT} short pages · words, phrases, recital
                        {/if}
                      </p>
                      {#if checkpoint}
                        <div class="mt-2 h-2.5 rounded-full bg-white/25 overflow-hidden" role="progressbar" aria-valuemin="0" aria-valuemax={JOURNEY_PAGE_COUNT} aria-valuenow={checkpoint.page}>
                          <div class="h-full rounded-full bg-white" style="width: {(checkpoint.page / JOURNEY_PAGE_COUNT) * 100}%"></div>
                        </div>
                      {/if}
                    {/if}
                    {#if current && !advice}
                      <p class="text-sm font-extrabold mt-1">{goalGreeting(gameState.profile, lesson.id === PRELUDE_ID ? 'the story' : lesson.verseRef)}</p>
                    {/if}
                  </div>

                  {#if current && advice}
                    <p class="text-[13px] font-bold bg-white/15 rounded-xl px-3 py-2 leading-snug">
                      {advice === 'review-due'
                        ? `${practice.dueCount} word${practice.dueCount === 1 ? ' is' : 's are'} due. Your ${planName} plan suggests reviewing first.`
                        : `You've learned today's new verse. Your ${planName} plan suggests a review now.`}
                    </p>
                  {/if}

                  {#if locked && canJump}
                    <button type="button" class="btn btn-accent w-full" onclick={() => goto(`/jump/${lesson.id}`)}>
                      Jump here
                    </button>
                  {:else if locked}
                    <button type="button" class="btn btn-disabled w-full" disabled>Locked</button>
                  {:else}
                    {#if current && advice}
                      <button type="button" class="btn btn-on-color w-full" onclick={() => goto('/practice/session?kind=review')}>
                        Review first +15 XP
                      </button>
                    {/if}
                    <button type="button" class="btn btn-on-color w-full" onclick={() => goto(`/lesson/${lesson.id}`)}>
                      {done ? `${philosophyMode ? 'Revisit' : 'Practice'} +${replayXP} XP` : checkpoint ? `Continue +${startXP} XP` : `Start +${startXP} XP`}
                    </button>
                    {#if checkpoint}
                      <button
                        type="button"
                        class="text-sm font-extrabold underline opacity-90 self-center"
                        onclick={() => { gameState.clearCheckpoint(lesson.id); goto(`/lesson/${lesson.id}`); }}
                      >Start over</button>
                    {/if}
                  {/if}
                </div>
              </div>
            {/if}
          </div>
        {/each}

        <!-- ─── Unit review trophy (word review, so not on philosophy mode's Chapter 1) ─── -->
        {#if !isPhilosophyOnlySection(section.id)}
        <div class="relative w-full flex justify-center items-start h-[124px] {trophyOpen ? 'z-30' : ''}">
          <div style="transform: translateX({trophyOffset}px)">
            <button
              type="button"
              onclick={() => toggleNode(trophyId)}
              aria-label="Unit review"
              class="path-node {trophyReady ? 'path-node-gold' : 'path-node-locked'}"
            >
              <Icon name="trophy" class="w-8 h-8" />
            </button>
          </div>
          {#if trophyOpen}
            <div use:reveal class="absolute top-[86px] left-1/2 -translate-x-1/2 w-[calc(100%-32px)] max-w-[330px] z-30 animate-pop-in">
              <span
                class="absolute -top-2 w-4 h-4 rotate-45 {trophyReady ? 'bg-gold' : 'bg-bg-surface border-l-2 border-t-2 border-border-warm'}"
                style="left: calc(50% + {trophyOffset}px - 8px)"
              ></span>
              <div class="relative rounded-2xl p-4 flex flex-col gap-3 {trophyReady ? 'bg-gold text-white' : 'bg-bg-surface border-2 border-border-warm'}">
                <div>
                  <p class="text-lg font-black {trophyReady ? '' : 'text-text-muted'}">Unit Review</p>
                  <p class="text-sm font-bold {trophyReady ? 'opacity-90' : 'text-text-muted'}">
                    {trophyReady ? 'Review the words from this unit to keep them strong.' : 'Complete every lesson in this unit to unlock its review.'}
                  </p>
                </div>
                {#if trophyReady}
                  <button type="button" class="btn btn-on-color w-full" style="--unit: var(--color-gold-dark)" onclick={() => goto('/practice/session?kind=review')}>
                    Start +15 XP
                  </button>
                {:else}
                  <button type="button" class="btn btn-disabled w-full" disabled>Locked</button>
                {/if}
                {#if unitComplete(section)}
                  <button
                    type="button"
                    class="btn {trophyReady ? 'btn-on-color' : 'btn-secondary'} w-full"
                    style="--unit: var(--color-gold-dark)"
                    onclick={() => { selected = null; replayStory = storyForSection(section); }}
                  >
                    <Icon name="book" class="w-5 h-5" /> Replay story
                  </button>
                {/if}
              </div>
            </div>
          {/if}
        </div>
        {/if}
      </div>
    </section>
  {/each}

  <!-- End of available content -->
  <div class="flex items-center gap-3 px-6 pb-10 pt-2">
    <div class="flex-1 h-0.5 bg-border-warm"></div>
    <span class="text-sm font-extrabold uppercase tracking-wide text-text-muted flex items-center gap-2">
      <Icon name="lock" class="w-4 h-4" /> More chapters coming soon
    </span>
    <div class="flex-1 h-0.5 bg-border-warm"></div>
  </div>
</div>

{#if replayStory}
  <StoryReward story={replayStory} onComplete={() => (replayStory = null)} />
{/if}
