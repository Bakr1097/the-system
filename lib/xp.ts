import type { Task, TaskCompletion, BadHabitEvent, Dimension, LevelProgress } from './types';
import { DIMENSION_IDS } from './types';

// Cumulative XP required to REACH each level (index = level - 1, so index 0 = Level 1)
const BASE_THRESHOLDS = [0, 500, 1500, 3500, 7000, 13000, 22000, 35000, 55000, 85000];

// Returns the cumulative XP needed to reach `level`
export function getThresholdForLevel(level: number): number {
  if (level <= 1) return 0;
  if (level <= 10) return BASE_THRESHOLDS[level - 1];
  // Level 11+: each further level costs +40 000 more than the previous threshold
  return 85000 + (level - 10) * 40000;
}

export function getLevelFromXP(xp: number): number {
  let level = 1;
  while (xp >= getThresholdForLevel(level + 1)) {
    level++;
  }
  return level;
}

export function getLevelProgress(xp: number): LevelProgress {
  const level = getLevelFromXP(xp);
  const currentThreshold = getThresholdForLevel(level);
  const nextThreshold = getThresholdForLevel(level + 1);
  const currentLevelXP = xp - currentThreshold;
  const nextLevelXP = nextThreshold - currentThreshold;
  return {
    level,
    currentLevelXP,
    nextLevelXP,
    progress: currentLevelXP / nextLevelXP,
    totalXP: xp,
  };
}

// Returns whether crossing from xpBefore to xpAfter crossed a level boundary
export function checkLevelUp(
  xpBefore: number,
  xpAfter: number
): { leveledUp: boolean; newLevel: number } {
  const before = getLevelFromXP(xpBefore);
  const after = getLevelFromXP(xpAfter);
  return { leveledUp: after > before, newLevel: after };
}

// ─── Dimension XP ─────────────────────────────────────────────────────────────

export function getDimensionXP(
  completions: TaskCompletion[],
  tasks: Task[],
  dimensionId: string
): number {
  const taskIds = new Set(
    tasks.filter((t) => t.dimensionId === dimensionId).map((t) => t.id)
  );
  return completions
    .filter((c) => taskIds.has(c.taskId))
    .reduce((sum, c) => sum + c.xpEarned, 0);
}

export function getAllDimensionXP(
  completions: TaskCompletion[],
  tasks: Task[],
  dimensions: Dimension[]
): Record<string, number> {
  const result: Record<string, number> = {};
  for (const dim of dimensions) {
    result[dim.id] = getDimensionXP(completions, tasks, dim.id);
  }
  return result;
}

// ─── Subtractive mode (Mode A) ────────────────────────────────────────────────
// Total bad-habit weight is split evenly across all non-Spiritual dimensions.
// Spiritual XP is never reduced (copy/faith rule).

export function applySubtractiveXP(
  dimensionXP: Record<string, number>,
  badHabitEvents: BadHabitEvent[]
): Record<string, number> {
  const totalPenalty = badHabitEvents.reduce((sum, e) => sum + e.weight, 0);
  if (totalPenalty === 0) return { ...dimensionXP };

  const nonSpiritualIds = Object.keys(dimensionXP).filter(
    (id) => id !== DIMENSION_IDS.SPIRITUAL
  );
  if (nonSpiritualIds.length === 0) return { ...dimensionXP };

  const penaltyEach = totalPenalty / nonSpiritualIds.length;
  const result = { ...dimensionXP };
  for (const id of nonSpiritualIds) {
    result[id] = Math.max(0, result[id] - penaltyEach);
  }
  return result;
}
