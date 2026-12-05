import { browser } from '$app/environment';
import { planById, type OnboardingProfile, type PracticePreference, type DifficultyTier, type LearningMode } from '../data/onboarding';
import { JOURNEY_PAGE_COUNT, journeyVariantFor } from '../data/journey';
import { gitaData, sectionForLesson } from '../data/gitaData';
import { PRELUDE_ID } from '../data/philosophy';
import { emitStateSaved, type SavedState } from './saveBus';

export type { DifficultyTier, LearningMode };
/** How the verse's language (Hindi, or Sanskrit where a verse has it) is written on screen: Roman letters or Devanagari. */
export type TierScriptMode = 'roman_hindi' | 'devanagari';
export type ThemeMode = 'light' | 'dark';

export const DIFFICULTY_TIER_IDS: readonly DifficultyTier[] = ['beginner', 'medium', 'hard'];
export const LEARNING_MODE_IDS: readonly LearningMode[] = ['normal', 'philosophy'];

/** beginner → Hindi in Roman (Hinglish) · medium → Sanskrit in Roman (IAST) · hard → Sanskrit in Devanagari */
export function scriptModeForTier(tier: DifficultyTier): TierScriptMode {
  return tier === 'hard' ? 'devanagari' : 'roman_hindi';
}

export interface WordMemory {
  strength: number;
  lastPracticed: number;
}

export interface DailyStats {
  date: string;
  xp: number;
  lessons: number;
  /** First-time lesson completions — what the plan's new-content rule limits */
  newLessons: number;
  practices: number;
  reflections: number;
}

export interface SessionResult {
  xpEarned: number;
  streakExtended: boolean;
  goalJustMet: boolean;
  /** The streak count just reached, when it is one of STREAK_MILESTONES (7, 14, 30, ...) */
  milestone?: number;
  /** The streak was saved by a Streak Freeze over the missed day(s) */
  freezeProtected?: boolean;
  /** A milestone refilled a Streak Freeze */
  freezeRefilled?: boolean;
  /** A broken streak was restored through Earn Back (returned quickly after the break) */
  earnBackRestored?: boolean;
  /** The verse was finished without missing a word (earns PERFECT_BONUS_XP) */
  perfect?: boolean;
}

// Review interval (days) per memory strength: frequent review right after learning,
// spacing out as the learner keeps demonstrating they know the word.
export const INTERVAL_DAYS = [0, 1, 2, 4, 7, 14, 30];
export const MAX_STRENGTH = INTERVAL_DAYS.length - 1;
const DAY_MS = 86_400_000;

export const DAILY_GOAL_OPTIONS = [
  { xp: 10, label: 'Casual' },
  { xp: 20, label: 'Regular' },
  { xp: 30, label: 'Serious' },
  { xp: 50, label: 'Intense' }
];

/** XP for finishing a verse's journey the first time, and for every replay after that */
export const VERSE_XP = 50;
export const REPLAY_XP = 15;
/** Bonus for finishing a verse without missing a single word */
export const PERFECT_BONUS_XP = 5;
/** Philosophy mode's shorter verse session: first time, then every replay */
export const PHILOSOPHY_XP = 30;
export const PHILOSOPHY_REPLAY_XP = 10;
const PRACTICE_XP = 15;

/** Streak Freeze: silently protects the streak over a missed day. Small cap on purpose —
 *  bounded forgiveness keeps the streak meaningful (Duolingo caps free users at 2). */
export const MAX_STREAK_FREEZES = 2;
/** Hearts regenerate over time when below full (Duolingo-style: roughly one every few hours) */
export const HEART_REGEN_MS = 4 * 60 * 60 * 1000;
export const MAX_HEARTS = 5;
/** Streak counts that get the full celebration and a freeze refill */
export const STREAK_MILESTONES = [7, 14, 30, 50, 100, 200, 365, 500, 730, 1000];

/**
 * Where a learner left off in a verse's journey. Saved after every finished page, so leaving mid-verse
 * resumes at that page instead of the start. The seed and word batches fix what the remaining pages show.
 */
