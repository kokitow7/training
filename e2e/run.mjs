// Recorrido completo de la app en un iPhone simulado (Chromium) con capturas.
// Uso: ENTRENO_KEY=... node e2e/run.mjs http://localhost:4173/
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const URL_ = process.argv[2] || 'http://localhost:4173/';
const KEY = process.env.ENTRENO_KEY;
const OUT = 'e2e/out';
mkdirSync(OUT, { recursive: true });

const iphone = {
  viewport: { width: 393, height: 852 },
  deviceScaleFactor: 3,
  isMobile: true,
  hasTouch: true,
  locale: 'es-CO',
  timezoneId: 'America/Bogota',
  userAgent:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
};

const errors = [];
const browser = await chromium.launch();
const ctx = await browser.newContext({ ...iphone, colorScheme: 'light' });
const page = await ctx.newPage();
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
await page.clock.install({ time: new Date('2026-12-15T06:30:00-05:00') });

const shot = async (name, p = page) => {
  await p.waitForTimeout(350);
  await p.screenshot({ path: `${OUT}/${name}.png` });
  console.log('captura', name);
};
const step = (t) => console.log('·', t);

await page.goto(URL_);
await page.getByRole('heading', { name: 'Entreno' }).waitFor();
await shot('01-clave');

step('clave incorrecta');
await page.getByLabel('Clave de la rutina').fill('no-es-esta');
await page.getByRole('button', { name: 'Abrir rutina' }).click();
await page.getByRole('alert').waitFor();

step('clave correcta');
await page.getByLabel('Clave de la rutina').fill(KEY);
await page.getByRole('button', { name: 'Abrir rutina' }).click();
await page.getByRole('heading', { name: 'Hoy', exact: true }).waitFor({ timeout: 20000 });
await shot('02-hoy');

step('ajustes: 1RM y puntos débiles');
await page.getByRole('button', { name: 'Ajustes', exact: true }).click();
await page.getByLabel('1RM de Sentadilla').fill('100');
await page.getByLabel('1RM de Press de banca').fill('80');
await page.getByLabel('1RM de Peso muerto').fill('120');
await page.getByLabel('Punto débil del tren superior').selectOption({ label: 'Elevación lateral en polea 21s' });
await page.getByLabel('Punto débil del tren inferior').selectOption({ label: 'Elevación de talones de pie' });
await page.getByLabel('Peso de la serie').fill('90');
await page.getByLabel('Reps de la serie').fill('5');
await shot('03-ajustes');

// Datos inventados con el formato del Atajo «Entreno Salud» (no son de nadie).
const HEALTH_TEXT = [
  'ENTRENO',
  'activa: 210 kcal', '640 kcal', '585 kcal', '720 kcal', '610 kcal', '655 kcal', '598 kcal', '95 kcal',
  'reposo: 1.020 kcal', '1.842 kcal', '1.851 kcal', '1.839 kcal', '1.860 kcal', '1.848 kcal', '1.855 kcal', '540 kcal',
  'pasos: 2.410', '9.812', '8.120', '10.540', '7.905', '9.330', '8.760', '1.210',
  'fc: 57', '56', '58', '57', '56', '57', '63',
  'sueño: Núcleo 3 h 05 min', 'Profundo 0 h 55 min', 'REM 1 h 20 min', 'Despierto 25 min',
].join('\n');

/** Registra pesos de días anteriores directamente en IndexedDB y recarga la app. */
async function seedWeights(p, today, days, start, perWeek) {
  await p.evaluate(
    async ({ today, days, start, perWeek }) => {
      const db = await new Promise((res, rej) => {
        const r = indexedDB.open('entreno', 2);
        r.onsuccess = () => res(r.result);
        r.onerror = () => rej(r.error);
      });
      const tx = db.transaction('weights', 'readwrite');
      for (let i = 0; i < days; i += 2) {
        const d = new Date(`${today}T12:00:00Z`);
        d.setUTCDate(d.getUTCDate() - (days - i));
        const kg = Math.round((start + (perWeek / 7) * i + Math.sin(i) * 0.25) * 10) / 10;
        tx.objectStore('weights').put({ date: d.toISOString().slice(0, 10), kg });
      }
      await new Promise((res) => (tx.oncomplete = res));
      db.close();
    },
    { today, days, start, perWeek },
  );
  await p.reload();
  await p.getByRole('heading', { name: 'Hoy', exact: true }).waitFor({ timeout: 20000 });
}

