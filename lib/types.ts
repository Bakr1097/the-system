export type BadHabitDisplayMode = 'subtractive' | 'destruction';

// Fixed dimension IDs — names are renamable, IDs never change
export const DIMENSION_IDS = {
  SPIRITUAL: 'dim_spiritual',
  PHYSICAL: 'dim_physical',
  PROFESSIONAL: 'dim_professional',
  SOCIAL: 'dim_social',
} as const;

export interface Dimension {
  id: string;
  name: string;
  order: number;
}

export interface Task {
  id: string;
  dimensionId: string;
  name: string;
  xpValue: number;
  createdAt: string; // ISO timestamp
  goalId: string | null; // reserved for Phase 2, always null in Phase 1
  oneTime?: boolean;     // if true: show until completed once, then auto-archive
}

export interface TaskCompletion {
  id: string;
  taskId: string;
  date: string; // YYYY-MM-DD
  completedAt: string; // ISO timestamp
  xpEarned: number;
}

export interface BadHabitEvent {
  id: string;
  name: string;
  date: string; // YYYY-MM-DD
  loggedAt: string; // ISO timestamp
  weight: number; // positive, user-set
}

export interface AppMeta {
  startDate: string; // YYYY-MM-DD, set on Day 1
  baseline: Record<string, number>; // dimensionId -> 1-10; empty until onboarding completes
  badHabitDisplayMode: BadHabitDisplayMode;
}

export interface LevelProgress {
  level: number;
  currentLevelXP: number; // XP earned within the current level
  nextLevelXP: number;    // XP span of the current level (threshold gap)
  progress: number;       // 0–1 fraction toward next level
  totalXP: number;
}

export interface DimensionStats {
  dimension: Dimension;
  xp: number;
  levelProgress: LevelProgress;
}

export interface DestructionLogStats {
  totalCount: number;
  thisMonthCount: number;
  lastMonthCount: number;
  trend: 'up' | 'down' | 'stable';
  currentCleanStreak: number; // consecutive days with no bad habit logged
}
