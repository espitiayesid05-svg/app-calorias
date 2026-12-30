import { createVault, deriveKey, open, seal, unlockVault, type SealedBlob, type VaultMeta } from "./crypto";
import { clearFailures, type LockoutState } from "./lockout";
import type { Profile, WeightLog } from "./profile";
import { DEFAULT_SETTINGS, type CustomFood, type EncryptedBackup, type LogEntry, type Recipe, type Settings } from "./types";
import { isEncryptedBackup, parseBackupText, validatePayload } from "./validate";
import { validateProfile, validateWeights } from "./profile-validate";
import { appearanceFromSettings } from "./appearance";
import {
  sanitizeBackgroundImage,
  sanitizeFavoriteIds,
  sanitizeHoySections,
  sanitizeOverlay,
  sanitizeRecentFoods,
} from "./personal";

const DB_NAME = "mi-plato";
const DB_VERSION = 2;

export interface VaultState {
  settings: Settings;
  entries: LogEntry[];
  customFoods: CustomFood[];
  recipes: Recipe[];
  profile: Profile | null;
  weights: WeightLog[];
}

export interface LegacySnapshot {
  settings: Settings;
  entries: LogEntry[];
  customFoods: CustomFood[];
  recipes: Recipe[];
}

let sessionKey: CryptoKey | null = null;
let memory: VaultState = emptyState();
let dbPromise: Promise<IDBDatabase> | null = null;

function emptyState(): VaultState {
  return {
    settings: { ...DEFAULT_SETTINGS },
    entries: [],
    customFoods: [],
    recipes: [],
    profile: null,
    weights: [],
  };
}

function openDb(): Promise<IDBDatabase> {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains("entries")) db.createObjectStore("entries", { keyPath: "id" });
        if (!db.objectStoreNames.contains("customFoods")) db.createObjectStore("customFoods", { keyPath: "id" });
        if (!db.objectStoreNames.contains("recipes")) db.createObjectStore("recipes", { keyPath: "id" });
        if (!db.objectStoreNames.contains("kv")) db.createObjectStore("kv");
        if (!db.objectStoreNames.contains("vault")) db.createObjectStore("vault");
      };
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => {
          db.close();
          dbPromise = null;
        };
        resolve(db);
      };
      request.onerror = () => {
        dbPromise = null;
        reject(request.error);
      };
    });
  }
  return dbPromise;
}

async function closeDb(): Promise<void> {
  if (!dbPromise) return;
  const db = await dbPromise;
  db.close();
  dbPromise = null;
}

function txDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

async function vaultGet<T>(key: string): Promise<T | undefined> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("vault", "readonly");
    const request = tx.objectStore("vault").get(key);
    request.onsuccess = () => resolve(request.result as T | undefined);
    request.onerror = () => reject(request.error);
  });
}

async function vaultPut(key: string, value: unknown): Promise<void> {
  const db = await openDb();
  const tx = db.transaction("vault", "readwrite");
  tx.objectStore("vault").put(value, key);
  await txDone(tx);
}

async function legacyGetAll<T>(store: string): Promise<T[]> {
  const db = await openDb();
  if (!db.objectStoreNames.contains(store)) return [];
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, "readonly");
    const request = tx.objectStore(store).getAll();
    request.onsuccess = () => resolve(request.result as T[]);
    request.onerror = () => reject(request.error);
  });
}

async function legacySettings(): Promise<Settings | null> {
  const db = await openDb();
  if (!db.objectStoreNames.contains("kv")) return null;
  return new Promise((resolve, reject) => {
    const tx = db.transaction("kv", "readonly");
    const request = tx.objectStore("kv").get("settings");
    request.onsuccess = () => resolve((request.result as Settings | undefined) ?? null);
    request.onerror = () => reject(request.error);
  });
}

export function getState(): VaultState {
  return memory;
}

export function isUnlocked(): boolean {
  return sessionKey !== null;
}

export async function readVaultMeta(): Promise<VaultMeta | null> {
  return (await vaultGet<VaultMeta>("meta")) ?? null;
}

export async function readLockout(): Promise<LockoutState> {
  return (await vaultGet<LockoutState>("lockout")) ?? clearFailures();
}

export async function writeLockout(state: LockoutState): Promise<void> {
  await vaultPut("lockout", state);
}

export async function readLegacy(): Promise<LegacySnapshot | null> {
  const [settings, entries, customFoods, recipes] = await Promise.all([
    legacySettings(),
    legacyGetAll<LogEntry>("entries"),
    legacyGetAll<CustomFood>("customFoods"),
    legacyGetAll<Recipe>("recipes"),
  ]);
  if (!settings && !entries.length && !customFoods.length && !recipes.length) return null;
  return {
    settings: { ...DEFAULT_SETTINGS, ...(settings ?? {}), geminiKey: settings?.geminiKey ?? "" },
    entries,
    customFoods,
    recipes,
  };
}

async function clearLegacy(): Promise<void> {
  const db = await openDb();
  const stores = ["entries", "customFoods", "recipes", "kv"].filter((name) => db.objectStoreNames.contains(name));
  if (!stores.length) return;
  const tx = db.transaction(stores, "readwrite");
  for (const store of stores) tx.objectStore(store).clear();
  await txDone(tx);
}

