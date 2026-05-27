import { openDB, DBSchema, IDBPDatabase } from 'idb';
import type { Dimension, Task, TaskCompletion, BadHabitEvent, AppMeta } from './types';
import { DIMENSION_IDS } from './types';

const DB_NAME = 'life-rpg';
const DB_VERSION = 1;

// Internal record type — adds the keyPath field idb needs for the appMeta store
type AppMetaRecord = AppMeta & { id: string };

interface LifeRPGDB extends DBSchema {
  dimensions: {
    key: string;
    value: Dimension;
    indexes: { 'by-order': number };
  };
  tasks: {
    key: string;
    value: Task;
    indexes: { 'by-dimension': string };
  };
  taskCompletions: {
    key: string;
    value: TaskCompletion;
    indexes: { 'by-task': string; 'by-date': string };
  };
  badHabitEvents: {
    key: string;
    value: BadHabitEvent;
    indexes: { 'by-date': string; 'by-name': string };
  };
  appMeta: {
    key: string;
    value: AppMetaRecord;
  };
}

const DEFAULT_DIMENSIONS: Dimension[] = [
  { id: DIMENSION_IDS.SPIRITUAL,    name: 'Spiritual',     order: 0 },
  { id: DIMENSION_IDS.PHYSICAL,     name: 'Physical',      order: 1 },
  { id: DIMENSION_IDS.PROFESSIONAL, name: 'Professional',  order: 2 },
  { id: DIMENSION_IDS.SOCIAL,       name: 'Social',        order: 3 },
];

let _dbPromise: Promise<IDBPDatabase<LifeRPGDB>> | null = null;

function getDB(): Promise<IDBPDatabase<LifeRPGDB>> {
  if (typeof window === 'undefined') {
    throw new Error('IndexedDB is only available in the browser');
  }
  if (!_dbPromise) {
    _dbPromise = openDB<LifeRPGDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        const dimStore = db.createObjectStore('dimensions', { keyPath: 'id' });
        dimStore.createIndex('by-order', 'order');

        const taskStore = db.createObjectStore('tasks', { keyPath: 'id' });
        taskStore.createIndex('by-dimension', 'dimensionId');

        const completionStore = db.createObjectStore('taskCompletions', { keyPath: 'id' });
        completionStore.createIndex('by-task', 'taskId');
        completionStore.createIndex('by-date', 'date');

        const badHabitStore = db.createObjectStore('badHabitEvents', { keyPath: 'id' });
        badHabitStore.createIndex('by-date', 'date');
        badHabitStore.createIndex('by-name', 'name');

        db.createObjectStore('appMeta', { keyPath: 'id' });
      },
    });
  }
  return _dbPromise;
}

// ─── Init & seed ──────────────────────────────────────────────────────────────

export async function initDB(): Promise<void> {
  const db = await getDB();
  const existing = await db.get('appMeta', 'meta');
  if (existing) return; // already seeded

  const today = new Date().toISOString().split('T')[0];
  const tx = db.transaction(['dimensions', 'appMeta'], 'readwrite');

  for (const dim of DEFAULT_DIMENSIONS) {
    void tx.objectStore('dimensions').put(dim);
  }

  const initialMeta: AppMetaRecord = {
    id: 'meta',
    startDate: today,
    baseline: {},
    badHabitDisplayMode: 'destruction',
  };
  void tx.objectStore('appMeta').put(initialMeta);
  await tx.done;
}

// ─── AppMeta ──────────────────────────────────────────────────────────────────

export async function getAppMeta(): Promise<AppMeta> {
  const db = await getDB();
  const record = await db.get('appMeta', 'meta');
  if (!record) throw new Error('DB not initialized — call initDB() first');
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { id: _id, ...meta } = record;
  return meta;
}

export async function updateAppMeta(updates: Partial<AppMeta>): Promise<void> {
  const db = await getDB();
  const record = await db.get('appMeta', 'meta');
  if (!record) throw new Error('DB not initialized');
  const updated: AppMetaRecord = { ...record, ...updates, id: 'meta' };
  await db.put('appMeta', updated);
}

// ─── Dimensions ───────────────────────────────────────────────────────────────

