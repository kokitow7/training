import type { Body, Goal, HealthImport, WeightEntry } from './types';

/** Aproximación clásica: bajar 1 kg de peso equivale a unas 7.700 kcal de déficit acumulado. */
export const KCAL_PER_KG = 7700;
/** Factor de actividad que se usa cuando Salud no trae el gasto activo (trabajo sentado y 4 días de pesas). */
export const PAL = 1.5;
/** Menos de esto se considera poco sueño (Craven et al., 2022). */
export const SHORT_SLEEP_MIN = 360;

type Metric = 'active' | 'resting' | 'steps' | 'restingHR' | 'sleep' | 'weight';
type NumMetric = Exclude<Metric, 'sleep'>;

/** Valores posibles por día. Fuera de estos rangos el dato se descarta. */
const RANGES: Record<NumMetric, { lo: number; hi: number; int?: boolean }> = {
  active: { lo: 30, hi: 6000 },
  resting: { lo: 500, hi: 5000 },
  steps: { lo: 0, hi: 100000, int: true },
  restingHR: { lo: 25, hi: 150 },
  weight: { lo: 30, hi: 300 },
};

const plain = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim();

function keyOf(label: string): Metric | null {
  const k = plain(label);
  if (/^(energia )?activ|^active/.test(k)) return 'active';
  if (/^(fc|pulso|frecuencia|resting ?hr|heart)/.test(k)) return 'restingHR';
  if (/reposo|basal|^resting/.test(k)) return 'resting';
  if (/^(pasos|steps)/.test(k)) return 'steps';
  if (/^(sueno|dormi|sleep)/.test(k)) return 'sleep';
  if (/^(peso|weight|masa)/.test(k)) return 'weight';
  return null;
}

/**
 * Lee un número escrito como lo deja el iPhone: «523 kcal», «1.795», «1,795», «523,4».
 * Cuando el separador es ambiguo (miles o decimales) elige la lectura que cae en un rango posible.
 */
export function readNumber(text: string, metric: NumMetric): number | null {
  const m = text.match(/\d[\d.,   ]*\d|\d/);
  if (!m) return null;
  const t = m[0].replace(/[   ]/g, '');
  const candidates: number[] = [];
  const dot = t.includes('.');
  const comma = t.includes(',');
  if (dot && comma) {
    const dec = t.lastIndexOf('.') > t.lastIndexOf(',') ? '.' : ',';
    candidates.push(Number(t.split(dec === '.' ? ',' : '.').join('').replace(dec, '.')));
  } else if (dot || comma) {
    // «9.000» o «1,795» suelen ser miles; si así no cae en el rango, se lee como decimal.
    const parts = t.split(dot ? '.' : ',');
    if (parts[0].length <= 3 && parts.slice(1).every((p) => p.length === 3)) candidates.push(Number(parts.join('')));
    if (parts.length === 2) candidates.push(Number(parts.join('.')));
  } else {
    candidates.push(Number(t));
  }
  const kj = /kj\b/i.test(text);
  const lb = /\blbs?\b|libra/i.test(text);
  const r = RANGES[metric];
  for (let n of candidates) {
    if (!Number.isFinite(n)) continue;
    if (kj && (metric === 'active' || metric === 'resting')) n /= 4.184;
    if (lb && metric === 'weight') n *= 0.45359237;
    if (n < r.lo || n > r.hi || (r.int && !Number.isInteger(n))) continue;
    return n;
  }
  return null;
}

const dec = (s: string) => Number(s.replace(',', '.'));

/** Lee una duración («7 h 20 min», «7:20», «7,5 h», «440 min» o segundos) y la devuelve en minutos. */
export function readMinutes(text: string): number | null {
  const t = plain(text);
  const hms = t.match(/(\d{1,2}):(\d{2})(?::(\d{2}))?/);
  if (hms) return Number(hms[1]) * 60 + Number(hms[2]) + (hms[3] ? Number(hms[3]) / 60 : 0);
  const h = t.match(/(\d+(?:[.,]\d+)?)\s*(?:h\b|hr|hora)/);
  const m = t.match(/(\d+(?:[.,]\d+)?)\s*(?:min|m\b)/);
  const s = t.match(/(\d+(?:[.,]\d+)?)\s*(?:s\b|seg|sec)/);
  if (h || m || s) return (h ? dec(h[1]) * 60 : 0) + (m ? dec(m[1]) : 0) + (s ? dec(s[1]) / 60 : 0);
  const n = t.match(/\d+(?:[.,]\d+)?/);
  if (!n) return null;
  const v = dec(n[0]);
  if (v > 1080) return v / 60; // segundos
  if (v <= 16) return v * 60; // horas
  return v; // minutos
}

