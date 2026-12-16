export type SessionKey = 'L1' | 'U1' | 'L2' | 'U2';

export interface Reps {
  text: string;
  kind: 'fixed' | 'range' | 'parts' | 'amrap' | 'time';
  min?: number;
  max?: number;
  parts?: number[];
  seconds?: number;
}

export interface Rpe {
  text: string;
  min: number;
  max: number;
}

export interface Item {
  ex: string;
  group: string | null;
  warmup: number;
  sets: number;
  reps: Reps;
  pct: number | null;
  rest: [number, number];
  rpe: Rpe | null;
  note: string;
}

export interface Session {
  key: SessionKey;
  name: string;
  items: Item[];
}

export interface Week {
  week: number;
  wave: number;
  sessions: Session[];
}

export type Equipment = 'barbell' | 'dumbbell' | 'machine' | 'cable' | 'bodyweight' | 'band' | 'weak';
export type Lift = 'squat' | 'bench' | 'deadlift';

export interface Exercise {
  es: string;
  en: string;
  tech?: string;
  img: string[];
  approx?: boolean;
  muscles: Record<string, number>;
  subs: string[];
  kind: Equipment;
  lift?: Lift;
  slot?: 'upper' | 'lower';
  timed?: boolean;
}

export interface WeakPointGroup {
  part: string;
  options: string[];
}

export interface Routine {
  id: string;
  title: string;
  source: string;
  weeks: Week[];
  exercises: Record<string, Exercise>;
  weakPoints: { upper: WeakPointGroup[]; lower: WeakPointGroup[] };
  warmup: {
    general: { name: string; dose: string; note: string }[];
    pyramid: { pct: number | null; reps: number; label?: string }[];
  };
}

export type Unit = 'kg' | 'lb';

export type Sex = 'm' | 'f';
/** Ritmo para bajar grasa: mantener, 0,25 % o 0,5 % del peso por semana. */
export type Goal = 'maintain' | 'slow' | 'moderate';

/** Datos del cuerpo y objetivo para calcular calorías y proteína. Pesos en kg. */
export interface Body {
  sex: Sex | null;
  birthYear: number | null;
  /** Estatura en cm. */
  height: number | null;
  /** Gasto en reposo escrito a mano (kcal/día), p. ej. el que muestra Zepp. */
  restingKcal: number | null;
  goal: Goal;
  /** Gramos de proteína por kg de peso. */
  proteinPerKg: number;
  /** Ajuste acumulado de calorías según la tendencia del peso. */
  kcalAdjust: number;
  /** Fecha (AAAA-MM-DD) del último ajuste aplicado. */
  adjustedOn: string | null;
}

export interface Settings {
  unit: Unit;
  oneRM: Partial<Record<Lift, number>>;
  weakPoints: { upper: string | null; lower: string | null };
  /** Día de la semana (0 = domingo) de cada sesión. */
  schedule: Record<SessionKey, number>;
  bodyWeight: number | null;
  sound: boolean;
  body: Body;
}

/** Un registro de peso corporal por día. */
export interface WeightEntry {
  date: string;
  kg: number;
}

/** Lo último que llegó desde el Atajo de Salud. Listas por día, del más antiguo al más reciente. */
export interface HealthImport {
  at: string;
  raw: string;
  active: number[];
  resting: number[];
  steps: number[];
  restingHR: number[];
  /** Minutos dormidos en la última noche, si el Atajo los trae. */
  sleepMin: number | null;
  /** Último peso guardado en Salud, si el Atajo lo trae. */
  weight: number | null;
}

export interface SetLog {
  w: number | null;
  reps: number | null;
  rpe: number | null;
  done: boolean;
  at?: string;
}

export interface ItemLog {
  idx: number;
  ex: string;
  /** Nombre que se muestra: el del ejercicio, la sustitución o el punto débil elegido. */
  name: string;
  swapped?: string;
  sets: SetLog[];
}

export interface Workout {
  id: string;
  routineId: string;
  week: number;
  key: SessionKey;
  startedAt: string;
  finishedAt: string | null;
  items: ItemLog[];
  note?: string;
}
