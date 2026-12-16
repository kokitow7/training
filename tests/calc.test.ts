import { describe, expect, it } from 'vitest';
import { e1rm, increment, isPR, loadFor, parseNum, pastFor, recordsFor, roundTo, suggest, warmupPyramid, workoutVolume } from '../src/lib/calc';
import { routine, settings, workout } from './fixture';

describe('1RM estimado', () => {
  it('usa Epley y cuenta las reps en reserva', () => {
    expect(e1rm(100, 5)).toBeCloseTo(116.67, 1);
    expect(e1rm(100, 5, 8)).toBeCloseTo(123.33, 1); // 5 reps + 2 en reserva
    expect(e1rm(100, 1, 10)).toBe(100);
  });
  it('no estima con series demasiado largas o vacías', () => {
    expect(e1rm(50, 20)).toBeNull();
    expect(e1rm(0, 5)).toBeNull();
  });
  it('loadFor es el inverso de e1rm', () => {
    const rm = e1rm(80, 8, 8)!;
    expect(loadFor(rm, 8, 8)).toBeCloseTo(80, 6);
  });
});

describe('redondeo y números', () => {
  it('redondea al disco más cercano', () => {
    expect(roundTo(73.4, 2.5)).toBe(72.5);
    expect(roundTo(74, 2.5)).toBe(75);
    expect(increment('dumbbell', 'kg')).toBe(2);
    expect(increment('barbell', 'lb')).toBe(5);
  });
  it('acepta coma decimal', () => {
    expect(parseNum('62,5')).toBe(62.5);
    expect(parseNum(' 80 ')).toBe(80);
    expect(parseNum('')).toBeNull();
    expect(parseNum('abc')).toBeNull();
  });
});

const squat = routine.weeks[0].sessions[0].items[0];
const curl = routine.weeks[0].sessions[0].items[1];
const fly = routine.weeks[0].sessions[0].items[2];

describe('sugerencias de peso', () => {
  it('calcula el % del 1RM en los ejercicios principales', () => {
    const s = suggest(squat, routine.exercises.squat, settings, []);
    expect(s?.w).toBe(75);
    expect(s?.reason).toContain('75');
  });
  it('sin 1RM ni historial no sugiere nada', () => {
    expect(suggest(squat, routine.exercises.squat, { ...settings, oneRM: {} }, [])).toBeNull();
    expect(suggest(curl, routine.exercises.curl, settings, [])).toBeNull();
  });
  it('sube el peso si la última vez fue más fácil que el RPE objetivo', () => {
    const past = [{ date: '2026-12-01', sets: [{ w: 30, reps: 10, rpe: 6, done: true }] }];
    const s = suggest(curl, routine.exercises.curl, settings, past)!;
    expect(s.w).toBeGreaterThan(30);
    expect(s.w).toBeLessThanOrEqual(33); // nunca más de un 10 % de subida
  });
  it('con mancuernas ligeras no salta más de lo razonable', () => {
    const past = [{ date: '2026-12-01', sets: [{ w: 12, reps: 10, rpe: 6, done: true }] }];
    expect(suggest(curl, routine.exercises.curl, settings, past)!.w).toBe(12);
  });
  it('baja el peso si la última vez fue más dura', () => {
    const past = [{ date: '2026-12-01', sets: [{ w: 14, reps: 8, rpe: 10, done: true }] }];
    const s = suggest(curl, routine.exercises.curl, settings, past)!;
    expect(s.w).toBeLessThan(14);
  });
  it('en series de varias partes usa progresión doble', () => {
    const ok = [{ date: 'x', sets: [{ w: 10, reps: 21, rpe: 9, done: true }, { w: 10, reps: 21, rpe: 9, done: true }] }];
    expect(suggest(fly, routine.exercises.fly21, settings, ok)!.w).toBe(12.5);
    const short = [{ date: 'x', sets: [{ w: 10, reps: 18, rpe: 10, done: true }, { w: 10, reps: 15, rpe: 10, done: true }] }];
    expect(suggest(fly, routine.exercises.fly21, settings, short)!.w).toBe(10);
  });
});

describe('historial y récords', () => {
  const w1 = workout({ id: 'a', startedAt: '2026-12-01T10:00:00Z', items: [{ idx: 1, ex: 'curl', name: 'Curl', sets: [{ w: 12, reps: 10, rpe: 8, done: true }, { w: 12, reps: 9, rpe: 9, done: true }, { w: 12, reps: 0, rpe: null, done: false }] }] });
  const w2 = workout({ id: 'b', startedAt: '2026-12-08T10:00:00Z', items: [{ idx: 1, ex: 'curl', name: 'Curl', sets: [{ w: 14, reps: 10, rpe: 8, done: true }] }] });
  const swapped = workout({ id: 'c', startedAt: '2026-12-09T10:00:00Z', items: [{ idx: 1, ex: 'curl', name: 'Curl predicador', sets: [{ w: 30, reps: 10, rpe: 8, done: true }] }] });

  it('pastFor ordena de más reciente a más antiguo y separa sustituciones', () => {
    const p = pastFor('curl', 'Curl', [w1, w2, swapped]);
    expect(p.map((x) => x.sets[0].w)).toEqual([14, 12]);
    expect(p[1].sets).toHaveLength(2);
  });
  it('recordsFor encuentra el mejor 1RM y la serie más pesada', () => {
    const r = recordsFor('curl', 'Curl', [w1, w2, swapped]);
    expect(r.heaviest).toMatchObject({ w: 14, reps: 10 });
    expect(r.sessions).toBe(2);
    expect(r.e1rm).toBeCloseTo(14 * (1 + 12 / 30), 6);
  });
  it('isPR detecta un récord nuevo', () => {
    const prev = recordsFor('curl', 'Curl', [w1]);
    expect(isPR({ w: 14, reps: 10, rpe: 8, done: true }, prev)).toBe(true);
    expect(isPR({ w: 10, reps: 10, rpe: 8, done: true }, prev)).toBe(false);
  });
  it('workoutVolume suma solo las series hechas', () => {
    expect(workoutVolume(w1)).toBe(12 * 10 + 12 * 9);
  });
});

describe('calentamiento', () => {
  it('calcula la pirámide sobre el 1RM y nunca baja de la barra sola', () => {
    const p = warmupPyramid(routine.warmup.pyramid, 100, 'kg');
    expect(p.map((x) => x.label)).toEqual(['Barra sola', '40 kg', '60 kg']);
    expect(warmupPyramid([{ pct: 0.1, reps: 5 }], 100, 'kg')[0].label).toBe('20 kg');
  });
});
