import type { Routine, Session, SessionKey, Settings, Week, Workout } from './types';

export const KEYS: SessionKey[] = ['L1', 'U1', 'L2', 'U2'];

export interface Slot {
  week: Week;
  session: Session;
  index: number;
}

export function allSlots(routine: Routine): Slot[] {
  const out: Slot[] = [];
  for (const week of routine.weeks) {
    for (const key of KEYS) {
      const session = week.sessions.find((s) => s.key === key);
      if (session) out.push({ week, session, index: out.length });
    }
  }
  return out;
}

export function isDone(workouts: Workout[], week: number, key: SessionKey): boolean {
  return workouts.some((w) => w.week === week && w.key === key && w.finishedAt);
}

/** La primera sesión del programa que aún no está terminada. */
export function nextSlot(routine: Routine, workouts: Workout[]): Slot | null {
  return allSlots(routine).find((s) => !isDone(workouts, s.week.week, s.session.key)) ?? null;
}

export function doneCount(routine: Routine, workouts: Workout[]): number {
  return allSlots(routine).filter((s) => isDone(workouts, s.week.week, s.session.key)).length;
}

/** Sesión que toca en un día de la semana según el horario (o null si es descanso). */
export function keyForWeekday(settings: Settings, weekday: number): SessionKey | null {
  return (KEYS.find((k) => settings.schedule[k] === weekday) as SessionKey | undefined) ?? null;
}

export function findSlot(routine: Routine, week: number, key: SessionKey): Slot | null {
  return allSlots(routine).find((s) => s.week.week === week && s.session.key === key) ?? null;
}
