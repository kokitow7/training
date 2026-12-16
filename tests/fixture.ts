import type { Routine, Settings, Workout } from '../src/lib/types';
import { DEFAULT_SETTINGS } from '../src/lib/db';

// Rutina de ejemplo inventada para las pruebas (no es la del programa real).
export const routine: Routine = {
  id: 'test',
  title: 'Prueba',
  source: 'test',
  exercises: {
    squat: { es: 'Sentadilla', en: 'Squat', img: [], muscles: { quads: 1 }, subs: [], kind: 'barbell', lift: 'squat' },
    curl: { es: 'Curl', en: 'Curl', img: [], muscles: { biceps: 1 }, subs: [], kind: 'dumbbell' },
    fly21: { es: 'Aperturas', en: 'Fly', tech: '21s', img: [], muscles: { chest: 1 }, subs: [], kind: 'cable' },
    weak: { es: 'Punto débil', en: 'Weak', img: [], muscles: {}, subs: [], kind: 'weak', slot: 'upper' },
  },
  weeks: [1, 2].map((week) => ({
    week,
    wave: 1,
    sessions: (['L1', 'U1', 'L2', 'U2'] as const).map((key) => ({
      key,
      name: key,
      items: [
        { ex: 'squat', group: null, warmup: 3, sets: 3, reps: { text: '5', kind: 'fixed', min: 5, max: 5 }, pct: 0.75, rest: [180, 240], rpe: null, note: '' },
        { ex: 'curl', group: null, warmup: 0, sets: 3, reps: { text: '10', kind: 'fixed', min: 10, max: 10 }, pct: null, rest: [60, 120], rpe: { text: '8', min: 8, max: 8 }, note: '' },
        { ex: 'fly21', group: null, warmup: 0, sets: 2, reps: { text: '7/7/7', kind: 'parts', parts: [7, 7, 7], min: 21, max: 21 }, pct: null, rest: [60, 120], rpe: { text: '9', min: 9, max: 9 }, note: '' },
        { ex: 'weak', group: null, warmup: 0, sets: 3, reps: { text: '15-20', kind: 'range', min: 15, max: 20 }, pct: null, rest: [60, 120], rpe: { text: '9', min: 9, max: 9 }, note: '' },
      ],
    })),
  })),
  weakPoints: { upper: [{ part: 'Bíceps', options: ['Curl X'] }], lower: [] },
  warmup: { general: [], pyramid: [{ pct: null, reps: 15, label: 'Barra sola' }, { pct: 0.4, reps: 5 }, { pct: 0.6, reps: 3 }] },
};

export const settings: Settings = { ...DEFAULT_SETTINGS, oneRM: { squat: 100 } };

export function workout(partial: Partial<Workout>): Workout {
  return { id: 'w', routineId: 'test', week: 1, key: 'L1', startedAt: '2026-12-01T10:00:00.000Z', finishedAt: '2026-12-01T11:00:00.000Z', items: [], ...partial };
}
