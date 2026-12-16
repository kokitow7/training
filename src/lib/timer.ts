import { useEffect, useState } from 'preact/hooks';

/** Temporizador de descanso. Guarda la hora de fin para sobrevivir a recargas. */
interface TimerState {
  endsAt: number | null;
  total: number;
  label: string;
}

const KEY = 'entreno.timer';
let state: TimerState = read();
const subs = new Set<() => void>();
let beeped = false;
let ctx: AudioContext | null = null;

function read(): TimerState {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (s && s.endsAt && s.endsAt > Date.now() - 60_000) return s;
  } catch {
    /* sin almacenamiento */
  }
  return { endsAt: null, total: 0, label: '' };
}

function write(s: TimerState) {
  state = s;
  beeped = false;
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* sin almacenamiento */
  }
  subs.forEach((f) => f());
}

/** iOS solo deja sonar audio si se prepara durante un toque. */
export function primeAudio() {
  try {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!ctx && AC) ctx = new AC();
    if (ctx?.state === 'suspended') void ctx.resume();
  } catch {
    /* sin audio */
  }
}

function beep() {
  if (!ctx) return;
  const t = ctx.currentTime;
  for (const [i, f] of [880, 1175].entries()) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.value = f;
    o.type = 'sine';
    g.gain.setValueAtTime(0.0001, t + i * 0.18);
    g.gain.exponentialRampToValueAtTime(0.25, t + i * 0.18 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.18 + 0.16);
    o.connect(g).connect(ctx.destination);
    o.start(t + i * 0.18);
    o.stop(t + i * 0.18 + 0.17);
  }
  navigator.vibrate?.(200);
}

export function startRest(seconds: number, label: string) {
  if (seconds <= 0) return;
  write({ endsAt: Date.now() + seconds * 1000, total: seconds, label });
}

export function addRest(seconds: number) {
  if (!state.endsAt) return;
  const endsAt = Math.max(Date.now(), state.endsAt + seconds * 1000);
  write({ ...state, endsAt, total: Math.max(1, state.total + seconds) });
}

export function stopRest() {
  write({ endsAt: null, total: 0, label: '' });
}

export function useRest(sound: boolean) {
  const [, force] = useState(0);
  useEffect(() => {
    const f = () => force((n) => n + 1);
    subs.add(f);
    const t = window.setInterval(() => {
      if (state.endsAt) {
        if (!beeped && Date.now() >= state.endsAt) {
          beeped = true;
          if (sound) beep();
        }
        f();
      }
    }, 250);
    return () => {
      subs.delete(f);
      window.clearInterval(t);
    };
  }, [sound]);
  const left = state.endsAt ? (state.endsAt - Date.now()) / 1000 : 0;
  return { active: state.endsAt != null, left, total: state.total, label: state.label };
}

/** Mantiene la pantalla encendida mientras se entrena (si el navegador lo permite). */
export function useWakeLock(on: boolean) {
  useEffect(() => {
    if (!on || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    const req = async () => {
      try {
        lock = await navigator.wakeLock.request('screen');
      } catch {
        /* no permitido */
      }
    };
    const vis = () => {
      if (document.visibilityState === 'visible') void req();
    };
    void req();
    document.addEventListener('visibilitychange', vis);
    return () => {
      document.removeEventListener('visibilitychange', vis);
      void lock?.release().catch(() => {});
    };
  }, [on]);
}