export async function getDimensions(): Promise<Dimension[]> {
  const db = await getDB();
  return db.getAllFromIndex('dimensions', 'by-order');
}

export async function updateDimension(id: string, name: string): Promise<void> {
  const db = await getDB();
  const dim = await db.get('dimensions', id);
  if (!dim) throw new Error(`Dimension ${id} not found`);
  await db.put('dimensions', { ...dim, name });
}

// ─── Tasks ────────────────────────────────────────────────────────────────────

export async function getTasks(): Promise<Task[]> {
  const db = await getDB();
  return db.getAll('tasks');
}

export async function getTasksByDimension(dimensionId: string): Promise<Task[]> {
  const db = await getDB();
  return db.getAllFromIndex('tasks', 'by-dimension', dimensionId);
}

export async function addTask(
  task: Omit<Task, 'id' | 'createdAt' | 'goalId'>
): Promise<Task> {
  const db = await getDB();
  const newTask: Task = {
    oneTime: false, // default; caller sets true for side quests
    ...task,
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
    goalId: null,
  };
  await db.put('tasks', newTask);
  return newTask;
}

export async function updateTask(
  id: string,
  updates: Partial<Pick<Task, 'name' | 'xpValue' | 'dimensionId'>>
): Promise<void> {
  const db = await getDB();
  const task = await db.get('tasks', id);
  if (!task) throw new Error(`Task ${id} not found`);
  await db.put('tasks', { ...task, ...updates });
}

export async function deleteTask(id: string): Promise<void> {
  const db = await getDB();
  // Read completions outside the write transaction (safe for single-user local app)
  const completions = await db.getAllFromIndex('taskCompletions', 'by-task', id);
  const tx = db.transaction(['tasks', 'taskCompletions'], 'readwrite');
  void tx.objectStore('tasks').delete(id);
  for (const c of completions) {
    void tx.objectStore('taskCompletions').delete(c.id);
  }
  await tx.done;
}

// ─── Task Completions ─────────────────────────────────────────────────────────

export async function getCompletions(): Promise<TaskCompletion[]> {
  const db = await getDB();
  return db.getAll('taskCompletions');
}

export async function getCompletionsByDate(date: string): Promise<TaskCompletion[]> {
  const db = await getDB();
  return db.getAllFromIndex('taskCompletions', 'by-date', date);
}

export async function addCompletion(
  taskId: string,
  date: string,
  xpEarned: number
): Promise<TaskCompletion> {
  const db = await getDB();
  const completion: TaskCompletion = {
    id: crypto.randomUUID(),
    taskId,
    date,
    completedAt: new Date().toISOString(),
    xpEarned,
  };
  await db.put('taskCompletions', completion);
  return completion;
}

export async function removeCompletion(id: string): Promise<void> {
  const db = await getDB();
  await db.delete('taskCompletions', id);
}

// ─── Bad Habit Events ─────────────────────────────────────────────────────────

export async function getBadHabitEvents(): Promise<BadHabitEvent[]> {
  const db = await getDB();
  return db.getAll('badHabitEvents');
}

export async function getBadHabitEventsByDate(date: string): Promise<BadHabitEvent[]> {
  const db = await getDB();
  return db.getAllFromIndex('badHabitEvents', 'by-date', date);
}

export async function addBadHabitEvent(
  name: string,
  date: string,
  weight: number
): Promise<BadHabitEvent> {
  const db = await getDB();
  const event: BadHabitEvent = {
    id: crypto.randomUUID(),
    name,
    date,
    loggedAt: new Date().toISOString(),
    weight,
  };
  await db.put('badHabitEvents', event);
  return event;
}

// Returns unique bad habit names with the weight from the most recent occurrence
export async function getUniqueBadHabitNames(): Promise<{ name: string; lastWeight: number }[]> {
  const db = await getDB();
  const all = await db.getAll('badHabitEvents');
  const map = new Map<string, { name: string; lastWeight: number; lastLogged: string }>();
  for (const e of all) {
    const existing = map.get(e.name);
    if (!existing || e.loggedAt > existing.lastLogged) {
      map.set(e.name, { name: e.name, lastWeight: e.weight, lastLogged: e.loggedAt });
    }
  }
  return Array.from(map.values()).map(({ name, lastWeight }) => ({ name, lastWeight }));
}
