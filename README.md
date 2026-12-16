# Entreno

App web personal para registrar entrenamientos de fuerza en el iPhone. Se instala desde Safari con
**Compartir → Agregar a pantalla de inicio** y funciona sin conexión.

- Rutina del día con dibujo animado de cada ejercicio, notas de técnica y sustituciones.
- Registro de peso, reps y RPE por serie, con temporizador de descanso.
- Sugerencia de peso para la siguiente sesión (por % del 1RM o según tu última sesión y el RPE).
- Historial, récords y 1RM estimado (Epley, contando las reps en reserva).
- Los datos se guardan solo en el dispositivo (IndexedDB), con exportación e importación de respaldo.

La rutina no está en este repositorio en texto plano: `public/data/routine.enc.json` va cifrado
(AES-GCM con una clave derivada por PBKDF2) y la app pide la clave la primera vez.

## Desarrollo

```sh
npm ci
npm test          # pruebas de la lógica (Vitest)
npm run build     # compila en dist/
npm run e2e       # recorrido con capturas (necesita Playwright y la clave en ENTRENO_KEY)
```

Para cifrar una rutina nueva: `ENTRENO_KEY="clave" node scripts/encrypt-routine.ts rutina.json`.

Cada push a `main` se publica en GitHub Pages con el flujo de `.github/workflows/deploy.yml`.

## Créditos

Dibujos de ejercicios: [Everkinetic](https://github.com/everkinetic/data), licencia
[CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Se recortaron, se centraron en un
cuadrado y se convirtieron a WebP; en modo oscuro la app los muestra con los colores invertidos.
Esas imágenes (`public/img/ex/`) se distribuyen bajo la misma licencia.
