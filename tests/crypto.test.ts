import { describe, expect, it } from 'vitest';
import { normalizeKey, open, seal } from '../src/lib/crypto';

describe('rutina cifrada', () => {
  it('se abre con la clave correcta, aunque cambien mayúsculas, tildes o espacios', async () => {
    const data = { hola: 'mundo', n: [1, 2, 3] };
    const sealed = await seal(data, 'roble-sol-cafe-42', 1000);
    expect(await open(sealed, 'Roble-Sol-Café-42 ')).toEqual(data);
    expect(normalizeKey(' Roble Sol ')).toBe('roble-sol');
  });
  it('falla con una clave incorrecta', async () => {
    const sealed = await seal({ a: 1 }, 'buena', 1000);
    await expect(open(sealed, 'mala')).rejects.toThrow();
  });
});
