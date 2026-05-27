'use client';

import { useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import {
  initDB, getAppMeta, getDimensions, getTasks,
  getCompletions, getBadHabitEvents, updateAppMeta,
} from '@/lib/db';
import { getDayCount, getDestructionLogStats } from '@/lib/logic';
import { getAllDimensionXP, getLevelProgress, applySubtractiveXP } from '@/lib/xp';
import { DIMENSION_IDS } from '@/lib/types';
import type {
  Dimension, Task, TaskCompletion, BadHabitEvent,
  AppMeta, LevelProgress, DestructionLogStats,
} from '@/lib/types';
import type { RadarPoint } from '@/components/DimensionRadar';
import BottomNav from '@/components/BottomNav';

// Chart is browser-only; skip SSR to avoid recharts accessing window
const DimensionRadar = dynamic(() => import('@/components/DimensionRadar'), {
  ssr: false,
  loading: () => <div className="w-full h-[290px] bg-gray-900 rounded-xl animate-pulse" />,
});

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function CharacterPage() {
  const [dimensions,     setDimensions]     = useState<Dimension[]>([]);
  const [tasks,          setTasks]          = useState<Task[]>([]);
  const [allCompletions, setAllCompletions] = useState<TaskCompletion[]>([]);
  const [allBadHabits,   setAllBadHabits]   = useState<BadHabitEvent[]>([]);
  const [meta,           setMeta]           = useState<AppMeta | null>(null);
  const [loading,        setLoading]        = useState(true);

  useEffect(() => {
    async function load() {
      await initDB();
      const [m, dims, allTasks, comps, bh] = await Promise.all([
        getAppMeta(),
        getDimensions(),
        getTasks(),
        getCompletions(),
        getBadHabitEvents(),
      ]);
      setMeta(m);
      setDimensions(dims);
      setTasks(allTasks);
      setAllCompletions(comps);
      setAllBadHabits(bh);
      setLoading(false);
    }
    load();
  }, []);

  async function toggleMode() {
    if (!meta) return;
    const newMode =
      meta.badHabitDisplayMode === 'destruction' ? 'subtractive' : 'destruction';
    await updateAppMeta({ badHabitDisplayMode: newMode });
    setMeta((prev) => (prev ? { ...prev, badHabitDisplayMode: newMode } : prev));
  }

  // ── All derived values in one memo ────────────────────────────────────────

  const computed = useMemo(() => {
    if (!meta || dimensions.length === 0) return null;

    const rawXP = getAllDimensionXP(allCompletions, tasks, dimensions);

    const displayXP =
      meta.badHabitDisplayMode === 'subtractive'
        ? applySubtractiveXP(rawXP, allBadHabits)
        : rawXP;

    const dimStats = dimensions.map((dim) => {
      const lp = getLevelProgress(displayXP[dim.id] ?? 0);
      const radarPoint: RadarPoint = {
        dimension: dim.name,
        current: lp.level + lp.progress,
        baseline: meta.baseline[dim.id] ?? 5,
      };
      return { dim, levelProgress: lp, radarPoint };
    });

    const radarData = dimStats.map((s) => s.radarPoint);

    const maxDomain = Math.max(
      10,
      ...radarData.map((d) => Math.ceil(d.current + 0.5)),
      ...radarData.map((d) => d.baseline)
    );

    const dayCount = getDayCount(meta.startDate);

    const destroStats =
      meta.badHabitDisplayMode === 'destruction'
        ? getDestructionLogStats(allBadHabits)
        : null;

    return { dimStats, radarData, maxDomain, dayCount, destroStats };
  }, [meta, dimensions, tasks, allCompletions, allBadHabits]);

  // ── Render ────────────────────────────────────────────────────────────────

  if (loading || !computed || !meta) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p className="text-gray-500 text-sm tracking-widest uppercase">Loading…</p>
      </div>
    );
  }

  const { dimStats, radarData, maxDomain, dayCount, destroStats } = computed;
  const isSubtractive = meta.badHabitDisplayMode === 'subtractive';

  return (
    <>
      <main className="min-h-screen pb-28 px-4 pt-6 max-w-lg mx-auto">

        {/* Header */}
        <div className="flex items-baseline justify-between mb-4">
          <h1 className="text-xl font-bold text-white">Character</h1>
          <span className="text-gray-500 text-sm">Day {dayCount}</span>
        </div>

        {/* Radar chart */}
        <DimensionRadar data={radarData} maxDomain={maxDomain} />

        {/* Chart legend */}
        <div className="flex items-center justify-center gap-8 mt-1 mb-8">
          <div className="flex items-center gap-2">
            <svg width="22" height="6" aria-hidden>
              <line
                x1="0" y1="3" x2="22" y2="3"
                stroke="#4b5563" strokeWidth="1.5" strokeDasharray="4 3"
              />
            </svg>
            <span className="text-gray-500 text-xs">Day 1</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-5 h-0.5 bg-amber-500 rounded-full" />
            <span className="text-amber-400 text-xs">Now</span>
          </div>
        </div>

        {/* Per-dimension levels + progress bars */}
        <div className="space-y-5 mb-10">
          {dimStats.map(({ dim, levelProgress }) => (
            <DimProgressRow
              key={dim.id}
              dim={dim}
              levelProgress={levelProgress}
              isSpiritualDimension={dim.id === DIMENSION_IDS.SPIRITUAL}
            />
          ))}
        </div>

        {/* Bad habit display toggle + panel */}
        <div className="border-t border-gray-800 pt-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-xs text-gray-500 tracking-widest uppercase">
              Bad Habit View
            </h2>
            <ModeToggle isSubtractive={isSubtractive} onToggle={toggleMode} />
          </div>

          {isSubtractive ? (
            <SubtractivePanel hasBadHabits={allBadHabits.length > 0} />
          ) : (
            <DestructionLogPanel
              stats={destroStats!}
              hasBadHabits={allBadHabits.length > 0}
            />
          )}
        </div>
      </main>

      <BottomNav />
    </>
  );
}

