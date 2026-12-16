import { useEffect, useMemo, useState } from 'preact/hooks';
import { NumField, RpeSelect } from '../fields';
import { e1rm, isPR, pastFor, recordsFor, suggest, warmupPyramid, workoutVolume } from '../lib/calc';
import { clock, daysAgo, duration, num, restText, weight } from '../lib/format';
import { findSlot } from '../lib/schedule';
import { removeWorkout, saveWorkout, updateSettings, useApp } from '../lib/store';
import { addRest, primeAudio, startRest, stopRest, useRest, useWakeLock } from '../lib/timer';
import type { Exercise, Item, ItemLog, Routine, Settings, SetLog, Workout } from '../lib/types';
import { displayName } from '../lib/workout';
import { useNav } from '../nav';
import { Art, Group, Icon, Page, Row, Sheet, showToast } from '../ui';

export function prescription(item: Item, ex: Exercise, settings: Settings): string {
  const parts = [`${item.sets} × ${item.reps.text}${item.reps.kind === 'parts' ? ' reps' : ''}`];
  if (item.pct != null) {
    const rm = ex.lift ? settings.oneRM[ex.lift] : undefined;
    parts.push(`${num(item.pct * 100)} % 1RM${rm ? '' : ''}`);
  }
  if (item.rpe) parts.push(`RPE ${item.rpe.text.replace('.', ',')}`);
  parts.push(restText(item.rest));
  return parts.join(' · ');
}

export function SessionScreen() {
  const { routine, settings, workouts } = useApp();
  const nav = useNav();
  const w = workouts.find((x) => !x.finishedAt);
  const [sheet, setSheet] = useState<number | null>(null);
  const [finishing, setFinishing] = useState(false);
  const [, tick] = useState(0);
  useWakeLock(!!w);
  useEffect(() => {
    const t = window.setInterval(() => tick((n) => n + 1), 30_000);
    return () => window.clearInterval(t);
  }, []);

  if (!routine) return null;
  if (!w) {
    return (
      <Page title="Entrenamiento" back={{ label: 'Hoy', onClick: nav.pop }} noTabs compact>
        <div class="empty-state">
          <h3>No hay un entrenamiento en curso</h3>
        </div>
      </Page>
    );
  }
  const slot = findSlot(routine, w.week, w.key);
  if (!slot) return null;

  const update = (idx: number, log: ItemLog) => {
    void saveWorkout({ ...w, items: w.items.map((it) => (it.idx === idx ? log : it)) });
  };

  const elapsed = duration(Date.now() - new Date(w.startedAt).getTime());
  return (
    <Page
      title={slot.session.name}
      subtitle={`Semana ${w.week} · ola ${slot.week.wave} · ${elapsed}`}
      back={{ label: 'Hoy', onClick: nav.pop }}
      right={
        <button class="nav-btn bold" onClick={() => setFinishing(true)}>
          Terminar
        </button>
      }
      noTabs
    >
      {slot.session.items.map((item, i) => {
        const log = w.items.find((x) => x.idx === i);
        if (!log) return null;
        const nextItem = slot.session.items[i + 1];
        return (
          <>
            <ExerciseCard
              routine={routine}
              settings={settings}
              workouts={workouts}
              workout={w}
              item={item}
              log={log}
              nextName={nextItem ? displayName(routine.exercises[nextItem.ex], settings) : null}
              onChange={(l) => update(i, l)}
              onOpen={() => setSheet(i)}
            />
            {item.group === 'A1' && <div class="superset">Superserie: sin descanso, pasa directo al siguiente ejercicio.</div>}
          </>
        );
      })}
      <div style={{ margin: '8px 16px 24px' }}>
        <button class="btn" onClick={() => setFinishing(true)}>
          Terminar entrenamiento
        </button>
      </div>
      <RestBar sound={settings.sound} />
      {sheet != null && (
        <ExerciseSheet
          routine={routine}
          settings={settings}
          workouts={workouts}
          workout={w}
          item={slot.session.items[sheet]}
          log={w.items.find((x) => x.idx === sheet)!}
          onChange={(l) => update(sheet, l)}
          onClose={() => setSheet(null)}
        />
      )}
      {finishing && <FinishSheet workout={w} routine={routine} workouts={workouts} onClose={() => setFinishing(false)} onDone={() => nav.reset()} />}
    </Page>
  );
}

