import { useState } from 'preact/hooks';
import { duration, num, shortDate, timeOf, weight } from '../lib/format';
import { findSlot } from '../lib/schedule';
import { removeWorkout, useApp } from '../lib/store';
import { workoutVolume } from '../lib/calc';
import { useNav } from '../nav';
import { Group, Page, Row } from '../ui';

export function HistoryScreen() {
  const { routine, workouts, settings } = useApp();
  const nav = useNav();
  if (!routine) return null;
  const done = workouts.filter((w) => w.finishedAt).sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  const byMonth = new Map<string, typeof done>();
  for (const w of done) {
    const k = new Date(w.startedAt).toLocaleDateString('es-CO', { month: 'long', year: 'numeric' });
    byMonth.set(k, [...(byMonth.get(k) ?? []), w]);
  }
  return (
    <Page title="Historial">
      {!done.length && (
        <div class="empty-state">
          <h3>Aún no hay entrenamientos</h3>
          Cuando termines tu primera sesión aparecerá aquí.
        </div>
      )}
      {[...byMonth.entries()].map(([month, list]) => (
        <Group header={month}>
          {list.map((w) => {
            const s = findSlot(routine, w.week, w.key);
            const mins = duration(new Date(w.finishedAt!).getTime() - new Date(w.startedAt).getTime());
            return (
              <Row
                label={`${s?.session.name ?? w.key} · semana ${w.week}`}
                sub={`${shortDate(w.startedAt)} · ${mins} · ${num(workoutVolume(w), 0)} ${settings.unit}`}
                onClick={() => nav.push({ r: 'workout', id: w.id })}
              />
            );
          })}
        </Group>
      ))}
    </Page>
  );
}

export function WorkoutDetail(props: { id: string }) {
  const { routine, workouts, settings } = useApp();
  const nav = useNav();
  const [confirm, setConfirm] = useState(false);
  const w = workouts.find((x) => x.id === props.id);
  if (!routine || !w) return null;
  const s = findSlot(routine, w.week, w.key);
  return (
    <Page
      title={s?.session.name ?? 'Entrenamiento'}
      subtitle={`${shortDate(w.startedAt)}, ${timeOf(w.startedAt)} · semana ${w.week} · ${w.finishedAt ? duration(new Date(w.finishedAt).getTime() - new Date(w.startedAt).getTime()) : ''}`}
      back={{ label: 'Historial', onClick: nav.pop }}
    >
      {w.items.map((it) => {
        const sets = it.sets.filter((x) => x.done);
        if (!sets.length) return null;
        return (
          <Group header={it.name}>
            {sets.map((x, i) => (
              <Row
                label={`Serie ${i + 1}`}
                value={`${x.w ? weight(x.w, settings.unit) + ' × ' : ''}${x.reps ?? '—'}${x.rpe != null ? ` · RPE ${num(x.rpe)}` : ''}`}
              />
            ))}
          </Group>
        );
      })}
      <Group>
        {!confirm ? (
          <Row label="Borrar este entrenamiento" danger onClick={() => setConfirm(true)} />
        ) : (
          <Row
            label="Sí, borrarlo (no se puede deshacer)"
            danger
            onClick={async () => {
              await removeWorkout(w.id);
              nav.pop();
            }}
          />
        )}
      </Group>
    </Page>
  );
}
