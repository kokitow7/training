import { describe, expect, it } from 'vitest';
import { allSlots, doneCount, findSlot, keyForWeekday, nextSlot } from '../src/lib/schedule';
import { newWorkout, displayName } from '../src/lib/workout';
import { routine, settings, workout } from './fixture';

describe('programa', () => {
  it('ordena las sesiones semana a semana', () => {
    const s = allSlots(routine);
    expect(s).toHaveLength(8);
    expect(s.map((x) => `${x.week.week}${x.session.key}`).slice(0, 5)).toEqual(['1L1', '1U1', '1L2', '1U2', '2L1']);
  });
  it('la siguiente sesión es la primera sin terminar', () => {
    const done = [workout({ week: 1, key: 'L1' }), workout({ id: 'x', week: 1, key: 'U1', finishedAt: null })];
    expect(nextSlot(routine, done)?.session.key).toBe('U1');
    expect(doneCount(routine, done)).toBe(1);
  });
  it('asigna las sesiones a los días: martes, miércoles, sábado y domingo', () => {
    expect(keyForWeekday(settings, 2)).toBe('L1');
    expect(keyForWeekday(settings, 3)).toBe('U1');
    expect(keyForWeekday(settings, 6)).toBe('L2');
    expect(keyForWeekday(settings, 0)).toBe('U2');
    expect(keyForWeekday(settings, 1)).toBeNull();
  });
});

describe('nuevo entrenamiento', () => {
  it('rellena peso y reps sugeridos', () => {
    const slot = findSlot(routine, 1, 'L1')!;
    const w = newWorkout(routine, settings, slot, []);
    expect(w.items).toHaveLength(4);
    expect(w.items[0].sets).toHaveLength(3);
    expect(w.items[0].sets[0]).toMatchObject({ w: 75, reps: 5, done: false });
    expect(w.items[1].sets[0].w).toBeNull();
    expect(w.finishedAt).toBeNull();
  });
  it('usa el punto débil elegido como nombre', () => {
    expect(displayName(routine.exercises.weak, settings)).toBe('Punto débil');
    expect(displayName(routine.exercises.weak, { ...settings, weakPoints: { upper: 'Curl X', lower: null } })).toBe('Curl X');
  });
});