export interface JourneyCheckpoint {
  /** Index of the next page to play */
  page: number;
  /** How many pages the journey had when this was saved — a checkpoint from a different layout can't be resumed */
  pages: number;
  /** Which version of the verse's content it was saved under (see journeyVariantFor); none = 'base' */
  variant?: string;
  seed: number;
  /** Word keys shown on each half's word-matching page */
  batches: string[][];
  /** Word keys the learner got wrong, for the re-exam */
  missedWords: string[];
  /** Word keys the learner has met this run */
  seenWords: string[];
  correct: number;
  wrong: number;
  /** Time spent playing so far, across sittings */
  elapsedMs: number;
}
const JUMP_XP = 30;

export function dateKey(d: Date = new Date()): string {
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

function daysBetween(fromKey: string, toKey: string): number {
  const [fy, fm, fd] = fromKey.split('-').map(Number);
  const [ty, tm, td] = toKey.split('-').map(Number);
  return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / DAY_MS);
}

export function addDays(key: string, n: number): string {
  const [y, m, d] = key.split('-').map(Number);
  return dateKey(new Date(new Date(Date.UTC(y, m - 1, d)).getTime() + n * DAY_MS));
}

export function isDue(mem: WordMemory | undefined, now = Date.now()): boolean {
  if (!mem) return true;
  return now - mem.lastPracticed >= INTERVAL_DAYS[mem.strength] * DAY_MS;
}

const emptyDaily = (date: string): DailyStats => ({ date, xp: 0, lessons: 0, newLessons: 0, practices: 0, reflections: 0 });

class GameState {
  // Svelte 5 reactive runes
  hearts = $state(5);
  xp = $state(0);
  streak = $state(0);
  /** Verses finished in the normal (word-by-word) mode */
  completedLessons = $state<string[]>([]);
  /** Verses finished in philosophy mode — tracked apart, since that mode doesn't teach the words */
  philosophyCompleted = $state<string[]>([]);
  learningMode = $state<LearningMode>('normal');
  /** Verses left part-way through their journey, keyed by lesson id */
  journeyCheckpoint = $state<Record<string, JourneyCheckpoint>>({});
  lastActiveDate = $state<string | null>(null);
  activeDays = $state<string[]>([]);
  difficultyTier = $state<DifficultyTier>('beginner');
  userReflections = $state<Record<string, string>>({});
  themeMode = $state<ThemeMode>('light');
  wordMemory = $state<Record<string, WordMemory>>({});
  dailyGoal = $state(20);
  daily = $state<DailyStats>(emptyDaily(dateKey()));
  onboardingComplete = $state(false);
  profile = $state<OnboardingProfile | null>(null);
  joinedDate = $state(dateKey());
  claimedQuests = $state<{ date: string; ids: string[] }>({ date: dateKey(), ids: [] });
  /** Section ids whose unit-completion story reward has already played */
  storiesSeen = $state<string[]>([]);
  /** Equipped Streak Freezes (0..MAX_STREAK_FREEZES). Deployed silently on a missed day. */
  streakFreezes = $state(1);
  /** Dates (YYYY-MM-DD) a freeze protected — shown as snowflakes on the week calendar */
  freezeDays = $state<string[]>([]);
  /** The 7/14/30-day streak goal committed to during onboarding, if chosen */
  streakGoal = $state<number | null>(null);
  /** A streak that just broke, kept briefly so a quick return can earn it back */
  brokenStreak = $state<{ count: number; date: string } | null>(null);
  /** Last day the streak chain was alive, by practice or by freeze */
  streakKeptUntil = $state<string | null>(null);
  /** XP earned per day (YYYY-MM-DD), last 28 days — feeds the profile's weekly chart */
  xpLog = $state<Record<string, number>>({});
  /** Highest streak ever reached (never lowered by a break or reset-to-zero) */
  longestStreak = $state(0);
  /** When hearts last dropped/refilled; regeneration is counted from this */
  heartsUpdatedAt = $state(0);
  /** Missed days a freeze just protected (set on load, shown once, not persisted) */
  freezeNotice = $state<string[] | null>(null);
  /** Wall-clock of the last local save; the cloud sync's newest-wins clock. Not reactive. */
  stateUpdatedAt = 0;

  constructor() {
    this.loadState();
  }

  get tierScriptMode(): TierScriptMode {
    return scriptModeForTier(this.difficultyTier);
  }

  /** The verses finished in the mode being played now: what the path unlocks and ticks off by */
  get completedInMode(): string[] {
    return this.learningMode === 'philosophy' ? this.philosophyCompleted : this.completedLessons;
  }

  isVerseDone(lessonId: string): boolean {
    return this.completedInMode.includes(lessonId);
  }

