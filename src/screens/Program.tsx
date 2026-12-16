import { useState } from 'preact/hooks';
import { num } from '../lib/format';
import { findSlot, isDone, KEYS } from '../lib/schedule';
import { saveWorkout, useApp } from '../lib/store';
import type { SessionKey } from '../lib/types';
import { displayName, newWorkout } from '../lib/workout';
import { useNav } from '../nav';
import { Art, Group, Page, Row } from '../ui';
import { ExerciseSheet, prescription } from './Session';

const DAY_LABEL: Record<SessionKey, string> = { L1: 'martes', U1: 'miércoles', L2: 'sábado', U2: 'domingo' };

export function ProgramScreen() {
  const { routine, workouts } = useApp();
  const nav = useNav();
  if (!routine) return null;
  return (
    <Page title="Programa" back={{ label: 'Hoy', onClick: nav.pop }}>
      {routine.weeks.map((w) => (
        <Group header={`Semana ${w.week} · ola ${w.wave}`}>
          {KEYS.map((k) => {
            const s = w.sessions.find((x) => x.key === k)!;
            const done = isDone(workouts, w.week, k);
            return <Row label={s.name} sub={`${s.items.length} ejercicios`} value={done ? 'Hecha' : DAY_LABEL[k]} onClick={() => nav.push({ r: 'preview', week: w.week, key: k })} />;
          })}
        </Group>
      ))}
      <p class="credit" style={{ margin: '0 32px 24px' }}>
        {routine.source}
      </p>
    </Page>
  );
}

export function PreviewScreen(props: { week: number; key_: SessionKey }) {
  const { routine, settings, workouts } = useApp();
  const nav = useNav();
  const [open, setOpen] = useState<number | null>(null);
  if (!routine) return null;
  const slot = findSlot(routine, props.week, props.key_);
  if (!slot) return null;
  const active = workouts.find((w) => !w.finishedAt);
  const start = async () => {
    await saveWorkout(newWorkout(routine, settings, slot, workouts));
    nav.reset({ r: 'session' });
  };
  return (
    <Page title={slot.session.name} subtitle={`Semana ${slot.week.week} · ola ${slot.week.wave}`} back={{ label: 'Programa', onClick: nav.pop }}>
      <Group>
        {slot.session.items.map((it, i) => {
          const ex = routine.exercises[it.ex];
          return (
            <Row
              lead={<Art img={ex.img} alt={ex.es} animate={false} />}
              label={
                <>
                  {it.group ? <span class="pill accent" style={{ marginRight: '6px' }}>{it.group}</span> : null}
                  {displayName(ex, settings)}
                </>
              }
              sub={prescription(it, ex, settings)}
              onClick={() => setOpen(i)}
            />
          );
        })}
      </Group>
      <div style={{ margin: '0 16px 24px' }}>
        {active ? (
          <p class="muted foot">Ya tienes un entrenamiento en curso. Termínalo o descártalo para empezar otro.</p>
        ) : (
          <button class="btn" onClick={start}>
            Empezar esta sesión
          </button>
        )}
      </div>
      {open != null && <ExerciseSheet routine={routine} settings={settings} workouts={workouts} item={slot.session.items[open]} onClose={() => setOpen(null)} />}
    </Page>
  );
}

export function WarmupScreen() {
  const { routine } = useApp();
  const nav = useNav();
  if (!routine) return null;
  const pyr = routine.warmup.pyramid;
  return (
    <Page title="Calentamiento" back={{ label: 'Hoy', onClick: nav.pop }}>
      <Group header="Antes de cada sesión">
        {routine.warmup.general.map((g) => (
          <Row label={g.name} sub={g.note} value={g.dose} />
        ))}
      </Group>
      <Group
        header="Pirámide para los ejercicios principales"
        footer="Solo para el primer ejercicio de cada grupo muscular. En la sesión verás los pesos ya calculados con tu 1RM."
      >
        {pyr.map((p) => (
          <Row label={p.label ?? `${num((p.pct ?? 0) * 100)} % del 1RM`} value={`× ${p.reps}`} />
        ))}
        <Row label="Empieza las series de trabajo" />
      </Group>
    </Page>
  );
}
