import type { Nutrients } from "./types";
import { sanitizeLabel, safeNutrient } from "./validate";

export interface NutritionEstimate extends Nutrients {
  name: string;
  note: string;
}

function bounded(value: unknown, max: number): number | null {
  return safeNutrient(value, max);
}

export function parseEstimateJson(raw: string, fallbackName: string): NutritionEstimate {
  if (raw.length > MAX_MODEL_JSON) throw new Error("La estimación no se pudo leer. Escribe los valores a mano.");
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    throw new Error("La estimación no se pudo leer. Escribe los valores a mano.");
  }
  const kcal = bounded(parsed.kcal ?? parsed.calorias, 900);
  if (kcal === null) throw new Error("La estimación no trajo calorías válidas por 100 g.");
  const name = sanitizeLabel(parsed.nombre ?? parsed.name ?? fallbackName, 80) || sanitizeLabel(fallbackName, 80);
  if (!name) throw new Error("Falta el nombre del alimento.");
  return {
    name,
    kcal,
    protein: bounded(parsed.proteina ?? parsed.protein, 100),
    carbs: bounded(parsed.carbohidratos ?? parsed.carbs, 100),
    fat: bounded(parsed.grasa ?? parsed.fat, 100),
    fiber: bounded(parsed.fibra ?? parsed.fiber, 100),
    note: "Estimación de IA por 100 g. No es un dato de laboratorio. Revísala y corrígela antes de guardar.",
  };
}

export interface LabelReading extends Nutrients {
  name: string;
  servingGrams: number | null;
  perServing: boolean;
}

export function parseLabelJson(raw: string): LabelReading {
  if (raw.length > MAX_MODEL_JSON) throw new Error("No se pudo leer la etiqueta. Copia los valores a mano.");
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    throw new Error("No se pudo leer la etiqueta. Copia los valores a mano.");
  }
  const kcal = bounded(parsed.kcal ?? parsed.calorias, 900);
  if (kcal === null) throw new Error("La etiqueta no trajo calorías válidas.");
  const name = sanitizeLabel(parsed.nombre ?? parsed.name ?? "Alimento de etiqueta", 80) || "Alimento de etiqueta";
  const serving = bounded(parsed.porcion_g ?? parsed.servingGrams, 2000);
  const perServing = parsed.por_porcion === true || parsed.perServing === true;
  return {
    name,
    kcal,
    protein: bounded(parsed.proteina ?? parsed.protein, 100),
    carbs: bounded(parsed.carbohidratos ?? parsed.carbs, 100),
    fat: bounded(parsed.grasa ?? parsed.fat, 100),
    fiber: bounded(parsed.fibra ?? parsed.fiber, 100),
    servingGrams: serving && serving > 0 ? serving : null,
    perServing,
  };
}

export const MAX_MODEL_TEXT = 20_000;
export const MAX_MODEL_JSON = 8_000;

export function extractJsonObject(text: string): string {
  if (text.length > MAX_MODEL_TEXT) throw new Error("La respuesta del modelo es demasiado grande.");
  const trimmed = text.trim();
  const start = trimmed.indexOf("{");
  const end = trimmed.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("La respuesta del modelo no trajo datos utilizables.");
  const json = trimmed.slice(start, end + 1);
  if (json.length > MAX_MODEL_JSON) throw new Error("La respuesta del modelo es demasiado grande.");
  return json;
}
