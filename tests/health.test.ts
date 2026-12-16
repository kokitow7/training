import { describe, expect, it } from 'vitest';
import { DEFAULT_BODY } from '../src/lib/db';
import {
  adaptive,
  currentWeight,
  deficitFor,
  energy,
  fullDays,
  hasData,
  mifflin,
  parseHealth,
  readiness,
  readMinutes,
  readNumber,
  targets,
  weightTrend,
} from '../src/lib/health';
import type { Body, HealthImport, WeightEntry } from '../src/lib/types';

const body = (b: Partial<Body> = {}): Body => ({ ...DEFAULT_BODY, ...b });
const imp = (h: Partial<HealthImport> = {}): HealthImport => ({
  at: '2026-12-16T07:00:00-05:00',
  raw: '',
  active: [],
  resting: [],
  steps: [],
  restingHR: [],
  sleepMin: null,
  weight: null,
  ...h,
});

describe('lectura de números del Atajo', () => {
  it('entiende unidades, comas y puntos', () => {
    expect(readNumber('523 kcal', 'active')).toBe(523);
    expect(readNumber('523,4 kcal', 'active')).toBe(523.4);
    expect(readNumber('58 lpm', 'restingHR')).toBe(58);
    expect(readNumber('80,5 kg', 'weight')).toBe(80.5);
  });
  it('distingue separador de miles y decimales por el rango posible', () => {
    expect(readNumber('1.795 kcal', 'resting')).toBe(1795);
    expect(readNumber('1,795', 'resting')).toBe(1795);
    expect(readNumber('1.234', 'active')).toBe(1234);
    expect(readNumber('523.456', 'active')).toBe(523.456);
    expect(readNumber('8.432 pasos', 'steps')).toBe(8432);
    expect(readNumber('8,432', 'steps')).toBe(8432);
    expect(readNumber('1 795 kcal', 'resting')).toBe(1795);
    expect(readNumber('1.795,5 kcal', 'resting')).toBe(1795.5);
  });
  it('convierte kJ y libras', () => {
    expect(readNumber('2.100 kJ', 'active')).toBeCloseTo(501.9, 1);
    expect(readNumber('176 lb', 'weight')).toBeCloseTo(79.83, 2);
  });
  it('descarta valores imposibles', () => {
    expect(readNumber('12 kcal', 'active')).toBeNull();
    expect(readNumber('300', 'restingHR')).toBeNull();
    expect(readNumber('sin datos', 'steps')).toBeNull();
  });
  it('lee duraciones en varios formatos', () => {
    expect(readMinutes('7 h 20 min')).toBe(440);
    expect(readMinutes('7:20')).toBe(440);
    expect(readMinutes('7,5 h')).toBe(450);
    expect(readMinutes('440 min')).toBe(440);
    expect(readMinutes('26400')).toBe(440);
    expect(readMinutes('7')).toBe(420);
  });
});

describe('texto del Atajo', () => {
  const text = [
    'ENTRENO',
    'activa: 410 kcal',
    '612,5 kcal',
    '580 kcal',
    '700 kcal',
    '655 kcal',
    '120 kcal',
    'reposo: 1.850 kcal',
    '1.861 kcal',
    '1.870 kcal',
    '1.866 kcal',
    '1.858 kcal',
    '600 kcal',
    'pasos: 3.120',
    '9.840',
    '8.410',
    '10.233',
    '7.990',
    '2.050',
    'fc: 56',
    '55',
    '57',
    '55',
    '63',
    'sueño: ',
  ].join('\n');

  it('lee listas por día con valores en las líneas siguientes', () => {
    const p = parseHealth(text)!;
    expect(p.active).toEqual([410, 612.5, 580, 700, 655, 120]);
    expect(p.resting).toEqual([1850, 1861, 1870, 1866, 1858, 600]);
    expect(p.steps).toEqual([3120, 9840, 8410, 10233, 7990, 2050]);
    expect(p.restingHR).toEqual([56, 55, 57, 55, 63]);
    expect(p.sleepMin).toBeNull();
    expect(hasData(p)).toBe(true);
  });
  it('acepta JSON con las mismas claves', () => {
    const p = parseHealth('{"activa":[500,"620 kcal"],"reposo":1800,"pasos":"9.000","fc":58,"peso":"80,4 kg"}')!;
    expect(p.active).toEqual([500, 620]);
    expect(p.resting).toEqual([1800]);
    expect(p.steps).toEqual([9000]);
    expect(p.weight).toBe(80.4);
  });
  it('suma el sueño sin contar el tiempo en cama ni despierto', () => {
    const p = parseHealth('sueño: Núcleo 3 h 10 min\nProfundo 1 h 5 min\nREM 1 h 30 min\nDespierto 20 min\nEn cama 7 h 30 min')!;
    expect(p.sleepMin).toBe(345);
  });
  it('no confunde otras claves con datos de Salud', () => {
    expect(parseHealth('hola, esto no es del Atajo')).toBeNull();
    const p = parseHealth('ENTRENO\nactiva: 500\notra: 900\n1000')!;
    expect(p.active).toEqual([500]);
    expect(hasData(parseHealth('activa:')!)).toBe(false);
  });
});

