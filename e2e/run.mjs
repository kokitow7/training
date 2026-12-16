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

await browser.close();
if (errors.length) {
  console.error('ERRORES EN LA PÁGINA:\n' + errors.join('\n'));
  process.exit(1);
}
console.log('Recorrido completo sin errores');
