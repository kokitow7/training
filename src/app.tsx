import type { JSX } from 'preact';
import { useEffect, useMemo, useState } from 'preact/hooks';
import { open } from './lib/crypto';
import { load, setRoutine, useApp } from './lib/store';
import type { Routine } from './lib/types';
import { NavCtx, type Nav, type Route, type Tab } from './nav';
import { HealthScreen, ShortcutGuide } from './screens/Health';
import { HistoryScreen, WorkoutDetail } from './screens/History';
import { PreviewScreen, ProgramScreen, WarmupScreen } from './screens/Program';
import { ExerciseProgress, ProgressScreen } from './screens/Progress';
import { SessionScreen } from './screens/Session';
import { SettingsScreen } from './screens/Settings';
import { Today } from './screens/Today';
import { fetchSealed, Unlock } from './screens/Unlock';
import { Icon } from './ui';

const TABS: { tab: Tab; label: string; icon: () => JSX.Element }[] = [
  { tab: 'today', label: 'Hoy', icon: Icon.today },
  { tab: 'history', label: 'Historial', icon: Icon.history },
  { tab: 'progress', label: 'Progreso', icon: Icon.progress },
  { tab: 'health', label: 'Salud', icon: Icon.health },
  { tab: 'settings', label: 'Ajustes', icon: Icon.settings },
];

/** Si se publicó una versión nueva de la rutina, la abre con la clave guardada. */
async function refreshRoutine() {
  try {
    const pass = localStorage.getItem('entreno.key');
    if (!pass) return;
    const sealed = await fetchSealed();
    if (sealed.iv === localStorage.getItem('entreno.iv')) return;
    const r = await open<Routine>(sealed, pass);
    await setRoutine(r);
    localStorage.setItem('entreno.iv', sealed.iv);
  } catch {
    /* sin conexión o clave antigua: se queda la versión guardada */
  }
}

export function App() {
  const app = useApp();
  const [tab, setTabState] = useState<Tab>('today');
  const [stacks, setStacks] = useState<Record<Tab, Route[]>>({ today: [], history: [], progress: [], health: [], settings: [] });

  useEffect(() => {
    void load().then(() => void refreshRoutine());
  }, []);

  // Si hay un entrenamiento en curso al abrir la app, ir directo a él.
  useEffect(() => {
    if (app.ready && app.workouts.some((w) => !w.finishedAt) && tab === 'today' && stacks.today.length === 0 && !sessionStorage.getItem('entreno.left')) {
      setStacks((s) => ({ ...s, today: [{ r: 'session' }] }));
    }
  }, [app.ready]);

  const nav: Nav = useMemo(
    () => ({
      tab,
      stack: stacks[tab],
      setTab: (t) => {
        if (t === tab) setStacks((s) => ({ ...s, [t]: [] }));
        setTabState(t);
        window.scrollTo(0, 0);
      },
      push: (r) => {
        setStacks((s) => ({ ...s, [tab]: [...s[tab], r] }));
        window.scrollTo(0, 0);
      },
      pop: () => {
        if (stacks[tab].at(-1)?.r === 'session') sessionStorage.setItem('entreno.left', '1');
        setStacks((s) => ({ ...s, [tab]: s[tab].slice(0, -1) }));
        window.scrollTo(0, 0);
      },
      reset: (r) => {
        setStacks((s) => ({ ...s, [tab]: r ? [r] : [] }));
        window.scrollTo(0, 0);
      },
    }),
    [tab, stacks],
  );

  if (!app.ready) return null;
  if (!app.routine) return <Unlock />;

  const top = stacks[tab].at(-1);
  let view;
  if (top) {
    switch (top.r) {
      case 'session':
        view = <SessionScreen />;
        break;
      case 'program':
        view = <ProgramScreen />;
        break;
      case 'preview':
        view = <PreviewScreen week={top.week} key_={top.key} />;
        break;
      case 'workout':
        view = <WorkoutDetail id={top.id} />;
        break;
      case 'exercise':
        view = <ExerciseProgress ex={top.ex} name={top.name} />;
        break;
      case 'warmup':
        view = <WarmupScreen />;
        break;
      case 'shortcut':
        view = <ShortcutGuide />;
        break;
    }
  } else {
    view =
      tab === 'today' ? <Today /> : tab === 'history' ? <HistoryScreen /> : tab === 'progress' ? <ProgressScreen /> : tab === 'health' ? <HealthScreen /> : <SettingsScreen />;
  }
  const hideTabs = top?.r === 'session';

  return (
    <NavCtx.Provider value={nav}>
      {view}
      {!hideTabs && (
        <nav class="tabbar" aria-label="Secciones">
          {TABS.map((t) => (
            <button class={`tab${t.tab === tab ? ' on' : ''}`} aria-current={t.tab === tab ? 'page' : undefined} onClick={() => nav.setTab(t.tab)}>
              <t.icon />
              {t.label}
            </button>
          ))}
        </nav>
      )}
    </NavCtx.Provider>
  );
}