describe('gasto y objetivo del día', () => {
  it('quita el primer y el último día, que pueden estar incompletos', () => {
    expect(fullDays([1, 2, 3, 4])).toEqual([2, 3]);
    expect(fullDays([1, 2])).toEqual([]);
  });
  it('calcula el gasto en reposo con Mifflin-St Jeor', () => {
    const now = new Date('2026-12-16T12:00:00');
    expect(mifflin(body({ sex: 'm', height: 178, birthYear: 1996 }), 80, now)).toBe(1767.5);
    expect(mifflin(body({ sex: 'f', height: 165, birthYear: 1996 }), 60, now)).toBeCloseTo(1320.25, 2);
    expect(mifflin(body({ sex: 'm', height: 178 }), 80, now)).toBeNull();
  });
  it('usa Salud, luego el valor escrito, luego la fórmula', () => {
    const h = imp({ active: [100, 600, 500, 700, 50], resting: [900, 1800, 1850, 1900, 700] });
    const e1 = energy(body({ restingKcal: 1795 }), 80, h)!;
    expect(e1).toMatchObject({ restingFrom: 'salud', resting: 1850, activeFrom: 'salud', active: 600, days: 3, tdee: 2450 });
    const e2 = energy(body({ restingKcal: 1795 }), 80, imp({ active: [100, 600, 500, 700, 50] }))!;
    expect(e2).toMatchObject({ restingFrom: 'manual', resting: 1795, active: 600 });
    const e3 = energy(body({ sex: 'm', height: 178, birthYear: 1996 }), 80, null, new Date('2026-12-16T12:00:00'))!;
    expect(e3).toMatchObject({ restingFrom: 'formula', activeFrom: 'estimado' });
    expect(e3.tdee).toBeCloseTo(1767.5 * 1.5, 5);
    expect(energy(body({ restingKcal: 186 }), 80, null)).toBeNull();
  });
  it('limita el déficit a 500 kcal', () => {
    expect(deficitFor('moderate', 80)).toBe(440);
    expect(deficitFor('slow', 80)).toBe(220);
    expect(deficitFor('maintain', 80)).toBe(0);
    expect(deficitFor('moderate', 120)).toBe(500);
  });
  it('redondea el objetivo y la proteína, y no baja del gasto en reposo', () => {
    const h = imp({ active: [0, 600, 600, 600, 0], resting: [0, 1850, 1850, 1850, 0] });
    const t = targets(body({ goal: 'moderate', proteinPerKg: 2 }), 80, h)!;
    expect(t.deficit).toBe(440);
    expect(t.kcal).toBe(2000); // 2450 − 440 = 2010
    expect(t.protein).toBe(160);
    const low = targets(body({ goal: 'moderate', kcalAdjust: -500 }), 80, h)!;
    expect(low.kcal).toBe(1850);
    expect(low.floored).toBe(true);
    expect(targets(body({ restingKcal: 1795 }), null, null)).toBeNull();
  });
});

describe('peso y ajuste adaptativo', () => {
  const series = (days: number, start: number, perWeek: number, today = '2026-12-31'): WeightEntry[] =>
    Array.from({ length: days }, (_, i) => {
      const d = new Date(`${today}T12:00:00Z`);
      d.setUTCDate(d.getUTCDate() - (days - 1 - i));
      return { date: d.toISOString().slice(0, 10), kg: start + (perWeek / 7) * i };
    });

  it('usa la media de la última semana como peso actual', () => {
    const e = [
      { date: '2026-12-01', kg: 90 },
      { date: '2026-12-29', kg: 80 },
      { date: '2026-12-31', kg: 81 },
    ];
    expect(currentWeight(e, '2026-12-31', null)).toBe(80.5);
    expect(currentWeight([{ date: '2026-11-01', kg: 82 }], '2026-12-31', null)).toBe(82);
    expect(currentWeight([], '2026-12-31', 79)).toBe(79);
  });
  it('mide la tendencia semanal', () => {
    const t = weightTrend(series(21, 82, -0.5), '2026-12-31')!;
    expect(t.rate).toBeCloseTo(-0.5, 5);
    expect(t.span).toBe(20);
    expect(weightTrend(series(5, 82, -0.5), '2026-12-31')).toBeNull();
  });
  it('propone bajar calorías si el peso no baja al ritmo previsto', () => {
    const b = body({ goal: 'moderate' });
    const slow = weightTrend(series(21, 80, -0.1), '2026-12-31');
    expect(adaptive(b, 80, slow, '2026-12-31')).toMatchObject({ delta: -250 });
    const onTrack = weightTrend(series(21, 80, -0.38), '2026-12-31');
    expect(adaptive(b, 80, onTrack, '2026-12-31')).toBeNull();
    const fast = weightTrend(series(21, 80, -0.8), '2026-12-31');
    expect(adaptive(b, 80, fast, '2026-12-31')).toMatchObject({ delta: 250 });
    expect(adaptive({ ...b, adjustedOn: '2026-12-26' }, 80, slow, '2026-12-31')).toBeNull();
  });
});

describe('avisos antes de entrenar', () => {
  const now = new Date('2026-12-16T09:00:00-05:00');
  it('avisa con 6 horas de sueño o menos y con el pulso alto', () => {
    const r = readiness(imp({ sleepMin: 330, restingHR: [55, 56, 54, 55, 62] }), now);
    expect(r.sleepMin).toBe(330);
    expect(r.hr).toEqual({ latest: 62, base: 55 });
  });
  it('no avisa con datos normales ni con datos viejos', () => {
    expect(readiness(imp({ sleepMin: 450, restingHR: [55, 56, 54, 55, 57] }), now)).toEqual({});
    expect(readiness(imp({ at: '2026-12-14T07:00:00-05:00', sleepMin: 300 }), now)).toEqual({});
  });
});
