import type { Equipment, Exercise, Item, Reps, Rpe, Settings, SetLog, Unit, Workout } from './types';

/** Redondea al múltiplo más cercano de `step`. */
export function roundTo(x: number, step: number): number {
  if (!step) return x;
  return Math.round(x / step) * step;
}

/** Peso más pequeño que se puede subir según el equipo y la unidad. */
export function increment(kind: Equipment, unit: Unit): number {
  if (unit === 'lb') return 5;
  return kind === 'dumbbell' ? 2 : 2.5;
}

/**
 * 1RM estimado con la fórmula de Epley, contando las reps que quedaron en reserva
 * (RIR = 10 − RPE). Devuelve null si la serie tiene demasiadas reps para estimar bien.
 */
export function e1rm(w: number, reps: number, rpe?: number | null): number | null {
  if (!(w > 0) || !(reps > 0)) return null;
  const rir = rpe != null && rpe >= 5 ? 10 - rpe : 0;
  const total = reps + rir;
  if (total > 15) return null;
  if (total <= 1) return w;
  return w * (1 + total / 30);
}

/** Peso para hacer `reps` repeticiones a un RPE dado, a partir de un 1RM estimado. */
export function loadFor(oneRm: number, reps: number, rpe: number): number {
  const total = reps + (10 - rpe);
  if (total <= 1) return oneRm;
  return oneRm / (1 + total / 30);
}

export function targetReps(r: Reps): number | null {
  if (r.kind === 'amrap' || r.kind === 'time') return null;
  return r.min ?? null;
}

export function targetRpe(r: Rpe | null): number | null {
  if (!r) return null;
  return (r.min + r.max) / 2;
}

export interface Suggestion {
  w: number;
  reason: string;
}

export interface PastItem {
  date: string;
  sets: SetLog[];
}

/** Sesiones anteriores (más reciente primero) en las que se hizo este ejercicio con el mismo nombre. */
export function pastFor(exId: string, name: string, workouts: Workout[], excludeId?: string): PastItem[] {
  const out: PastItem[] = [];
  const sorted = [...workouts].sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  for (const wk of sorted) {
    if (wk.id === excludeId) continue;
    for (const it of wk.items) {
      if (it.ex === exId && it.name === name) {
        const done = it.sets.filter((s) => s.done && (s.reps ?? 0) > 0);
        if (done.length) out.push({ date: wk.startedAt, sets: done });
      }
    }
  }
  return out;
}

const fmt = (x: number) => new Intl.NumberFormat('es-CO', { maximumFractionDigits: 1 }).format(x);

/** Sugerencia de peso para la próxima serie de trabajo de un ejercicio. */
export function suggest(
  item: Item,
  ex: Exercise,
  settings: Settings,
  past: PastItem[],
): Suggestion | null {
  const unit = settings.unit;
  const inc = increment(ex.kind, unit);

  if (item.pct != null && ex.lift) {
    const rm = settings.oneRM[ex.lift];
    if (rm) {
      return { w: roundTo(item.pct * rm, inc), reason: `${fmt(item.pct * 100)} % de tu 1RM (${fmt(rm)} ${unit})` };
    }
    return null;
  }

  const last = past[0];
  if (!last) return null;
  const weighted = last.sets.filter((s) => (s.w ?? 0) > 0);
  if (!weighted.length) return null;
  const top = weighted.reduce((a, b) => ((b.w ?? 0) > (a.w ?? 0) ? b : a));
  const topW = top.w as number;
  const tRpe = targetRpe(item.rpe) ?? 8;

  // Series con varias partes (21s, drop sets, 6/6…): progresión doble simple.
  if (item.reps.kind === 'parts' || item.reps.kind === 'amrap' || item.reps.kind === 'time') {
    const goal = item.reps.min ?? 0;
    const allDone = weighted.length >= item.sets && weighted.every((s) => (s.reps ?? 0) >= goal);
    const easy = weighted.every((s) => s.rpe == null || s.rpe <= (item.rpe?.max ?? 10));
    if (goal && allDone && easy) return { w: roundTo(topW + inc, inc), reason: `Completaste todas las reps la última vez: sube ${fmt(inc)} ${unit}` };
    return { w: roundTo(topW, inc), reason: 'Repite el peso de la última vez' };
  }

  const reps = targetReps(item.reps);
  if (!reps) return null;
  let best: number | null = null;
  for (const s of weighted) {
    const est = e1rm(s.w as number, s.reps as number, s.rpe ?? tRpe);
    if (est && (best == null || est > best)) best = est;
  }
  if (best == null) return { w: roundTo(topW, inc), reason: 'Repite el peso de la última vez' };
  let w = loadFor(best, reps, tRpe);
  w = Math.min(w, topW * 1.1);
  w = Math.max(w, topW * 0.8);
  const rounded = roundTo(w, inc);
  const lastSet = weighted[weighted.length - 1];
  const detail = `${fmt(topW)} ${unit} × ${top.reps}${top.rpe != null ? ` a RPE ${fmt(top.rpe)}` : ''}`;
  return {
    w: rounded,
    reason: `Según tu última sesión (${detail}), para ${reps} reps a RPE ${fmt(tRpe)}${lastSet ? '' : ''}`,
  };
}