/** Suma el tiempo dormido. Ignora «en cama» y «despierto» para no contarlo dos veces. */
function sleepFrom(lines: string[]): number | null {
  let total = 0;
  let any = false;
  for (const l of lines) {
    if (/cama|bed|despiert|awake/.test(plain(l))) continue;
    const v = readMinutes(l);
    if (v == null) continue;
    total += v;
    any = true;
  }
  return any && total >= 60 && total <= 960 ? Math.round(total) : null;
}

export type ParsedHealth = Omit<HealthImport, 'at' | 'raw'>;

/**
 * Lee el texto que copia el Atajo. Acepta líneas «clave: valor» (los valores de una lista pueden ir
 * en las líneas siguientes) o un JSON con las mismas claves. Devuelve null si no reconoce nada.
 */
export function parseHealth(raw: string): ParsedHealth | null {
  const lists: Record<Metric, string[]> = { active: [], resting: [], steps: [], restingHR: [], sleep: [], weight: [] };
  const text = raw.trim();
  let found = false;
  if (text.startsWith('{')) {
    try {
      for (const [k, v] of Object.entries(JSON.parse(text) as Record<string, unknown>)) {
        const key = keyOf(k);
        if (!key) continue;
        found = true;
        lists[key].push(...(Array.isArray(v) ? v : [v]).filter((x) => x != null).map(String));
      }
    } catch {
      /* no es JSON: se lee como texto */
    }
  }
  if (!found) {
    let cur: Metric | null = null;
    for (const line of text.split(/\r?\n/)) {
      const l = line.trim();
      if (!l) continue;
      const kv = l.match(/^([^:=\d][^:=]*?)\s*[:=]\s*(.*)$/);
      if (kv) {
        const key = keyOf(kv[1]);
        if (key) {
          found = true;
          cur = key;
          if (kv[2]) lists[key].push(kv[2]);
          continue;
        }
        if (cur !== 'sleep') {
          cur = null;
          continue;
        }
      }
      if (cur) lists[cur].push(l);
    }
  }
  if (!found) return null;
  const nums = (m: NumMetric) =>
    lists[m]
      .flatMap((s) => s.split(/;|,\s+|\t/))
      .map((s) => readNumber(s, m))
      .filter((n): n is number => n != null);
  const weights = nums('weight');
  return {
    active: nums('active'),
    resting: nums('resting'),
    steps: nums('steps'),
    restingHR: nums('restingHR'),
    sleepMin: sleepFrom(lists.sleep),
    weight: weights.length ? weights[weights.length - 1] : null,
  };
}

export function hasData(p: ParsedHealth): boolean {
  return p.active.length + p.resting.length + p.steps.length + p.restingHR.length > 0 || p.sleepMin != null || p.weight != null;
}

export const mean = (xs: number[]): number | null => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

/** Quita el primer y el último día de la lista porque pueden estar incompletos. */
export function fullDays(xs: number[]): number[] {
  return xs.length >= 3 ? xs.slice(1, -1) : [];
}

/** Días entre dos fechas AAAA-MM-DD (b − a). */
export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);
}

/** Gasto en reposo con la ecuación de Mifflin-St Jeor (1990). */
export function mifflin(body: Body, kg: number | null, now = new Date()): number | null {
  const age = body.birthYear ? now.getFullYear() - body.birthYear : null;
  if (!body.sex || !kg || !body.height || body.height < 120 || body.height > 230 || !age || age < 15 || age > 100) return null;
  return 10 * kg + 6.25 * body.height - 5 * age + (body.sex === 'm' ? 5 : -161);
}

export interface Energy {
  resting: number;
  restingFrom: 'salud' | 'manual' | 'formula';
  active: number;
  activeFrom: 'salud' | 'estimado';
  /** Días completos de Salud que se promediaron para el gasto activo. */
  days: number;
  tdee: number;
}

/** Gasto diario estimado: reposo + actividad, con los datos de Salud cuando hay al menos 3 días completos. */
export function energy(body: Body, kg: number | null, h: HealthImport | null, now = new Date()): Energy | null {
  const rest = h ? fullDays(h.resting) : [];
  const act = h ? fullDays(h.active) : [];
  let resting: number;
  let restingFrom: Energy['restingFrom'];
  if (rest.length >= 3) {
    resting = mean(rest)!;
    restingFrom = 'salud';
  } else if (body.restingKcal && body.restingKcal >= 500 && body.restingKcal <= 5000) {
    resting = body.restingKcal;
    restingFrom = 'manual';
  } else {
    const m = mifflin(body, kg, now);
    if (m == null) return null;
    resting = m;
    restingFrom = 'formula';
  }
  const fromHealth = act.length >= 3;
  const active = fromHealth ? mean(act)! : resting * (PAL - 1);
  return { resting, restingFrom, active, activeFrom: fromHealth ? 'salud' : 'estimado', days: fromHealth ? act.length : 0, tdee: resting + active };
}

