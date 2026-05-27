'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  initDB, getAppMeta, getDimensions, getTasks, getCompletions,
  addCompletion, addTask, getBadHabitEventsByDate, addBadHabitEvent,
  getUniqueBadHabitNames,
} from '@/lib/db';
import {
  getTodayString, isOnboardingComplete, getDayCount,
} from '@/lib/logic';
import { getDimensionXP, checkLevelUp } from '@/lib/xp';
import { DIMENSION_IDS } from '@/lib/types';
import type { Dimension, Task, TaskCompletion, BadHabitEvent } from '@/lib/types';
import BottomNav from '@/components/BottomNav';

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function HomePage() {
  const router = useRouter();
  const [today] = useState(() => getTodayString());

  const [dimensions,    setDimensions]    = useState<Dimension[]>([]);
  const [tasks,         setTasks]         = useState<Task[]>([]);
  const [allCompletions,setAllCompletions]= useState<TaskCompletion[]>([]);
  const [todayBadHabits,setTodayBadHabits]= useState<BadHabitEvent[]>([]);
  const [prevHabitNames,setPrevHabitNames]= useState<{ name: string; lastWeight: number }[]>([]);
  const [dayCount,      setDayCount]      = useState(1);
  const [loading,       setLoading]       = useState(true);

  const [showSideQuestModal, setShowSideQuestModal] = useState(false);
  const [justCompletedId,    setJustCompletedId]    = useState<string | null>(null);
  const [levelUpModal,      setLevelUpModal]      = useState<{
    dimensionName: string;
    level: number;
    isSpiritualDimension: boolean;
  } | null>(null);
  const [showBadHabitModal, setShowBadHabitModal] = useState(false);

  // Derived: which task IDs have a completion record for today
  const completedTodayIds = useMemo(
    () => new Set(allCompletions.filter((c) => c.date === today).map((c) => c.taskId)),
    [allCompletions, today]
  );

  // Regular recurring tasks (not one-time)
  const regularTasks = useMemo(
    () => tasks.filter((t) => !t.oneTime),
    [tasks]
  );

  // Side quests: one-time tasks that haven't been completed yet,
  // A side quest is archived only when its completion date is before today.
  // Completed today → still visible (checked). Gone on the next calendar day.
  const visibleSideQuests = useMemo(() => {
    const archivedIds = new Set(
      allCompletions
        .filter((c) => c.date < today)
        .map((c) => c.taskId)
    );
    return tasks.filter(
      (t) => t.oneTime === true && !archivedIds.has(t.id)
    );
  }, [tasks, allCompletions, today]);

  // ── Boot ──────────────────────────────────────────────────────────────────

  useEffect(() => {
    async function boot() {
      await initDB();
      const [meta, dims] = await Promise.all([getAppMeta(), getDimensions()]);

      if (!isOnboardingComplete(meta.baseline, dims.map((d) => d.id))) {
        router.replace('/onboarding');
        return;
      }

      const [allTasks, comps, todayBH, prevNames] = await Promise.all([
        getTasks(),
        getCompletions(),
        getBadHabitEventsByDate(today),
        getUniqueBadHabitNames(),
      ]);

      setDimensions(dims);
      setTasks(allTasks);
      setAllCompletions(comps);
      setTodayBadHabits(todayBH);
      setPrevHabitNames(prevNames);
      setDayCount(getDayCount(meta.startDate));
      setLoading(false);
    }
    boot();
  }, [router, today]);

  // ── Handlers ──────────────────────────────────────────────────────────────

  async function handleComplete(task: Task) {
    if (completedTodayIds.has(task.id)) return;

    const xpBefore = getDimensionXP(allCompletions, tasks, task.dimensionId);
    const newComp  = await addCompletion(task.id, today, task.xpValue);

    const updated = [...allCompletions, newComp];
    setAllCompletions(updated);
    setJustCompletedId(task.id);
    setTimeout(() => setJustCompletedId(null), 700); // covers fill-pop + draw-check + float-xp

    const { leveledUp, newLevel } = checkLevelUp(xpBefore, xpBefore + task.xpValue);
    if (leveledUp) {
      const dim = dimensions.find((d) => d.id === task.dimensionId)!;
      setLevelUpModal({
        dimensionName: dim.name,
        level: newLevel,
        isSpiritualDimension: dim.id === DIMENSION_IDS.SPIRITUAL,
      });
    }
  }

  async function handleAddSideQuest(name: string, dimensionId: string, xpValue: number) {
    const newTask = await addTask({ name, dimensionId, xpValue, oneTime: true });
    setTasks((prev) => [...prev, newTask]);
    setShowSideQuestModal(false);
  }

  async function handleLogBadHabit(name: string, weight: number) {
    const event = await addBadHabitEvent(name, today, weight);
    setTodayBadHabits((prev) => [...prev, event]);
    setPrevHabitNames(await getUniqueBadHabitNames());
    setShowBadHabitModal(false);
  }

  // ── Render ────────────────────────────────────────────────────────────────

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p className="text-gray-500 text-sm tracking-widest uppercase">Loading…</p>
      </div>
    );
  }

  return (
    <>
      {/* Level-up modal */}
      {levelUpModal && (
        <LevelUpModal
          dimensionName={levelUpModal.dimensionName}
          level={levelUpModal.level}
          isSpiritualDimension={levelUpModal.isSpiritualDimension}
          onDismiss={() => setLevelUpModal(null)}
        />
      )}

      <main className="min-h-screen pb-28 px-4 pt-6 max-w-lg mx-auto">

        {/* Header */}
        <div className="flex items-baseline justify-between mb-8">
          <h1 className="text-xl font-bold text-white">Daily Quests</h1>
          <span className="text-gray-500 text-sm">Day {dayCount}</span>
        </div>

        {/* Tasks grouped by dimension */}
        <div className="space-y-8">
          {dimensions.map((dim) => {
            const dimTasks   = regularTasks.filter((t) => t.dimensionId === dim.id);
            const doneCount  = dimTasks.filter((t) => completedTodayIds.has(t.id)).length;

            return (
              <section key={dim.id}>
                <div className="flex items-center justify-between mb-2">
                  <h2 className="text-amber-400 text-xs font-semibold tracking-widest uppercase">
                    {dim.name}
                  </h2>
                  {dimTasks.length > 0 && (
                    <span className="text-gray-600 text-xs tabular-nums">
                      {doneCount}/{dimTasks.length}
                    </span>
                  )}
                </div>

                <div className="space-y-1">
                  {dimTasks.length === 0 ? (
                    <p className="text-gray-600 text-xs px-1 py-2">
                      No tasks yet — add some in Manage.
                    </p>
                  ) : (
                    dimTasks.map((task) => (
                      <TaskRow
                        key={task.id}
                        task={task}
                        done={completedTodayIds.has(task.id)}
                        popping={justCompletedId === task.id}
                        onComplete={handleComplete}
                      />
                    ))
                  )}
                </div>
              </section>
            );
          })}
        </div>

        {/* ── Side Quests ── */}
        <section className="mt-8 pt-8 border-t border-gray-800">
          <div className="flex items-center justify-between mb-2">
            <h2 className="text-violet-400 text-xs font-semibold tracking-widest uppercase">
              Side Quests
            </h2>
          </div>

          <div className="space-y-1 mb-2">
            {visibleSideQuests.length === 0 && (
              <p className="text-gray-600 text-xs px-1 py-2">
                No active side quests. Add one below.
              </p>
            )}
            {visibleSideQuests.map((task) => {
              const dimName = dimensions.find((d) => d.id === task.dimensionId)?.name;
              return (
                <TaskRow
                  key={task.id}
                  task={task}
                  done={completedTodayIds.has(task.id)}
                  popping={justCompletedId === task.id}
                  onComplete={handleComplete}
                  dimensionLabel={dimName}
                />
              );
            })}
          </div>

          <button
            onClick={() => setShowSideQuestModal(true)}
            className="w-full py-2 rounded-lg border border-dashed border-gray-700 hover:border-violet-700 text-gray-500 hover:text-violet-400 text-sm transition-colors"
          >
            + Add side quest
          </button>
        </section>

        {/* Bad habits section */}
        <section className="mt-8 pt-6 border-t border-gray-800">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-xs text-gray-500 tracking-widest uppercase">Bad Habits</h2>
            {todayBadHabits.length > 0 && (
              <span className="text-gray-600 text-xs">
                {todayBadHabits.length} logged today
              </span>
            )}
          </div>
          <button
            onClick={() => setShowBadHabitModal(true)}
            className="w-full py-2 rounded-lg border border-dashed border-gray-700 hover:border-red-900 text-gray-500 hover:text-red-400 text-sm transition-colors"
          >
            + Log a bad habit
          </button>
        </section>
      </main>

      <BottomNav />

      {showBadHabitModal && (
        <BadHabitModal
          prevNames={prevHabitNames}
          onLog={handleLogBadHabit}
          onClose={() => setShowBadHabitModal(false)}
        />
      )}

      {showSideQuestModal && (
        <AddSideQuestModal
          dimensions={dimensions}
          onAdd={handleAddSideQuest}
          onClose={() => setShowSideQuestModal(false)}
        />
      )}
    </>
  );
}

