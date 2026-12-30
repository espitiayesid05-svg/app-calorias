import { sanitizeAppearance } from "./appearance";
import {
  sanitizeBackgroundImage,
  sanitizeFavoriteIds,
  sanitizeHoySections,
  sanitizeOverlay,
  sanitizeRecentFoods,
} from "./personal";
import type { BackupPayload, CustomFood, LogEntry, Nutrients, Recipe, Settings } from "./types";

const MAX_BACKUP_CHARS = 3_000_000;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function finiteNumber(value: unknown, min: number, max: number): number | null {
  if (typeof value !== "number" || !Number.isFinite(value) || value < min || value > max) return null;
  return value;
}

function text(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > max) return null;
  return trimmed;
}

export function sanitizeLabel(value: unknown, max = 80): string {
  if (typeof value !== "string") return "";
  return value.replace(/[<>]/g, "").replace(/\s+/g, " ").trim().slice(0, max);
}

export function safeNutrient(value: unknown, max: number): number | null {
  if (value === null || value === undefined || value === "") return null;
  const number = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(number) || number < 0 || number > max) return null;
  return number;
}

function nutrientsOf(value: unknown): Nutrients | null {
  if (!isRecord(value)) return null;
  const kcal = finiteNumber(value.kcal, 0, 5000);
  if (kcal === null) return null;
  return {
    kcal,
    protein: safeNutrient(value.protein, 500),
    carbs: safeNutrient(value.carbs, 500),
    fat: safeNutrient(value.fat, 500),
    fiber: safeNutrient(value.fiber, 200),
  };
}

function entryOf(value: unknown): LogEntry | null {
  if (!isRecord(value)) return null;
  const id = text(value.id, 80);
  const date = text(value.date, 12);
  const name = sanitizeLabel(value.name, 120) || null;
  const foodId = text(value.foodId, 80);
  const source = sanitizeLabel(value.source, 160) || null;
  const sourceId = sanitizeLabel(value.sourceId, 80) || null;
  const grams = finiteNumber(value.grams, 0, 5000);
  const nutrients = nutrientsOf(value.nutrients);
  const meal = value.meal;
  if (!id || !date || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !name || !foodId || !source || !sourceId || grams === null || !nutrients) {
    return null;
  }
  if (meal !== "desayuno" && meal !== "almuerzo" && meal !== "cena" && meal !== "onces") return null;
  return { id, date, meal, foodId, name, grams, nutrients, source, sourceId };
}

function customOf(value: unknown): CustomFood | null {
  if (!isRecord(value)) return null;
  const id = text(value.id, 80);
  const name = sanitizeLabel(value.name, 120) || null;
  const nutrients = nutrientsOf(value);
  if (!id || !name || !nutrients) return null;
  const source = sanitizeLabel(value.source, 160) || "Etiqueta del producto, ingresada por ti";
  const sourceId = sanitizeLabel(value.sourceId, 80) || "Alimento propio";
  const note = typeof value.note === "string" ? sanitizeLabel(value.note, 180) : "";
  return {
    id,
    name,
    ...nutrients,
    source,
    sourceId,
    note: note || undefined,
    custom: true,
  };
}

function recipeOf(value: unknown): Recipe | null {
  if (!isRecord(value) || !Array.isArray(value.ingredients)) return null;
  const id = text(value.id, 80);
  const name = sanitizeLabel(value.name, 120) || null;
  const cookedWeight = finiteNumber(value.cookedWeight, 1, 20000);
  if (!id || !name || cookedWeight === null || value.ingredients.length > 40) return null;
  const ingredients = [];
  for (const item of value.ingredients) {
    if (!isRecord(item)) return null;
    const foodId = text(item.foodId, 80);
    const itemName = sanitizeLabel(item.name, 120) || null;
    const grams = finiteNumber(item.grams, 0, 5000);
    const per100 = nutrientsOf(item.per100);
    const source = sanitizeLabel(item.source, 160) || "Receta";
    const sourceId = sanitizeLabel(item.sourceId, 80) || foodId || "";
    if (!foodId || !itemName || grams === null || !per100) return null;
    ingredients.push({ foodId, name: itemName, grams, per100, source, sourceId });
  }
  return { id, name, cookedWeight, ingredients };
}

export function parseBackupText(raw: string): unknown {
  if (raw.length > MAX_BACKUP_CHARS) throw new Error("La copia es demasiado grande.");
  return JSON.parse(raw) as unknown;
}

export function validatePayload(value: unknown): BackupPayload {
  if (!isRecord(value)) throw new Error("La copia no tiene un formato válido.");
  const entries = Array.isArray(value.entries) ? value.entries.map(entryOf) : [];
  const customFoods = Array.isArray(value.customFoods) ? value.customFoods.map(customOf) : [];
  const recipes = Array.isArray(value.recipes) ? value.recipes.map(recipeOf) : [];
  if (entries.some((item) => !item) || customFoods.some((item) => !item) || recipes.some((item) => !item)) {
    throw new Error("La copia tiene registros incompletos o fuera de rango.");
  }
  if (entries.length > 20000 || customFoods.length > 2000 || recipes.length > 500) {
    throw new Error("La copia trae demasiados registros.");
  }
  const settingsIn = isRecord(value.settings) ? value.settings : {};
  const appearance = sanitizeAppearance(settingsIn);
  const settings: Omit<Settings, "geminiKey"> = {
    goalKcal: finiteNumber(settingsIn.goalKcal, 1200, 6000) ?? 2000,
    proteinGoal: finiteNumber(settingsIn.proteinGoal, 0, 400) ?? 0,
    carbGoal: finiteNumber(settingsIn.carbGoal, 0, 800) ?? 0,
    fatGoal: finiteNumber(settingsIn.fatGoal, 0, 300) ?? 0,
    photoConsent: settingsIn.photoConsent === true,
    privacyAccepted: true,
    ...appearance,
    backgroundImage: sanitizeBackgroundImage(settingsIn.backgroundImage),
    backgroundOverlay: sanitizeOverlay(settingsIn.backgroundOverlay),
    hoySections: sanitizeHoySections(settingsIn.hoySections),
    favoriteIds: sanitizeFavoriteIds(settingsIn.favoriteIds),
    recentFoods: sanitizeRecentFoods(settingsIn.recentFoods),
  };
  return {
    settings,
    entries: entries as LogEntry[],
    customFoods: customFoods as CustomFood[],
    recipes: recipes as Recipe[],
    profile: value.profile ?? null,
    weights: Array.isArray(value.weights) ? value.weights.slice(0, 2000) : [],
  };
}

export function isEncryptedBackup(value: unknown): value is {
  app: "mi-plato";
  version: 2;
  encrypted: true;
  kdf: { name: "PBKDF2"; hash: "SHA-256"; iterations: number; salt: string };
  blob: { iv: string; data: string };
} {
  if (!isRecord(value) || value.app !== "mi-plato" || value.version !== 2 || value.encrypted !== true) return false;
  if (!isRecord(value.kdf) || !isRecord(value.blob)) return false;
  const iterations = finiteNumber(value.kdf.iterations, 100_000, 2_000_000);
  return (
    value.kdf.name === "PBKDF2" &&
    value.kdf.hash === "SHA-256" &&
    iterations !== null &&
    typeof value.kdf.salt === "string" &&
    typeof value.blob.iv === "string" &&
    typeof value.blob.data === "string" &&
    value.blob.data.length < MAX_BACKUP_CHARS * 2
  );
}