  /** Verses finished in either mode (the philosophy path's story page isn't a verse) */
  get versesLearned(): string[] {
    return [...new Set([...this.completedLessons, ...this.philosophyCompleted])].filter((id) => id !== PRELUDE_ID);
  }

  get today(): DailyStats {
    return this.daily.date === dateKey() ? this.daily : emptyDaily(dateKey());
  }

  loadState() {

    if (!browser) return;
    try {
      const saved = localStorage.getItem('gita_game_state');
      if (saved) {
        const parsed = JSON.parse(saved);
        this.hearts = parsed.hearts ?? 5;
        this.xp = parsed.xp ?? 0;
        this.streak = parsed.streak ?? 0;
        this.completedLessons = parsed.completedLessons ?? [];
        this.philosophyCompleted = parsed.philosophyCompleted ?? [];
        const savedMode = parsed.learningMode ?? parsed.profile?.learningMode;
        this.learningMode = LEARNING_MODE_IDS.includes(savedMode) ? savedMode : 'normal';
        // Saves from the three-level design had `levelProgress`; a half-finished level can't be resumed, so it's dropped
        this.journeyCheckpoint = Object.fromEntries(
          Object.entries((parsed.journeyCheckpoint ?? {}) as Record<string, JourneyCheckpoint>).filter(
            ([, c]) => c.pages === JOURNEY_PAGE_COUNT
          )
        );
        this.activeDays = parsed.activeDays ?? [];
        const savedTier = parsed.difficultyTier ?? parsed.profile?.difficultyTier;
        this.difficultyTier = DIFFICULTY_TIER_IDS.includes(savedTier) ? savedTier : 'beginner';
        this.userReflections = parsed.userReflections ?? {};
        this.themeMode = parsed.themeMode ?? 'light';
        this.wordMemory = parsed.wordMemory ?? {};
        this.dailyGoal = parsed.dailyGoal ?? 20;
        this.daily = { ...emptyDaily(dateKey()), ...parsed.daily };
        this.onboardingComplete = parsed.onboardingComplete ?? false;
        this.profile = parsed.profile ?? null;
        // Saves from before join dates were tracked: the earliest active day is the best guess
        this.joinedDate = parsed.joinedDate ?? [...(parsed.activeDays ?? [])].sort()[0] ?? dateKey();
        this.claimedQuests = parsed.claimedQuests ?? { date: dateKey(), ids: [] };
        this.storiesSeen = parsed.storiesSeen ?? [];
        this.streakFreezes = Math.min(MAX_STREAK_FREEZES, parsed.streakFreezes ?? 1);
        this.freezeDays = parsed.freezeDays ?? [];
        this.streakGoal = parsed.streakGoal ?? null;
        this.xpLog = parsed.xpLog ?? {};
        this.longestStreak = Math.max(parsed.longestStreak ?? 0, parsed.streak ?? 0);
        this.brokenStreak = parsed.brokenStreak ?? null;
        this.streakKeptUntil = parsed.streakKeptUntil ?? null;
        this.heartsUpdatedAt = parsed.heartsUpdatedAt ?? 0;
        this.stateUpdatedAt = parsed.stateUpdatedAt ?? 0;

        // Older saves stored Date.toDateString(); normalize to YYYY-MM-DD
        const last: string | null = parsed.lastActiveDate ?? null;
        this.lastActiveDate =
          last && !/^\d{4}-\d{2}-\d{2}$/.test(last) ? dateKey(new Date(last)) : last;

        this.reconcileStreak();
        this.reconcileHearts();
      }
    } catch (e) {
      console.error('Failed to load game state:', e);
    }
  }

