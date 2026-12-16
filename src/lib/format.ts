import type { Unit } from './types';

const nf1 = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 1 });
const nf0 = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 0 });

export const num = (x: number, digits = 1) => (digits === 0 ? nf0 : nf1).format(x);
export const weight = (w: number | null | undefined, unit: Unit) => (w == null ? '—' : `${nf1.format(w)} ${unit}`);

/** Fecha local en formato AAAA-MM-DD (no usa UTC). */
export function localDay(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export const longDate = (iso: string) =>
  new Date(iso).toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long' });

export const shortDate = (iso: string) =>
  new Date(iso).toLocaleDateString('es-CO', { weekday: 'short', day: 'numeric', month: 'short' }).replace(/\./g, '');

export const timeOf = (iso: string) => new Date(iso).toLocaleTimeString('es-CO', { hour: 'numeric', minute: '2-digit' });

export function clock(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function duration(ms: number): string {
  const min = Math.round(ms / 60000);
  if (min < 60) return `${min} min`;
  return `${Math.floor(min / 60)} h ${min % 60} min`;
}

export function restText([a, b]: [number, number]): string {
  if (a === 0 && b === 0) return 'sin descanso';
  const m = (s: number) => num(s / 60);
  return a === b ? `${m(a)} min` : `${m(a)}–${m(b)} min`;
}

export function daysAgo(iso: string, now = new Date()): string {
  const a = new Date(localDay(new Date(iso)) + 'T00:00:00');
  const b = new Date(localDay(now) + 'T00:00:00');
  const d = Math.round((b.getTime() - a.getTime()) / 86400000);
  if (d <= 0) return 'hoy';
  if (d === 1) return 'ayer';
  return `hace ${d} días`;
}

export const WEEKDAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
export const WEEKDAYS_SHORT = ['D', 'L', 'M', 'X', 'J', 'V', 'S'];