/** Copia el texto del Atajo al portapapeles y lo pega en la pestaña Salud. */
async function pasteHealth(p, context) {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await p.evaluate((t) => navigator.clipboard.writeText(t), HEALTH_TEXT);
  await p.evaluate(() => sessionStorage.setItem('entreno.await', '1'));
  await p.getByRole('button', { name: 'Salud', exact: true }).click();
  await p.getByRole('button', { name: 'Pegar datos de Salud' }).click();
  const manual = p.getByRole('dialog', { name: 'Pegar datos' });
  if (await manual.isVisible().catch(() => false)) {
    await p.getByLabel('Texto del Atajo').fill(HEALTH_TEXT);
    await p.getByRole('button', { name: 'Usar estos datos' }).click();
  }
  await p.getByText('Datos de Salud actualizados').waitFor();
  await p.getByRole('button', { name: 'Pegar datos de Salud' }).waitFor({ state: 'detached' });
  await p.clock.runFor(3000);
}

async function doSession(when, label) {
  step(`sesión ${label}`);
  await page.clock.setSystemTime(new Date(when));
  await page.getByRole('button', { name: 'Hoy', exact: true }).click();
  await page.getByRole('button', { name: 'Empezar', exact: true }).click();
  await page.getByRole('button', { name: 'Terminar entrenamiento' }).waitFor();
  const cards = page.locator('section.ex');
  const n = await cards.count();
  for (let c = 0; c < n; c++) {
    const card = cards.nth(c);
    const rows = card.locator('tbody tr');
    const r = await rows.count();
    for (let i = 0; i < r; i++) {
      const row = rows.nth(i);
      const kg = row.locator('input').first();
      if (!(await kg.inputValue()) && (await kg.getAttribute('placeholder')) === '—') await kg.fill(String(20 + c * 5));
      await row.locator('select').selectOption(i === r - 1 ? '9' : '8');
      await row.locator('button.check').click();
      await page.clock.runFor(60_000);
    }
    if (label === 'Pierna 1' && c === 0) await shot('05-sesion-registro');
  }
  if (label === 'Pierna 1') {
    await page.evaluate(() => window.scrollTo(0, 0));
    await shot('04-sesion-inicio');
    await cards.first().locator('button.ex-head').click();
    await page.getByRole('dialog').waitFor();
    await shot('06-ejercicio');
    await page.getByRole('button', { name: 'Listo' }).click();
  }
  await page.getByRole('button', { name: 'Terminar', exact: true }).click();
  if (label === 'Pierna 1') await shot('07-terminar');
  await page.getByRole('button', { name: 'Guardar entrenamiento' }).click();
  await page.getByRole('heading', { name: 'Hoy', exact: true }).waitFor();
}

await doSession('2026-12-15T07:00:00-05:00', 'Pierna 1');
await doSession('2026-12-16T07:00:00-05:00', 'Torso 1');
await doSession('2026-12-19T08:00:00-05:00', 'Pierna 2');
await shot('08-hoy-despues');

step('historial');
await page.getByRole('button', { name: 'Historial', exact: true }).click();
await shot('09-historial');
await page.locator('button.row').first().click();
await shot('10-detalle');

step('progreso');
await page.getByRole('button', { name: 'Progreso', exact: true }).click();
await shot('11-progreso');
await page.getByRole('button', { name: /Sentadilla/ }).first().click();
await shot('12-grafica');