  /** The full saved shape — what localStorage stores and cloud sync pushes. */
  serialize(): SavedState {
    return {
      hearts: this.hearts,
      xp: this.xp,
      streak: this.streak,
      completedLessons: $state.snapshot(this.completedLessons),
      philosophyCompleted: $state.snapshot(this.philosophyCompleted),
      learningMode: this.learningMode,
      journeyCheckpoint: $state.snapshot(this.journeyCheckpoint),
      lastActiveDate: this.lastActiveDate,
      activeDays: $state.snapshot(this.activeDays),
      difficultyTier: this.difficultyTier,
      userReflections: $state.snapshot(this.userReflections),
      themeMode: this.themeMode,
      wordMemory: $state.snapshot(this.wordMemory),
      dailyGoal: this.dailyGoal,
      daily: $state.snapshot(this.daily),
      onboardingComplete: this.onboardingComplete,
      profile: this.profile ? $state.snapshot(this.profile) : null,
      joinedDate: this.joinedDate,
      claimedQuests: $state.snapshot(this.claimedQuests),
      storiesSeen: $state.snapshot(this.storiesSeen),
      streakFreezes: this.streakFreezes,
      freezeDays: $state.snapshot(this.freezeDays),
      streakGoal: this.streakGoal,
      xpLog: $state.snapshot(this.xpLog),
      longestStreak: this.longestStreak,
      brokenStreak: $state.snapshot(this.brokenStreak),
      streakKeptUntil: this.streakKeptUntil,
      heartsUpdatedAt: this.heartsUpdatedAt,
      stateUpdatedAt: this.stateUpdatedAt
    };
  }

  saveState() {

    if (!browser) return;
    try {
      this.stateUpdatedAt = Date.now();
      const stateObj = this.serialize();
      localStorage.setItem('gita_game_state', JSON.stringify(stateObj));
      emitStateSaved(stateObj);
    } catch (e) {
      console.error('Failed to save game state:', e);
    }
  }

  /**
   * Applies a state pulled from the cloud (newest-wins by stateUpdatedAt) as if it had been
   * saved here, then re-saves so localStorage and the sync clock agree.
   */
  applyRemoteState(remote: Record<string, unknown>, remoteAt: number) {
    if (remoteAt <= this.stateUpdatedAt) return;
    try {
      localStorage.setItem('gita_game_state', JSON.stringify(remote));
    } catch {
      // storage full or unavailable — still apply in memory
    }
    this.loadState();
    this.saveState();
  }

  /**
   * Run on every load: keeps the streak alive across missed days by silently deploying
   * equipped Streak Freezes (the learner learns retroactively from the calendar snowflake),
   * or records the break so a quick return can earn the streak back.
   */
  private reconcileStreak() {
    if (!this.lastActiveDate) return;
    const today = dateKey();
    let kept = this.streakKeptUntil ?? this.lastActiveDate;
    let deployed = false;
    while (daysBetween(kept, today) > 1 && this.streakFreezes > 0 && this.streak > 0) {
      kept = addDays(kept, 1);
      this.streakFreezes -= 1;
      this.freezeDays = [...this.freezeDays, kept].slice(-60);
      deployed = true;
    }
    if (daysBetween(kept, today) > 1) {
      // The freeze layer is empty — the streak breaks. Keep it around for Earn Back.
      if (this.streak >= 3 && !this.brokenStreak) {
        this.brokenStreak = { count: this.streak, date: today };
      }
      this.streak = 0;
      this.streakKeptUntil = null;
      if (this.lastActiveDate && daysBetween(this.lastActiveDate, today) > 1) this.saveState();
    } else {
      this.streakKeptUntil = kept;
      if (deployed) {
        // Tell the learner once, retroactively — the freeze fired while they were away
        const missed: string[] = [];
        let d = this.lastActiveDate;
        while (daysBetween(d, kept) > 0) {
          d = addDays(d, 1);
          if (this.freezeDays.includes(d)) missed.push(d);
        }
        if (missed.length) this.freezeNotice = missed;
        this.saveState();
      }
    }
  }

  private rollDaily() {
    const today = dateKey();
    if (this.daily.date !== today) this.daily = emptyDaily(today);
  }

  saveReflection(promptId: string, text: string) {
    this.userReflections[promptId] = text;
    this.rollDaily();
    this.daily.reflections += 1;
    this.saveState();
  }

  setDifficultyTier(tier: DifficultyTier) {
    this.difficultyTier = tier;
    if (this.profile) {
      this.profile = { ...this.profile, difficultyTier: tier };
    }
    this.saveState();
  }

  setLearningMode(mode: LearningMode) {
    this.learningMode = mode;
    if (this.profile) {
      this.profile = { ...this.profile, learningMode: mode };
    }
    this.saveState();
  }

  setPracticePreference(pref: PracticePreference) {
    if (!this.profile) return;
    this.profile = { ...this.profile, practicePreference: pref };
    this.saveState();
  }

  toggleTheme() {
    this.themeMode = this.themeMode === 'light' ? 'dark' : 'light';
    this.saveState();
  }