function normalizeState(value: Partial<VaultState> | null | undefined): VaultState {
  const base = emptyState();
  if (!value) return base;
  return {
    settings: {
      ...DEFAULT_SETTINGS,
      ...(value.settings ?? {}),
      ...appearanceFromSettings(value.settings),
      backgroundImage: sanitizeBackgroundImage(value.settings?.backgroundImage),
      backgroundOverlay: sanitizeOverlay(value.settings?.backgroundOverlay),
      hoySections: sanitizeHoySections(value.settings?.hoySections),
      favoriteIds: sanitizeFavoriteIds(value.settings?.favoriteIds),
      recentFoods: sanitizeRecentFoods(value.settings?.recentFoods),
    },
    entries: Array.isArray(value.entries) ? value.entries : [],
    customFoods: Array.isArray(value.customFoods) ? value.customFoods : [],
    recipes: Array.isArray(value.recipes) ? value.recipes : [],
    profile: validateProfile(value.profile),
    weights: validateWeights(value.weights),
  };
}

async function persist(): Promise<void> {
  if (!sessionKey) throw new Error("La app está bloqueada.");
  const blob = await seal(sessionKey, memory);
  await vaultPut("state", blob);
}

export async function setupVault(secret: string, legacy?: LegacySnapshot | null): Promise<void> {
  const created = await createVault(secret);
  sessionKey = created.key;
  memory = emptyState();
  if (legacy) {
    memory = normalizeState({
      settings: { ...legacy.settings, privacyAccepted: true },
      entries: legacy.entries,
      customFoods: legacy.customFoods,
      recipes: legacy.recipes,
    });
  }
  await vaultPut("meta", created.meta);
  await persist();
  await writeLockout(clearFailures());
  await clearLegacy();
}

export async function unlockSession(secret: string): Promise<void> {
  const meta = await readVaultMeta();
  if (!meta) throw new Error("Todavía no hay un PIN guardado.");
  const key = await unlockVault(secret, meta);
  const blob = await vaultGet<SealedBlob>("state");
  sessionKey = key;
  memory = blob ? normalizeState(await open<VaultState>(key, blob)) : emptyState();
  await writeLockout(clearFailures());
}

export function lockSession(): void {
  sessionKey = null;
  memory = emptyState();
}

export async function saveState(next: VaultState): Promise<void> {
  memory = normalizeState(next);
  await persist();
}

export async function deleteAllData(): Promise<void> {
  lockSession();
  await closeDb();
  await new Promise<void>((resolve, reject) => {
    const request = indexedDB.deleteDatabase(DB_NAME);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error("No se pudieron borrar los datos. Cierra otras pestañas de Mi Plato e inténtalo de nuevo."));
  });
}

export async function exportEncryptedBackup(secret: string): Promise<EncryptedBackup> {
  const meta = await readVaultMeta();
  if (!meta || !sessionKey) throw new Error("Desbloquea la app antes de exportar.");
  await unlockVault(secret, meta);
  const payload = {
    settings: {
      goalKcal: memory.settings.goalKcal,
      proteinGoal: memory.settings.proteinGoal,
      carbGoal: memory.settings.carbGoal,
      fatGoal: memory.settings.fatGoal,
      photoConsent: memory.settings.photoConsent,
      privacyAccepted: true,
      theme: memory.settings.theme,
      colorMode: memory.settings.colorMode,
      accentColor: memory.settings.accentColor,
      typeface: memory.settings.typeface,
      textSize: memory.settings.textSize,
      displayName: memory.settings.displayName,
      reduceMotion: memory.settings.reduceMotion,
      backgroundImage: memory.settings.backgroundImage,
      backgroundOverlay: memory.settings.backgroundOverlay,
      hoySections: memory.settings.hoySections,
      favoriteIds: memory.settings.favoriteIds,
      recentFoods: memory.settings.recentFoods,
    },
    entries: memory.entries,
    customFoods: memory.customFoods,
    recipes: memory.recipes,
    profile: memory.profile,
    weights: memory.weights,
  };
  const blob = await seal(sessionKey, payload);
  return {
    app: "mi-plato",
    version: 2,
    encrypted: true,
    exportedAt: new Date().toISOString(),
    kdf: meta.kdf,
    blob,
  };
}

export async function importEncryptedBackup(raw: string, secret: string): Promise<void> {
  const parsed = parseBackupText(raw);
  if (!isEncryptedBackup(parsed)) {
    throw new Error("Esta copia no está cifrada o no es de Mi Plato. Usa un archivo exportado por esta versión.");
  }
  const key = await deriveKey(secret, parsed.kdf);
  let payload;
  try {
    payload = validatePayload(await open(key, parsed.blob));
  } catch {
    throw new Error("No se pudo abrir la copia. Revisa el PIN o la frase con la que se exportó.");
  }
  const currentKey = sessionKey;
  const currentMeta = await readVaultMeta();
  if (!currentKey || !currentMeta) {
    await setupVault(secret);
  }
  const keepKey = memory.settings.geminiKey;
  memory = normalizeState({
    settings: { ...payload.settings, geminiKey: keepKey, privacyAccepted: true },
    entries: payload.entries,
    customFoods: payload.customFoods,
    recipes: payload.recipes,
    profile: validateProfile(payload.profile),
    weights: validateWeights(payload.weights),
  });
  await persist();
}

export function uid(): string {
  return crypto.randomUUID();
}

export function todayISO(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}
