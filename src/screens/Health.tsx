import { useState } from 'preact/hooks';
import { NumField } from '../fields';
import { daysAgo, localDay, num, shortDate, timeOf } from '../lib/format';
import {
  adaptive,
  currentWeight,
  fullDays,
  hasData,
  mean,
  parseHealth,
  readiness,
  targets,
  weightTrend,
  type Energy,
  type Readiness,
} from '../lib/health';
import { saveWeight, setHealthImport, updateBody, useApp, type AppState } from '../lib/store';
import type { Goal } from '../lib/types';
import { useNav } from '../nav';
import { Group, Page, Row, Sheet, showToast } from '../ui';
import { Chart } from './Progress';

export const SHORTCUT_NAME = 'Entreno Salud';
const TEMPLATE = 'ENTRENO\nactiva: \nreposo: \npasos: \nfc: \nsueño: ';
const LB = 0.45359237;

const GOALS: { value: Goal; label: string; text: string }[] = [
  { value: 'maintain', label: 'Mantener el peso', text: 'mantener tu peso' },
  { value: 'slow', label: 'Bajar 0,25 % por semana', text: 'bajar el 0,25 % de tu peso por semana' },
  { value: 'moderate', label: 'Bajar 0,5 % por semana', text: 'bajar el 0,5 % de tu peso por semana' },
];

const RESTING_FROM: Record<Energy['restingFrom'], string> = {
  salud: 'promedio de Salud',
  manual: 'el que escribiste',
  formula: 'fórmula de Mifflin-St Jeor',
};

export const sleepText = (min: number) => `${Math.floor(min / 60)} h ${String(Math.round(min % 60)).padStart(2, '0')} min`;

/** Todo lo que se calcula para la comida del día a partir del estado de la app. */
export function nutritionFor(app: Pick<AppState, 'settings' | 'weights' | 'health'>, now = new Date()) {
  const today = localDay(now);
  const s = app.settings;
  const fallback = s.bodyWeight ? (s.unit === 'lb' ? s.bodyWeight * LB : s.bodyWeight) : null;
  const kg = currentWeight(app.weights, today, fallback);
  const trend = weightTrend(app.weights, today);
  return {
    today,
    kg,
    t: targets(s.body, kg, app.health, now),
    trend,
    adjust: kg ? adaptive(s.body, kg, trend, today) : null,
    ready: readiness(app.health, now),
  };
}

const perDay = (xs: number[], unit: string) => {
  const m = mean(fullDays(xs));
  return m == null ? '—' : `${num(m, 0)}${unit}`;
};

const signed = (n: number) => `${n > 0 ? '+' : '−'}${num(Math.abs(n), 0)}`;

export function ReadinessNotes(props: { ready: Readiness }) {
  const r = props.ready;
  if (r.sleepMin == null && !r.hr) return null;
  return (
    <Group header="Hoy ten en cuenta">
      {r.sleepMin != null && (
        <p class="note">
          Dormiste {sleepText(r.sleepMin)}. Con 6 horas o menos el rendimiento baja en promedio un 7,6 %, sobre todo si entrenas por la tarde. Entrena igual,
          pero quédate en la parte baja del RPE indicado.
        </p>
      )}
      {r.hr && (
        <p class="note">
          Tu pulso en reposo está en {num(r.hr.latest, 0)} lpm, {num(r.hr.latest - r.hr.base, 0)} por encima de tu media de los últimos días. Suele subir con el
          cansancio, el estrés o al empezar un resfriado. Si además te sientes mal, descansa hoy.
        </p>
      )}
    </Group>
  );
}

