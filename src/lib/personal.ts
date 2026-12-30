import type { Food, HoySections, RecentFood } from "./types";
import { sanitizeLabel } from "./validate";

export const HOY_SECTION_IDS = [
  "resumen",
  "macros",
  "imc",
  "favoritos",
  "recientes",
  "desayuno",
  "almuerzo",
  "onces",
  "cena",
] as const;

export type HoySectionId = (typeof HOY_SECTION_IDS)[number];

export const HOY_SECTION_LABELS: Record<HoySectionId, string> = {
  resumen: "Resumen de calorías",
  macros: "Proteína, carbohidratos y grasa",
  imc: "IMC y nota de la meta",
  favoritos: "Favoritos",
  recientes: "Recientes",
  desayuno: "Desayuno",
  almuerzo: "Almuerzo",
  onces: "Onces",
  cena: "Comida",
};

export const DEFAULT_HOY_SECTIONS: HoySections = {
  resumen: true,
  macros: true,
  imc: true,
  favoritos: true,
  recientes: true,
  desayuno: true,
  almuerzo: true,
  onces: true,
  cena: true,
};

export const MAX_FAVORITES = 40;
export const MAX_RECENTS = 16;
export const MAX_BACKGROUND_CHARS = 480_000;

export function sanitizeHoySections(value: unknown): HoySections {
  const input = typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};
  const next = { ...DEFAULT_HOY_SECTIONS };
  for (const id of HOY_SECTION_IDS) {
    if (typeof input[id] === "boolean") next[id] = input[id];
  }
  if (!HOY_SECTION_IDS.some((id) => next[id])) return { ...DEFAULT_HOY_SECTIONS };
  return next;
}

export function sanitizeFavoriteIds(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const ids: string[] = [];
  for (const item of value) {
    if (typeof item !== "string") continue;
    const id = item.trim().slice(0, 80);
    if (!id || ids.includes(id)) continue;
    ids.push(id);
    if (ids.length >= MAX_FAVORITES) break;
  }
  return ids;
}

function finite(value: unknown, min: number, max: number): number | null {
  if (typeof value !== "number" || !Number.isFinite(value) || value < min || value > max) return null;
  return value;
}

export function sanitizeRecentFoods(value: unknown): RecentFood[] {
  if (!Array.isArray(value)) return [];
  const recents: RecentFood[] = [];
  for (const item of value) {
    if (typeof item !== "object" || item === null) continue;
    const row = item as Record<string, unknown>;
    const foodId = typeof row.foodId === "string" ? row.foodId.trim().slice(0, 80) : "";
    const name = sanitizeLabel(row.name, 120);
    const grams = finite(row.grams, 0, 5000);
    const kcal = finite(row.kcal, 0, 900);
    if (!foodId || !name || grams === null || kcal === null) continue;
    recents.push({
      foodId,
      name,
      grams,
      kcal,
      protein: finite(row.protein, 0, 500),
      carbs: finite(row.carbs, 0, 500),
      fat: finite(row.fat, 0, 500),
      fiber: finite(row.fiber, 0, 200),
      source: sanitizeLabel(row.source, 160) || "Registro reciente",
      sourceId: sanitizeLabel(row.sourceId, 80) || foodId,
    });
    if (recents.length >= MAX_RECENTS) break;
  }
  return recents;
}

export function rememberRecent(list: RecentFood[], food: Food, grams: number): RecentFood[] {
  const next: RecentFood = {
    foodId: food.id,
    name: food.name,
    grams,
    kcal: food.kcal,
    protein: food.protein,
    carbs: food.carbs,
    fat: food.fat,
    fiber: food.fiber,
    source: food.source,
    sourceId: food.sourceId,
  };
  return [next, ...list.filter((item) => item.foodId !== food.id)].slice(0, MAX_RECENTS);
}

export function toggleFavorite(ids: string[], foodId: string): string[] {
  if (ids.includes(foodId)) return ids.filter((id) => id !== foodId);
  return [foodId, ...ids].slice(0, MAX_FAVORITES);
}

export function sanitizeOverlay(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return 55;
  return Math.max(0, Math.min(85, Math.round(value)));
}

/** Only a re-encoded JPEG data URL is accepted. SVG and other types are rejected. */
export function sanitizeBackgroundImage(value: unknown): string {
  if (typeof value !== "string" || !value) return "";
  if (value.length > MAX_BACKGROUND_CHARS) return "";
  if (!/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+=*$/.test(value)) return "";
  return value;
}