/** Pirámide de calentamiento del PDF, calculada sobre el 1RM. */
export function warmupPyramid(
  pyramid: { pct: number | null; reps: number; label?: string }[],
  oneRm: number | undefined,
  unit: Unit,
): { label: string; reps: number }[] {
  const bar = unit === 'kg' ? 20 : 45;
  return pyramid.map((p) => {
    if (p.pct == null || !oneRm) return { label: p.label ?? `${Math.round((p.pct ?? 0) * 100)} %`, reps: p.reps };
    const w = Math.max(bar, roundTo(p.pct * oneRm, unit === 'kg' ? 2.5 : 5));
    return { label: `${fmt(w)} ${unit}`, reps: p.reps };
  });
}

export function setVolume(s: SetLog): number {
  return s.done && s.w && s.reps ? s.w * s.reps : 0;
}

export function workoutVolume(w: Workout): number {
  return w.items.reduce((acc, it) => acc + it.sets.reduce((a, s) => a + setVolume(s), 0), 0);
}

export interface Record_ {
  e1rm: number | null;
  e1rmDate: string | null;
  heaviest: { w: number; reps: number; date: string } | null;
  sessions: number;
}

/** Récords de un ejercicio (por nombre mostrado), opcionalmente excluyendo un entrenamiento. */
export function recordsFor(exId: string, name: string, workouts: Workout[], excludeId?: string): Record_ {
  const rec: Record_ = { e1rm: null, e1rmDate: null, heaviest: null, sessions: 0 };
  for (const wk of workouts) {
    if (wk.id === excludeId) continue;
    let used = false;
    for (const it of wk.items) {
      if (it.ex !== exId || it.name !== name) continue;
      for (const s of it.sets) {
        if (!s.done || !s.w || !s.reps) continue;
        used = true;
        const est = e1rm(s.w, s.reps, s.rpe);
        if (est && (rec.e1rm == null || est > rec.e1rm)) {
          rec.e1rm = est;
          rec.e1rmDate = wk.startedAt;
        }
        if (!rec.heaviest || s.w > rec.heaviest.w || (s.w === rec.heaviest.w && s.reps > rec.heaviest.reps)) {
          rec.heaviest = { w: s.w, reps: s.reps, date: wk.startedAt };
        }
      }
    }
    if (used) rec.sessions++;
  }
  return rec;
}

/** ¿Esta serie supera el mejor 1RM estimado previo del ejercicio? */
export function isPR(s: SetLog, prev: Record_): boolean {
  if (!s.done || !s.w || !s.reps) return false;
  const est = e1rm(s.w, s.reps, s.rpe);
  if (est == null) return false;
  return prev.e1rm != null && est > prev.e1rm + 1e-9;
}

/** Convierte texto con coma o punto decimal a número. */
export function parseNum(s: string): number | null {
  const t = s.trim().replace(',', '.');
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}
