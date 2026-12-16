import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import * as DB from '../src/lib/db';
import { workout } from './fixture';

describe('almacenamiento local', () => {
  it('guarda ajustes con valores por defecto', async () => {
    const s = await DB.getSettings();
    expect(s.unit).toBe('kg');
    expect(s.schedule).toEqual({ L1: 2, U1: 3, L2: 6, U2: 0 });
    await DB.saveSettings({ ...s, oneRM: { bench: 80 } });
    expect((await DB.getSettings()).oneRM.bench).toBe(80);
  });
  it('exporta e importa un respaldo sin perder entrenamientos', async () => {
    await DB.putWorkout(workout({ id: 'a' }));
    const b = await DB.exportBackup();
    await DB.wipeAll();
    expect(await DB.listWorkouts()).toHaveLength(0);
    expect(await DB.importBackup(b)).toBe(1);
    expect((await DB.listWorkouts())[0].id).toBe('a');
    expect((await DB.getSettings()).oneRM.bench).toBe(80);
  });
  it('guarda el peso por día y lo incluye en el respaldo', async () => {
    await DB.putWeight({ date: '2026-12-15', kg: 81.2 });
    await DB.putWeight({ date: '2026-12-16', kg: 80.9 });
    await DB.putWeight({ date: '2026-12-16', kg: 80.7 });
    expect(await DB.listWeights()).toEqual([
      { date: '2026-12-15', kg: 81.2 },
      { date: '2026-12-16', kg: 80.7 },
    ]);
    const b = await DB.exportBackup();
    expect(b.version).toBe(2);
    await DB.wipeAll();
    expect(await DB.listWeights()).toHaveLength(0);
    await DB.importBackup(b);
    expect(await DB.listWeights()).toHaveLength(2);
    await DB.deleteWeight('2026-12-15');
    expect(await DB.listWeights()).toEqual([{ date: '2026-12-16', kg: 80.7 }]);
  });
  it('importa respaldos de la versión 1 y completa los ajustes nuevos', async () => {
    await DB.wipeAll();
    const old = { app: 'entreno', version: 1, exportedAt: '2026-12-16T00:00:00Z', settings: { unit: 'kg', oneRM: { squat: 100 } }, workouts: [workout({ id: 'b' })] };
    expect(await DB.importBackup(old as never)).toBe(1);
    const s = await DB.getSettings();
    expect(s.oneRM.squat).toBe(100);
    expect(s.body).toEqual(DB.DEFAULT_BODY);
    expect(await DB.listWeights()).toHaveLength(0);
  });
  it('guarda lo último que llegó del Atajo', async () => {
    expect(await DB.getHealthImport()).toBeNull();
    const h = { at: '2026-12-16T12:00:00Z', raw: 'activa: 500', active: [500], resting: [], steps: [], restingHR: [], sleepMin: null, weight: null };
    await DB.saveHealthImport(h);
    expect(await DB.getHealthImport()).toEqual(h);
  });
  it('rechaza archivos que no son respaldos', async () => {
    await expect(DB.importBackup({} as never)).rejects.toThrow();
  });
});
