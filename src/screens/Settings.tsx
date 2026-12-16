import { useState } from 'preact/hooks';
import { NumField } from '../fields';
import { e1rm } from '../lib/calc';
import * as DB from '../lib/db';
import { num, weight, WEEKDAYS } from '../lib/format';
import { KEYS } from '../lib/schedule';
import { reloadAll, updateSettings, useApp } from '../lib/store';
import type { Lift, SessionKey } from '../lib/types';
import { Group, Row, Page, Segmented, showToast } from '../ui';

const LIFTS: { lift: Lift; name: string }[] = [
  { lift: 'squat', name: 'Sentadilla' },
  { lift: 'bench', name: 'Press de banca' },
  { lift: 'deadlift', name: 'Peso muerto' },
];

export function SettingsScreen() {
  const { routine, settings, workouts } = useApp();
  const [cw, setCw] = useState<number | null>(null);
  const [cr, setCr] = useState<number | null>(null);
  const [wipe, setWipe] = useState(false);
  if (!routine) return null;
  const unit = settings.unit;
  const est = cw && cr ? e1rm(cw, cr) : null;

  const exportBackup = async () => {
    const data = await DB.exportBackup();
    const name = `entreno-respaldo-${new Date().toISOString().slice(0, 10)}.json`;
    const file = new File([JSON.stringify(data, null, 1)], name, { type: 'application/json' });
    try {
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: 'Respaldo de Entreno' });
        return;
      }
    } catch (e) {
      if ((e as Error).name === 'AbortError') return;
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(file);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };

  const importBackup = async (f: File | undefined) => {
    if (!f) return;
    try {
      const n = await DB.importBackup(JSON.parse(await f.text()));
      await reloadAll();
      showToast(`Respaldo importado: ${n} entrenamientos`);
    } catch {
      showToast('Ese archivo no es un respaldo de Entreno');
    }
  };

  const sessionName = (k: SessionKey) => routine.weeks[0].sessions.find((s) => s.key === k)?.name ?? k;

  return (
    <Page title="Ajustes">
      <Group header="Unidad" footer="Cambiar la unidad no convierte lo que ya registraste.">
        <div style={{ padding: '10px 16px' }}>
          <Segmented
            value={unit}
            options={[
              { value: 'kg', label: 'Kilogramos' },
              { value: 'lb', label: 'Libras' },
            ]}
            onChange={(u) => void updateSettings({ unit: u })}
          />
        </div>
      </Group>

      <Group
        header="Tu 1RM"
        footer="La sentadilla, la banca y el peso muerto del programa van en % de tu 1RM. Si no lo sabes, calcúlalo abajo con una serie reciente."
      >
        {LIFTS.map(({ lift, name }) => (
          <div class="row">
            <span class="grow">{name}</span>
            <NumField
              class="inline num"
              label={`1RM de ${name}`}
              value={settings.oneRM[lift] ?? null}
              placeholder={unit}
              onChange={(v) => void updateSettings({ oneRM: { ...settings.oneRM, [lift]: v ?? undefined } })}
            />
          </div>
        ))}
      </Group>

      <Group header="Calcular 1RM" footer={est ? `Tu 1RM estimado es ${weight(Math.round(est * 2) / 2, unit)}. Toca un ejercicio para usarlo.` : 'Escribe el peso y las reps de una serie hecha casi al fallo.'}>
        <div class="calc">
          <NumField label="Peso de la serie" value={cw} onChange={setCw} placeholder={unit} />
          <span class="muted">×</span>
          <NumField label="Reps de la serie" value={cr} onChange={setCr} placeholder="reps" integer />
          <span class="muted num" style={{ minWidth: '64px', textAlign: 'right' }}>
            {est ? weight(Math.round(est * 2) / 2, unit) : '—'}
          </span>
        </div>
        {est &&
          LIFTS.map(({ lift, name }) => (
            <Row label={`Usar para ${name.toLowerCase()}`} accent onClick={() => void updateSettings({ oneRM: { ...settings.oneRM, [lift]: Math.round(est * 2) / 2 } }).then(() => showToast(`1RM de ${name.toLowerCase()} guardado`))} />
          ))}
      </Group>

      <Group header="Puntos débiles" footer="El programa trae un ejercicio libre en cada sesión para el músculo que quieras priorizar. Elige uno por tren y mantenlo todo el programa.">
        {(['upper', 'lower'] as const).map((slot) => (
          <div class="row">
            <span class="grow">{slot === 'upper' ? 'Tren superior' : 'Tren inferior'}</span>
            <select
              class="inline"
              aria-label={slot === 'upper' ? 'Punto débil del tren superior' : 'Punto débil del tren inferior'}
              value={settings.weakPoints[slot] ?? ''}
              onChange={(e) => void updateSettings({ weakPoints: { ...settings.weakPoints, [slot]: (e.currentTarget as HTMLSelectElement).value || null } })}
            >
              <option value="">Sin elegir</option>
              {routine.weakPoints[slot].map((g) => (
                <optgroup label={g.part}>
                  {g.options.map((o) => (
                    <option value={o}>{o}</option>
                  ))}
                </optgroup>
              ))}
            </select>
          </div>
        ))}
      </Group>

      <Group header="Días de entrenamiento">
        {KEYS.map((k) => (
          <div class="row">
            <span class="grow">{sessionName(k)}</span>
            <select
              class="inline"
              aria-label={`Día de ${sessionName(k)}`}
              value={String(settings.schedule[k])}
              onChange={(e) => void updateSettings({ schedule: { ...settings.schedule, [k]: Number((e.currentTarget as HTMLSelectElement).value) } })}
            >
              {[1, 2, 3, 4, 5, 6, 0].map((d) => (
                <option value={String(d)}>{WEEKDAYS[d]}</option>
              ))}
            </select>
          </div>
        ))}
      </Group>

      <Group header="Tu cuerpo" footer="Lo usaré para calcular tus calorías y proteína cuando conectemos Salud.">
        <div class="row">
          <span class="grow">Peso corporal</span>
          <NumField class="inline num" label="Peso corporal" value={settings.bodyWeight} placeholder={unit} onChange={(v) => void updateSettings({ bodyWeight: v })} />
        </div>
      </Group>

      <Group>
        <div class="row">
          <span class="grow">Sonido al terminar el descanso</span>
          <label class="switch">
            <input type="checkbox" checked={settings.sound} onChange={(e) => void updateSettings({ sound: (e.currentTarget as HTMLInputElement).checked })} aria-label="Sonido al terminar el descanso" />
            <i />
          </label>
        </div>
      </Group>

      <Group header="Respaldo" footer={`Tus datos viven solo en este iPhone (${workouts.length} entrenamientos). Exporta un respaldo de vez en cuando y guárdalo en Archivos o iCloud Drive.`}>
        <Row label="Exportar respaldo" accent onClick={() => void exportBackup()} />
        <label class="row" style={{ cursor: 'pointer' }}>
          <span class="grow accent">Importar respaldo</span>
          <input type="file" accept="application/json,.json" style={{ display: 'none' }} onChange={(e) => void importBackup((e.currentTarget as HTMLInputElement).files?.[0])} />
        </label>
      </Group>

      <Group header="Acerca de">
        <Row label="Rutina" sub={routine.source} />
        <div class="row">
          <span class="grow foot">
            Dibujos de ejercicios: <a href="https://github.com/everkinetic/data">Everkinetic</a>, licencia{' '}
            <a href="https://creativecommons.org/licenses/by-sa/4.0/deed.es">CC BY-SA 4.0</a>. En modo oscuro se muestran con los colores invertidos.
          </span>
        </div>
        <Row label="Versión" value={`${__APP_VERSION__}`} />
      </Group>

      <Group>
        {!wipe ? (
          <Row label="Borrar todos los datos" danger onClick={() => setWipe(true)} />
        ) : (
          <Row
            label="Sí, borrar todo (no se puede deshacer)"
            danger
            onClick={async () => {
              await DB.wipeAll();
              try {
                localStorage.clear();
              } catch {
                /* nada */
              }
              location.reload();
            }}
          />
        )}
      </Group>
      <p class="credit" style={{ textAlign: 'center', marginBottom: '24px' }}>
        {num(workouts.length, 0)} entrenamientos guardados
      </p>
    </Page>
  );
}