step('salud: calorías, proteína, peso y datos del Atajo');
await page.clock.setSystemTime(new Date('2026-12-20T07:30:00-05:00'));
await page.getByRole('button', { name: 'Salud', exact: true }).click();
await page.getByRole('heading', { name: 'Salud', exact: true }).waitFor();
await shot('15-salud-vacia');
await seedWeights(page, '2026-12-20', 22, 82.4, -0.15);
await pasteHealth(page, ctx);
await page.getByLabel('Peso de hoy').fill('81,6');
await page.getByLabel('Gasto en reposo').fill('1850');
await page.getByLabel('Sexo').selectOption('m');
await page.getByLabel('Año de nacimiento').fill('1995');
await page.getByLabel('Estatura').fill('176');
await page.evaluate(() => window.scrollTo(0, 0));
await page.getByText('Para comer hoy').waitFor();
await shot('16-salud');
await page.getByRole('heading', { name: 'Peso', exact: true }).scrollIntoViewIfNeeded();
await page.evaluate(() => window.scrollBy(0, -60));
await shot('17-salud-peso');
await page.getByRole('button', { name: /Bajar \d+ kcal al día/ }).click();
await page.getByText('Objetivo ajustado').waitFor();
await page.clock.runFor(3000);
await page.evaluate(() => window.scrollTo(0, 0));
await page.getByRole('button', { name: 'Cómo lo calculo' }).click();
await page.getByRole('dialog').waitFor();
await shot('18-como-calculo');
await page.getByRole('button', { name: 'Listo' }).click();
await page.getByRole('button', { name: 'Ver lo que llegó' }).click();
await page.getByRole('dialog').waitFor();
await shot('19-lo-que-llego');
await page.getByRole('button', { name: 'Listo' }).click();
await page.getByRole('button', { name: 'Crear el Atajo' }).click();
await page.getByRole('heading', { name: 'Crear el Atajo' }).waitFor();
await shot('20-crear-atajo');
await page.getByRole('button', { name: 'Volver a Salud' }).click();
await page.getByRole('button', { name: 'Hoy', exact: true }).click();
await page.getByText('Para comer hoy').scrollIntoViewIfNeeded();
await page.evaluate(() => window.scrollBy(0, 120));
await shot('21-hoy-con-salud');

step('modo oscuro');
const dark = await browser.newContext({ ...iphone, colorScheme: 'dark', storageState: await ctx.storageState() });
const p2 = await dark.newPage();
p2.on('pageerror', (e) => errors.push(String(e)));
await p2.clock.install({ time: new Date('2026-12-20T07:00:00-05:00') });
await p2.goto(URL_);
await p2.getByRole('heading', { name: 'Entreno' }).waitFor();
await p2.getByLabel('Clave de la rutina').fill(KEY);
await p2.getByRole('button', { name: 'Abrir rutina' }).click();
await p2.getByRole('heading', { name: 'Hoy', exact: true }).waitFor({ timeout: 20000 });
await p2.getByRole('button', { name: 'Ajustes', exact: true }).click();
await p2.getByLabel('1RM de Sentadilla').fill('100');
await p2.getByLabel('1RM de Press de banca').fill('80');
await p2.getByLabel('1RM de Peso muerto').fill('120');
await p2.getByRole('button', { name: 'Hoy', exact: true }).click();
await shot('13-hoy-oscuro', p2);
await p2.getByRole('button', { name: 'Empezar', exact: true }).click();
await p2.locator('section.ex').first().locator('button.check').first().click();
await shot('14-sesion-oscuro', p2);
await p2.getByRole('button', { name: 'Volver a Hoy' }).click();
await seedWeights(p2, '2026-12-20', 22, 82.4, -0.15);
await pasteHealth(p2, dark);
await p2.getByLabel('Peso de hoy').fill('81,6');
await p2.getByLabel('Gasto en reposo').fill('1850');
await p2.evaluate(() => window.scrollTo(0, 0));
await shot('22-salud-oscuro', p2);

await browser.close();
if (errors.length) {
  console.error('ERRORES EN LA PÁGINA:\n' + errors.join('\n'));
  process.exit(1);
}
console.log('Recorrido completo sin errores');
