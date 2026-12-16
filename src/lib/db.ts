import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { Body, HealthImport, Routine, Settings, WeightEntry, Workout } from './types';

interface Schema extends DBSchema {
  kv: { key: string; value: unknown };
  workouts: { key: string; value: Workout; indexes: { startedAt: string } };
  weights: { key: string; value: WeightEntry };
}

let dbp: Promise<IDBPDatabase<Schema>> | null = null;

export function db(): Promise<IDBPDatabase<Schema>> {
  if (!dbp) {
    dbp = openDB<Schema>('entreno', 2, {
      upgrade(d, oldVersion) {
        if (oldVersion < 1) {
          d.createObjectStore('kv');
          const w = d.createObjectStore('workouts', { keyPath: 'id' });
          w.createIndex('startedAt', 'startedAt');
        }
        if (oldVersion < 2) d.createObjectStore('weights', { keyPath: 'date' });
      },
    });
  }
  return dbp;
}

export const DEFAULT_BODY: Body = {
  sex: null,
  birthYear: null,
  height: null,
  restingKcal: null,
  goal: 'moderate',
  proteinPerKg: 2,
  kcalAdjust: 0,
  adjustedOn: null,
};

export const DEFAULT_SETTINGS: Settings = {
  unit: 'kg',
  oneRM: {},
  weakPoints: { upper: null, lower: null },
  // martes Pierna 1, miércoles Torso 1, sábado Pierna 2, domingo Torso 2
  schedule: { L1: 2, U1: 3, L2: 6, U2: 0 },
  bodyWeight: null,
  sound: true,
  body: DEFAULT_BODY,
};

export async function getSettings(): Promise<Settings> {
  const s = (await (await db()).get('kv', 'settings')) as Partial<Settings> | undefined;
  return withDefaults(s);
}

function withDefaults(s: Partial<Settings> | undefined): Settings {
  return {
    ...DEFAULT_SETTINGS,
    ...s,
    oneRM: { ...s?.oneRM },
    weakPoints: { ...DEFAULT_SETTINGS.weakPoints, ...s?.weakPoints },
    schedule: { ...DEFAULT_SETTINGS.schedule, ...s?.schedule },
    body: { ...DEFAULT_BODY, ...s?.body },
  };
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

export async function listWeights(): Promise<WeightEntry[]> {
  return (await db()).getAll('weights');
}

export async function putWeight(e: WeightEntry): Promise<void> {
  await (await db()).put('weights', e);
}

export async function deleteWeight(date: string): Promise<void> {
  await (await db()).delete('weights', date);
}

export async function getHealthImport(): Promise<HealthImport | null> {
  return ((await (await db()).get('kv', 'health')) as HealthImport | undefined) ?? null;
}

export async function saveHealthImport(h: HealthImport): Promise<void> {
  await (await db()).put('kv', h, 'health');
}

export interface Backup {
  app: 'entreno';
  /** 1: ajustes y entrenamientos. 2: además, registros de peso. */
  version: 1 | 2;
  exportedAt: string;
  settings: Settings;
  workouts: Workout[];
  weights?: WeightEntry[];
}

export async function exportBackup(): Promise<Backup> {
  return {
    app: 'entreno',
    version: 2,
    exportedAt: new Date().toISOString(),
    settings: await getSettings(),
    workouts: await listWorkouts(),
    weights: await listWeights(),
  };
}

/** Importa un respaldo. Los entrenamientos y pesos con la misma clave se reemplazan; los demás se conservan. */
export async function importBackup(b: Backup): Promise<number> {
  if (b?.app !== 'entreno' || !Array.isArray(b.workouts)) throw new Error('El archivo no es un respaldo de Entreno');
  const d = await db();
  const tx = d.transaction(['kv', 'workouts', 'weights'], 'readwrite');
  await tx.objectStore('kv').put(withDefaults(b.settings), 'settings');
  for (const w of b.workouts) await tx.objectStore('workouts').put(w);
  for (const e of Array.isArray(b.weights) ? b.weights : []) await tx.objectStore('weights').put(e);
  await tx.done;
  return b.workouts.length;
}

export async function wipeAll(): Promise<void> {
  const d = await db();
  await d.clear('workouts');
  await d.clear('weights');
  await d.clear('kv');
}