/** Déficit diario para bajar 0,25 % o 0,5 % del peso por semana, sin pasar de 500 kcal (Murphy y Koehler, 2022). */
export function deficitFor(goal: Goal, kg: number): number {
  if (goal === 'maintain') return 0;
  const pct = goal === 'slow' ? 0.0025 : 0.005;
  return Math.min(500, Math.round((kg * pct * KCAL_PER_KG) / 7 / 10) * 10);
}

export interface Targets {
  kcal: number;
  protein: number;
  deficit: number;
  energy: Energy;
  /** true si el objetivo quedó por debajo del gasto en reposo y se subió hasta él. */
  floored: boolean;
}

export function targets(body: Body, kg: number | null, h: HealthImport | null, now = new Date()): Targets | null {
  if (!kg) return null;
  const e = energy(body, kg, h, now);
  if (!e) return null;
  const deficit = deficitFor(body.goal, kg);
  let kcal = Math.round((e.tdee - deficit + body.kcalAdjust) / 50) * 50;
  const min = Math.round(e.resting / 50) * 50;
  const floored = kcal < min;
  if (floored) kcal = min;
  return { kcal, protein: Math.round((body.proteinPerKg * kg) / 5) * 5, deficit, energy: e, floored };
}

/** Peso de referencia: media de los registros de los últimos 7 días, o el último que haya. */
export function currentWeight(entries: WeightEntry[], today: string, fallback: number | null): number | null {
  if (!entries.length) return fallback;
  const sorted = [...entries].sort((a, b) => a.date.localeCompare(b.date));
  const recent = sorted.filter((e) => {
    const d = daysBetween(e.date, today);
    return d >= 0 && d < 7;
  });
  return recent.length ? mean(recent.map((e) => e.kg)) : sorted[sorted.length - 1].kg;
}

export interface Trend {
  /** kg por semana (negativo = bajando). */
  rate: number;
  /** Días entre el primer y el último registro usados. */
  span: number;
  n: number;
}

/** Tendencia del peso con una recta de mínimos cuadrados sobre las últimas 3 semanas. */
export function weightTrend(entries: WeightEntry[], today: string, windowDays = 21): Trend | null {
  const pts = entries
    .map((e) => ({ x: -daysBetween(e.date, today), y: e.kg }))
    .filter((p) => p.x <= 0 && p.x > -windowDays);
  if (pts.length < 4) return null;
  const xs = pts.map((p) => p.x);
  const span = Math.max(...xs) - Math.min(...xs);
  if (span < 10) return null;
  const mx = mean(xs)!;
  const my = mean(pts.map((p) => p.y))!;
  let num = 0;
  let den = 0;
  for (const p of pts) {
    num += (p.x - mx) * (p.y - my);
    den += (p.x - mx) ** 2;
  }
  return { rate: (num / den) * 7, span, n: pts.length };
}

export interface Adjust {
  delta: number;
  rate: number;
  expected: number;
}

/**
 * Calorías adaptativas: si en 2–3 semanas el peso no se mueve como se esperaba,
 * propone subir o bajar el objetivo (máximo 250 kcal por vez, y como mucho cada 14 días).
 */
export function adaptive(body: Body, kg: number, trend: Trend | null, today: string): Adjust | null {
  if (!trend || trend.span < 14) return null;
  if (body.adjustedOn && daysBetween(body.adjustedOn, today) < 14) return null;
  const expected = (-deficitFor(body.goal, kg) * 7) / KCAL_PER_KG;
  const diff = trend.rate - expected;
  if (Math.abs(diff) < 0.15) return null;
  const delta = Math.max(-250, Math.min(250, -Math.round((diff * KCAL_PER_KG) / 7 / 50) * 50));
  return delta ? { delta, rate: trend.rate, expected } : null;
}

export interface Readiness {
  sleepMin?: number;
  hr?: { latest: number; base: number };
}

/** Avisos antes de entrenar: poco sueño o pulso en reposo alto. Solo con datos de las últimas 18 h. */
export function readiness(h: HealthImport | null, now = new Date()): Readiness {
  if (!h || now.getTime() - Date.parse(h.at) > 18 * 3600e3) return {};
  const out: Readiness = {};
  if (h.sleepMin != null && h.sleepMin <= SHORT_SLEEP_MIN) out.sleepMin = h.sleepMin;
  const hr = h.restingHR;
  if (hr.length >= 4) {
    const latest = hr[hr.length - 1];
    const base = mean(hr.slice(0, -1))!;
    if (latest - base >= 5) out.hr = { latest, base };
  }
  return out;
}
