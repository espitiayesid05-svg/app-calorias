export type Sex = "mujer" | "hombre";
export type Activity = "sedentario" | "ligero" | "moderado" | "activo" | "muy-activo";
export type Goal = "bajar" | "mantener" | "subir";
export type Pace = "lento" | "moderado" | "rapido";

export interface Profile {
  weightKg: number;
  heightCm: number;
  age: number;
  sex: Sex;
  activity: Activity;
  goal: Goal;
  pace: Pace;
  waistCm: number | null;
}

export interface WeightLog {
  id: string;
  date: string;
  kg: number;
  waistCm: number | null;
}

export interface Targets {
  bmr: number;
  tdee: number;
  kcal: number;
  proteinG: number;
  carbG: number;
  fatG: number;
  bmi: number;
  bmiLabel: string;
  limited: boolean;
  limitNote: string;
}

const ACTIVITY_FACTOR: Record<Activity, number> = {
  sedentario: 1.2,
  ligero: 1.375,
  moderado: 1.55,
  activo: 1.725,
  "muy-activo": 1.9,
};

/** Approximate energy in 1 kg of body mass change, used only to turn a weekly pace into a daily calorie change. */
const KCAL_PER_KG = 7700;

const PACE_KG_PER_WEEK: Record<Pace, number> = {
  lento: 0.25,
  moderado: 0.5,
  rapido: 0.75,
};

export function mifflinStJeor(profile: Pick<Profile, "weightKg" | "heightCm" | "age" | "sex">): number {
  const base = 10 * profile.weightKg + 6.25 * profile.heightCm - 5 * profile.age;
  return profile.sex === "hombre" ? base + 5 : base - 161;
}

export function bmi(weightKg: number, heightCm: number): number {
  const meters = heightCm / 100;
  return weightKg / (meters * meters);
}

export function bmiLabel(value: number): string {
  if (value < 18.5) return "Bajo peso";
  if (value < 25) return "Peso adecuado";
  if (value < 30) return "Sobrepeso";
  return "Obesidad";
}

export function calorieFloor(sex: Sex, bmr: number): number {
  const absolute = sex === "mujer" ? 1200 : 1500;
  return Math.max(absolute, Math.round(bmr));
}

export function calculateTargets(profile: Profile): Targets {
  const bmr = mifflinStJeor(profile);
  const tdee = bmr * ACTIVITY_FACTOR[profile.activity];
  const weekly = PACE_KG_PER_WEEK[profile.pace];
  const dailyShift = (weekly * KCAL_PER_KG) / 7;
  let kcal = tdee;
  if (profile.goal === "bajar") kcal = tdee - dailyShift;
  if (profile.goal === "subir") kcal = tdee + dailyShift;

  const floor = calorieFloor(profile.sex, bmr);
  let limited = false;
  let limitNote = "";
  if (kcal < floor) {
    kcal = floor;
    limited = true;
    limitNote = `La meta se subió a ${floor} kcal para no quedar por debajo de un mínimo seguro.`;
  }

  const rounded = Math.round(kcal);
  const proteinPerKg = profile.goal === "mantener" ? 1.4 : 1.6;
  let proteinG = Math.min(profile.weightKg * proteinPerKg, profile.weightKg * 2, (rounded * 0.35) / 4);
  let fatG = Math.max((rounded * 0.3) / 9, profile.weightKg * 0.6);
  let carbG = (rounded - proteinG * 4 - fatG * 9) / 4;
  if (carbG < 0) {
    fatG = Math.max((rounded * 0.2) / 9, profile.weightKg * 0.6);
    carbG = Math.max(0, (rounded - proteinG * 4 - fatG * 9) / 4);
  }
  if (carbG < 50 && rounded >= floor) {
    proteinG = Math.min(proteinG, Math.max(0, (rounded - fatG * 9 - 50 * 4) / 4));
    carbG = Math.max(0, (rounded - proteinG * 4 - fatG * 9) / 4);
  }

  const index = bmi(profile.weightKg, profile.heightCm);
  return {
    bmr: Math.round(bmr),
    tdee: Math.round(tdee),
    kcal: rounded,
    proteinG: Math.round(proteinG),
    carbG: Math.round(carbG),
    fatG: Math.round(fatG),
    bmi: Math.round(index * 10) / 10,
    bmiLabel: bmiLabel(index),
    limited,
    limitNote,
  };
}

export function profileProblem(profile: Profile): string | null {
  if (profile.age < 18 || profile.age > 100) return "La fórmula usada es para personas adultas, de 18 a 100 años.";
  if (profile.weightKg < 35 || profile.weightKg > 250) return "Revisa el peso. Debe estar entre 35 y 250 kg.";
  if (profile.heightCm < 120 || profile.heightCm > 220) return "Revisa la estatura. Debe estar entre 120 y 220 cm.";
  if (profile.waistCm !== null && (profile.waistCm < 40 || profile.waistCm > 200)) {
    return "Revisa la cintura. Si la anotas, debe estar entre 40 y 200 cm.";
  }
  return null;
}

export const ACTIVITY_OPTIONS: { id: Activity; label: string }[] = [
  { id: "sedentario", label: "Casi no hago ejercicio" },
  { id: "ligero", label: "Ejercicio ligero 1 a 3 días" },
  { id: "moderado", label: "Ejercicio moderado 3 a 5 días" },
  { id: "activo", label: "Ejercicio fuerte 6 o 7 días" },
  { id: "muy-activo", label: "Trabajo físico o entrenamiento muy fuerte" },
];
