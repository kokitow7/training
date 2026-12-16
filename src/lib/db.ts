import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { Routine, Settings, Workout } from './types';

interface Schema extends DBSchema {
  kv: { key: string; value: unknown };
  workouts: { key: string; value: Workout; indexes: { startedAt: string } };
}

let dbp: Promise<IDBPDatabase<Schema>> | null = null;

export function db(): Promise<IDBPDatabase<Schema>> {
  if (!dbp) {
    dbp = openDB<Schema>('entreno', 1, {
      upgrade(d) {
        d.createObjectStore('kv');
        const w = d.createObjectStore('workouts', { keyPath: 'id' });
        w.createIndex('startedAt', 'startedAt');
      },
    });
  }
  return dbp;
}

export const DEFAULT_SETTINGS: Settings = {
  unit: 'kg',
  oneRM: {},
  weakPoints: { upper: null, lower: null },
  // martes Pierna 1, miércoles Torso 1, sábado Pierna 2, domingo Torso 2
  schedule: { L1: 2, U1: 3, L2: 6, U2: 0 },
  bodyWeight: null,
  sound: true,
};

export async function getSettings(): Promise<Settings> {
  const s = (await (await db()).get('kv', 'settings')) as Partial<Settings> | undefined;
  return { ...DEFAULT_SETTINGS, ...s, oneRM: { ...s?.oneRM }, weakPoints: { ...DEFAULT_SETTINGS.weakPoints, ...s?.weakPoints }, schedule: { ...DEFAULT_SETTINGS.schedule, ...s?.schedule } };
}

export async function saveSettings(s: Settings): Promise<void> {
  await (await db()).put('kv', s, 'settings');
}

export async function getRoutine(): Promise<Routine | null> {
  return ((await (await db()).get('kv', 'routine')) as Routine | undefined) ?? null;
}

export async function saveRoutine(r: Routine): Promise<void> {
  await (await db()).put('kv', r, 'routine');
}

export async function listWorkouts(): Promise<Workout[]> {
  return (await db()).getAll('workouts');
}

export async function putWorkout(w: Workout): Promise<void> {
  await (await db()).put('workouts', w);
}

export async function deleteWorkout(id: string): Promise<void> {
  await (await db()).delete('workouts', id);
}

export interface Backup {
  app: 'entreno';
  version: 1;
  exportedAt: string;
  settings: Settings;
  workouts: Workout[];
}

export async function exportBackup(): Promise<Backup> {
  return { app: 'entreno', version: 1, exportedAt: new Date().toISOString(), settings: await getSettings(), workouts: await listWorkouts() };
}

/** Importa un respaldo. Los entrenamientos con el mismo id se reemplazan; los demás se conservan. */
export async function importBackup(b: Backup): Promise<number> {
  if (b?.app !== 'entreno' || !Array.isArray(b.workouts)) throw new Error('El archivo no es un respaldo de Entreno');
  const d = await db();
  const tx = d.transaction(['kv', 'workouts'], 'readwrite');
  await tx.objectStore('kv').put({ ...DEFAULT_SETTINGS, ...b.settings }, 'settings');
  for (const w of b.workouts) await tx.objectStore('workouts').put(w);
  await tx.done;
  return b.workouts.length;
}

export async function wipeAll(): Promise<void> {
  const d = await db();
  await d.clear('workouts');
  await d.clear('kv');
}