function ExerciseCard(props: {
  routine: Routine;
  settings: Settings;
  workouts: Workout[];
  workout: Workout;
  item: Item;
  log: ItemLog;
  nextName: string | null;
  onChange: (l: ItemLog) => void;
  onOpen: () => void;
}) {
  const { routine, settings, workouts, workout, item, log } = props;
  const ex = routine.exercises[item.ex];
  const unit = settings.unit;
  const past = useMemo(() => pastFor(item.ex, log.name, workouts, workout.id), [workouts, log.name]);
  const prev = useMemo(() => recordsFor(item.ex, log.name, workouts, workout.id), [workouts, log.name]);
  const sug = suggest(item, ex, settings, past);
  const isWeak = ex.kind === 'weak' && !log.swapped && log.name === ex.es;
  const timed = item.reps.kind === 'time';

  const setSet = (n: number, patch: Partial<SetLog>) => {
    props.onChange({ ...log, sets: log.sets.map((s, i) => (i === n ? { ...s, ...patch } : s)) });
  };

  const toggle = (n: number) => {
    primeAudio();
    const s = log.sets[n];
    if (s.done) {
      setSet(n, { done: false, at: undefined });
      return;
    }
    const filled: SetLog = {
      ...s,
      w: s.w ?? sug?.w ?? null,
      reps: s.reps ?? (item.reps.kind === 'time' ? item.reps.seconds ?? null : item.reps.min ?? null),
      done: true,
      at: new Date().toISOString(),
    };
    setSet(n, filled);
    if (!timed && isPR(filled, prev)) {
      const est = e1rm(filled.w!, filled.reps!, filled.rpe);
      showToast(`Récord en ${log.name}: 1RM estimado ${weight(Math.round(est! * 2) / 2, unit)}`);
    }
    const lastOfItem = log.sets.every((x, i) => i === n || x.done);
    if (item.rest[0] > 0) startRest(item.rest[0], lastOfItem && props.nextName ? `Sigue: ${props.nextName}` : log.name);
  };

  const addSet = () => {
    const last = log.sets[log.sets.length - 1];
    props.onChange({ ...log, sets: [...log.sets, { w: last?.w ?? null, reps: last?.reps ?? null, rpe: null, done: false }] });
  };

  const rm = ex.lift ? settings.oneRM[ex.lift] : undefined;
  const warm = item.pct != null && item.warmup > 0 ? warmupPyramid(routine.warmup.pyramid, rm, unit) : null;

  return (
    <section class="card ex" aria-label={log.name}>
      <button class="ex-head" onClick={props.onOpen}>
        <Art img={log.swapped || isWeak ? [] : ex.img} alt={log.name} />
        <div style={{ flex: 1 }}>
          <h3>{log.name}</h3>
          <div class="presc">{prescription(item, ex, settings)}</div>
          {(item.group || ex.tech || log.swapped) && (
            <div class="tags">
              {item.group && <span class="pill accent">Superserie {item.group}</span>}
              {ex.tech && !log.swapped && <span class="pill">{ex.tech}</span>}
              {log.swapped && <span class="pill">En lugar de {ex.es}</span>}
            </div>
          )}
        </div>
        <span class="chev muted" style={{ fontSize: '20px' }}>
          ›
        </span>
      </button>
      {isWeak ? (
        <p class="ex-note">
          Elige un ejercicio para tu punto débil.{' '}
          <button class="nav-btn" style={{ padding: 0 }} onClick={props.onOpen}>
            Elegir
          </button>
        </p>
      ) : (
        <p class="ex-note">{item.note}</p>
      )}
      {warm && (
        <p class="ex-note">
          <b style={{ color: 'var(--label)', fontWeight: 600 }}>Calentamiento:</b> {warm.map((x) => `${x.label} × ${x.reps}`).join(' · ')}
        </p>
      )}
      {sug ? (
        <p class="ex-sug">
          <b>Sugerencia: {weight(sug.w, unit)}</b> <span class="muted">· {sug.reason}</span>
        </p>
      ) : item.pct != null && !rm ? (
        <p class="ex-sug muted">Pon tu 1RM en Ajustes para calcular el peso.</p>
      ) : item.rpe && !timed ? (
        <p class="ex-sug muted">Primera vez: elige un peso que te deje en RPE {item.rpe.text.replace('.', ',')}.</p>
      ) : null}
      <table class="sets">
        <thead>
          <tr>
            <th>Serie</th>
            <th>Anterior</th>
            <th>{unit}</th>
            <th>{timed ? 's' : 'Reps'}</th>
            <th>RPE</th>
            <th aria-label="Hecha" />
          </tr>
        </thead>
        <tbody>
          {log.sets.map((s, n) => {
            const p = past[0]?.sets[n];
            const pr = s.done && !timed && isPR(s, prev);
            return (
              <tr class={s.done ? 'done' : ''}>
                <td class="n">{n + 1}</td>
                <td class="prev">{p ? `${p.w ? num(p.w) + ' × ' : ''}${p.reps}` : '—'}</td>
                <td>
                  <NumField label={`Peso de la serie ${n + 1}`} value={s.w} placeholder={sug ? num(sug.w) : '—'} onChange={(v) => setSet(n, { w: v })} />
                </td>
                <td>
                  <NumField
                    label={`Reps de la serie ${n + 1}`}
                    integer
                    value={s.reps}
                    placeholder={item.reps.min != null ? String(item.reps.min) : '—'}
                    onChange={(v) => setSet(n, { reps: v })}
                  />
                </td>
                <td>
                  <RpeSelect label={`RPE de la serie ${n + 1}`} value={s.rpe} onChange={(v) => setSet(n, { rpe: v })} />
                </td>
                <td>
                  <button class={`check${s.done ? ' on' : ''}`} aria-pressed={s.done} aria-label={`Serie ${n + 1} hecha`} onClick={() => toggle(n)}>
                    <Icon.check />
                  </button>
                  {pr && <span class="pr">Récord</span>}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <button class="add-set" onClick={addSet}>
        Añadir serie
      </button>
    </section>
  );
}

function RestBar(props: { sound: boolean }) {
  const r = useRest(props.sound);
  if (!r.active) return null;
  const over = r.left <= 0;
  return (
    <div class={`timer${over ? ' over' : ''}`} role="timer" aria-live="off">
      <div style={{ flex: 1 }}>
        <div class="lbl">{over ? '¡Listo! A la siguiente serie' : r.label || 'Descanso'}</div>
        <div class="t">{over ? `+${clock(-r.left)}` : clock(r.left)}</div>
      </div>
      {!over && (
        <>
          <button class="tb" onClick={() => addRest(-15)} aria-label="Quitar 15 segundos">
            −15
          </button>
          <button class="tb" onClick={() => addRest(15)} aria-label="Añadir 15 segundos">
            +15
          </button>
        </>
      )}
      <button class="tb" onClick={stopRest}>
        {over ? 'Cerrar' : 'Saltar'}
      </button>
      <div class="bar">
        <i style={{ width: `${Math.max(0, Math.min(100, (1 - r.left / r.total) * 100))}%` }} />
      </div>
    </div>
  );
}

export function ExerciseSheet(props: {
  routine: Routine;
  settings: Settings;
  workouts: Workout[];
  workout?: Workout;
  item: Item;
  log?: ItemLog;
  onChange?: (l: ItemLog) => void;
  onClose: () => void;
}) {
  const { routine, settings, workouts, item, log } = props;
  const ex = routine.exercises[item.ex];
  const name = log?.name ?? displayName(ex, settings);
  const past = pastFor(item.ex, name, workouts, props.workout?.id).slice(0, 4);
  const rec = recordsFor(item.ex, name, workouts, props.workout?.id);
  const unit = settings.unit;
  const isWeak = ex.kind === 'weak';
  const groups = isWeak && ex.slot ? routine.weakPoints[ex.slot] : [];

  const swap = (to: string | null) => {
    if (!log || !props.onChange) return;
    const base = displayName(ex, settings);
    props.onChange({ ...log, swapped: to ?? undefined, name: to ?? base, sets: log.sets.map((s) => (s.done ? s : { ...s, w: null })) });
  };

  const chooseWeak = async (opt: string) => {
    if (!ex.slot) return;
    await updateSettings({ weakPoints: { ...settings.weakPoints, [ex.slot]: opt } });
    if (log && props.onChange) props.onChange({ ...log, name: opt, swapped: undefined });
  };

  return (
    <Sheet title={name} onClose={props.onClose}>
      <div style={{ padding: '4px 16px 16px' }}>
        <Art img={log?.swapped || (isWeak && !ex.img.length) ? [] : ex.img} size="lg" alt={name} />
        {ex.img.length > 0 && !log?.swapped && (
          <p class="credit">
            Dibujo: Everkinetic, CC BY-SA 4.0{ex.approx ? '. Variante parecida al ejercicio del programa' : ''}.
          </p>
        )}
      </div>
      <Group header="Indicaciones">
        <Row label="Series × reps" value={`${item.sets} × ${item.reps.text}`} />
        {item.pct != null && <Row label="Intensidad" value={`${num(item.pct * 100)} % del 1RM`} />}
        {item.rpe && <Row label="RPE objetivo" value={item.rpe.text.replace('.', ',')} />}
        <Row label="Descanso" value={restText(item.rest)} />
        {item.warmup > 0 && <Row label="Series de calentamiento" value={String(item.warmup)} />}
        {ex.tech && <Row label="Técnica" value={ex.tech} />}
        <div class="row">
          <span class="grow foot">{item.note}</span>
        </div>
      </Group>
      {isWeak && (
        <>
          {groups.map((g) => (
            <Group header={g.part}>
              {g.options.map((o) => (
                <Row label={o} onClick={() => void chooseWeak(o)} value={settings.weakPoints[ex.slot!] === o ? '✓' : undefined} chevron={false} />
              ))}
            </Group>
          ))}
        </>
      )}
      {!isWeak && ex.subs.length > 0 && log && props.onChange && (
        <Group header="Cambiar por" footer="Úsalo si la máquina está ocupada o no la hay en tu gimnasio. El historial de cada variante se guarda por separado.">
          {log.swapped && <Row label={`Volver a ${displayName(ex, settings)}`} onClick={() => swap(null)} accent />}
          {ex.subs.map((s) => (
            <Row label={s} onClick={() => swap(s)} value={log.swapped === s ? '✓' : undefined} chevron={false} />
          ))}
        </Group>
      )}
      {rec.sessions > 0 && (
        <Group header="Tus récords">
          {rec.e1rm != null && <Row label="1RM estimado" value={weight(Math.round(rec.e1rm * 2) / 2, unit)} />}
          {rec.heaviest && <Row label="Serie más pesada" value={`${weight(rec.heaviest.w, unit)} × ${rec.heaviest.reps}`} />}
        </Group>
      )}
      {past.length > 0 && (
        <Group header="Últimas veces">
          {past.map((p) => (
            <Row label={p.sets.map((s) => `${s.w ? num(s.w) + '×' : ''}${s.reps}`).join('  ')} value={daysAgo(p.date)} />
          ))}
        </Group>
      )}
      {log && props.onChange && log.sets.length > 1 && (
        <Group>
          <Row label="Quitar la última serie" danger onClick={() => props.onChange!({ ...log, sets: log.sets.slice(0, -1) })} />
        </Group>
      )}
    </Sheet>
  );
}

function FinishSheet(props: { workout: Workout; routine: Routine; workouts: Workout[]; onClose: () => void; onDone: () => void }) {
  const w = props.workout;
  const sets = w.items.flatMap((i) => i.sets);
  const doneSets = sets.filter((s) => s.done).length;
  const vol = workoutVolume(w);
  const { settings } = useApp();
  const prs = w.items.filter((it) => {
    const prev = recordsFor(it.ex, it.name, props.workouts, w.id);
    return it.sets.some((s) => isPR(s, prev));
  });
  const save = async () => {
    stopRest();
    await saveWorkout({ ...w, finishedAt: new Date().toISOString() });
    showToast('Entrenamiento guardado');
    props.onDone();
  };
  const discard = async () => {
    stopRest();
    await removeWorkout(w.id);
    props.onDone();
  };
  const [confirmDiscard, setConfirm] = useState(false);
  return (
    <Sheet title="Terminar" onClose={props.onClose}>
      <Group>
        <div class="stats">
          <div class="stat">
            <div class="v">{duration(Date.now() - new Date(w.startedAt).getTime())}</div>
            <div class="k">Duración</div>
          </div>
          <div class="stat">
            <div class="v num">
              {doneSets}/{sets.length}
            </div>
            <div class="k">Series</div>
          </div>
          <div class="stat">
            <div class="v num">{num(vol, 0)}</div>
            <div class="k">Volumen ({settings.unit})</div>
          </div>
        </div>
      </Group>
      {prs.length > 0 && (
        <Group header="Récords de hoy">
          {prs.map((p) => (
            <Row label={p.name} />
          ))}
        </Group>
      )}
      <div style={{ margin: '0 16px', display: 'grid', gap: '10px' }}>
        {doneSets < sets.length && <p class="muted foot" style={{ margin: '0 0 4px' }}>Te faltan {sets.length - doneSets} series. Se guardan solo las que marcaste.</p>}
        <button class="btn" onClick={save} disabled={doneSets === 0}>
          Guardar entrenamiento
        </button>
        {!confirmDiscard ? (
          <button class="btn destructive" onClick={() => setConfirm(true)}>
            Descartar entrenamiento
          </button>
        ) : (
          <button class="btn destructive" style={{ fontWeight: 600 }} onClick={discard}>
            Sí, descartar (no se puede deshacer)
          </button>
        )}
      </div>
    </Sheet>
  );
}
