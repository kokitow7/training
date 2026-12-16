import { useState } from 'preact/hooks';
import { open, type Sealed } from '../lib/crypto';
import { setRoutine } from '../lib/store';
import type { Routine } from '../lib/types';

export async function fetchSealed(): Promise<Sealed> {
  const res = await fetch('data/routine.enc.json', { cache: 'no-cache' });
  if (!res.ok) throw new Error('No se pudo descargar la rutina');
  return res.json();
}

export function Unlock() {
  const [pass, setPass] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const submit = async (e: Event) => {
    e.preventDefault();
    setBusy(true);
    setErr('');
    try {
      const sealed = await fetchSealed();
      const routine = await open<Routine>(sealed, pass);
      try {
        localStorage.setItem('entreno.key', pass);
        localStorage.setItem('entreno.iv', sealed.iv);
      } catch {
        /* sin almacenamiento */
      }
      void navigator.storage?.persist?.();
      await setRoutine(routine);
    } catch (x) {
      setErr(x instanceof Error && x.message.includes('descargar') ? 'Sin conexión: conéctate a internet la primera vez.' : 'Esa clave no abre la rutina. Revísala e inténtalo de nuevo.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form class="unlock" onSubmit={submit}>
      <h1>Entreno</h1>
      <p>Escribe la clave de tu rutina. Solo te la pido esta vez; después la app funciona sin conexión.</p>
      <input
        class="field"
        type="text"
        autocomplete="off"
        autocapitalize="none"
        spellcheck={false}
        placeholder="clave-de-la-rutina"
        value={pass}
        onInput={(e) => setPass((e.currentTarget as HTMLInputElement).value)}
        aria-label="Clave de la rutina"
      />
      {err && <div class="err" role="alert">{err}</div>}
      <button class="btn" disabled={!pass.trim() || busy}>
        {busy ? 'Abriendo…' : 'Abrir rutina'}
      </button>
    </form>
  );
}
