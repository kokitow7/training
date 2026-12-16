# Entreno

App web personal para registrar entrenamientos de fuerza en el iPhone. Se instala desde Safari con
**Compartir → Agregar a pantalla de inicio** y funciona sin conexión.

- Rutina del día con dibujo animado de cada ejercicio, notas de técnica y sustituciones.
- Registro de peso, reps y RPE por serie, con temporizador de descanso.
- Sugerencia de peso para la siguiente sesión (por % del 1RM o según tu última sesión y el RPE).
- Historial, récords y 1RM estimado (Epley, contando las reps en reserva).
- Calorías y proteína del día, registro de peso con tendencia y ajuste de calorías según cómo cambia el peso.
- Avisos antes de entrenar si dormiste 6 horas o menos o si el pulso en reposo está alto.
- Los datos se guardan solo en el dispositivo (IndexedDB), con exportación e importación de respaldo.

## Datos de Salud

Una app web no puede leer Apple Health. El puente es un Atajo de la app Atajos llamado
**Entreno Salud** que busca energía activa, energía en reposo, pasos y frecuencia cardiaca en reposo
de los últimos 7 días (agrupados por día) y copia un texto como este:

```
ENTRENO
activa: 640 kcal
585 kcal
reposo: 1.842 kcal
pasos: 9.812
fc: 57
sueño: 
```

La app lo pega con un botón y lo interpreta en `src/lib/health.ts`. Los pasos para crear el Atajo
están dentro de la app (Salud → Crear el Atajo). Nada sale del teléfono.

Cálculos y fuentes: gasto en reposo de Salud, escrito a mano o con Mifflin-St Jeor (1990); déficit
para bajar 0,25 o 0,5 % del peso por semana con un máximo de 500 kcal (Helms 2014; Murphy y Koehler
2022); proteína de 1,6 a 2,2 g/kg (Morton 2018).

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
