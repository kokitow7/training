import { pastFor, suggest, targetReps } from './calc';
import type { Slot } from './schedule';
import type { Exercise, ItemLog, Routine, Settings, Workout } from './types';

export function uid(): string {
  return crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

/** Nombre con el que se registra el ejercicio (el punto débil elegido o el del programa). */
export function displayName(ex: Exercise, settings: Settings): string {
  if (ex.kind === 'weak' && ex.slot) return settings.weakPoints[ex.slot] ?? ex.es;
  return ex.es;
}

export function newWorkout(routine: Routine, settings: Settings, slot: Slot, workouts: Workout[]): Workout {
  const items: ItemLog[] = slot.session.items.map((item, idx) => {
    const ex = routine.exercises[item.ex];
    const name = displayName(ex, settings);
    const past = pastFor(item.ex, name, workouts);
    const sug = suggest(item, ex, settings, past);
    const reps = targetReps(item.reps) ?? (item.reps.kind === 'time' ? item.reps.seconds ?? null : null);
    return {
      idx,
      ex: item.ex,
      name,
      sets: Array.from({ length: item.sets }, () => ({ w: sug?.w ?? null, reps, rpe: null, done: false })),
    };
  });
  return {
    id: uid(),
    routineId: routine.id,
    week: slot.week.week,
    key: slot.session.key,
    startedAt: new Date().toISOString(),
    finishedAt: null,
    items,
  };
}