  setThemeMode(mode: ThemeMode) {
    this.themeMode = mode;
    this.saveState();
  }

  setDailyGoal(xp: number) {
    this.dailyGoal = xp;
    this.saveState();
  }

  dismissFreezeNotice() {
    this.freezeNotice = null;
  }

  /** The 7/14/30-day commitment from onboarding (or Settings) */
  setStreakGoal(days: number | null) {
    this.streakGoal = days;
    this.saveState();
  }

  /** Every day of the current week (Sun→today) was kept alive, by practice or freeze */
  get perfectWeek(): boolean {
    const today = new Date();
    for (let i = 0; i <= today.getDay(); i++) {
      const key = dateKey(new Date(today.getFullYear(), today.getMonth(), today.getDate() - today.getDay() + i));
      if (!this.activeDays.includes(key) && !this.freezeDays.includes(key)) return false;
    }
    return true;
  }

  /** Days until the next milestone, for the streak panel ("5 days to go") */
  get nextMilestone(): number | null {
    for (const m of STREAK_MILESTONES) if (m > this.streak) return m;
    return null;
  }

  /**
   * Answers that map to user-adjustable settings are applied here as starting values;
   * everything else is read live from `profile` (see data/personalization.ts).
   */
  completeOnboarding(profile: OnboardingProfile) {
    this.profile = profile;
    this.onboardingComplete = true;
    this.difficultyTier = profile.difficultyTier;
    this.learningMode = profile.learningMode;

    const targetXP =
      profile.plan === 'custom' && profile.customMinutes
        ? profile.customMinutes * 2
        : planById(profile.plan).defaultGoalXP;
    this.dailyGoal = DAILY_GOAL_OPTIONS.reduce((best, opt) =>
      Math.abs(opt.xp - targetXP) < Math.abs(best.xp - targetXP) ? opt : best
    ).xp;

    this.saveState();
  }

  /** Lets the learner retake onboarding from Settings without touching lesson progress. */
  resetOnboarding() {
    this.onboardingComplete = false;
    this.profile = null;
    this.saveState();
  }

  decrementHeart() {
    if (this.hearts > 0) {
      this.hearts--;
      this.heartsUpdatedAt = Date.now();
      this.saveState();
    }
  }

  refillHearts() {
    this.hearts = MAX_HEARTS;
    this.heartsUpdatedAt = Date.now();
    this.saveState();
  }

  /** Regenerate hearts for time passed (one per HEART_REGEN_MS), counted from heartsUpdatedAt. */
  private reconcileHearts() {
    if (this.hearts >= MAX_HEARTS) return;
    const from = this.heartsUpdatedAt || Date.now();
    const regained = Math.floor((Date.now() - from) / HEART_REGEN_MS);
    if (regained <= 0) return;
    this.hearts = Math.min(MAX_HEARTS, this.hearts + regained);
    this.heartsUpdatedAt = this.hearts >= MAX_HEARTS ? 0 : from + regained * HEART_REGEN_MS;
    this.saveState();
  }

  /** Milliseconds until the next heart regenerates (0 when full) */
  get nextHeartInMs(): number {
    if (this.hearts >= MAX_HEARTS || !this.heartsUpdatedAt) return 0;
    return Math.max(0, this.heartsUpdatedAt + HEART_REGEN_MS - Date.now());
  }

  /** Returns true when this award is the one that crosses today's goal. */
  addXP(amount: number): boolean {
    this.rollDaily();
    const before = this.daily.xp;
    this.daily.xp += amount;
    this.xp += amount;
    const day = dateKey();
    const log = { ...this.xpLog, [day]: (this.xpLog[day] ?? 0) + amount };
    const keep = Object.keys(log).sort().slice(-28);
    this.xpLog = Object.fromEntries(keep.map((k) => [k, log[k]]));
    this.saveState();
    return before < this.dailyGoal && this.daily.xp >= this.dailyGoal;
  }

  /**
   * Spaced-repetition update. A correct recall only strengthens a word once its review
   * is due — cramming the same word repeatedly in one day shouldn't push it to a
   * month-long interval. A miss drops strength so the word comes back soon.
   */
  private updateWordMemory(words: string[], missed: string[]) {
    const now = Date.now();
    const missedSet = new Set(missed);
    for (const w of new Set([...words, ...missed])) {
      const cur = this.wordMemory[w];
      if (missedSet.has(w)) {
        this.wordMemory[w] = { strength: Math.max(0, (cur?.strength ?? 0) - 2), lastPracticed: now };
      } else if (!cur) {
        this.wordMemory[w] = { strength: 1, lastPracticed: now };
      } else if (isDue(cur, now)) {
        this.wordMemory[w] = { strength: Math.min(MAX_STRENGTH, cur.strength + 1), lastPracticed: now };
      }
    }
  }

