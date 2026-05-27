import type { BadHabitEvent, DestructionLogStats } from './types';

// Returns today as YYYY-MM-DD in local time
export function getTodayString(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

// "Day X of your journey" — Day 1 = the startDate itself
export function getDayCount(startDate: string): number {
  const start = new Date(startDate + 'T00:00:00');
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const diffMs = today.getTime() - start.getTime();
  return Math.floor(diffMs / (1000 * 60 * 60 * 24)) + 1;
}

// Returns true once all four dimension baselines have been saved
export function isOnboardingComplete(
  baseline: Record<string, number>,
  dimensionIds: string[]
): boolean {
  return dimensionIds.length > 0 && dimensionIds.every((id) => typeof baseline[id] === 'number');
}

// ─── Level-up copy ────────────────────────────────────────────────────────────
// Spiritual copy rule: talk only about discipline/consistency, never faith rank.

export function getLevelUpMessage(
  dimensionName: string,
  isSpiritualDimension: boolean,
  level: number
): string {
  if (isSpiritualDimension) {
    return `Level ${level} — your consistency is growing stronger.`;
  }
  return `${dimensionName} reached Level ${level}!`;
}

// ─── Destruction log stats (Mode B) ──────────────────────────────────────────

export function getDestructionLogStats(events: BadHabitEvent[]): DestructionLogStats {
  const now = new Date();
  const ym = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;

  const thisMonth = ym(now);
  const lastMonthDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const lastMonth = ym(lastMonthDate);

  const thisMonthCount = events.filter((e) => e.date.startsWith(thisMonth)).length;
  const lastMonthCount = events.filter((e) => e.date.startsWith(lastMonth)).length;

  let trend: 'up' | 'down' | 'stable';
  if (thisMonthCount > lastMonthCount) trend = 'up';
  else if (thisMonthCount < lastMonthCount) trend = 'down';
  else trend = 'stable';

  // Walk backwards from today counting consecutive clean days
  const eventDates = new Set(events.map((e) => e.date));
  let streak = 0;
  const cursor = new Date();
  cursor.setHours(0, 0, 0, 0);
  while (streak <= 3650) {
    const dateStr = (() => {
      const y = cursor.getFullYear();
      const m = String(cursor.getMonth() + 1).padStart(2, '0');
      const d = String(cursor.getDate()).padStart(2, '0');
      return `${y}-${m}-${d}`;
    })();
    if (eventDates.has(dateStr)) break;
    streak++;
    cursor.setDate(cursor.getDate() - 1);
  }

  return {
    totalCount: events.length,
    thisMonthCount,
    lastMonthCount,
    trend,
    currentCleanStreak: streak,
  };
}
