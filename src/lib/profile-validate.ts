import type { Activity, Goal, Pace, Profile, Sex, WeightLog } from "./profile";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function num(value: unknown, min: number, max: number): number | null {
  if (typeof value !== "number" || !Number.isFinite(value) || value < min || value > max) return null;
  return value;
}

const SEX = new Set<Sex>(["mujer", "hombre"]);
const ACTIVITY = new Set<Activity>(["sedentario", "ligero", "moderado", "activo", "muy-activo"]);
const GOAL = new Set<Goal>(["bajar", "mantener", "subir"]);
const PACE = new Set<Pace>(["lento", "moderado", "rapido"]);

export function validateProfile(value: unknown): Profile | null {
  if (!isRecord(value)) return null;
  const weightKg = num(value.weightKg, 35, 250);
  const heightCm = num(value.heightCm, 120, 220);
  const age = num(value.age, 18, 100);
  const sex = value.sex;
  const activity = value.activity;
  const goal = value.goal;
  const pace = value.pace;
  if (weightKg === null || heightCm === null || age === null) return null;
  if (typeof sex !== "string" || !SEX.has(sex as Sex)) return null;
  if (typeof activity !== "string" || !ACTIVITY.has(activity as Activity)) return null;
  if (typeof goal !== "string" || !GOAL.has(goal as Goal)) return null;
  if (typeof pace !== "string" || !PACE.has(pace as Pace)) return null;
  const waist = value.waistCm === null || value.waistCm === undefined ? null : num(value.waistCm, 40, 200);
  if (value.waistCm !== null && value.waistCm !== undefined && waist === null) return null;
  return {
    weightKg,
    heightCm,
    age,
    sex: sex as Sex,
    activity: activity as Activity,
    goal: goal as Goal,
    pace: pace as Pace,
    waistCm: waist,
  };
}

export function validateWeights(value: unknown): WeightLog[] {
  if (!Array.isArray(value)) return [];
  const logs: WeightLog[] = [];
  for (const item of value.slice(0, 2000)) {
    if (!isRecord(item)) continue;
    const id = typeof item.id === "string" && item.id.length <= 80 ? item.id : null;
    const date = typeof item.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(item.date) ? item.date : null;
    const kg = num(item.kg, 35, 250);
    if (!id || !date || kg === null) continue;
    const waist = item.waistCm === null || item.waistCm === undefined ? null : num(item.waistCm, 40, 200);
    logs.push({ id, date, kg, waistCm: waist });
  }
  return logs;
}