  /**
   * Any completed session counts toward the streak. The chain extends from the last day it
   * was kept alive (practice or freeze); a milestone day refills a freeze, and a quick return
   * after a break earns the old streak back (bounded forgiveness, not a reset to zero trust).
   */
  private recordActivity(): {
    extended: boolean;
    milestone?: number;
    earnBackRestored?: boolean;
    freezeRefilled?: boolean;
  } {
    const today = dateKey();
    if (this.lastActiveDate === today) return { extended: false };
    const kept = this.streakKeptUntil ?? this.lastActiveDate;
    let earnBackRestored = false;
    if (kept && daysBetween(kept, today) === 1) {
      this.streak += 1;
    } else if (
      this.brokenStreak &&
      this.brokenStreak.count >= 3 &&
      daysBetween(this.brokenStreak.date, today) <= 1
    ) {
      // Earn Back: returning within about a day of the break restores the streak instead of starting over
      this.streak = this.brokenStreak.count + 1;
      earnBackRestored = true;
    } else {
      this.streak = 1;
    }
    this.longestStreak = Math.max(this.longestStreak, this.streak);
    this.brokenStreak = null;
    this.lastActiveDate = today;
    this.streakKeptUntil = today;
    if (!this.activeDays.includes(today)) this.activeDays = [...this.activeDays, today].slice(-60);
    const milestone = STREAK_MILESTONES.includes(this.streak) ? this.streak : undefined;
    let freezeRefilled = false;
    if (milestone && this.streakFreezes < MAX_STREAK_FREEZES) {
      this.streakFreezes += 1;
      freezeRefilled = true;
    }
    return { extended: true, milestone, earnBackRestored, freezeRefilled };
  }

  /**
   * Where the learner left off in this verse's journey, or undefined if they aren't part-way through. A tier can
   * have its own version of a verse (Medium's BG 2.48 is Sanskrit), and a checkpoint saved under another version
   * can't be resumed: its words and pages aren't the ones this tier plays.
   */
  checkpointFor(lessonId: string): JourneyCheckpoint | undefined {
    const c = this.journeyCheckpoint[lessonId];
    return c && (c.variant ?? 'base') === journeyVariantFor(lessonId, this.difficultyTier) ? c : undefined;
  }

  saveCheckpoint(lessonId: string, checkpoint: JourneyCheckpoint) {
    this.journeyCheckpoint[lessonId] = checkpoint;
    this.saveState();
  }

  clearCheckpoint(lessonId: string) {
    if (!(lessonId in this.journeyCheckpoint)) return;
    delete this.journeyCheckpoint[lessonId];
    this.saveState();
  }

  /**
   * Records a finished journey: the verse completes (unlocking the next one), its checkpoint is cleared,
   * and only the words the learner actually met are credited in spaced-repetition memory.
   */
  completeVerse(lessonId: string, words: string[], missed: string[]): SessionResult {
    const first = !this.completedLessons.includes(lessonId);
    if (first) this.completedLessons.push(lessonId);
    delete this.journeyCheckpoint[lessonId];
    this.updateWordMemory(words, missed);
    this.rollDaily();
    this.daily.lessons += 1;
    if (first) this.daily.newLessons += 1;
    const streak = this.recordActivity();
    const perfect = missed.length === 0;
    const xpEarned = (first ? VERSE_XP : REPLAY_XP) + (perfect ? PERFECT_BONUS_XP : 0);
    const goalJustMet = this.addXP(xpEarned);
    return { xpEarned, streakExtended: streak.extended, goalJustMet, perfect, ...streak };
  }

  /** Records a finished philosophy session. No words are taught there, so word memory is left alone. */
  completePhilosophyVerse(lessonId: string): SessionResult {
    const first = !this.philosophyCompleted.includes(lessonId);
    if (first) this.philosophyCompleted.push(lessonId);
    this.rollDaily();
    this.daily.lessons += 1;
    if (first) this.daily.newLessons += 1;
    const streak = this.recordActivity();
    const xpEarned = first ? PHILOSOPHY_XP : PHILOSOPHY_REPLAY_XP;
    const goalJustMet = this.addXP(xpEarned);
    return { xpEarned, streakExtended: streak.extended, goalJustMet, ...streak };
  }

