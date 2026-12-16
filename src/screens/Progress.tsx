import { useEffect, useRef, useState } from 'preact/hooks';
import { e1rm, recordsFor, workoutVolume } from '../lib/calc';
import { daysAgo, num, shortDate, weight } from '../lib/format';
import { useApp } from '../lib/store';
import type { Lift, Workout } from '../lib/types';
import { useNav } from '../nav';
import { Group, Page, Row } from '../ui';

const LIFTS: { lift: Lift; name: string }[] = [
  { lift: 'squat', name: 'Sentadilla' },
  { lift: 'bench', name: 'Press de banca' },
  { lift: 'deadlift', name: 'Peso muerto' },
];

interface Point {
  date: string;
  v: number;
}

/** Mejor 1RM estimado de cada sesión para un ejercicio. */
export function seriesFor(exIds: string[], name: string | null, workouts: Workout[]): Point[] {
  const pts: Point[] = [];
  for (const w of [...workouts].filter((x) => x.finishedAt).sort((a, b) => a.startedAt.localeCompare(b.startedAt))) {
    let best: number | null = null;
    for (const it of w.items) {
      if (!exIds.includes(it.ex) || (name && it.name !== name)) continue;
      for (const s of it.sets) {
        if (!s.done || !s.w || !s.reps) continue;
        const est = e1rm(s.w, s.reps, s.rpe);
        if (est && (best == null || est > best)) best = est;
      }
    }
    if (best != null) pts.push({ date: w.startedAt, v: best });
  }
  return pts;
}

