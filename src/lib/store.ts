import { useEffect, useState } from 'preact/hooks';
import * as DB from './db';
import type { Routine, Settings, Workout } from './types';

export interface AppState {
  ready: boolean;
  routine: Routine | null;
  settings: Settings;
  workouts: Workout[];
}

let state: AppState = { ready: false, routine: null, settings: DB.DEFAULT_SETTINGS, workouts: [] };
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
  const [routine, settings, workouts] = await Promise.all([DB.getRoutine(), DB.getSettings(), DB.listWorkouts()]);
  set({ ready: true, routine, settings, workouts });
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