  completePractice(words: string[], missed: string[]): SessionResult {
    this.updateWordMemory(words, missed);
    this.rollDaily();
    this.daily.practices += 1;
    const streak = this.recordActivity();
    const goalJustMet = this.addXP(PRACTICE_XP);
    return { xpEarned: PRACTICE_XP, streakExtended: streak.extended, goalJustMet, ...streak };
  }

  hasSeenStory(sectionId: string): boolean {
    return this.storiesSeen.includes(sectionId);
  }

  markStorySeen(sectionId: string) {
    if (this.storiesSeen.includes(sectionId)) return;
    this.storiesSeen = [...this.storiesSeen, sectionId];
    this.saveState();
  }

  isQuestClaimed(id: string): boolean {
    return this.claimedQuests.date === dateKey() && this.claimedQuests.ids.includes(id);
  }

  /**
   * Claims a quest's XP. Claiming every daily quest also refills a Streak Freeze
   * (Duolingo grants freezes through Daily Quests so protection is already in the pocket).
   * Returns true when the all-quests freeze was granted.
   */
  claimQuest(id: string, rewardXP: number): boolean {
    if (this.isQuestClaimed(id)) return false;
    const today = dateKey();
    const ids = this.claimedQuests.date === today ? this.claimedQuests.ids : [];
    this.claimedQuests = { date: today, ids: [...ids, id] };
    this.addXP(rewardXP);
    if (this.claimedQuests.ids.length >= 4 && this.streakFreezes < MAX_STREAK_FREEZES) {
      this.streakFreezes += 1;
      this.saveState();
      return true;
    }
    return false;
  }

  /** Passing a "Jump here?" test marks every skipped lesson complete, like a placement test. */
  completeJump(lessonIds: string[], words: string[], missed: string[]): SessionResult {
    for (const id of lessonIds) if (!this.completedLessons.includes(id)) this.completedLessons.push(id);
    this.updateWordMemory(words, missed);
    this.rollDaily();
    this.daily.lessons += 1;
    const streak = this.recordActivity();
    const goalJustMet = this.addXP(JUMP_XP);
    return { xpEarned: JUMP_XP, streakExtended: streak.extended, goalJustMet, ...streak };
  }

  /**
   * Testing only (Settings → Developer). Marks verses complete without playing them, or puts them back to
   * unplayed. Either way any half-finished journey is dropped. Resetting also lets the unit story play again.
   * No XP, streak or word memory is touched.
   */
  devSetLessonsComplete(lessonIds: string[], complete: boolean) {
    const ids = new Set(lessonIds);
    // Acts on the mode being played, so the path in front of the tester changes
    const key = this.learningMode === 'philosophy' ? 'philosophyCompleted' : 'completedLessons';
    if (complete) {
      for (const id of lessonIds) if (!this[key].includes(id)) this[key].push(id);
    } else {
      this[key] = this[key].filter((id) => !ids.has(id));
      const sections = new Set(lessonIds.map((id) => sectionForLesson(gitaData, id)?.section.id));
      this.storiesSeen = this.storiesSeen.filter((s) => !sections.has(s));
    }
    for (const id of lessonIds) delete this.journeyCheckpoint[id];
    this.saveState();
  }

  /** Testing only: forget which words the learner has met, so word rotation starts fresh. */
  devClearWordMemory() {
    this.wordMemory = {};
    this.saveState();
  }

  resetState() {
    this.hearts = 5;
    this.heartsUpdatedAt = 0;
    this.xp = 0;
    this.streak = 0;
    this.longestStreak = 0;
    this.xpLog = {};
    this.completedLessons = [];
    this.philosophyCompleted = [];
    this.journeyCheckpoint = {};
    this.lastActiveDate = null;
    this.activeDays = [];
    // The difficulty tier and learning mode are preferences, not progress, so a progress reset keeps them
    this.userReflections = {};
    this.wordMemory = {};
    this.daily = emptyDaily(dateKey());
    // Stories are earned by completing a unit's lessons, so a progress reset re-locks them too
    this.storiesSeen = [];
    this.saveState();
  }
}

export const gameState = new GameState();