// ─── Task row ─────────────────────────────────────────────────────────────────

function TaskRow({
  task,
  done,
  popping,
  onComplete,
  dimensionLabel,
}: {
  task: Task;
  done: boolean;
  popping: boolean;
  onComplete: (t: Task) => void;
  dimensionLabel?: string; // shown on side-quest rows to identify the dimension
}) {
  return (
    <div className="relative">
      {/* Floating "+XP" label — mounts only during the pop window */}
      {popping && (
        <span
          aria-hidden
          className="absolute right-4 top-1 text-amber-400 text-xs font-bold animate-float-xp pointer-events-none z-10 select-none"
        >
          +{task.xpValue} XP
        </span>
      )}

      <button
        onClick={() => onComplete(task)}
        disabled={done}
        className={`w-full flex items-center gap-3 rounded-lg px-4 py-3 text-left transition-colors
          ${done
            ? 'bg-gray-900/50 cursor-default'
            : 'bg-gray-900 hover:bg-gray-800 active:bg-gray-700 cursor-pointer'
          }`}
      >
        {/* Checkbox circle: fills amber on done, springs in on popping */}
        <span
          className={`flex-shrink-0 w-6 h-6 rounded-full border-2 flex items-center justify-center
            transition-colors duration-150
            ${done ? 'bg-amber-500 border-amber-500' : 'border-gray-600 bg-transparent'}
            ${popping ? 'animate-fill-pop' : ''}
          `}
        >
          {done && (
            <svg width="12" height="9" viewBox="0 0 12 9" fill="none" aria-hidden>
              <path
                d="M1 4L4.5 7.5L11 1"
                stroke="#111827"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className={popping ? 'animate-draw-check' : ''}
              />
            </svg>
          )}
        </span>

        <span className={`flex-1 text-sm ${done ? 'text-gray-500 line-through' : 'text-white'}`}>
          {task.name}
        </span>

        {dimensionLabel && (
          <span className="text-gray-600 text-xs flex-shrink-0 hidden sm:inline">
            {dimensionLabel}
          </span>
        )}

        <span className={`text-xs tabular-nums flex-shrink-0 ${done ? 'text-gray-600' : 'text-gray-500'}`}>
          {task.xpValue} XP
        </span>
      </button>
    </div>
  );
}

