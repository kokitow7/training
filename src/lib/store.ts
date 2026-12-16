import { useEffect, useState } from 'preact/hooks';
import * as DB from './db';
import type { Body, HealthImport, Routine, Settings, WeightEntry, Workout } from './types';

export interface AppState {
  ready: boolean;
  routine: Routine | null;
  settings: Settings;
  workouts: Workout[];
  weights: WeightEntry[];
  health: HealthImport | null;
}

let state: AppState = { ready: false, routine: null, settings: DB.DEFAULT_SETTINGS, workouts: [], weights: [], health: null };
const listeners = new Set<() => void>();

function set(patch: Partial<AppState>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}

export function getState(): AppState {
  return state;
}

export function useApp(): AppState {
  const [, force] = useState(0);
  useEffect(() => {
    const l = () => force((n) => n + 1);
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  }, []);
  return state;
}

export async function load() {
  const [routine, settings, workouts, weights, health] = await Promise.all([
    DB.getRoutine(),
    DB.getSettings(),
    DB.listWorkouts(),
    DB.listWeights(),
    DB.getHealthImport(),
  ]);
  set({ ready: true, routine, settings, workouts, weights, health });
}

export async function setRoutine(r: Routine) {
  await DB.saveRoutine(r);
  set({ routine: r });
}

export async function updateSettings(patch: Partial<Settings>) {
  const s = { ...state.settings, ...patch };
  set({ settings: s });
  await DB.saveSettings(s);
}

export async function updateBody(patch: Partial<Body>) {
  await updateSettings({ body: { ...state.settings.body, ...patch } });
}

/** Guarda (o borra, con kg null) el peso de un día. */
export async function saveWeight(date: string, kg: number | null) {
  const others = state.weights.filter((e) => e.date !== date);
  if (kg == null) {
    set({ weights: others });
    await DB.deleteWeight(date);
    return;
  }
  set({ weights: [...others, { date, kg }].sort((a, b) => a.date.localeCompare(b.date)) });
  await DB.putWeight({ date, kg });
}

export async function setHealthImport(h: HealthImport) {
  set({ health: h });
  await DB.saveHealthImport(h);
}

export async function saveWorkout(w: Workout) {
  const others = state.workouts.filter((x) => x.id !== w.id);
  set({ workouts: [...others, w] });
  await DB.putWorkout(w);
}

export async function removeWorkout(id: string) {
  set({ workouts: state.workouts.filter((x) => x.id !== id) });
  await DB.deleteWorkout(id);
}

export function activeWorkout(): Workout | null {
  return state.workouts.find((w) => !w.finishedAt) ?? null;
}

export async function reloadAll() {
  await load();
}
