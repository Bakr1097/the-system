'use client';

import { useEffect, useRef, useState } from 'react';
import {
  initDB,
  getDimensions,
  getTasks,
  addTask,
  updateTask,
  deleteTask,
  updateDimension,
} from '@/lib/db';
import type { Dimension, Task } from '@/lib/types';
import BottomNav from '@/components/BottomNav';

// ─── Types ────────────────────────────────────────────────────────────────────

type ModalState =
  | { mode: 'add'; dimensionId: string }
  | { mode: 'edit'; task: Task };

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function ManagePage() {
  const [dimensions, setDimensions] = useState<Dimension[]>([]);
  const [tasks, setTasks]           = useState<Task[]>([]);
  const [loading, setLoading]       = useState(true);

  // Dimension rename
  const [renamingId,    setRenamingId]    = useState<string | null>(null);
  const [renameValue,   setRenameValue]   = useState('');
  const renameInputRef = useRef<HTMLInputElement>(null);

  // Task modal
  const [modal,        setModal]        = useState<ModalState | null>(null);
  const [modalName,    setModalName]    = useState('');
  const [modalXP,      setModalXP]      = useState('50');
  const [modalDimId,   setModalDimId]   = useState('');
  const [saving,       setSaving]       = useState(false);

  // ── Data loading ────────────────────────────────────────────────────────────

  async function loadData() {
    await initDB();
    const [dims, allTasks] = await Promise.all([getDimensions(), getTasks()]);
    setDimensions(dims);
    setTasks(allTasks);
    setLoading(false);
  }

  useEffect(() => { loadData(); }, []);

  // ── Dimension rename ────────────────────────────────────────────────────────

  function startRename(dim: Dimension) {
    setRenamingId(dim.id);
    setRenameValue(dim.name);
    // focus handled by autoFocus on the input
  }

  async function commitRename(id: string) {
    const trimmed = renameValue.trim();
    if (!trimmed) { cancelRename(); return; }
    await updateDimension(id, trimmed);
    setRenamingId(null);
    setDimensions(await getDimensions());
  }

  function cancelRename() {
    setRenamingId(null);
  }

  // ── Task modal ──────────────────────────────────────────────────────────────

  function openAdd(dimensionId: string) {
    setModal({ mode: 'add', dimensionId });
    setModalName('');
    setModalXP('50');
    setModalDimId(dimensionId);
  }

  function openEdit(task: Task) {
    setModal({ mode: 'edit', task });
    setModalName(task.name);
    setModalXP(String(task.xpValue));
    setModalDimId(task.dimensionId);
  }

  function closeModal() {
    if (saving) return;
    setModal(null);
  }

  const canSave =
    modalName.trim().length > 0 &&
    Number.isInteger(Number(modalXP)) &&
    Number(modalXP) >= 1;

  async function handleSave() {
    if (!canSave || saving) return;
    const name = modalName.trim();
    const xp   = parseInt(modalXP, 10);
    setSaving(true);
    if (modal?.mode === 'add') {
      await addTask({ name, xpValue: xp, dimensionId: modalDimId });
    } else if (modal?.mode === 'edit') {
      await updateTask(modal.task.id, { name, xpValue: xp, dimensionId: modalDimId });
    }
    setTasks(await getTasks());
    setSaving(false);
    setModal(null);
  }

  async function handleDelete(id: string) {
    if (!window.confirm('Delete this task and all its completion history?')) return;
    await deleteTask(id);
    setTasks(await getTasks());
  }

  // ── Render ──────────────────────────────────────────────────────────────────

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p className="text-gray-500 text-sm tracking-widest uppercase">Loading…</p>
      </div>
    );
  }

  return (
    <>
      <main className="min-h-screen pb-28 px-4 pt-6 max-w-lg mx-auto">
        <h1 className="text-xl font-bold text-white mb-8">Manage</h1>

        {/* ── Rename dimensions ── */}
        <section className="mb-10">
          <h2 className="text-xs text-gray-500 tracking-widest uppercase mb-3">
            Dimensions
          </h2>
          <div className="space-y-2">
            {dimensions.map((dim) =>
              renamingId === dim.id ? (
                <div key={dim.id} className="flex items-center gap-2 bg-gray-900 rounded-lg px-4 py-3">
                  <input
                    autoFocus
                    ref={renameInputRef}
                    value={renameValue}
                    onChange={(e) => setRenameValue(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter')  commitRename(dim.id);
                      if (e.key === 'Escape') cancelRename();
                    }}
                    maxLength={32}
                    className="flex-1 bg-gray-800 text-white rounded px-2 py-1 text-sm focus:outline-none focus:ring-1 focus:ring-amber-500"
                  />
                  <button
                    onClick={() => commitRename(dim.id)}
                    className="text-amber-400 text-sm font-semibold hover:text-amber-300 transition-colors"
                  >
                    Save
                  </button>
                  <button
                    onClick={cancelRename}
                    className="text-gray-500 text-sm hover:text-gray-300 transition-colors"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <div key={dim.id} className="flex items-center gap-3 bg-gray-900 rounded-lg px-4 py-3">
                  <span className="flex-1 text-white text-sm font-medium">{dim.name}</span>
                  <button
                    onClick={() => startRename(dim)}
                    aria-label={`Rename ${dim.name}`}
                    className="text-gray-500 hover:text-amber-400 text-base transition-colors px-1"
                  >
                    ✎
                  </button>
                </div>
              )
            )}
          </div>
        </section>

        {/* ── Tasks by dimension ── */}
        <section>
          <h2 className="text-xs text-gray-500 tracking-widest uppercase mb-3">Tasks</h2>
          <div className="space-y-8">
            {dimensions.map((dim) => {
              const dimTasks = tasks.filter((t) => t.dimensionId === dim.id && !t.oneTime);
              return (
                <div key={dim.id}>
                  <h3 className="text-amber-400 text-xs font-semibold tracking-widest uppercase mb-2">
                    {dim.name}
                  </h3>

                  <div className="space-y-1 mb-2">
                    {dimTasks.length === 0 && (
                      <p className="text-gray-600 text-xs px-1 py-1">No tasks yet.</p>
                    )}
                    {dimTasks.map((task) => (
                      <div
                        key={task.id}
                        className="flex items-center gap-2 bg-gray-900 rounded-lg px-4 py-3"
                      >
                        <span className="flex-1 text-white text-sm">{task.name}</span>
                        <span className="text-gray-500 text-xs tabular-nums">
                          {task.xpValue} XP
                        </span>
                        <button
                          onClick={() => openEdit(task)}
                          aria-label={`Edit ${task.name}`}
                          className="text-gray-500 hover:text-amber-400 text-base transition-colors px-1"
                        >
                          ✎
                        </button>
                        <button
                          onClick={() => handleDelete(task.id)}
                          aria-label={`Delete ${task.name}`}
                          className="text-gray-600 hover:text-red-400 text-base transition-colors px-1"
                        >
                          ✕
                        </button>
                      </div>
                    ))}
                  </div>

                  <button
                    onClick={() => openAdd(dim.id)}
                    className="w-full py-2 rounded-lg border border-dashed border-gray-700 hover:border-amber-600 text-gray-500 hover:text-amber-400 text-sm transition-colors"
                  >
                    + Add task
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      </main>

      <BottomNav />

      {/* ── Task modal ── */}
      {modal && (
        <TaskModal
          mode={modal.mode}
          name={modalName}
          xp={modalXP}
          dimensionId={modalDimId}
          dimensions={dimensions}
          canSave={canSave}
          saving={saving}
          onNameChange={setModalName}
          onXPChange={setModalXP}
          onDimensionChange={setModalDimId}
          onSave={handleSave}
          onClose={closeModal}
        />
      )}
    </>
  );
}

// ─── Task modal ───────────────────────────────────────────────────────────────

function TaskModal({
  mode,
  name,
  xp,
  dimensionId,
  dimensions,
  canSave,
  saving,
  onNameChange,
  onXPChange,
  onDimensionChange,
  onSave,
  onClose,
}: {
  mode: 'add' | 'edit';
  name: string;
  xp: string;
  dimensionId: string;
  dimensions: Dimension[];
  canSave: boolean;
  saving: boolean;
  onNameChange: (v: string) => void;
  onXPChange: (v: string) => void;
  onDimensionChange: (v: string) => void;
  onSave: () => void;
  onClose: () => void;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 px-4 pb-4 sm:pb-0"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="w-full max-w-sm bg-gray-900 rounded-2xl p-6 space-y-5">
        <h2 className="text-white font-semibold text-base">
          {mode === 'add' ? 'Add Task' : 'Edit Task'}
        </h2>

        {/* Name */}
        <div>
          <label className="block text-xs text-gray-400 tracking-widest uppercase mb-1">
            Name
          </label>
          <input
            autoFocus
            value={name}
            onChange={(e) => onNameChange(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && canSave) onSave(); }}
            maxLength={80}
            placeholder="e.g. Read for 20 minutes"
            className="w-full bg-gray-800 text-white rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-amber-500 placeholder-gray-600"
          />
        </div>

        {/* Dimension */}
        <div>
          <label className="block text-xs text-gray-400 tracking-widest uppercase mb-1">
            Dimension
          </label>
          <select
            value={dimensionId}
            onChange={(e) => onDimensionChange(e.target.value)}
            className="w-full bg-gray-800 text-white rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-amber-500"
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
            onChange={(e) => onXPChange(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && canSave) onSave(); }}
            className="w-full bg-gray-800 text-white rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-amber-500"
          />
          <p className="text-gray-600 text-xs mt-1">
            Default 50 — higher for harder or more impactful tasks.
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
            onClick={onSave}
            disabled={!canSave || saving}
            className="flex-1 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:bg-gray-700 disabled:text-gray-500 disabled:cursor-not-allowed text-gray-950 font-semibold text-sm transition-colors"
          >
            {saving ? 'Saving…' : 'Save'}
          </button>
        </div>
      </div>
    </div>
  );
}