// ─── Level-up modal ───────────────────────────────────────────────────────────

function LevelUpModal({
  dimensionName,
  level,
  isSpiritualDimension,
  onDismiss,
}: {
  dimensionName: string;
  level: number;
  isSpiritualDimension: boolean;
  onDismiss: () => void;
}) {
  // Spiritual copy rule: only discipline/consistency language — no faith framing
  const subtext = isSpiritualDimension
    ? 'Your consistency is growing stronger.'
    : 'Keep building your character.';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center px-6 bg-black/80 animate-fade-in"
      onClick={onDismiss}
    >
      <div
        className="w-full max-w-xs bg-gray-900 border border-amber-500/25 rounded-2xl px-8 py-10 text-center animate-level-up-enter"
        onClick={(e) => e.stopPropagation()}
      >
        <p className="text-amber-500 text-xs tracking-[0.35em] uppercase font-semibold mb-7">
          Level Up
        </p>

        <p
          className="text-white font-extrabold leading-none mb-2"
          style={{ fontSize: '4.5rem' }}
        >
          {level}
        </p>

        <p className="text-amber-400 text-lg font-semibold mb-4">
          {dimensionName}
        </p>

        <p className="text-gray-400 text-sm leading-relaxed mb-9">
          {subtext}
        </p>

        <button
          onClick={onDismiss}
          className="w-full py-3 bg-amber-500 hover:bg-amber-400 text-gray-950 font-bold text-sm rounded-xl transition-colors tracking-wide"
        >
          Keep Going
        </button>
      </div>
    </div>
  );
}

// ─── Add side quest modal ────────────────────────────────────────────────────

