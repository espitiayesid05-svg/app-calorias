import type { Nutrients, RecipeIngredient } from "./types";

export function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

export function round0(value: number): number {
  return Math.round(value);
}

function scaleValue(value: number | null, factor: number): number | null {
  if (value === null || Number.isNaN(value)) return null;
  return value * factor;
}

/** Scale nutrients expressed per 100 g to the grams eaten. */
export function scaleNutrients(per100: Nutrients, grams: number): Nutrients {
  if (!Number.isFinite(grams) || grams < 0) {
    throw new Error("Los gramos deben ser un número mayor o igual a cero.");
  }
  const factor = grams / 100;
  return {
    kcal: per100.kcal * factor,
    protein: scaleValue(per100.protein, factor),
    carbs: scaleValue(per100.carbs, factor),
    fat: scaleValue(per100.fat, factor),
    fiber: scaleValue(per100.fiber, factor),
  };
}

export function sumNutrients(items: Nutrients[]): Nutrients {
  const total: Nutrients = { kcal: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 };
  let proteinMissing = false;
  let carbsMissing = false;
  let fatMissing = false;
  let fiberMissing = false;
  for (const item of items) {
    total.kcal += item.kcal;
    if (item.protein === null) proteinMissing = true;
    else total.protein = (total.protein ?? 0) + item.protein;
    if (item.carbs === null) carbsMissing = true;
    else total.carbs = (total.carbs ?? 0) + item.carbs;
    if (item.fat === null) fatMissing = true;
    else total.fat = (total.fat ?? 0) + item.fat;
    if (item.fiber === null) fiberMissing = true;
    else total.fiber = (total.fiber ?? 0) + item.fiber;
  }
  return {
    kcal: total.kcal,
    protein: proteinMissing ? null : total.protein,
    carbs: carbsMissing ? null : total.carbs,
    fat: fatMissing ? null : total.fat,
    fiber: fiberMissing ? null : total.fiber,
  };
}

/** Nutrients of a recipe portion, using weighed ingredients and cooked weight. */
export function recipePortion(
  ingredients: RecipeIngredient[],
  cookedWeight: number,
  eatenGrams: number,
): Nutrients {
  if (!Number.isFinite(cookedWeight) || cookedWeight <= 0) {
    throw new Error("El peso cocido total debe ser mayor que cero.");
  }
  if (!Number.isFinite(eatenGrams) || eatenGrams < 0) {
    throw new Error("Los gramos comidos deben ser un número mayor o igual a cero.");
  }
  const totals = sumNutrients(ingredients.map((item) => scaleNutrients(item.per100, item.grams)));
  return scaleNutrients(
    {
      kcal: (totals.kcal / cookedWeight) * 100,
      protein: totals.protein === null ? null : (totals.protein / cookedWeight) * 100,
      carbs: totals.carbs === null ? null : (totals.carbs / cookedWeight) * 100,
      fat: totals.fat === null ? null : (totals.fat / cookedWeight) * 100,
      fiber: totals.fiber === null ? null : (totals.fiber / cookedWeight) * 100,
    },
    eatenGrams,
  );
}

/** Convert label values given per serving into values per 100 g. */
export function perServingToPer100(perServing: Nutrients, servingGrams: number): Nutrients {
  if (!Number.isFinite(servingGrams) || servingGrams <= 0) {
    throw new Error("El peso de la porción debe ser mayor que cero.");
  }
  const factor = 100 / servingGrams;
  return {
    kcal: perServing.kcal * factor,
    protein: scaleValue(perServing.protein, factor),
    carbs: scaleValue(perServing.carbs, factor),
    fat: scaleValue(perServing.fat, factor),
    fiber: scaleValue(perServing.fiber, factor),
  };
}

/** Share of the daily calorie goal already eaten, clamped to 0–100. */
export function goalProgressPct(eaten: number, goal: number): number {
  if (!Number.isFinite(eaten) || !Number.isFinite(goal) || goal <= 0) return 0;
  return Math.max(0, Math.min(100, (eaten / goal) * 100));
}

export function formatKcal(value: number): string {
  return `${round0(value)} kcal`;
}

export function formatMacro(value: number | null): string {
  if (value === null) return "—";
  return `${round1(value)} g`;
}