export function HealthScreen() {
  const app = useApp();
  const nav = useNav();
  const { settings, weights, health } = app;
  const body = settings.body;
  const n = nutritionFor(app);
  const [awaiting, setAwaiting] = useState(() => sessionStorage.getItem('entreno.await') === '1');
  const [manual, setManual] = useState<string | null>(null);
  const [explain, setExplain] = useState(false);
  const [showRaw, setShowRaw] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);

  const accept = async (text: string) => {
    const p = parseHealth(text);
    if (!p || !hasData(p)) {
      setManual(text);
      showToast('No encontré datos de Salud en ese texto');
      return;
    }
    await setHealthImport({ at: new Date().toISOString(), raw: text.slice(0, 4000), ...p });
    sessionStorage.removeItem('entreno.await');
    setAwaiting(false);
    setManual(null);
    showToast('Datos de Salud actualizados');
  };

  const paste = async () => {
    let text = '';
    try {
      text = (await navigator.clipboard?.readText?.()) ?? '';
    } catch {
      text = '';
    }
    if (text.trim()) await accept(text);
    else setManual('');
  };

  const runShortcut = () => {
    sessionStorage.setItem('entreno.await', '1');
    setAwaiting(true);
    window.location.href = `shortcuts://run-shortcut?name=${encodeURIComponent(SHORTCUT_NAME)}`;
  };

  const t = n.t;
  const e = t?.energy;
  const todayEntry = weights.find((w) => w.date === n.today);
  const past = weights.filter((w) => w.date !== n.today).slice(-5).reverse();
  const editEntry = editing ? weights.find((w) => w.date === editing) : undefined;
  const goal = GOALS.find((g) => g.value === body.goal) ?? GOALS[2];
  const hr = health?.restingHR ?? [];

  const restingFooter = e
    ? e.restingFrom === 'salud'
      ? `Ahora uso el promedio de Salud: ${num(e.resting, 0)} kcal. Lo de aquí solo cuenta si Salud no lo trae.`
      : e.restingFrom === 'manual'
        ? `Uso el que escribiste: ${num(e.resting, 0)} kcal al día.`
        : `Calculado con la fórmula de Mifflin-St Jeor: ${num(e.resting, 0)} kcal al día. Si Zepp te muestra otro valor, escríbelo arriba.`
    : 'Escribe el que te muestra Zepp, o completa sexo, año de nacimiento y estatura para calcularlo con la fórmula de Mifflin-St Jeor.';

  return (
    <Page title="Salud" subtitle="Calorías, proteína y peso">
      {awaiting && (
        <Group footer="Cuando el Atajo termine, vuelve aquí y toca el botón. El iPhone te pedirá confirmar con Pegar.">
          <div style={{ padding: '16px' }}>
            <button class="btn" onClick={() => void paste()}>
              Pegar datos de Salud
            </button>
          </div>
        </Group>
      )}

      {t ? (
        <Group>
          <div class="hero">
            <div class="eyebrow">Para comer hoy</div>
            <div class="macros">
              <div>
                <span class="big num">{num(t.kcal, 0)}</span>
                <span class="unit">kcal</span>
              </div>
              <div>
                <span class="big num">{num(t.protein, 0)}</span>
                <span class="unit">g de proteína</span>
              </div>
            </div>
            <div class="meta">
              {t.deficit > 0
                ? `Gastas unas ${num(t.energy.tdee, 0)} kcal al día; te quito ${num(t.deficit, 0)} para ${goal.text}.`
                : `Gastas unas ${num(t.energy.tdee, 0)} kcal al día; con eso mantienes tu peso.`}
              {body.kcalAdjust !== 0 && ` Ajuste por tu peso: ${signed(body.kcalAdjust)} kcal.`}
              {t.floored && ' No bajo de tu gasto en reposo.'}
            </div>
          </div>
          <Row label="Cómo lo calculo" onClick={() => setExplain(true)} />
        </Group>
      ) : (
        <Group
          header="Para calcular tus calorías"
          footer={n.kg == null ? 'Primero registra tu peso de hoy, más abajo.' : 'Falta tu gasto en reposo: escríbelo más abajo o completa tus datos para calcularlo.'}
        >
          <div class="note">Con tu peso y tu gasto en reposo te digo cuántas calorías y cuánta proteína comer cada día.</div>
        </Group>
      )}

      <ReadinessNotes ready={n.ready} />

      <Group
        header="Datos de Salud"
        footer={
          health
            ? `Promedio por día, sin contar el primer día ni hoy, que pueden estar incompletos. Actualizado ${daysAgo(health.at)} a las ${timeOf(health.at)}`
            : 'Una app web no puede leer Salud directamente. El Atajo «Entreno Salud» lee tus datos en el iPhone y los copia para que los pegues aquí.'
        }
      >
        {health && (
          <>
            <Row label="Energía activa" value={perDay(health.active, ' kcal')} />
            <Row label="Energía en reposo" value={perDay(health.resting, ' kcal')} />
            <Row label="Pasos" value={perDay(health.steps, '')} />
            <Row label="Pulso en reposo" value={hr.length ? `${num(hr[hr.length - 1], 0)} lpm` : '—'} />
            {health.sleepMin != null && <Row label="Sueño" value={sleepText(health.sleepMin)} />}
          </>
        )}
        <Row label="Traer datos de Salud" accent onClick={runShortcut} />
        <Row label="Pegar datos" accent onClick={() => void paste()} />
        <Row label="Crear el Atajo" onClick={() => nav.push({ r: 'shortcut' })} />
        {health && <Row label="Ver lo que llegó" onClick={() => setShowRaw(true)} />}
      </Group>

      <Group
        header="Peso"
        footer={
          n.trend
            ? `Tendencia: ${n.trend.rate <= 0 ? 'bajas' : 'subes'} ${num(Math.abs(n.trend.rate))} kg por semana en las últimas ${Math.round(n.trend.span / 7)} semanas.` +
              (n.adjust ? ` Con tu objetivo deberías ${n.adjust.expected < 0 ? `bajar unos ${num(-n.adjust.expected)} kg` : 'mantenerte'}.` : '')
            : 'Pésate en ayunas, al levantarte, 3 o más veces por semana. Con 2 semanas de registros ajusto las calorías según cómo cambie tu peso.'
        }
      >
        {weights.length >= 2 && (
          <div style={{ padding: '12px 8px 4px 16px' }}>
            <Chart points={weights.slice(-60).map((w) => ({ date: `${w.date}T12:00:00`, v: w.kg }))} unit="kg" label="Peso" digits={1} minRange={2} />
          </div>
        )}
        <div class="row">
          <span class="grow">Hoy</span>
          <NumField
            class="inline num"
            label="Peso de hoy"
            value={todayEntry?.kg ?? null}
            placeholder="kg"
            onChange={(v) => {
              if (v == null) void saveWeight(n.today, null);
              else if (v >= 30 && v <= 300) void saveWeight(n.today, v);
            }}
          />
        </div>
        {past.map((w) => (
          <Row label={shortDate(`${w.date}T12:00:00`)} value={`${num(w.kg)} kg`} onClick={() => setEditing(w.date)} />
        ))}
        {n.adjust && (
          <Row
            label={`${n.adjust.delta < 0 ? 'Bajar' : 'Subir'} ${num(Math.abs(n.adjust.delta), 0)} kcal al día`}
            sub="Según cómo cambió tu peso"
            accent
            onClick={() =>
              void updateBody({ kcalAdjust: body.kcalAdjust + n.adjust!.delta, adjustedOn: n.today }).then(() => showToast('Objetivo ajustado'))
            }
          />
        )}
      </Group>

      <Group header="Objetivo">
        <div class="row">
          <span class="grow">Ritmo</span>
          <select class="inline" aria-label="Objetivo de peso" value={body.goal} onChange={(ev) => void updateBody({ goal: (ev.currentTarget as HTMLSelectElement).value as Goal })}>
            {GOALS.map((g) => (
              <option value={g.value}>{g.label}</option>
            ))}
          </select>
        </div>
        <div class="row">
          <span class="grow">Proteína</span>
          <select
            class="inline"
            aria-label="Proteína por kg"
            value={String(body.proteinPerKg)}
            onChange={(ev) => void updateBody({ proteinPerKg: Number((ev.currentTarget as HTMLSelectElement).value) })}
          >
            {[1.6, 1.8, 2, 2.2].map((v) => (
              <option value={String(v)}>{`\u200e${num(v)} g por kg\u200e`}</option>
            ))}
          </select>
        </div>
        {body.kcalAdjust !== 0 && <Row label="Quitar el ajuste por tu peso" sub={`${signed(body.kcalAdjust)} kcal al día`} accent onClick={() => void updateBody({ kcalAdjust: 0, adjustedOn: null })} />}
      </Group>

      <Group header="Gasto en reposo" footer={restingFooter}>
        <div class="row">
          <span class="grow">Gasto en reposo</span>
          <NumField class="inline num" integer label="Gasto en reposo" value={body.restingKcal} placeholder="kcal" onChange={(v) => void updateBody({ restingKcal: v })} />
        </div>
        <div class="row">
          <span class="grow">Sexo</span>
          <select
            class="inline"
            aria-label="Sexo"
            value={body.sex ?? ''}
            onChange={(ev) => void updateBody({ sex: ((ev.currentTarget as HTMLSelectElement).value || null) as 'm' | 'f' | null })}
          >
            <option value="">Sin elegir</option>
            <option value="m">Hombre</option>
            <option value="f">Mujer</option>
          </select>
        </div>
        <div class="row">
          <span class="grow">Año de nacimiento</span>
          <NumField class="inline num" integer label="Año de nacimiento" value={body.birthYear} placeholder="año" onChange={(v) => void updateBody({ birthYear: v })} />
        </div>
        <div class="row">
          <span class="grow">Estatura</span>
          <NumField class="inline num" integer label="Estatura" value={body.height} placeholder="cm" onChange={(v) => void updateBody({ height: v })} />
        </div>
      </Group>

      {explain && t && e && (
        <Sheet title="Cómo lo calculo" onClose={() => setExplain(false)}>
          <Group header="Gasto del día">
            <Row label="En reposo" sub={RESTING_FROM[e.restingFrom]} value={`${num(e.resting, 0)} kcal`} />
            <Row
              label="Actividad"
              sub={e.activeFrom === 'salud' ? `promedio de ${e.days} días de Salud` : 'estimada: 50 % del gasto en reposo'}
              value={`${num(e.active, 0)} kcal`}
            />
            <Row label="Total" value={`${num(e.tdee, 0)} kcal`} />
          </Group>
          <Group
            header="Objetivo"
            footer="Bajar entre 0,5 y 1 % del peso por semana ayuda a conservar músculo, y con un déficit de unas 500 kcal al día ya no se gana masa magra. Por eso el ritmo más rápido aquí es 0,5 % por semana y nunca más de 500 kcal."
          >
            <Row label="Déficit" sub={goal.label.toLowerCase()} value={`${num(t.deficit, 0)} kcal`} />
            {body.kcalAdjust !== 0 && <Row label="Ajuste por tu peso" value={`${signed(body.kcalAdjust)} kcal`} />}
            <Row label="Para comer" value={`${num(t.kcal, 0)} kcal`} />
          </Group>
          <Group
            header="Proteína"
            footer={`En promedio, más de 1,6 g por kg al día no añadió músculo, pero el margen llega a 2,2 g; en déficit conviene la parte alta. Repártela en 3 a 5 comidas de unos ${num(Math.round((0.4 * (n.kg ?? 0)) / 5) * 5, 0)} g.`}
          >
            <Row label={`${num(body.proteinPerKg)} g × ${num(n.kg ?? 0)} kg`} value={`${num(t.protein, 0)} g`} />
          </Group>
          <Group header="Por qué se ajusta con tu peso">
            <p class="note">
              En las pruebas, ningún reloj midió el gasto con menos de un 20 % de error. Si en 2 o 3 semanas tu peso no cambia al ritmo previsto, te propongo subir o
              bajar el objetivo, como mucho 250 kcal cada vez.
            </p>
          </Group>
          <Group header="Referencias">
            <div class="refs">
              <a href="https://doi.org/10.1093/ajcn/51.2.241">Mifflin y col., 1990. Ecuación del gasto en reposo.</a>
              <a href="https://doi.org/10.1136/bjsports-2017-097608">Morton y col., 2018. Proteína y músculo con entrenamiento de fuerza.</a>
              <a href="https://doi.org/10.1186/1550-2783-11-20">Helms y col., 2014. Ritmo de pérdida de peso y proteína en déficit.</a>
              <a href="https://doi.org/10.1111/sms.14075">Murphy y Koehler, 2022. Déficit calórico y masa magra.</a>
              <a href="https://doi.org/10.3390/jpm7020003">Shcherbina y col., 2017. Precisión del gasto medido por relojes.</a>
              <a href="https://doi.org/10.1007/s40279-022-01706-y">Craven y col., 2022. Falta de sueño y rendimiento.</a>
            </div>
          </Group>
        </Sheet>
      )}

      {manual != null && (
        <Sheet title="Pegar datos" onClose={() => setManual(null)}>
          <Group footer="Mantén pulsado el cuadro, elige Pegar y toca Usar. El texto del Atajo empieza por ENTRENO.">
            <textarea
              class="paste"
              aria-label="Texto del Atajo"
              rows={8}
              value={manual}
              onInput={(ev) => setManual((ev.currentTarget as HTMLTextAreaElement).value)}
            />
          </Group>
          <div style={{ margin: '0 16px' }}>
            <button class="btn" disabled={!manual.trim()} onClick={() => void accept(manual)}>
              Usar estos datos
            </button>
          </div>
        </Sheet>
      )}

      {showRaw && health && (
        <Sheet title="Lo que llegó" onClose={() => setShowRaw(false)}>
          <Group header="Leído, del día más antiguo al más reciente" footer="Compáralo con la app Salud. Si algo no coincide, revisa los pasos del Atajo.">
            <Row label="Energía activa" sub={health.active.map((x) => num(x, 0)).join(' · ') || '—'} />
            <Row label="Energía en reposo" sub={health.resting.map((x) => num(x, 0)).join(' · ') || '—'} />
            <Row label="Pasos" sub={health.steps.map((x) => num(x, 0)).join(' · ') || '—'} />
            <Row label="Pulso en reposo" sub={hr.map((x) => num(x, 0)).join(' · ') || '—'} />
            <Row label="Sueño" sub={health.sleepMin != null ? sleepText(health.sleepMin) : '—'} />
          </Group>
          <Group header="Texto recibido">
            <pre class="code">{health.raw}</pre>
          </Group>
        </Sheet>
      )}

      {editing && editEntry && (
        <Sheet title={shortDate(`${editing}T12:00:00`)} onClose={() => setEditing(null)}>
          <Group>
            <div class="row">
              <span class="grow">Peso</span>
              <NumField
                class="inline num"
                label="Peso de ese día"
                value={editEntry.kg}
                placeholder="kg"
                onChange={(v) => {
                  if (v != null && v >= 30 && v <= 300) void saveWeight(editing, v);
                }}
              />
            </div>
          </Group>
          <Group>
            <Row
              label="Borrar este registro"
              danger
              onClick={() => {
                void saveWeight(editing, null);
                setEditing(null);
              }}
            />
          </Group>
        </Sheet>
      )}
    </Page>
  );
}