function AddSideQuestModal({
  dimensions,
  onAdd,
  onClose,
}: {
  dimensions: Dimension[];
  onAdd: (name: string, dimensionId: string, xpValue: number) => Promise<void>;
  onClose: () => void;
}) {
  const [name,        setName]        = useState('');
  const [dimensionId, setDimensionId] = useState(dimensions[0]?.id ?? '');
  const [xp,          setXP]          = useState('50');
  const [saving,      setSaving]      = useState(false);

  const canSave =
    name.trim().length > 0 &&
    Number.isInteger(Number(xp)) &&
    Number(xp) >= 1;

  async function handleSave() {
    if (!canSave || saving) return;
    setSaving(true);
    await onAdd(name.trim(), dimensionId, parseInt(xp, 10));
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 px-4 pb-4 sm:pb-0"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="w-full max-w-sm bg-gray-900 rounded-2xl p-6 space-y-5">
        <h2 className="text-white font-semibold text-base">Add Side Quest</h2>
        <p className="text-gray-500 text-xs -mt-2">
          One-time — disappears after you complete it.
        </p>

        {/* Name */}
        <div>
          <label className="block text-xs text-gray-400 tracking-widest uppercase mb-1">
            Name
          </label>
          <input
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && canSave) handleSave(); }}
            maxLength={80}
            placeholder="e.g. Attend the networking event"
            className="w-full bg-gray-800 text-white rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-violet-500 placeholder-gray-600"
          />
        </div>

        {/* Dimension */}
        <div>
          <label className="block text-xs text-gray-400 tracking-widest uppercase mb-1">
            Dimension
          </label>
          <select
            value={dimensionId}
            onChange={(e) => setDimensionId(e.target.value)}
            className="w-full bg-gray-800 text-white rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-violet-500"
          >
            {dimensions.map((d) => (
              <option key={d.id} value={d.id}>{d.name}</option>
            ))}
          </select>
        </div>

        {/* XP */}
        <div>
          <label className="block text-xs text-gray-400 tracking-widests uppercase mb-1">
            XP Value
          </label>
          <input
            type="number"
            min="1"
            value={xp}
            onChange={(e) => setXP(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && canSave) handleSave(); }}
            className="w-full bg-gray-800 text-white rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-violet-500"
          />
        </div>

        {/* Actions */}
        <div className="flex gap-3 pt-1">
          <button
            onClick={onClose}
            className="flex-1 py-2 rounded-lg border border-gray-700 text-gray-400 hover:text-white hover:border-gray-500 text-sm transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={!canSave || saving}
            className="flex-1 py-2 rounded-lg bg-violet-600 hover:bg-violet-500 disabled:bg-gray-700 disabled:text-gray-500 disabled:cursor-not-allowed text-white font-semibold text-sm transition-colors"
          >
            {saving ? 'Adding…' : 'Add'}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Bad habit modal ──────────────────────────────────────────────────────────

function BadHabitModal({
  prevNames,
  onLog,
  onClose,
}: {
  prevNames: { name: string; lastWeight: number }[];
  onLog: (name: string, weight: number) => Promise<void>;
  onClose: () => void;
}) {
  const [name,    setName]    = useState('');
  const [weight,  setWeight]  = useState('1');
  const [saving,  setSaving]  = useState(false);

  const canLog = name.trim().length > 0 && Number.isInteger(Number(weight)) && Number(weight) >= 1;

  function selectPrev(item: { name: string; lastWeight: number }) {
    setName(item.name);
    setWeight(String(item.lastWeight));
  }

  async function handleSubmit() {
    if (!canLog || saving) return;
    setSaving(true);
    await onLog(name.trim(), parseInt(weight, 10));
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 px-4 pb-4 sm:pb-0"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="w-full max-w-sm bg-gray-900 rounded-2xl p-6 space-y-5">
        <h2 className="text-white font-semibold text-base">Log Bad Habit</h2>

        {/* Name */}
        <div>
          <label className="block text-xs text-gray-400 tracking-widest uppercase mb-1">
            Name
          </label>
          <input
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && canLog) handleSubmit(); }}
            maxLength={80}
            placeholder="e.g. Skipped workout"
            className="w-full bg-gray-800 text-white rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-red-700 placeholder-gray-600"
          />
        </div>

        {/* Previous habit chips */}
        {prevNames.length > 0 && (
          <div>
            <p className="text-xs text-gray-500 mb-2">Previous:</p>
            <div className="flex flex-wrap gap-2">
              {prevNames.map((item) => (
                <button
                  key={item.name}
                  onClick={() => selectPrev(item)}
                  className="px-3 py-1 rounded-full bg-gray-800 hover:bg-gray-700 text-gray-300 hover:text-white text-xs transition-colors"
                >
                  {item.name}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Weight */}
        <div>
          <label className="block text-xs text-gray-400 tracking-widests uppercase mb-1">
            Weight
          </label>
          <input
            type="number"
            min="1"
            value={weight}
            onChange={(e) => setWeight(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && canLog) handleSubmit(); }}
            className="w-full bg-gray-800 text-white rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-red-700"
          />
          <p className="text-gray-600 text-xs mt-1">
            Higher = more destructive to your journey.
          </p>
        </div>

        {/* Actions */}
        <div className="flex gap-3 pt-1">
          <button
            onClick={onClose}
            className="flex-1 py-2 rounded-lg border border-gray-700 text-gray-400 hover:text-white hover:border-gray-500 text-sm transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleSubmit}
            disabled={!canLog || saving}
            className="flex-1 py-2 rounded-lg bg-red-800 hover:bg-red-700 disabled:bg-gray-700 disabled:text-gray-500 disabled:cursor-not-allowed text-white font-semibold text-sm transition-colors"
          >
            {saving ? 'Logging…' : 'Log it'}
          </button>
        </div>
      </div>
    </div>
  );
}
