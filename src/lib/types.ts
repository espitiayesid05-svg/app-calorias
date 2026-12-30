export type MealId = "desayuno" | "almuerzo" | "cena" | "onces";

export interface Nutrients {
  kcal: number;
  protein: number | null;
  carbs: number | null;
  fat: number | null;
  fiber: number | null;
}

export interface Food extends Nutrients {
  id: string;
  name: string;
  nameEn?: string;
  aliases?: string[];
  prep?: string;
  colombia?: boolean;
  reference?: boolean;
  note?: string;
  source: string;
  sourceId: string;
  sourceUrl?: string;
  license?: string;
  crowd?: boolean;
}

export interface LogEntry {
  id: string;
  date: string;
  meal: MealId;
  foodId: string;
  name: string;
  grams: number;
  nutrients: Nutrients;
  source: string;
  sourceId: string;
  note?: string;
}

export interface CustomFood extends Food {
  custom: true;
}

export interface RecipeIngredient {
  foodId: string;
  name: string;
  grams: number;
  per100: Nutrients;
  source: string;
  sourceId: string;
}

export interface Recipe {
  id: string;
  name: string;
  cookedWeight: number;
  ingredients: RecipeIngredient[];
  referenceId?: string;
}

export type ThemeId = "calle" | "neon" | "metro" | "arena" | "bosque" | "oceano" | "atardecer" | "lavanda" | "tinta";
export type ColorMode = "claro" | "oscuro" | "automatico";
export type FontId = "sistema" | "source-sans" | "literata" | "nunito" | "ibm-plex" | "fraunces" | "atkinson" | "lexend";
export type TextSizeId = "pequeno" | "normal" | "grande" | "muy-grande";

export interface Settings {
  goalKcal: number;
  proteinGoal: number;
  carbGoal: number;
  fatGoal: number;
  geminiKey: string;
  photoConsent: boolean;
  privacyAccepted: boolean;
  theme: ThemeId;
  colorMode: ColorMode;
  accentColor: string;
  typeface: FontId;
  textSize: TextSizeId;
  displayName: string;
  reduceMotion: boolean;
}

export interface BackupPayload {
  settings: Omit<Settings, "geminiKey">;
  entries: LogEntry[];
  customFoods: CustomFood[];
  recipes: Recipe[];
  profile: unknown;
  weights: unknown[];
}

export interface EncryptedBackup {
  app: "mi-plato";
  version: 2;
  encrypted: true;
  exportedAt: string;
  kdf: { name: "PBKDF2"; hash: "SHA-256"; iterations: number; salt: string };
  blob: { iv: string; data: string };
}

export const MEALS: { id: MealId; label: string }[] = [
  { id: "desayuno", label: "Desayuno" },
  { id: "almuerzo", label: "Almuerzo" },
  { id: "onces", label: "Onces" },
  { id: "cena", label: "Comida" },
];

export const DEFAULT_SETTINGS: Settings = {
  goalKcal: 2000,
  proteinGoal: 0,
  carbGoal: 0,
  fatGoal: 0,
  geminiKey: "",
  photoConsent: false,
  privacyAccepted: false,
  theme: "calle",
  colorMode: "oscuro",
  accentColor: "",
  typeface: "atkinson",
  textSize: "normal",
  displayName: "",
  reduceMotion: false,
};