export function ShortcutGuide() {
  const nav = useNav();
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(TEMPLATE);
      showToast('Plantilla copiada');
    } catch {
      showToast('No pude copiarla; escríbela a mano');
    }
  };
  return (
    <Page title="Crear el Atajo" back={{ label: 'Salud', onClick: nav.pop }}>
      <Group footer="Se crea una sola vez. El Atajo lee tus datos en el iPhone y los copia; no se envían a ningún servidor.">
        <ol class="steps">
          <li>
            Abre la app <b>Atajos</b>, toca <b>+</b> y ponle de nombre <b>{SHORTCUT_NAME}</b>, tal cual, para que el botón de esta app lo encuentre.
          </li>
          <li>
            Agrega la acción <b>Buscar muestras de salud</b> y ajústala así:
            <ul>
              <li>
                Tipo: <b>Energía activa</b>
              </li>
              <li>
                Fecha de inicio: <b>en los últimos 7 días</b>
              </li>
              <li>
                Agrupar por: <b>Día</b>
              </li>
              <li>
                Ordenar por: <b>Fecha de inicio</b>, orden <b>Más antiguo primero</b>
              </li>
            </ul>
          </li>
          <li>
            Duplica esa acción tres veces (mantenla pulsada y elige <b>Duplicar</b>) y cambia solo el tipo: <b>Energía en reposo</b>, <b>Pasos</b> y{' '}
            <b>Frecuencia cardiaca en reposo</b>.
          </li>
          <li>
            Opcional, para el sueño: duplica una más con tipo <b>Análisis del sueño</b>, fecha <b>en los últimos 1 días</b> y sin agrupar.
          </li>
          <li>
            Agrega la acción <b>Texto</b> y pega la plantilla de abajo. Pon el cursor al final de cada línea, toca <b>Seleccionar variable</b> encima del teclado y
            toca la búsqueda que le corresponde: la de energía activa en «activa», la de energía en reposo en «reposo», y así con las demás.
          </li>
          <li>
            Agrega <b>Copiar al portapapeles</b>.
          </li>
          <li>
            Ejecútalo una vez desde Atajos y permite el acceso a Salud cuando te lo pida.
          </li>
        </ol>
      </Group>
      <Group header="Plantilla para la acción Texto">
        <pre class="code">{TEMPLATE}</pre>
        <Row label="Copiar plantilla" accent onClick={() => void copy()} />
      </Group>
      <Group header="Cada día">
        <ol class="steps">
          <li>
            En Salud toca <b>Traer datos de Salud</b>: se abre Atajos y lo ejecuta.
          </li>
          <li>
            Vuelve a Entreno y toca <b>Pegar datos de Salud</b>. El iPhone te pedirá confirmar con <b>Pegar</b>.
          </li>
        </ol>
      </Group>
    </Page>
  );
}
