// Cifra la rutina (JSON privado) para publicarla en el repositorio público.
// Uso: ENTRENO_KEY="clave" node scripts/encrypt-routine.ts ruta/routine.json
import { readFileSync, writeFileSync } from 'node:fs';
import { open, seal } from '../src/lib/crypto.ts';

const src = process.argv[2];
const pass = process.env.ENTRENO_KEY;
if (!src || !pass) {
  console.error('Uso: ENTRENO_KEY="clave" node scripts/encrypt-routine.ts routine.json');
  process.exit(1);
}
const data = JSON.parse(readFileSync(src, 'utf8'));
const sealed = await seal(data, pass);
const back = await open<unknown>(sealed, pass);
if (JSON.stringify(back) !== JSON.stringify(data)) throw new Error('La verificación falló');
writeFileSync('public/data/routine.enc.json', JSON.stringify(sealed));
console.log('public/data/routine.enc.json listo');