export function Chart(props: { points: Point[]; unit: string; label?: string; digits?: number; minRange?: number }) {
  const ref = useRef<SVGSVGElement>(null);
  const [wd, setW] = useState(320);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth || 320));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const pts = props.points;
  const h = 160;
  const pad = { l: 8, r: 44, t: 14, b: 22 };
  if (pts.length === 0) return null;
  const vs = pts.map((p) => p.v);
  let lo = Math.min(...vs);
  let hi = Math.max(...vs);
  const minRange = props.minRange ?? 5;
  if (hi - lo < minRange) {
    const pad2 = (minRange - (hi - lo)) / 2;
    lo -= pad2;
    hi += pad2;
  }
  const x = (i: number) => pad.l + (pts.length === 1 ? (wd - pad.l - pad.r) / 2 : (i / (pts.length - 1)) * (wd - pad.l - pad.r));
  const y = (v: number) => pad.t + (1 - (v - lo) / (hi - lo)) * (h - pad.t - pad.b);
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.v).toFixed(1)}`).join('');
  return (
    <svg ref={ref} class="chart" viewBox={`0 0 ${wd} ${h}`} role="img" aria-label={`${props.label ?? '1RM estimado'}: de ${num(pts[0].v)} a ${num(pts[pts.length - 1].v)} ${props.unit}`}>
      {[lo, (lo + hi) / 2, hi].map((v) => (
        <>
          <line class="grid" x1={pad.l} x2={wd - pad.r} y1={y(v)} y2={y(v)} />
          <text x={wd - pad.r + 6} y={y(v) + 4}>
            {num(v, props.digits ?? 0)}
          </text>
        </>
      ))}
      <path class="line" d={d} />
      {pts.map((p, i) => (
        <circle class="pt" cx={x(i)} cy={y(p.v)} r={pts.length > 30 ? 2 : 3.5} />
      ))}
      <text x={pad.l} y={h - 4}>
        {shortDate(pts[0].date)}
      </text>
      {pts.length > 1 && (
        <text x={wd - pad.r} y={h - 4} text-anchor="end">
          {shortDate(pts[pts.length - 1].date)}
        </text>
      )}
    </svg>
  );
}

export function ProgressScreen() {
  const { routine, workouts, settings } = useApp();
  const nav = useNav();
  if (!routine) return null;
  const done = workouts.filter((w) => w.finishedAt);
  const now = new Date();
  const monday = new Date(now);
  monday.setHours(0, 0, 0, 0);
  monday.setDate(now.getDate() - ((now.getDay() + 6) % 7));
  const thisWeek = done.filter((w) => new Date(w.startedAt) >= monday);
  const weekVol = thisWeek.reduce((a, w) => a + workoutVolume(w), 0);

  // Ejercicios registrados (por nombre)
  const seen = new Map<string, { ex: string; name: string; last: string }>();
  for (const w of done) {
    for (const it of w.items) {
      if (!it.sets.some((s) => s.done)) continue;
      const k = `${it.ex}|${it.name}`;
      const prev = seen.get(k);
      if (!prev || prev.last < w.startedAt) seen.set(k, { ex: it.ex, name: it.name, last: w.startedAt });
    }
  }
  const list = [...seen.values()].sort((a, b) => b.last.localeCompare(a.last));
  const liftIds = (l: Lift) => Object.entries(routine.exercises).filter(([, e]) => e.lift === l).map(([id]) => id);

  return (
    <Page title="Progreso">
      <Group>
        <div class="stats">
          <div class="stat">
            <div class="v num">{done.length}</div>
            <div class="k">Sesiones</div>
          </div>
          <div class="stat">
            <div class="v num">{thisWeek.length}/4</div>
            <div class="k">Esta semana</div>
          </div>
          <div class="stat">
            <div class="v num">{num(weekVol, 0)}</div>
            <div class="k">Volumen semana ({settings.unit})</div>
          </div>
        </div>
      </Group>
      <Group header="Principales" footer="1RM estimado con tus series (fórmula de Epley, contando las reps en reserva por el RPE).">
        {LIFTS.map(({ lift, name }) => {
          const pts = seriesFor(liftIds(lift), null, done);
          const best = pts.length ? Math.max(...pts.map((p) => p.v)) : null;
          const set1 = settings.oneRM[lift];
          return (
            <Row
              label={name}
              sub={set1 ? `1RM en ajustes: ${weight(set1, settings.unit)}` : 'Sin 1RM en ajustes'}
              value={best ? weight(Math.round(best * 2) / 2, settings.unit) : '—'}
              onClick={pts.length ? () => nav.push({ r: 'exercise', ex: liftIds(lift)[0], name: `lift:${lift}` }) : undefined}
            />
          );
        })}
      </Group>
      <Group header="Todos los ejercicios">
        {list.length === 0 && <Row label={<span class="muted">Aún no hay registros</span>} />}
        {list.map((e) => {
          const r = recordsFor(e.ex, e.name, done);
          return (
            <Row
              label={e.name}
              sub={`${r.sessions} ${r.sessions === 1 ? 'sesión' : 'sesiones'} · ${daysAgo(e.last)}`}
              value={r.e1rm ? weight(Math.round(r.e1rm * 2) / 2, settings.unit) : r.heaviest ? weight(r.heaviest.w, settings.unit) : '—'}
              onClick={() => nav.push({ r: 'exercise', ex: e.ex, name: e.name })}
            />
          );
        })}
      </Group>
    </Page>
  );
}

export function ExerciseProgress(props: { ex: string; name: string }) {
  const { routine, workouts, settings } = useApp();
  const nav = useNav();
  if (!routine) return null;
  const done = workouts.filter((w) => w.finishedAt);
  const isLift = props.name.startsWith('lift:');
  const lift = isLift ? (props.name.slice(5) as Lift) : null;
  const ids = lift ? Object.entries(routine.exercises).filter(([, e]) => e.lift === lift).map(([id]) => id) : [props.ex];
  const title = lift ? LIFTS.find((l) => l.lift === lift)!.name : props.name;
  const pts = seriesFor(ids, lift ? null : props.name, done);
  const rec = lift ? null : recordsFor(props.ex, props.name, done);
  const unit = settings.unit;
  return (
    <Page title={title} back={{ label: 'Progreso', onClick: nav.pop }}>
      <Group header="1RM estimado por sesión">
        <div style={{ padding: '12px 12px 8px' }}>
          {pts.length ? <Chart points={pts} unit={unit} /> : <p class="muted foot">Aún no hay series con peso.</p>}
        </div>
      </Group>
      {rec && (
        <Group header="Récords">
          {rec.e1rm != null && <Row label="1RM estimado" value={weight(Math.round(rec.e1rm * 2) / 2, unit)} sub={rec.e1rmDate ? shortDate(rec.e1rmDate) : undefined} />}
          {rec.heaviest && <Row label="Serie más pesada" value={`${weight(rec.heaviest.w, unit)} × ${rec.heaviest.reps}`} sub={shortDate(rec.heaviest.date)} />}
        </Group>
      )}
      <Group header="Sesiones">
        {[...pts].reverse().map((p) => (
          <Row label={shortDate(p.date)} value={weight(Math.round(p.v * 2) / 2, unit)} />
        ))}
      </Group>
    </Page>
  );
}
