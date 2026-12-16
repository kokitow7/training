import { useNav } from '../nav';
import { duration, longDate, num, WEEKDAYS_SHORT } from '../lib/format';
import { allSlots, doneCount, keyForWeekday, nextSlot } from '../lib/schedule';
import { saveWorkout, useApp } from '../lib/store';
import type { Lift, SessionKey } from '../lib/types';
import { displayName, newWorkout } from '../lib/workout';
import { Art, Group, Page, Row } from '../ui';
import { nutritionFor, ReadinessNotes } from './Health';

const LIFT_NAMES: Record<Lift, string> = { squat: 'sentadilla', bench: 'press de banca', deadlift: 'peso muerto' };

export function Today() {
  const app = useApp();
  const { routine, settings, workouts } = app;
  const nav = useNav();
  if (!routine) return null;
  const now = new Date();
  const food = nutritionFor(app, now);
  const active = workouts.find((w) => !w.finishedAt);
  const next = nextSlot(routine, workouts);
  const done = doneCount(routine, workouts);
  const total = allSlots(routine).length;
  const todayKey = keyForWeekday(settings, now.getDay());

  const start = async () => {
    if (!next) return;
    await saveWorkout(newWorkout(routine, settings, next, workouts));
    nav.push({ r: 'session' });
  };

  // Lunes a domingo de esta semana
  const monday = new Date(now);
  monday.setDate(now.getDate() - ((now.getDay() + 6) % 7));
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    return d;
  });
  const sessionName = (k: SessionKey) => routine.weeks[0].sessions.find((s) => s.key === k)?.name ?? k;
  const doneOn = (d: Date) => workouts.some((w) => w.finishedAt && new Date(w.startedAt).toDateString() === d.toDateString());

  const missingRM = next
    ? [...new Set(next.session.items.map((i) => routine.exercises[i.ex].lift).filter((l): l is Lift => !!l && next.session.items.some((i) => i.pct != null)))].filter(
        (l) => !settings.oneRM[l],
      )
    : [];
  const needsWeak = next?.session.items.some((i) => {
    const ex = routine.exercises[i.ex];
    return ex.kind === 'weak' && ex.slot && !settings.weakPoints[ex.slot];
  });

  return (
    <Page title="Hoy" subtitle={longDate(now.toISOString())}>
      {active ? (
        <Group>
          <div class="hero">
            <div class="eyebrow accent">En curso</div>
            <h2>{routine.weeks.find((w) => w.week === active.week)?.sessions.find((s) => s.key === active.key)?.name}</h2>
            <div class="meta">
              Semana {active.week} · empezaste hace {duration(Date.now() - new Date(active.startedAt).getTime())}
            </div>
            <div style={{ height: '16px' }} />
            <button class="btn" onClick={() => nav.push({ r: 'session' })}>
              Continuar entrenamiento
            </button>
          </div>
        </Group>
      ) : next ? (
        <Group>
          <div class="hero">
            <div class="eyebrow">{todayKey === next.session.key ? 'Toca hoy' : todayKey ? 'Siguiente sesión' : 'Hoy es día de descanso · siguiente sesión'}</div>
            <h2>{next.session.name}</h2>
            <div class="meta">
              Semana {next.week.week} de {routine.weeks.length} · ola {next.week.wave} · {next.session.items.length} ejercicios
            </div>
            <ol>
              {next.session.items.map((it) => {
                const ex = routine.exercises[it.ex];
                return (
                  <li>
                    <Art img={ex.img} alt={ex.es} animate={false} />
                    <span>{displayName(ex, settings)}</span>
                    <span class="muted num">
                      {it.sets} × {it.reps.text}
                    </span>
                  </li>
                );
              })}
            </ol>
            <button class="btn" onClick={start}>
              Empezar
            </button>
          </div>
        </Group>
      ) : (
        <Group>
          <div class="empty-state">
            <h3>¡Terminaste el programa!</h3>
            Completaste las {total} sesiones.
          </div>
        </Group>
      )}

      {(missingRM.length > 0 || needsWeak) && !active && (
        <Group
          footer={
            missingRM.length > 0
              ? `Sin tu 1RM de ${missingRM.map((l) => LIFT_NAMES[l]).join(', ')} no puedo calcular los pesos en %.`
              : 'Esta sesión tiene un ejercicio de punto débil y aún no lo eliges.'
          }
        >
          <Row label="Completar ajustes" onClick={() => nav.setTab('settings')} accent />
        </Group>
      )}

      {food.t ? (
        <Group>
          <Row label="Para comer hoy" sub={`${num(food.t.kcal, 0)} kcal · ${num(food.t.protein, 0)} g de proteína`} onClick={() => nav.setTab('health')} />
        </Group>
      ) : (
        <Group footer="Con tu peso y tu gasto en reposo te digo cuántas calorías y proteína comer cada día.">
          <Row label="Calcular calorías y proteína" accent onClick={() => nav.setTab('health')} />
        </Group>
      )}

      {!active && <ReadinessNotes ready={food.ready} />}

      <Group header="Esta semana">
        <div class="week-strip">
          {days.map((d) => {
            const k = keyForWeekday(settings, d.getDay());
            const isToday = d.toDateString() === now.toDateString();
            const ok = doneOn(d);
            return (
              <div class={`day${isToday ? ' today' : ''}`}>
                <span>{WEEKDAYS_SHORT[d.getDay()]}</span>
                <span class="dot num">{d.getDate()}</span>
                <span class={`tag${ok ? ' done' : ''}`}>{ok ? '✓' : k ? sessionName(k).replace('Pierna', 'P').replace('Torso', 'T').replace(' ', '') : ''}</span>
              </div>
            );
          })}
        </div>
      </Group>

      <Group header="Programa" footer={`${done} de ${total} sesiones hechas.`}>
        <div style={{ padding: '14px 16px 12px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
            <span>{routine.title}</span>
            <span class="muted num">{Math.round((done / total) * 100)} %</span>
          </div>
          <div class="progress">
            <i style={{ width: `${(done / total) * 100}%` }} />
          </div>
        </div>
        <Row label="Ver todas las sesiones" onClick={() => nav.push({ r: 'program' })} />
        <Row label="Calentamiento" onClick={() => nav.push({ r: 'warmup' })} />
      </Group>
    </Page>
  );
}