// ─── Mode toggle ──────────────────────────────────────────────────────────────

function ModeToggle({
  isSubtractive,
  onToggle,
}: {
  isSubtractive: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      onClick={onToggle}
      className="flex items-center bg-gray-800 rounded-lg p-0.5 hover:bg-gray-750 transition-colors"
      aria-label="Toggle bad habit display mode"
    >
      <span
        className={`px-3 py-1 rounded-md text-xs font-semibold transition-all duration-150
          ${isSubtractive
            ? 'bg-gray-700 text-white'
            : 'text-gray-500'
          }`}
      >
        Subtractive
      </span>
      <span
        className={`px-3 py-1 rounded-md text-xs font-semibold transition-all duration-150
          ${!isSubtractive
            ? 'bg-gray-700 text-amber-400'
            : 'text-gray-500'
          }`}
      >
        Log
      </span>
    </button>
  );
}

// ─── Per-dimension progress row ───────────────────────────────────────────────

function DimProgressRow({
  dim,
  levelProgress,
  isSpiritualDimension,
}: {
  dim: Dimension;
  levelProgress: LevelProgress;
  isSpiritualDimension: boolean;
}) {
  const { level, currentLevelXP, nextLevelXP, progress } = levelProgress;
  // Spiritual copy rule: progress sub-label uses discipline/consistency language
  const levelLabel = isSpiritualDimension
    ? `Level ${level} — Consistency`
    : `Level ${level}`;

  return (
    <div>
      <div className="flex items-baseline justify-between mb-1.5">
        <h3 className="text-sm font-semibold text-white">{dim.name}</h3>
        <span className="text-amber-400 text-xs font-medium">{levelLabel}</span>
      </div>
      <div className="h-2 bg-gray-800 rounded-full overflow-hidden mb-1.5">
        <div
          className="h-full bg-amber-500 rounded-full transition-all duration-500"
          style={{ width: `${Math.min(progress * 100, 100).toFixed(1)}%` }}
        />
      </div>
      <p className="text-gray-600 text-xs">
        {currentLevelXP.toLocaleString()} /{' '}
        {nextLevelXP.toLocaleString()} XP to Level {level + 1}
      </p>
    </div>
  );
}

// ─── Mode B: Destruction Log panel ───────────────────────────────────────────

function DestructionLogPanel({
  stats,
  hasBadHabits,
}: {
  stats: DestructionLogStats;
  hasBadHabits: boolean;
}) {
  if (!hasBadHabits) {
    return (
      <div className="bg-gray-900 rounded-xl p-4">
        <p className="text-gray-600 text-sm">No bad habits logged yet.</p>
      </div>
    );
  }

  const trendSymbol =
    stats.trend === 'up' ? '▲' : stats.trend === 'down' ? '▼' : '—';
  const trendColor =
    stats.trend === 'up'
      ? 'text-red-400'
      : stats.trend === 'down'
      ? 'text-green-400'
      : 'text-gray-400';

  return (
    <div className="bg-gray-900 rounded-xl p-4 space-y-3">
      {/* Monthly count + trend */}
      <div className="flex items-center gap-2">
        <span className={`text-sm font-bold ${trendColor}`}>{trendSymbol}</span>
        <span className="text-white text-sm">
          {stats.thisMonthCount}{' '}
          <span className="text-gray-400 font-normal">logged this month</span>
        </span>
        <span className="text-gray-600 text-xs">
          ({stats.lastMonthCount} last month)
        </span>
      </div>

      {/* Clean streak */}
      <div className="flex items-center gap-2">
        <span className="text-gray-400 text-sm">Clean streak:</span>
        <span className="text-white font-semibold text-sm">
          {stats.currentCleanStreak}{' '}
          {stats.currentCleanStreak === 1 ? 'day' : 'days'}
        </span>
      </div>

      {/* Total */}
      <div className="pt-2 border-t border-gray-800">
        <span className="text-gray-600 text-xs">
          {stats.totalCount} total bad habit{stats.totalCount !== 1 ? 's' : ''} logged
        </span>
      </div>
    </div>
  );
}

// ─── Mode A: Subtractive info panel ───────────────────────────────────────────

function SubtractivePanel({ hasBadHabits }: { hasBadHabits: boolean }) {
  return (
    <div className="bg-gray-900 rounded-xl p-4 space-y-2">
      {hasBadHabits ? (
        <>
          <p className="text-gray-300 text-sm">
            Bad habit weights are being subtracted from your XP display.
          </p>
          <p className="text-gray-500 text-xs">
            Physical, Professional, and Social take an equal share of the penalty.
          </p>
        </>
      ) : (
        <p className="text-gray-600 text-sm">No bad habits logged — no penalty applied.</p>
      )}
      <p className="text-gray-600 text-xs pt-1 border-t border-gray-800">
        Spiritual XP is never reduced.
      </p>
    </div>
  );
}
