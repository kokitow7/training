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
  it('rechaza archivos que no son respaldos', async () => {
    await expect(DB.importBackup({} as never)).rejects.toThrow();
  });
});
