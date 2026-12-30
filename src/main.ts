import "./fonts.css";
import "./styles.css";
import {
  FONT_IDS,
  FONT_LABELS,
  MODE_IDS,
  PALETTES,
  TEXT_SIZE_IDS,
  TEXT_SIZE_LABELS,
  THEME_IDS,
  THEME_LABELS,
  appearanceFromSettings,
  applyAppearance,
  headerTitle,
  motionEnabled,
  readStoredAppearance,
  prefersDarkScheme,
  resolveMode,
  storeAppearance,
  type Appearance,
} from "./lib/appearance";
import { BrowserCodeReader, BrowserMultiFormatReader, type IScannerControls } from "@zxing/browser";
import { AGUAPANELA_NOTE } from "./data/colombian-recipes";
import { cameraFailure, cameraHelp, captureVideoFrame, startCamera, stopCamera } from "./lib/camera";
import { applyCustomBackground, fileToSafeBackground } from "./lib/background";
import { secretProblem, secretStrength } from "./lib/crypto";
import { lockRemainingMs, registerFailure, shouldHoldAutoLock } from "./lib/lockout";
import { formatKcal, formatMacro, goalProgressPct, perServingToPer100, recipePortion, scaleNutrients, sumNutrients } from "./lib/nutrition";
import { lookupBarcode, searchProducts } from "./lib/off";
import { appBase, appUrl } from "./lib/paths";
import {
  ACTIVITY_OPTIONS,
  calculateTargets,
  profileProblem,
  type Activity,
  type Goal,
  type Pace,
  type Profile,
  type Sex,
  type WeightLog,
} from "./lib/profile";
import {
  DEFAULT_HOY_SECTIONS,
  HOY_SECTION_IDS,
  HOY_SECTION_LABELS,
  rememberRecent,
  sanitizeHoySections,
  toggleFavorite,
} from "./lib/personal";
import { applyAliases, buildReferenceCatalog } from "./lib/reference";
import { searchFoods } from "./lib/search";
import {
  AUTO_LOCK_CHOICES,
  deleteAllData,
  exportEncryptedBackup,
  flushVault,
  forgetOpenSession,
  getState,
  importEncryptedBackup,
  isUnlocked,
  lockAndForgetSession,
  lockSession,
  readLegacy,
  readLockout,
  readSessionPrefs,
  readVaultMeta,
  rememberOpenSession,
  requestPersistentStorage,
  restoreOpenSession,
  saveState,
  setupVault,
  shiftISO,
  todayISO,
  uid,
  unlockSession,
  writeLockout,
  writeSessionPrefs,
  type SessionPrefs,
  type LegacySnapshot,
  type VaultState,
} from "./lib/storage";
import type { CustomFood, Food, HoySections, LogEntry, MealId, Nutrients, Recipe, RecipeIngredient, Settings } from "./lib/types";
import { MEALS } from "./lib/types";
import { estimateFoodPer100, fileToJpegBase64, identifyFoods, readNutritionLabel } from "./lib/vision";
import type { LabelReading, NutritionEstimate } from "./lib/model-output";

type Tab = "hoy" | "buscar" | "foto" | "mas";
type Gate = "loading" | "privacy" | "setup" | "restore" | "profile" | "lock" | "app";
type Screen =
  | { name: "tab"; tab: Tab }
  | { name: "portion"; food: Food; meal: MealId; entry?: LogEntry }
  | { name: "custom" }
  | { name: "quick" }
  | { name: "estimate" }
  | { name: "recipe"; recipe?: Recipe }
  | { name: "recipe-eat"; recipe: Recipe; meal: MealId }
  | { name: "reference"; recipe: Recipe }
  | { name: "history" }
  | { name: "weights" }
  | { name: "profile" }
  | { name: "settings" }
  | { name: "privacy" }
  | { name: "sources" }
  | { name: "barcode" }
  | { name: "appearance" };

const app = document.querySelector<HTMLDivElement>("#app")!;
let sessionPrefs: SessionPrefs = { keepOpen: true, autoLockMs: 5 * 60_000 };
let persistAsked = false;

let foods: Food[] = [];
let referenceRecipes: Recipe[] = [];
let gate: Gate = "loading";
let legacy: LegacySnapshot | null = null;
let date = todayISO();
let screen: Screen = { name: "tab", tab: "hoy" };
let query = "";
let offResults: Food[] = [];
let offError = "";
let photoPreview = "";
let identified: { name: string; preparation: string; matches: Food[] }[] = [];
let photoError = "";
let cameraError = "";
let busy = false;
let flash = "";
let pendingMeal: MealId = "almuerzo";
let draftRecipe: RecipeIngredient[] = [];
let draftName = "";
let draftCooked = "";
let cameraStream: MediaStream | null = null;
let scanner: IScannerControls | null = null;
let idleTimer = 0;
let hiddenTimer = 0;
let lockMessage = "";
let lockArmed = false;
let pickingPhoto = false;
let photoPickClearTimer = 0;
let lastDayKcal = 0;
let appearanceWatchArmed = false;
let photoMode: "plato" | "etiqueta" = "plato";
let customDraft: {
  name: string;
  kcal: string;
  protein: string;
  carbs: string;
  fat: string;
  fiber: string;
  mode: "100" | "serving";
  serving: string;
  estimate: boolean;
  note: string;
} | null = null;
let estimateName = "";
let estimateError = "";
let estimateResult: NutritionEstimate | null = null;
let labelDraft: LabelReading | null = null;
let confirmDelete: "lock" | "settings" | null = null;
let pinDraft = "";

function state(): VaultState {
  return getState();
}

function settings(): Settings {
  return state().settings;
}

function allFoods(): Food[] {
  return [...state().customFoods, ...recipesAsFoods(), ...foods];
}

function recipesAsFoods(): Food[] {
  return state().recipes.map((recipe) => {
    const per100 = recipePortion(recipe.ingredients, recipe.cookedWeight, 100);
    return {
      id: `recipe-${recipe.id}`,
      name: recipe.name,
      kcal: per100.kcal,
      protein: per100.protein,
      carbs: per100.carbs,
      fat: per100.fat,
      fiber: per100.fiber,
      source: "Receta propia, calculada con los ingredientes pesados",
      sourceId: recipe.id,
      note: `Peso cocido total: ${recipe.cookedWeight} g`,
    };
  });
}

function dayEntries(day = date): LogEntry[] {
  return state().entries.filter((entry) => entry.date === day);
}

function dayTotals(day = date): Nutrients {
  return sumNutrients(dayEntries(day).map((entry) => entry.nutrients));
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function mealLabel(id: MealId): string {
  return MEALS.find((meal) => meal.id === id)?.label ?? id;
}

function applyDayProgressBar(): void {
  const fill = app.querySelector<HTMLElement>("[data-testid='day-bar-fill']");
  if (!fill) return;
  const pct = Number(fill.dataset.progress);
  fill.style.width = `${Number.isFinite(pct) ? pct : 0}%`;
}

function currentAppearance(): Appearance {
  if (isUnlocked()) return appearanceFromSettings(settings());
  return readStoredAppearance();
}

function syncAppearance(appearance = currentAppearance()): void {
  applyAppearance(appearance);
  storeAppearance(appearance);
  if (isUnlocked()) {
    applyCustomBackground(settings().backgroundImage, settings().backgroundOverlay);
  } else {
    applyCustomBackground("", 0);
  }
}

function hoySections(): HoySections {
  if (!isUnlocked()) return { ...DEFAULT_HOY_SECTIONS };
  return sanitizeHoySections(settings().hoySections);
}

function themeArt(kind: "wall" | "header" | "logo"): string {
  const theme = currentAppearance().theme;
  const pack = theme === "magenta" ? "magenta" : "cobalto";
  return appUrl(`art/${pack}-${kind}.webp`);
}

function watchAppearanceMedia(): void {
  if (appearanceWatchArmed) return;
  appearanceWatchArmed = true;
  const refresh = () => syncAppearance();
  window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", refresh);
  window.matchMedia("(prefers-reduced-motion: reduce)").addEventListener("change", refresh);
}

function animateDayNumbers(): void {
  const el = app.querySelector<HTMLElement>("[data-testid='day-kcal']");
  if (!el) return;
  const target = Number(el.dataset.count);
  if (!Number.isFinite(target)) return;
  if (!motionEnabled(currentAppearance()) || lastDayKcal === target) {
    el.textContent = String(target);
    lastDayKcal = target;
    return;
  }
  const from = lastDayKcal;
  const start = performance.now();
  const duration = 480;
  const tick = (now: number) => {
    const t = Math.min(1, (now - start) / duration);
    const eased = 1 - (1 - t) ** 3;
    el.textContent = String(Math.round(from + (target - from) * eased));
    if (t < 1) requestAnimationFrame(tick);
    else lastDayKcal = target;
  };
  requestAnimationFrame(tick);
}

function holdAutoLock(): boolean {
  return shouldHoldAutoLock({ pickingPhoto, recognizingPhoto: busy });
}

function markPhotoPick(): void {
  pickingPhoto = true;
  window.clearTimeout(photoPickClearTimer);
  window.clearTimeout(hiddenTimer);
}

function scheduleHiddenLock(): void {
  window.clearTimeout(hiddenTimer);
  if (document.hidden && isUnlocked() && !sessionPrefs.keepOpen && !holdAutoLock()) {
    hiddenTimer = window.setTimeout(() => {
      if (document.hidden && isUnlocked() && !sessionPrefs.keepOpen && !holdAutoLock()) {
        void lockAndForgetSession().then(() => lockNowFn("La app se bloqueó al salir."));
      }
    }, autoLockDelay());
  }
}

function finishPhotoPick(): void {
  pickingPhoto = false;
  window.clearTimeout(photoPickClearTimer);
  scheduleHiddenLock();
}

function releaseCamera(): void {
  scanner?.stop();
  scanner = null;
  const video = app.querySelector<HTMLVideoElement>("#cam");
  stopCamera(cameraStream, video);
  cameraStream = null;
}

function urbanLook(): boolean {
  return document.documentElement.dataset.urban === "true";
}

function wallArt(): string {
  if (!urbanLook() && document.documentElement.dataset.customBg !== "true") return "";
  return `<div class="wall-art" aria-hidden="true"></div><div class="bg-overlay" aria-hidden="true"></div>`;
}

function muralHeader(): string {
  if (!urbanLook()) return "";
  return `<div class="mural-header" aria-hidden="true"><img src="${themeArt("header")}" alt="" /></div>`;
}

function brandHeading(title: string, testid = ""): string {
  const test = testid ? ` data-testid="${testid}"` : "";
  if (urbanLook()) {
    const custom = title !== "Mi Plato" ? title : "";
    return `<div class="brand-lockup">
      <img class="brand-logo" src="${themeArt("logo")}" alt="MI PLATO" />
      ${custom ? `<p class="brand-name"${test}>${escapeHtml(custom)}</p>` : `<span class="visually-hidden"${test}>Mi Plato</span>`}
    </div>`;
  }
  return `<h1 class="brand"${test}>${escapeHtml(title)}</h1>`;
}

function missingFoodPaths(name: string): string {
  const label = name.trim() || "este alimento";
  const current = isUnlocked() ? settings() : null;
  const canEstimate = Boolean(current?.geminiKey && current.photoConsent);
  return `
    <section class="card" data-testid="missing-food" data-missing-name="${escapeHtml(label)}">
      <h2>No encontré “${escapeHtml(label)}”</h2>
      <p class="subtle">Puedes registrarlo igual. Elige el camino que tengas a mano.</p>
      <div class="missing-paths">
        <button class="btn secondary" id="path-recipe" data-testid="path-recipe">Armarlo con ingredientes</button>
        <button class="btn secondary" id="path-label" data-testid="path-label">Escribir datos de etiqueta</button>
        <button class="btn secondary" id="path-quick" data-testid="path-quick">Sumar kcal a mano</button>
        ${
          canEstimate
            ? `<button class="btn" id="path-estimate" data-testid="path-estimate">Pedir estimación de IA por 100 g</button>`
            : `<p class="subtle">La estimación de IA pide tu clave de Gemini y el permiso para enviar datos. Sin eso, usa etiqueta, receta o kcal a mano.</p>
               <button class="btn secondary" data-go="settings">Ver clave y permiso</button>`
        }
      </div>
    </section>
  `;
}

function render(): void {
  if (gate !== "app") {
    releaseCamera();
    app.innerHTML = `${wallArt()}${muralHeader()}<div class="screen">${viewGate()}</div>`;
    bindGate();
    return;
  }
  const tab = screen.name === "tab" ? screen.tab : "hoy";
  const keepCamera = screen.name === "barcode" || (screen.name === "tab" && screen.tab === "foto");
  if (!keepCamera) releaseCamera();
  app.innerHTML = `
    ${wallArt()}
    ${muralHeader()}
    ${flash ? `<div class="notice" data-testid="flash">${escapeHtml(flash)}</div>` : ""}
    <div class="screen">${view()}</div>
    <nav class="nav">
      ${navBtn("hoy", "Hoy", tab)}
      ${navBtn("buscar", "Buscar", tab)}
      ${navBtn("foto", "Foto", tab)}
      ${navBtn("mas", "Más", tab)}
    </nav>
  `;
  bind();
  applyDayProgressBar();
  animateDayNumbers();
  if (cameraStream) {
    const video = app.querySelector<HTMLVideoElement>("#cam");
    if (video) {
      video.srcObject = cameraStream;
      void video.play().catch(() => undefined);
      if (screen.name === "barcode") void attachBarcode();
    }
  }
}

function navBtn(id: Tab, label: string, tab: Tab): string {
  const active = screen.name === "tab" && tab === id ? "active" : "";
  return `<button class="${active}" data-tab="${id}" data-testid="tab-${id}">${label}</button>`;
}

function viewGate(): string {
  if (gate === "loading") return `<p class="subtle">Cargando alimentos…</p>`;
  if (gate === "privacy") return viewPrivacy(true);
  if (gate === "setup") return viewSetup();
  if (gate === "restore") return viewRestore();
  if (gate === "lock") return viewLock();
  if (gate === "profile") return viewProfileForm(true);
  return "";
}

function viewPrivacy(firstRun: boolean): string {
  return `
    <h1 class="brand">Aviso de privacidad</h1>
    <section class="card privacy" data-testid="privacy-notice">
      <p>Mi Plato guarda tu registro de comidas, tu perfil, tu peso y la clave de la foto solo en este teléfono, cifrados con tu PIN o frase. Esta app no tiene servidor propio, no crea una cuenta y no usa analítica.</p>
      <p>Responsable del tratamiento en este teléfono: tú. Finalidad: calcular y mostrar tu registro de alimentación. Los datos no se venden ni se envían a un servidor de Mi Plato.</p>
      <p>Si usas la foto, la imagen se envía a Google Gemini solo después de tu permiso. No se envían tu peso, tu perfil ni tu historial. En el nivel gratuito, Google indica que el contenido puede usarse para mejorar sus productos.</p>
      <p>Open Food Facts recibe el código o el texto que buscas, no tu registro.</p>
      <p>Puedes borrar todos los datos desde Ajustes. Si olvidas el PIN o la frase, los datos cifrados no se pueden recuperar. Esto sigue la idea de la Ley 1581 de 2012: saber qué se guarda, para qué, y poder borrarlo.</p>
    </section>
    ${
      firstRun
        ? `<label class="check"><input id="privacy-check" data-testid="privacy-check" type="checkbox" /> Entiendo y acepto este aviso.</label>
           <button class="btn" id="privacy-accept" data-testid="privacy-accept">Continuar</button>`
        : `<button class="btn ghost" data-back>← Volver</button>`
    }
  `;
}

function viewSetup(): string {
  return `
    <h1 class="brand">Protege tus datos</h1>
    <p class="subtle">Crea un PIN o una frase de al menos 6 caracteres. Se usa para cifrar lo que guardas en este teléfono.</p>
    <div class="notice">Una frase de varias palabras, de 10 caracteres o más, protege mejor que un PIN corto solo de números. Si olvidas el PIN o la frase, no hay forma de recuperar el registro, el perfil ni las recetas.</div>
    ${legacy ? `<div class="notice">Encontré un registro anterior sin cifrar. Al crear el PIN se cifrará en este teléfono.</div>` : ""}
    <label>PIN o frase</label>
    <input id="pin" data-testid="pin" type="password" autocomplete="new-password" />
    <p class="strength" id="pin-strength" data-testid="pin-strength">Escribe una frase larga. Evita un PIN corto solo de números.</p>
    <label>Repite el PIN o la frase</label>
    <input id="pin2" data-testid="pin2" type="password" autocomplete="new-password" />
    <p class="error" id="gate-error" data-testid="gate-error"></p>
    <button class="btn" id="pin-save" data-testid="pin-save">Guardar y continuar</button>
    <button class="btn secondary restore-btn" id="go-restore" data-testid="go-restore">Tengo una copia de seguridad</button>
  `;
}

function viewRestore(): string {
  return `
    <h1 class="brand">Restaurar copia</h1>
    <p class="subtle">La copia está cifrada. Escribe el mismo PIN o frase con el que la exportaste. La clave de la foto no viene en la copia.</p>
    <label>PIN o frase de la copia</label>
    <input id="restore-pin" data-testid="restore-pin" type="password" autocomplete="off" />
    <label>Archivo de copia</label>
    <input id="restore-file" data-testid="restore-file" type="file" accept="application/json,.json" />
    <p class="error" id="gate-error" data-testid="gate-error"></p>
    <button class="btn secondary" id="restore-back">Volver</button>
  `;
}

function viewLock(): string {
  return `
    <section class="card lock-card">
      ${brandHeading("Mi Plato")}
      <p class="subtle">Tus datos están cifrados en este teléfono.</p>
      ${lockMessage ? `<div class="notice">${escapeHtml(lockMessage)}</div>` : ""}
      <label>PIN o frase</label>
      <input id="unlock-pin" data-testid="unlock-pin" type="password" autocomplete="current-password" />
      <p class="error" id="gate-error" data-testid="gate-error"></p>
      <button class="btn" id="unlock-btn" data-testid="unlock-btn">Desbloquear</button>
      <p class="subtle">Si olvidaste el PIN, los datos no se pueden recuperar. Puedes borrar todo y empezar de nuevo.</p>
      <button class="btn secondary" id="lock-delete" data-testid="lock-delete">Borrar todos los datos</button>
      ${
        confirmDelete === "lock"
          ? `<div class="confirm-box card" data-testid="lock-delete-confirm">
              <p>Esto borra el registro, el perfil, las recetas y la clave de este teléfono. No se puede deshacer.</p>
              <label class="check"><input id="lock-delete-check" data-testid="lock-delete-check" type="checkbox" /> Entiendo que se borrará todo y no hay copia automática.</label>
              <button class="btn" id="lock-delete-go" data-testid="lock-delete-go" disabled>Sí, borrar todo</button>
              <button class="btn secondary" id="lock-delete-cancel" data-testid="lock-delete-cancel">Cancelar</button>
            </div>`
          : ""
      }
    </section>
    ${urbanLook() ? `<div class="lock-mural" aria-hidden="true"><img src="${themeArt("wall")}" alt="" /></div>` : ""}
  `;
}

function view(): string {
  switch (screen.name) {
    case "tab":
      if (screen.tab === "hoy") return viewToday();
      if (screen.tab === "buscar") return viewSearch();
      if (screen.tab === "foto") return viewPhoto();
      return viewMore();
    case "portion":
      return viewPortion(screen.food, screen.meal, screen.entry);
    case "custom":
      return viewCustom();
    case "quick":
      return viewQuick();
    case "estimate":
      return viewEstimate();
    case "recipe":
      return viewRecipe();
    case "recipe-eat":
      return viewRecipeEat(screen.recipe, screen.meal);
    case "reference":
      return viewReference(screen.recipe);
    case "history":
      return viewHistory();
    case "weights":
      return viewWeights();
    case "profile":
      return viewProfileForm(false);
    case "settings":
      return viewSettings();
    case "appearance":
      return viewAppearance();
    case "privacy":
      return viewPrivacy(false);
    case "sources":
      return viewSources();
    case "barcode":
      return viewBarcode();
  }
}

function recentAsFood(item: { foodId: string; name: string; kcal: number; protein: number | null; carbs: number | null; fat: number | null; fiber: number | null; source: string; sourceId: string }): Food {
  return {
    id: item.foodId,
    name: item.name,
    kcal: item.kcal,
    protein: item.protein,
    carbs: item.carbs,
    fat: item.fat,
    fiber: item.fiber,
    source: item.source,
    sourceId: item.sourceId,
  };
}

function favoriteFoods(): Food[] {
  return settings()
    .favoriteIds.map((id) => findFood(id) ?? recentAsFood(settings().recentFoods.find((item) => item.foodId === id) ?? { foodId: id, name: "", kcal: 0, protein: null, carbs: null, fat: null, fiber: null, source: "", sourceId: id }))
    .filter((food) => food.name);
}

function viewToday(): string {
  const totals = dayTotals();
  const goal = settings().goalKcal || 2000;
  const pct = goalProgressPct(totals.kcal, goal);
  const profile = state().profile;
  const targets = profile ? calculateTargets(profile) : null;
  const sections = hoySections();
  const favorites = favoriteFoods();
  const recents = settings().recentFoods;
  return `
    <header class="top">
      <div>
        ${brandHeading(settings().displayName.trim() || "Mi Plato", "header-name")}
        <p class="subtle">${settings().displayName ? "Mi Plato · " : ""}${date === todayISO() ? "Lo que comes hoy, cifrado en tu teléfono." : "Estás viendo un día anterior. Puedes volver a Hoy."}</p>
      </div>
    </header>
    <div class="day-nav" data-testid="day-nav">
      <button class="icon-btn" id="day-prev" data-testid="day-prev" aria-label="Día anterior">←</button>
      <label class="day-field">Fecha
        <input class="day-input" type="date" id="day" data-testid="day" max="${todayISO()}" value="${escapeHtml(date)}" />
      </label>
      <button class="icon-btn" id="day-next" data-testid="day-next" aria-label="Día siguiente" ${date >= todayISO() ? "disabled" : ""}>→</button>
      <button class="btn secondary day-today" id="day-today" data-testid="day-today">Hoy</button>
      <button class="btn secondary" id="open-history" data-testid="open-history">Historial</button>
    </div>
    ${
      sections.resumen || sections.macros || sections.imc
        ? `<section class="card calorie-hero">
      ${
        sections.resumen
          ? `<div class="goal-row">
        <div>
          <div class="goal-kcal" data-testid="day-kcal" data-count="${Math.round(totals.kcal)}">${Math.round(totals.kcal)}</div>
          <div class="subtle">de ${goal} kcal</div>
        </div>
        <div class="subtle">${Math.max(0, Math.round(goal - totals.kcal))} kcal restantes</div>
      </div>
      <div class="bar" data-testid="day-bar"><span data-testid="day-bar-fill" data-progress="${pct}"></span></div>`
          : `<div class="goal-kcal" data-testid="day-kcal" data-count="${Math.round(totals.kcal)}">${Math.round(totals.kcal)}</div>`
      }
      ${
        sections.macros
          ? `<div class="macros">
        <div class="macro"><b>${formatMacro(totals.protein)}</b><span>Proteína${targets ? `<br>/ ${targets.proteinG} g` : ""}</span></div>
        <div class="macro"><b>${formatMacro(totals.carbs)}</b><span>Carbos${targets ? `<br>/ ${targets.carbG} g` : ""}</span></div>
        <div class="macro"><b>${formatMacro(totals.fat)}</b><span>Grasa${targets ? `<br>/ ${targets.fatG} g` : ""}</span></div>
      </div>`
          : ""
      }
      ${sections.imc && targets ? `<p class="subtle">IMC ${targets.bmi} · ${escapeHtml(targets.bmiLabel)}. La meta es una estimación, no un diagnóstico.</p>` : ""}
    </section>`
        : `<span class="visually-hidden" data-testid="day-kcal" data-count="${Math.round(totals.kcal)}">${Math.round(totals.kcal)}</span>`
    }
    ${
      sections.favoritos
        ? `<section class="card" data-testid="hoy-favoritos">
            <h2>Favoritos</h2>
            ${favorites.length ? favorites.map(foodButton).join("") : `<p class="subtle">Marca un alimento como favorito al registrarlo.</p>`}
          </section>`
        : ""
    }
    ${
      sections.recientes
        ? `<section class="card" data-testid="hoy-recientes">
            <h2>Recientes</h2>
            ${
              recents.length
                ? recents
                    .map(
                      (item) => `
              <button class="food" data-food="${escapeHtml(item.foodId)}" data-recent="${escapeHtml(item.foodId)}" data-testid="recent-${escapeHtml(item.foodId)}">
                <b>${escapeHtml(item.name)}</b>
                <span>${item.grams} g la última vez · ${Math.round(item.kcal)} kcal / 100 g</span>
              </button>`,
                    )
                    .join("")
                : `<p class="subtle">Aquí aparecen los últimos alimentos que registraste.</p>`
            }
          </section>`
        : ""
    }
    ${MEALS.filter((meal) => sections[meal.id]).map((meal) => mealBlock(meal.id, meal.label)).join("")}
  `;
}

function mealBlock(meal: MealId, label: string): string {
  const items = dayEntries().filter((entry) => entry.meal === meal);
  const kcal = items.reduce((sum, entry) => sum + entry.nutrients.kcal, 0);
  return `
    <section class="card meal">
      <div class="goal-row">
        <h2>${label}</h2>
        <span class="subtle">${Math.round(kcal)} kcal</span>
      </div>
      ${
        items.length
          ? items
              .map(
                (entry) => `
          <div class="entry">
            <div>
              <strong>${escapeHtml(entry.name)}</strong>
              <small>${entry.grams} g · ${formatKcal(entry.nutrients.kcal)} · P ${formatMacro(entry.nutrients.protein)} · C ${formatMacro(entry.nutrients.carbs)} · G ${formatMacro(entry.nutrients.fat)}</small>
            </div>
            <div class="row-actions">
              <button class="icon-btn" data-edit="${entry.id}" aria-label="Editar">✎</button>
              <button class="icon-btn" data-del="${entry.id}" aria-label="Borrar">✕</button>
            </div>
          </div>`,
              )
              .join("")
          : `<p class="subtle">Todavía no hay nada aquí.</p>`
      }
      <button class="btn secondary" data-add="${meal}" data-testid="add-${meal}">Agregar a ${label.toLowerCase()}</button>
    </section>
  `;
}

function viewSearch(): string {
  const results = searchFoods(allFoods(), query);
  return `
    <header class="top"><div><h1 class="brand">Buscar</h1><p class="subtle">Escribe el alimento y luego los gramos.</p></div></header>
    <input id="q" data-testid="search" value="${escapeHtml(query)}" placeholder="Ejemplo: ajiaco, arepa, frijol" />
    <div class="two stack-gap">
      <button class="btn secondary" id="off-search">Buscar en productos</button>
      <button class="btn secondary" id="go-barcode" data-testid="go-barcode">Código de barras</button>
    </div>
    <p class="subtle">Los productos de Open Food Facts son colaborativos y necesitan internet.</p>
    ${offError ? `<p class="error">${escapeHtml(offError)}</p>` : ""}
    <div class="search-list search-gap">
      ${results.map(foodButton).join("") || (query.trim() ? "" : `<p class="subtle">Escribe un alimento para buscar.</p>`)}
      ${offResults.map(foodButton).join("")}
    </div>
    <div id="missing-slot">${query.trim() && !results.length && !offResults.length ? missingFoodPaths(query) : ""}</div>
  `;
}

function foodButton(food: Food): string {
  return `
    <button class="food" data-food="${escapeHtml(food.id)}" data-testid="food-${escapeHtml(food.id)}">
      <b>${escapeHtml(food.name)}</b>
      <span>
        ${food.reference ? `<i class="badge">receta de referencia</i>` : ""}
        ${food.prep ? `<i class="badge">${escapeHtml(food.prep)}</i>` : ""}
        ${food.crowd ? `<i class="badge warn">colaborativo</i>` : ""}
        ${food.note?.includes("Estimación") ? `<i class="badge estimate-badge">estimación</i>` : ""}
        ${Math.round(food.kcal)} kcal / 100 g · ${escapeHtml(food.source)}
      </span>
    </button>
  `;
}

function viewPortion(food: Food, meal: MealId, entry?: LogEntry): string {
  const grams = entry?.grams ?? 100;
  const scaled = scaleNutrients(food, grams);
  const reference = food.reference ? referenceRecipes.find((recipe) => recipe.id === food.sourceId) : undefined;
  return `
    <button class="btn ghost" data-back>← Volver</button>
    <h1 class="brand">${escapeHtml(food.name)}</h1>
    <p class="subtle">${escapeHtml(food.source)} · ${escapeHtml(food.sourceId)}</p>
    ${food.note ? `<div class="notice">${escapeHtml(food.note)}</div>` : ""}
    ${food.nameEn ? `<p class="subtle">Nombre original: ${escapeHtml(food.nameEn)}</p>` : ""}
    ${reference ? `<button class="btn secondary" id="adjust-ref" data-testid="adjust-ref">Ajustar ingredientes y gramos</button>` : ""}
    <label>Comida</label>
    <select id="meal">${MEALS.map((item) => `<option value="${item.id}" ${item.id === meal ? "selected" : ""}>${item.label}</option>`).join("")}</select>
    <label>Gramos</label>
    <input id="grams" data-testid="grams" type="number" min="0" step="1" value="${grams}" />
    <section class="card" id="live">
      <div class="goal-kcal" data-testid="portion-kcal">${Math.round(scaled.kcal)} kcal</div>
      <div class="macros">
        <div class="macro"><b>${formatMacro(scaled.protein)}</b><span>Proteína</span></div>
        <div class="macro"><b>${formatMacro(scaled.carbs)}</b><span>Carbohidratos</span></div>
        <div class="macro"><b>${formatMacro(scaled.fat)}</b><span>Grasa</span></div>
      </div>
      <p class="subtle">Valores por 100 g: ${Math.round(food.kcal)} kcal · P ${formatMacro(food.protein)} · C ${formatMacro(food.carbs)} · G ${formatMacro(food.fat)}</p>
    </section>
    <button class="btn secondary" id="toggle-fav" data-testid="toggle-fav">${settings().favoriteIds.includes(food.id) ? "Quitar de favoritos" : "Guardar en favoritos"}</button>
    <button class="btn" id="save-portion" data-testid="save-portion">${entry ? "Guardar cambios" : "Agregar al día"}</button>
  `;
}

function viewPhoto(): string {
  const current = settings();
  return `
    <header class="top"><div><h1 class="brand">Foto</h1><p class="subtle">Reconoce el plato o lee una etiqueta. Tú confirmas y pesas.</p></div></header>
    <div class="choice-grid">
      <button class="choice ${photoMode === "plato" ? "active" : ""}" id="mode-plato" data-testid="mode-plato">Foto del plato</button>
      <button class="choice ${photoMode === "etiqueta" ? "active" : ""}" id="mode-etiqueta" data-testid="mode-etiqueta">Leer etiqueta</button>
    </div>
    <div class="notice">${
      photoMode === "etiqueta"
        ? "La foto de la etiqueta se envía a Google solo para copiar los números. Tú los revisas y corriges antes de guardar. No se envían tu peso, tu perfil ni tu historial."
        : "La foto del plato solo sirve para nombrar alimentos. No calcula calorías por sí sola. Solo se envía la imagen, nunca tu peso, tu perfil ni tu historial."
    }</div>
    ${
      current.geminiKey
        ? ""
        : `<div class="card"><p>Para usar la foto necesitas una clave gratuita de Google Gemini. El resto de la app funciona sin ella.</p><button class="btn" data-go="settings">Ver cómo obtener la clave</button></div>`
    }
    ${
      current.geminiKey && !current.photoConsent
        ? `<section class="card" data-testid="photo-consent">
            <h2>Permiso para enviar la foto</h2>
            <p>La foto, la etiqueta o el nombre de un alimento se enviarán a Google Gemini solo para esa consulta. En el nivel gratuito, Google indica que ese contenido puede usarse para mejorar sus productos. No se envían tu peso, tu perfil ni tu registro.</p>
            <button class="btn" id="consent-accept" data-testid="consent-accept">Acepto enviar estos datos a Google</button>
          </section>`
        : ""
    }
    <video id="cam" class="preview" data-testid="camera-preview" playsinline webkit-playsinline muted autoplay disablepictureinpicture></video>
    <div class="stack stack-gap">
      <button class="btn" id="open-camera" data-testid="open-camera" ${current.geminiKey && current.photoConsent ? "" : "disabled"}>Abrir cámara</button>
      <button class="btn secondary" id="take-photo" data-testid="take-photo" ${cameraStream ? "" : "disabled"}>Tomar foto</button>
      <label>Elegir de la galería</label>
      <input id="photo" data-testid="photo-gallery" type="file" accept="image/jpeg,image/png,image/webp,image/gif" ${current.geminiKey && current.photoConsent ? "" : "disabled"} />
    </div>
    ${cameraError ? `<p class="error" data-testid="camera-error">${escapeHtml(cameraError)}</p>` : ""}
    ${photoPreview ? `<img class="preview" src="${photoPreview}" alt="Foto del plato" />` : ""}
    ${busy ? `<p class="subtle">Reconociendo alimentos…</p>` : ""}
    ${photoError ? `<p class="error" data-testid="photo-error">${escapeHtml(photoError)}</p>` : ""}
    ${photoError && photoMode === "plato" && !identified.length ? missingFoodPaths(query || "este plato") : ""}
    ${identified
      .map(
        (item, index) => `
      <section class="card">
        <b>${escapeHtml(item.name)}</b>
        <p class="subtle">${escapeHtml(item.preparation || "Preparación no indicada")}. Confirma o corrige:</p>
        ${item.matches.map(foodButton).join("") || missingFoodPaths(item.name)}
        <button class="btn secondary" data-research="${index}">Buscar otro nombre</button>
      </section>`,
      )
      .join("")}
    ${labelDraft ? `<div class="notice">Leí la etiqueta. Revisa los números antes de guardar.</div>` : ""}
  `;
}

function viewQuick(): string {
  return `
    <button class="btn ghost" data-back>← Volver</button>
    <h1 class="brand">Sumar kcal a mano</h1>
    <p class="subtle">Úsalo cuando solo sepas las calorías. No hace falta inventar macros.</p>
    <label>Nombre</label><input id="q-name" data-testid="quick-name" value="${escapeHtml(query)}" />
    <label>Comida</label>
    <select id="q-meal">${MEALS.map((item) => `<option value="${item.id}" ${item.id === pendingMeal ? "selected" : ""}>${item.label}</option>`).join("")}</select>
    <label>Calorías (kcal)</label><input id="q-kcal" data-testid="quick-kcal" type="number" min="0" max="5000" step="1" />
    <label>Gramos (opcional)</label><input id="q-grams" data-testid="quick-grams" type="number" min="0" max="5000" step="1" />
    <label>Proteína (g, opcional)</label><input id="q-protein" type="number" min="0" step="0.1" />
    <label>Carbohidratos (g, opcional)</label><input id="q-carbs" type="number" min="0" step="0.1" />
    <label>Grasa (g, opcional)</label><input id="q-fat" type="number" min="0" step="0.1" />
    <button class="btn" id="save-quick" data-testid="save-quick">Agregar al día</button>
  `;
}

function viewEstimate(): string {
  const current = settings();
  return `
    <button class="btn ghost" data-back>← Volver</button>
    <h1 class="brand">Estimación de IA</h1>
    <div class="notice">Esto es una estimación, no un dato de laboratorio. Solo se envía el nombre del alimento. Revisa y corrige los números antes de guardar.</div>
    ${!current.geminiKey || !current.photoConsent ? `<p class="error">Necesitas la clave de Gemini y el permiso para enviar datos.</p>` : ""}
    <label>Alimento</label>
    <input id="est-name" data-testid="estimate-name" value="${escapeHtml(estimateName || query)}" />
    <button class="btn" id="run-estimate" data-testid="run-estimate" ${current.geminiKey && current.photoConsent ? "" : "disabled"}>Pedir estimación por 100 g</button>
    ${estimateError ? `<p class="error" data-testid="estimate-error">${escapeHtml(estimateError)}</p>` : ""}
    ${
      estimateResult
        ? `<section class="card" data-testid="estimate-result">
            <i class="badge estimate-badge">estimación</i>
            <p>${escapeHtml(estimateResult.note)}</p>
            <label>Nombre</label><input id="c-name" value="${escapeHtml(estimateResult.name)}" />
            <label>Calorías por 100 g</label><input id="c-kcal" data-testid="estimate-kcal" type="number" min="0" max="900" step="0.1" value="${estimateResult.kcal}" />
            <label>Proteína (g)</label><input id="c-protein" type="number" min="0" max="100" step="0.1" value="${estimateResult.protein ?? ""}" />
            <label>Carbohidratos (g)</label><input id="c-carbs" type="number" min="0" max="100" step="0.1" value="${estimateResult.carbs ?? ""}" />
            <label>Grasa (g)</label><input id="c-fat" type="number" min="0" max="100" step="0.1" value="${estimateResult.fat ?? ""}" />
            <label>Fibra (g, opcional)</label><input id="c-fiber" type="number" min="0" max="100" step="0.1" value="${estimateResult.fiber ?? ""}" />
            <input type="hidden" id="c-mode" value="100" />
            <input type="hidden" id="c-serving" value="100" />
            <button class="btn" id="save-custom" data-testid="save-estimate">Guardar como alimento propio</button>
          </section>`
        : ""
    }
  `;
}

function viewMore(): string {
  return `
    <header class="top"><div><h1 class="brand">Más</h1><p class="subtle">Perfil, recetas, historial y copia de seguridad.</p></div></header>
    <div class="stack">
      <button class="btn secondary" data-go="profile" data-testid="go-profile">Perfil y meta</button>
      <button class="btn secondary" data-go="weights" data-testid="go-weights">Peso e historial</button>
      <button class="btn secondary" data-go="history" data-testid="go-history">Historial de comidas</button>
      <button class="btn secondary" data-go="recipe" data-testid="go-recipe">Nueva receta</button>
      <button class="btn secondary" data-go="custom">Alimento de etiqueta</button>
      <button class="btn secondary" data-go="appearance" data-testid="go-appearance">Apariencia</button>
      <button class="btn secondary" data-go="settings" data-testid="go-settings">Ajustes y clave de foto</button>
      <button class="btn secondary" data-go="privacy">Aviso de privacidad</button>
      <button class="btn secondary" data-go="sources">Fuentes y licencias</button>
      <button class="btn secondary" id="lock-now" data-testid="lock-now">Bloquear ahora</button>
    </div>
    <section class="card card-gap">
      <h2>Tus recetas</h2>
      ${
        state().recipes.length
          ? state()
              .recipes.map(
                (recipe) => `
          <div class="entry">
            <div><strong>${escapeHtml(recipe.name)}</strong><small>${recipe.cookedWeight} g cocidos · ${recipe.ingredients.length} ingredientes</small></div>
            <div class="row-actions">
              <button class="icon-btn" data-eat="${recipe.id}">+</button>
              <button class="icon-btn" data-edit-recipe="${recipe.id}">✎</button>
              <button class="icon-btn" data-del-recipe="${recipe.id}">✕</button>
            </div>
          </div>`,
              )
              .join("")
          : `<p class="subtle">Aún no hay recetas propias. Las recetas de referencia colombianas se pueden ajustar desde la búsqueda.</p>`
      }
    </section>
    <section class="card">
      <h2>Alimentos propios</h2>
      ${
        state().customFoods.length
          ? state()
              .customFoods.map(
                (food) => `
          <div class="entry">
            <div><strong>${escapeHtml(food.name)}</strong><small>${Math.round(food.kcal)} kcal / 100 g</small></div>
            <button class="icon-btn" data-del-custom="${food.id}">✕</button>
          </div>`,
              )
              .join("")
          : `<p class="subtle">Guarda aquí lo que leas en una etiqueta. Úsalo también si un ingrediente, como la panela, no está en USDA.</p>`
      }
    </section>
  `;
}

function viewCustom(): string {
  const draft = customDraft;
  return `
    <button class="btn ghost" data-back>← Volver</button>
    <h1 class="brand">Alimento de etiqueta</h1>
    <p class="subtle">Copia los valores del empaque. No inventes números.</p>
    ${draft?.note ? `<div class="notice">${escapeHtml(draft.note)}</div>` : ""}
    <label>Nombre</label><input id="c-name" data-testid="custom-name" value="${escapeHtml(draft?.name ?? query)}" />
    <label>Los valores de la etiqueta son</label>
    <select id="c-mode"><option value="100" ${draft?.mode !== "serving" ? "selected" : ""}>Por 100 g</option><option value="serving" ${draft?.mode === "serving" ? "selected" : ""}>Por porción</option></select>
    <label>Gramos de la porción (si aplica)</label><input id="c-serving" type="number" min="1" value="${escapeHtml(draft?.serving ?? "100")}" />
    <label>Calorías (kcal)</label><input id="c-kcal" data-testid="custom-kcal" type="number" min="0" step="0.1" value="${escapeHtml(draft?.kcal ?? "")}" />
    <label>Proteína (g)</label><input id="c-protein" type="number" min="0" step="0.1" value="${escapeHtml(draft?.protein ?? "")}" />
    <label>Carbohidratos (g)</label><input id="c-carbs" type="number" min="0" step="0.1" value="${escapeHtml(draft?.carbs ?? "")}" />
    <label>Grasa (g)</label><input id="c-fat" type="number" min="0" step="0.1" value="${escapeHtml(draft?.fat ?? "")}" />
    <label>Fibra (g, opcional)</label><input id="c-fiber" type="number" min="0" step="0.1" value="${escapeHtml(draft?.fiber ?? "")}" />
    <button class="btn" id="save-custom" data-testid="save-custom">Guardar alimento</button>
  `;
}

function viewRecipe(): string {
  return `
    <button class="btn ghost" data-back>← Volver</button>
    <h1 class="brand">${screen.name === "recipe" && screen.recipe ? "Editar receta" : "Nueva receta"}</h1>
    <p class="subtle">Pesa cada ingrediente. Luego pesa la olla o la preparación ya cocida.</p>
    <label>Nombre</label><input id="r-name" data-testid="recipe-name" value="${escapeHtml(draftName)}" placeholder="Ejemplo: ajiaco" />
    <label>Buscar ingrediente</label><input id="r-q" data-testid="recipe-search" placeholder="papa, pollo, yuca…" />
    <label>Gramos del ingrediente</label><input id="r-grams" data-testid="recipe-grams" type="number" min="1" value="100" />
    <div class="search-list" id="r-results"></div>
    <div id="r-ings">
      ${draftRecipe
        .map(
          (item, index) => `
        <div class="entry">
          <div><strong>${escapeHtml(item.name)}</strong><small>${item.grams} g</small></div>
          <button class="icon-btn" data-drop-ing="${index}">✕</button>
        </div>`,
        )
        .join("")}
    </div>
    <label>Peso total ya cocido (g)</label>
    <input id="r-cooked" data-testid="recipe-cooked" type="number" min="1" value="${escapeHtml(draftCooked)}" />
    <button class="btn" id="save-recipe" data-testid="save-recipe">Guardar receta</button>
  `;
}

function viewReference(recipe: Recipe): string {
  return `
    <button class="btn ghost" data-back>← Volver</button>
    <h1 class="brand">${escapeHtml(recipe.name)}</h1>
    <div class="notice">Receta de referencia. Cambia los gramos o el peso final si tu plato es distinto. Los números salen de los ingredientes USDA, no de un análisis del plato.</div>
    ${recipe.ingredients
      .map(
        (item, index) => `
      <label>${escapeHtml(item.name)} (g)</label>
      <input data-ref-grams="${index}" type="number" min="0" step="1" value="${item.grams}" />`,
      )
      .join("")}
    <label>Peso de referencia ya servido o cocido (g)</label>
    <input id="ref-yield" type="number" min="1" value="${recipe.cookedWeight}" />
    <button class="btn" id="save-ref" data-testid="save-ref">Guardar como mi receta</button>
  `;
}

function viewRecipeEat(recipe: Recipe, meal: MealId): string {
  return `
    <button class="btn ghost" data-back>← Volver</button>
    <h1 class="brand">${escapeHtml(recipe.name)}</h1>
    <p class="subtle">Peso cocido total: ${recipe.cookedWeight} g</p>
    <label>Comida</label>
    <select id="meal">${MEALS.map((item) => `<option value="${item.id}" ${item.id === meal ? "selected" : ""}>${item.label}</option>`).join("")}</select>
    <label>Gramos que comiste</label>
    <input id="grams" type="number" min="0" value="100" />
    <button class="btn" id="save-recipe-eat">Agregar al día</button>
  `;
}

function viewHistory(): string {
  const days = [...new Set(state().entries.map((entry) => entry.date))].sort().reverse();
  return `
    <button class="btn ghost" data-back>← Volver</button>
    <h1 class="brand">Historial</h1>
    <p class="subtle">Toca un día para abrirlo. Ahí ves lo que registraste y puedes corregirlo.</p>
    ${
      days.length
        ? days
            .map((day) => {
              const total = dayTotals(day);
              return `<button class="food" data-day="${escapeHtml(day)}" data-testid="history-${escapeHtml(day)}">
                <div class="history-day"><b>${escapeHtml(dayLabel(day))}</b><span>${Math.round(total.kcal)} kcal</span></div>
                <small>Proteína ${formatMacro(total.protein)} · Carbos ${formatMacro(total.carbs)} · Grasa ${formatMacro(total.fat)}</small>
              </button>`;
            })
            .join("")
        : `<p class="subtle">Todavía no hay días guardados.</p>`
    }
  `;
}

function viewWeights(): string {
  const logs = [...state().weights].sort((a, b) => a.date.localeCompare(b.date));
  return `
    <button class="btn ghost" data-back>← Volver</button>
    <h1 class="brand">Peso</h1>
    <label>Fecha</label>
    <input id="w-date" data-testid="weight-date" type="date" value="${todayISO()}" />
    <label>Peso (kg)</label>
    <input id="w-kg" data-testid="weight-kg" type="number" min="35" max="250" step="0.1" />
    <label>Cintura (cm, opcional)</label>
    <input id="w-waist" type="number" min="40" max="200" step="0.1" />
    <button class="btn" id="save-weight" data-testid="save-weight">Guardar peso</button>
    <section class="card card-gap">
      <h2>Progreso</h2>
      ${weightChart(logs)}
      ${
        logs.length
          ? logs
              .slice()
              .reverse()
              .map((log) => `<div class="entry"><div><strong>${log.date}</strong><small>${log.kg} kg${log.waistCm ? ` · cintura ${log.waistCm} cm` : ""}</small></div></div>`)
              .join("")
          : `<p class="subtle">Todavía no hay pesos guardados.</p>`
      }
    </section>
  `;
}

function weightChart(logs: WeightLog[]): string {
  if (logs.length < 2) return `<p class="subtle">Agrega al menos dos pesos para ver la gráfica.</p>`;
  const values = logs.map((log) => log.kg);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = Math.max(0.5, max - min);
  const points = logs
    .map((log, index) => {
      const x = 16 + (index * 280) / (logs.length - 1);
      const y = 110 - ((log.kg - min) / span) * 90;
      return `${x},${y}`;
    })
    .join(" ");
  return `<svg class="chart" data-testid="weight-chart" viewBox="0 0 312 130" role="img" aria-label="Gráfica de peso">${points
    .split(" ")
    .map((point) => {
      const [x, y] = point.split(",");
      return `<circle cx="${x}" cy="${y}" r="3.5"></circle>`;
    })
    .join("")}<polyline points="${points}"></polyline></svg>
    <p class="subtle">De ${logs[0].kg} kg el ${logs[0].date} a ${logs[logs.length - 1].kg} kg el ${logs[logs.length - 1].date}.</p>`;
}

function viewProfileForm(firstRun: boolean): string {
  const profile = state().profile;
  return `
    ${firstRun ? "" : `<button class="btn ghost" data-back>← Volver</button>`}
    <h1 class="brand">Tu perfil</h1>
    <p class="subtle">Con estos datos se estima una meta con la fórmula de Mifflin-St Jeor. Es para personas adultas.</p>
    <label>Peso (kg)</label><input id="p-weight" data-testid="p-weight" type="number" min="35" max="250" step="0.1" value="${profile?.weightKg ?? ""}" />
    <label>Estatura (cm)</label><input id="p-height" data-testid="p-height" type="number" min="120" max="220" value="${profile?.heightCm ?? ""}" />
    <label>Edad</label><input id="p-age" data-testid="p-age" type="number" min="18" max="100" value="${profile?.age ?? ""}" />
    <label>Sexo para la fórmula</label>
    <select id="p-sex" data-testid="p-sex"><option value="mujer" ${profile?.sex === "mujer" ? "selected" : ""}>Mujer</option><option value="hombre" ${profile?.sex === "hombre" ? "selected" : ""}>Hombre</option></select>
    <label>Actividad</label>
    <select id="p-activity" data-testid="p-activity">${ACTIVITY_OPTIONS.map((item) => `<option value="${item.id}" ${profile?.activity === item.id ? "selected" : ""}>${item.label}</option>`).join("")}</select>
    <label>Objetivo</label>
    <select id="p-goal" data-testid="p-goal">
      <option value="mantener" ${profile?.goal === "mantener" ? "selected" : ""}>Mantener</option>
      <option value="bajar" ${profile?.goal === "bajar" ? "selected" : ""}>Bajar de peso</option>
      <option value="subir" ${profile?.goal === "subir" ? "selected" : ""}>Subir de peso</option>
    </select>
    <label>Ritmo</label>
    <select id="p-pace" data-testid="p-pace">
      <option value="lento" ${!profile || profile.pace === "lento" ? "selected" : ""}>Lento, unos 0,25 kg por semana</option>
      <option value="moderado" ${profile?.pace === "moderado" ? "selected" : ""}>Moderado, unos 0,5 kg por semana</option>
      <option value="rapido" ${profile?.pace === "rapido" ? "selected" : ""}>Rápido, unos 0,75 kg por semana</option>
    </select>
    <label>Cintura (cm, opcional)</label>
    <input id="p-waist" data-testid="p-waist" type="number" min="40" max="200" step="0.1" value="${profile?.waistCm ?? ""}" />
    <p class="error" id="profile-error" data-testid="profile-error"></p>
    <div id="profile-result"></div>
    <button class="btn" id="save-profile" data-testid="save-profile">Calcular y guardar meta</button>
  `;
}

function viewAppearance(): string {
  const current = appearanceFromSettings(settings());
  const resolved = resolveMode(current.colorMode, prefersDarkScheme());
  return `
    <button class="btn ghost" data-back>← Volver</button>
    <h1 class="brand">Apariencia</h1>
    <p class="subtle">Elige colores, letra y movimiento. Todo se guarda en este teléfono y entra en la copia de seguridad.</p>
    <section class="card sheet">
      <h2>Nombre en el encabezado</h2>
      <label for="display-name">Cómo quieres que te salude la pantalla Hoy</label>
      <input id="display-name" data-testid="display-name" maxlength="40" value="${escapeHtml(current.displayName)}" placeholder="Opcional, por ejemplo Ana" />
    </section>
    <section class="card">
      <h2>Modo</h2>
      <div class="choice-grid">
        ${MODE_IDS.map((id) => `<button class="choice ${current.colorMode === id ? "active" : ""}" data-mode="${id}" data-testid="mode-${id}">${id === "claro" ? "Claro" : id === "oscuro" ? "Oscuro" : "Automático"}</button>`).join("")}
      </div>
    </section>
    <section class="card">
      <h2>Tema de color</h2>
      <div class="theme-grid">
        ${THEME_IDS.map((id) => {
          const palette = PALETTES[id][resolved];
          return `<button class="theme-swatch ${current.theme === id ? "active" : ""}" data-theme="${id}" data-testid="theme-${id}">
            <b>${THEME_LABELS[id]}</b>
            <span class="swatch-row">
              <span class="swatch-dot" data-swatch="${palette.bg}"></span>
              <span class="swatch-dot" data-swatch="${palette.accent}"></span>
              <span class="swatch-dot" data-swatch="${palette.ink}"></span>
            </span>
          </button>`;
        }).join("")}
      </div>
    </section>
    <section class="card">
      <h2>Color de acento</h2>
      <p class="subtle">Sirve para botones y detalles. Si lo dejas vacío, se usa el del tema.</p>
      <input id="accent-color" data-testid="accent-color" type="color" value="${current.accentColor || PALETTES[current.theme][resolved].accent}" />
      <button class="btn secondary" id="accent-reset" data-testid="accent-reset">Usar el acento del tema</button>
    </section>
    <section class="card">
      <h2>Tipografía</h2>
      <div class="font-grid">
        ${FONT_IDS.map((id) => `<button class="font-swatch ${current.typeface === id ? "active" : ""}" data-font="${id}" data-testid="font-${id}"><b>${FONT_LABELS[id]}</b><span>El veloz murciélago hindú comía feliz cardillo y kiwi. 123</span></button>`).join("")}
      </div>
    </section>
    <section class="card">
      <h2>Tamaño del texto</h2>
      <div class="choice-grid">
        ${TEXT_SIZE_IDS.map((id) => `<button class="choice ${current.textSize === id ? "active" : ""}" data-text-size="${id}" data-testid="text-${id}">${TEXT_SIZE_LABELS[id]}</button>`).join("")}
      </div>
    </section>
    <section class="card">
      <h2>Movimiento</h2>
      <label class="check"><input id="reduce-motion" data-testid="reduce-motion" type="checkbox" ${current.reduceMotion ? "checked" : ""} /> Reducir animaciones</label>
      <p class="subtle">Si el teléfono pide menos movimiento, la app también lo respeta.</p>
    </section>
    <section class="card">
      <h2>Fondo propio</h2>
      <p class="subtle">La foto se reduce y se vuelve a guardar como JPG en este teléfono, sin datos de la cámara. No se aceptan SVG. Entra en la copia de seguridad.</p>
      <label>Elegir imagen</label>
      <input id="bg-file" data-testid="bg-file" type="file" accept="image/jpeg,image/png,image/webp,image/gif" />
      <label for="bg-overlay">Oscurecer o aclarar el fondo</label>
      <input id="bg-overlay" data-testid="bg-overlay" type="range" min="0" max="85" value="${settings().backgroundOverlay}" />
      <button class="btn secondary" id="bg-clear" data-testid="bg-clear">Quitar fondo propio</button>
    </section>
    <section class="card">
      <h2>Qué se ve en Hoy</h2>
      ${HOY_SECTION_IDS.map((id) => `<label class="check"><input type="checkbox" data-hoy="${id}" data-testid="hoy-${id}" ${hoySections()[id] ? "checked" : ""} /> ${HOY_SECTION_LABELS[id]}</label>`).join("")}
    </section>
    <button class="btn" id="save-appearance" data-testid="save-appearance">Guardar apariencia</button>
  `;
}

function viewSettings(): string {
  const current = settings();
  const floor = calorieFloorNow();
  return `
    <button class="btn ghost" data-back>← Volver</button>
    <h1 class="brand">Ajustes</h1>
    <button class="btn secondary" data-go="appearance" data-testid="settings-appearance">Apariencia</button>
    <label>Meta diaria (kcal)</label>
    <input id="goal" data-testid="goal" type="number" min="${floor}" value="${current.goalKcal}" />
    <p class="subtle">El mínimo seguro de esta app es ${floor} kcal.</p>
    <button class="btn" id="save-goal">Guardar meta</button>
    <section class="card card-gap-lg">
      <h2>Bloqueo</h2>
      <label class="check"><input id="keep-open" data-testid="keep-open" type="checkbox" ${sessionPrefs.keepOpen ? "checked" : ""} /> Mantener sesión abierta en este dispositivo</label>
      <p class="subtle">Si está activo, al reabrir la app entras sin el PIN. Los datos siguen cifrados y el PIN no se guarda. Bloquear ahora sí pide el PIN la próxima vez. Una copia restaurada en otro teléfono sigue pidiendo el PIN o la frase.</p>
      <label for="auto-lock">Bloquear después de</label>
      <select id="auto-lock" data-testid="auto-lock" ${sessionPrefs.keepOpen ? "disabled" : ""}>
        ${AUTO_LOCK_CHOICES.map((ms) => `<option value="${ms}" ${sessionPrefs.autoLockMs === ms ? "selected" : ""}>${ms / 60_000} ${ms === 60_000 ? "minuto" : "minutos"}</option>`).join("")}
      </select>
    </section>
    <section class="card card-gap-lg">
      <h2>Clave para la foto</h2>
      <p class="subtle">La clave se guarda cifrada solo en este teléfono. Se usa para nombrar el plato, leer una etiqueta o estimar un alimento. La clave no sale en la copia de seguridad.</p>
      <ol class="steps">
        <li>Abre <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener noreferrer">aistudio.google.com/apikey</a>.</li>
        <li>Entra con tu cuenta de Google y acepta las condiciones si te las pide.</li>
        <li>Toca <b>Create API key</b> o <b>Crear clave de API</b>.</li>
        <li>Si Google te deja restringir la clave, limítala a la API de Gemini. No la pegues en chats ni en capturas.</li>
        <li>Quédate en el nivel gratuito. No actives facturación si no quieres pagar.</li>
        <li>Copia la clave y pégala abajo.</li>
      </ol>
      <label>Clave de Gemini</label>
      <input id="gemini" data-testid="gemini-key" type="password" value="${escapeHtml(current.geminiKey)}" autocomplete="off" />
      <button class="btn" id="save-key" data-testid="save-key">Guardar clave</button>
      <p class="subtle">En el nivel gratuito, Google indica que el contenido puede usarse para mejorar sus productos. Los límites se ven en AI Studio y pueden cambiar. Si se acaba la cuota, espera o sigue registrando a mano.</p>
    </section>
    <section class="card">
      <h2>Copia de seguridad</h2>
      <p class="subtle">La copia se cifra con tu PIN o frase y no incluye la clave de la foto. Para exportar o importar, vuelve a escribir el PIN.</p>
      <label>PIN o frase</label>
      <input id="backup-pin" data-testid="backup-pin" type="password" autocomplete="off" />
      <button class="btn secondary" id="export" data-testid="export">Exportar copia cifrada</button>
      <label>Importar copia</label>
      <input id="import" data-testid="import" type="file" accept="application/json,.json" />
    </section>
    <section class="card">
      <h2>Borrar datos</h2>
      <p class="subtle">Esto borra el registro, el perfil, las recetas y la clave de este teléfono. No se puede deshacer.</p>
      <button class="btn secondary" id="delete-all" data-testid="delete-all">Borrar todos los datos</button>
      ${
        confirmDelete === "settings"
          ? `<div class="confirm-box" data-testid="settings-delete-confirm">
              <label class="check"><input id="settings-delete-check" data-testid="settings-delete-check" type="checkbox" /> Entiendo que se borrará todo y no hay copia automática.</label>
              <button class="btn" id="settings-delete-go" data-testid="settings-delete-go">Sí, borrar todo</button>
              <button class="btn secondary" id="settings-delete-cancel">Cancelar</button>
            </div>`
          : ""
      }
    </section>
    <section class="card">
      <h2>Instalar en el teléfono</h2>
      <p><b>iPhone:</b> abre esta página en Safari, toca Compartir y luego “Agregar a pantalla de inicio”. En iPhone, la app del ícono guarda sus datos aparte de Safari. Usa siempre el mismo ícono para ver el mismo registro.</p>
      <p><b>Android:</b> abre esta página en Chrome, toca el menú y luego “Instalar aplicación” o “Agregar a la pantalla principal”.</p>
    </section>
  `;
}

function viewSources(): string {
  return `
    <button class="btn ghost" data-back>← Volver</button>
    <h1 class="brand">Fuentes</h1>
    <section class="card">
      <p>La base incluida usa USDA FoodData Central: SR Legacy, Foundation Foods (octubre 2026) y FNDDS 2021-2023. Son datos de dominio público (CC0). Cada alimento muestra su fuente y el número FDC.</p>
      <p>Cita: U.S. Department of Agriculture, Agricultural Research Service. FoodData Central. fdc.nal.usda.gov.</p>
      <p>Hay ${foods.filter((food) => !food.reference).length} alimentos de la base y ${foods.filter((food) => food.reference).length} recetas de referencia colombianas, con nombres en español y búsqueda sin tildes.</p>
    </section>
    <section class="card">
      <p>La Tabla de Composición de Alimentos Colombianos del ICBF no se incluye: su reproducción total o parcial requiere autorización del ICBF. Los platos colombianos de la app son recetas de referencia armadas con ingredientes USDA. Puedes cambiar ingredientes y gramos. No son un análisis de laboratorio del plato.</p>
      <p>${escapeHtml(AGUAPANELA_NOTE)}</p>
    </section>
    <section class="card">
      <p>Open Food Facts es una base colaborativa, con licencia ODbL. Esos productos se marcan como colaborativos y conviene contrastarlos con la etiqueta.</p>
    </section>
  `;
}

function viewBarcode(): string {
  return `
    <button class="btn ghost" data-back>← Volver</button>
    <h1 class="brand">Código de barras</h1>
    <p class="subtle">Abre la cámara, apunta al código o escríbelo. El lector está dentro de la app. Los datos del producto vienen de Open Food Facts y son colaborativos.</p>
    <video id="cam" class="preview" data-testid="barcode-preview" playsinline webkit-playsinline muted autoplay disablepictureinpicture></video>
    <p class="subtle">El lector de códigos va incluido en la app y funciona en Safari del iPhone. No se descarga de internet.</p>
    <button class="btn" id="open-barcode-camera" data-testid="open-barcode-camera">Abrir cámara</button>
    ${cameraError ? `<p class="error" data-testid="camera-error">${escapeHtml(cameraError)}</p>` : ""}
    <label>Código</label>
    <input id="barcode" data-testid="barcode" inputmode="numeric" placeholder="770…" />
    <button class="btn" id="lookup" data-testid="lookup-barcode">Buscar producto</button>
    <div id="barcode-result"></div>
  `;
}

function bindGate(): void {
  const accept = app.querySelector<HTMLButtonElement>("#privacy-accept");
  if (accept) {
    accept.onclick = () => {
      const checked = app.querySelector<HTMLInputElement>("#privacy-check")?.checked;
      if (!checked) {
        flash = "";
        const error = document.createElement("p");
        error.className = "error";
        error.textContent = "Marca la casilla para continuar.";
        accept.before(error);
        return;
      }
      gate = "setup";
      render();
    };
  }
  const savePin = app.querySelector<HTMLButtonElement>("#pin-save");
  if (savePin) {
    savePin.onclick = async () => {
      const pin = app.querySelector<HTMLInputElement>("#pin")?.value ?? "";
      const pin2 = app.querySelector<HTMLInputElement>("#pin2")?.value ?? "";
      pinDraft = pin;
      const problem = secretProblem(pin, pin2);
      const error = app.querySelector("#gate-error");
      if (problem) {
        if (error) error.textContent = problem;
        return;
      }
      savePin.disabled = true;
      try {
        await setupVault(pin, legacy);
        sessionPrefs = await readSessionPrefs();
        legacy = null;
        gate = "profile";
        armLock();
        render();
      } catch (err) {
        if (error) error.textContent = err instanceof Error ? err.message : "No se pudo guardar el PIN.";
        savePin.disabled = false;
      }
    };
  }
  const goRestore = app.querySelector<HTMLButtonElement>("#go-restore");
  if (goRestore) goRestore.onclick = () => {
    gate = "restore";
    render();
  };
  const restoreBack = app.querySelector<HTMLButtonElement>("#restore-back");
  if (restoreBack) restoreBack.onclick = () => {
    gate = "setup";
    render();
  };
  const restoreFile = app.querySelector<HTMLInputElement>("#restore-file");
  if (restoreFile) {
    restoreFile.onchange = async () => {
      const file = restoreFile.files?.[0];
      const pin = app.querySelector<HTMLInputElement>("#restore-pin")?.value ?? "";
      const error = app.querySelector("#gate-error");
      if (!file) return;
      try {
        await importEncryptedBackup(await file.text(), pin);
        sessionPrefs = await readSessionPrefs();
        gate = state().profile ? "app" : "profile";
        screen = { name: "tab", tab: "hoy" };
        syncAppearance();
        armLock();
        render();
      } catch (err) {
        if (error) error.textContent = err instanceof Error ? err.message : "No se pudo restaurar.";
      }
    };
  }
  const unlock = app.querySelector<HTMLButtonElement>("#unlock-btn");
  if (unlock) {
    unlock.onclick = async () => {
      const error = app.querySelector("#gate-error");
      const lockout = await readLockout();
      const wait = lockRemainingMs(lockout);
      if (wait > 0) {
        if (error) error.textContent = `Espera ${Math.ceil(wait / 1000)} segundos antes de volver a intentar.`;
        return;
      }
      const pin = app.querySelector<HTMLInputElement>("#unlock-pin")?.value ?? "";
      unlock.disabled = true;
      try {
        await unlockSession(pin);
        sessionPrefs = await readSessionPrefs();
        lockMessage = "";
        gate = state().profile ? "app" : "profile";
        syncAppearance();
        armLock();
        render();
      } catch {
        const next = registerFailure(lockout);
        await writeLockout(next);
        const delay = lockRemainingMs(next);
        if (error) {
          error.textContent = delay
            ? `El PIN o la frase no coincide. Espera ${Math.ceil(delay / 1000)} segundos.`
            : "El PIN o la frase no coincide.";
        }
        unlock.disabled = false;
      }
    };
  }
  const pinInput = app.querySelector<HTMLInputElement>("#pin");
  const strength = app.querySelector("#pin-strength");
  if (pinInput && strength) {
    const paint = () => {
      const info = secretStrength(pinInput.value);
      strength.setAttribute("data-score", String(info.score));
      strength.textContent = `${info.label}. ${info.hint}`;
    };
    pinInput.oninput = paint;
    paint();
  }
  const lockDelete = app.querySelector<HTMLButtonElement>("#lock-delete");
  if (lockDelete) {
    lockDelete.onclick = () => {
      confirmDelete = "lock";
      render();
    };
  }
  const lockDeleteCancel = app.querySelector<HTMLButtonElement>("#lock-delete-cancel");
  if (lockDeleteCancel) {
    lockDeleteCancel.onclick = () => {
      confirmDelete = null;
      render();
    };
  }
  const lockDeleteCheck = app.querySelector<HTMLInputElement>("#lock-delete-check");
  const lockDeleteGo = app.querySelector<HTMLButtonElement>("#lock-delete-go");
  if (lockDeleteCheck && lockDeleteGo) {
    lockDeleteCheck.onchange = () => {
      lockDeleteGo.disabled = !lockDeleteCheck.checked;
    };
    lockDeleteGo.onclick = async () => {
      if (!lockDeleteCheck.checked) {
        const error = app.querySelector("#gate-error");
        if (error) error.textContent = "Marca la casilla para confirmar el borrado.";
        return;
      }
      await deleteAllData();
      location.reload();
    };
  }
  bindProfileSave(true);
}

function readProfileForm(): Profile {
  const waistRaw = app.querySelector<HTMLInputElement>("#p-waist")?.value ?? "";
  return {
    weightKg: Number(app.querySelector<HTMLInputElement>("#p-weight")?.value),
    heightCm: Number(app.querySelector<HTMLInputElement>("#p-height")?.value),
    age: Number(app.querySelector<HTMLInputElement>("#p-age")?.value),
    sex: (app.querySelector<HTMLSelectElement>("#p-sex")?.value ?? "mujer") as Sex,
    activity: (app.querySelector<HTMLSelectElement>("#p-activity")?.value ?? "sedentario") as Activity,
    goal: (app.querySelector<HTMLSelectElement>("#p-goal")?.value ?? "mantener") as Goal,
    pace: (app.querySelector<HTMLSelectElement>("#p-pace")?.value ?? "lento") as Pace,
    waistCm: waistRaw.trim() === "" ? null : Number(waistRaw),
  };
}

function bindProfileSave(firstRun: boolean): void {
  const save = app.querySelector<HTMLButtonElement>("#save-profile");
  if (!save) return;
  save.onclick = async () => {
    const profile = readProfileForm();
    const problem = profileProblem(profile);
    const error = app.querySelector("#profile-error");
    if (problem) {
      if (error) error.textContent = problem;
      return;
    }
    const targets = calculateTargets(profile);
    const next = state();
    const weights = [...next.weights];
    if (!weights.some((item) => item.date === todayISO() && item.kg === profile.weightKg)) {
      weights.push({ id: uid(), date: todayISO(), kg: profile.weightKg, waistCm: profile.waistCm });
    }
    await saveState({
      ...next,
      profile,
      weights,
      settings: {
        ...next.settings,
        goalKcal: targets.kcal,
        proteinGoal: targets.proteinG,
        carbGoal: targets.carbG,
        fatGoal: targets.fatG,
        privacyAccepted: true,
      },
    });
    flash = targets.limited ? targets.limitNote : `Meta guardada: ${targets.kcal} kcal.`;
    if (firstRun) {
      gate = "app";
      screen = { name: "tab", tab: "hoy" };
      syncAppearance();
      armLock();
    } else {
      screen = { name: "tab", tab: "hoy" };
    }
    render();
  };
}

function bind(): void {
  app.querySelectorAll<HTMLButtonElement>("[data-tab]").forEach((button) => {
    button.onclick = () => {
      flash = "";
      cameraError = "";
      screen = { name: "tab", tab: button.dataset.tab as Tab };
      render();
    };
  });
  app.querySelectorAll<HTMLButtonElement>("[data-back]").forEach((button) => {
    button.onclick = () => {
      screen = { name: "tab", tab: "hoy" };
      render();
    };
  });
  app.querySelectorAll<HTMLButtonElement>("[data-go]").forEach((button) => {
    button.onclick = () => {
      const go = button.dataset.go;
      if (go === "history") screen = { name: "history" };
      if (go === "weights") screen = { name: "weights" };
      if (go === "profile") screen = { name: "profile" };
      if (go === "recipe") {
        draftRecipe = [];
        draftName = "";
        draftCooked = "";
        screen = { name: "recipe" };
      }
      if (go === "custom") {
        customDraft = null;
        screen = { name: "custom" };
      }
      if (go === "quick") screen = { name: "quick" };
      if (go === "estimate") {
        estimateName = query;
        estimateResult = null;
        estimateError = "";
        screen = { name: "estimate" };
      }
      if (go === "settings") screen = { name: "settings" };
      if (go === "appearance") screen = { name: "appearance" };
      if (go === "sources") screen = { name: "sources" };
      if (go === "privacy") screen = { name: "privacy" };
      render();
    };
  });

  const day = app.querySelector<HTMLInputElement>("#day");
  if (day) {
    day.onchange = () => {
      date = day.value && day.value <= todayISO() ? day.value : todayISO();
      render();
    };
  }
  const dayPrev = app.querySelector<HTMLButtonElement>("#day-prev");
  if (dayPrev) {
    dayPrev.onclick = () => {
      date = shiftISO(date, -1);
      render();
    };
  }
  const dayNext = app.querySelector<HTMLButtonElement>("#day-next");
  if (dayNext) {
    dayNext.onclick = () => {
      const next = shiftISO(date, 1);
      date = next > todayISO() ? todayISO() : next;
      render();
    };
  }
  const dayToday = app.querySelector<HTMLButtonElement>("#day-today");
  if (dayToday) {
    dayToday.onclick = () => {
      date = todayISO();
      render();
    };
  }
  const openHistory = app.querySelector<HTMLButtonElement>("#open-history");
  if (openHistory) {
    openHistory.onclick = () => {
      screen = { name: "history" };
      render();
    };
  }

  app.querySelectorAll<HTMLButtonElement>("[data-add]").forEach((button) => {
    button.onclick = () => {
      screen = { name: "tab", tab: "buscar" };
      pendingMeal = button.dataset.add as MealId;
      render();
    };
  });

  bindFoodButtons();

  app.querySelectorAll<HTMLButtonElement>("[data-edit]").forEach((button) => {
    button.onclick = () => {
      const entry = state().entries.find((item) => item.id === button.dataset.edit);
      if (!entry) return;
      const food = findFood(entry.foodId) ?? entryToFood(entry);
      screen = { name: "portion", food, meal: entry.meal, entry };
      render();
    };
  });

  app.querySelectorAll<HTMLButtonElement>("[data-del]").forEach((button) => {
    button.onclick = async () => {
      const next = state();
      await saveState({ ...next, entries: next.entries.filter((entry) => entry.id !== button.dataset.del) });
      render();
    };
  });

  const q = app.querySelector<HTMLInputElement>("#q");
  if (q) {
    q.oninput = () => {
      query = q.value;
      const list = app.querySelector(".search-list");
      if (!list) return;
      const results = searchFoods(allFoods(), query);
      list.innerHTML = `${results.map(foodButton).join("") || (query.trim() ? "" : `<p class="subtle">Escribe un alimento para buscar.</p>`)}${offResults.map(foodButton).join("")}`;
      const slot = app.querySelector("#missing-slot");
      if (slot) slot.innerHTML = query.trim() && !results.length && !offResults.length ? missingFoodPaths(query) : "";
      bindFoodButtons();
      bindMissingPaths();
      q.focus();
      q.setSelectionRange(q.value.length, q.value.length);
    };
  }

  const offSearch = app.querySelector<HTMLButtonElement>("#off-search");
  if (offSearch) {
    offSearch.onclick = async () => {
      offError = "";
      offSearch.disabled = true;
      try {
        offResults = await searchProducts(query);
        if (!offResults.length) offError = "No encontré productos con valores por 100 g.";
      } catch (error) {
        offError = error instanceof Error ? error.message : "No se pudo buscar.";
      }
      render();
    };
  }

  const goBarcode = app.querySelector<HTMLButtonElement>("#go-barcode");
  if (goBarcode) {
    goBarcode.onclick = () => {
      cameraError = "";
      screen = { name: "barcode" };
      render();
    };
  }

  bindPortion();
  bindPhoto();
  bindCustom();
  bindQuick();
  bindEstimate();
  bindMissingPaths();
  bindRecipe();
  bindReference();
  bindSettings();
  bindAppearance();
  bindWeights();
  bindProfileSave(false);
  bindBarcodeLookup();

  const lockNow = app.querySelector<HTMLButtonElement>("#lock-now");
  if (lockNow) {
    lockNow.onclick = () => {
      void lockAndForgetSession().then(() => lockNowFn("Bloqueaste la app."));
    };
  }

  app.querySelectorAll<HTMLButtonElement>("[data-day]").forEach((button) => {
    button.onclick = () => {
      date = button.dataset.day ?? date;
      screen = { name: "tab", tab: "hoy" };
      render();
    };
  });
  app.querySelectorAll<HTMLButtonElement>("[data-eat]").forEach((button) => {
    button.onclick = () => {
      const recipe = state().recipes.find((item) => item.id === button.dataset.eat);
      if (!recipe) return;
      screen = { name: "recipe-eat", recipe, meal: pendingMeal };
      render();
    };
  });
  app.querySelectorAll<HTMLButtonElement>("[data-edit-recipe]").forEach((button) => {
    button.onclick = () => {
      const recipe = state().recipes.find((item) => item.id === button.dataset.editRecipe);
      if (!recipe) return;
      draftRecipe = recipe.ingredients.map((item) => ({ ...item }));
      draftName = recipe.name;
      draftCooked = String(recipe.cookedWeight);
      screen = { name: "recipe", recipe };
      render();
    };
  });
  app.querySelectorAll<HTMLButtonElement>("[data-del-recipe]").forEach((button) => {
    button.onclick = async () => {
      const next = state();
      await saveState({ ...next, recipes: next.recipes.filter((recipe) => recipe.id !== button.dataset.delRecipe) });
      render();
    };
  });
  app.querySelectorAll<HTMLButtonElement>("[data-del-custom]").forEach((button) => {
    button.onclick = async () => {
      const next = state();
      await saveState({ ...next, customFoods: next.customFoods.filter((food) => food.id !== button.dataset.delCustom) });
      render();
    };
  });
}

function bindFoodButtons(): void {
  app.querySelectorAll<HTMLButtonElement>("[data-food]").forEach((button) => {
    button.onclick = () => {
      const food = findFood(button.dataset.food ?? "");
      if (!food) return;
      screen = { name: "portion", food, meal: pendingMeal };
      render();
    };
  });
}

function findFood(id: string): Food | undefined {
  const recent = isUnlocked() ? settings().recentFoods.find((item) => item.foodId === id) : undefined;
  return allFoods().find((food) => food.id === id) ?? offResults.find((food) => food.id === id) ?? (recent ? recentAsFood(recent) : undefined);
}

function missingName(): string {
  return app.querySelector<HTMLElement>("[data-missing-name]")?.dataset.missingName || query;
}

function bindMissingPaths(): void {
  const recipe = app.querySelector<HTMLButtonElement>("#path-recipe");
  if (recipe) {
    recipe.onclick = () => {
      draftRecipe = [];
      draftName = missingName();
      draftCooked = "";
      screen = { name: "recipe" };
      render();
    };
  }
  const label = app.querySelector<HTMLButtonElement>("#path-label");
  if (label) {
    label.onclick = () => {
      customDraft = {
        name: missingName(),
        kcal: "",
        protein: "",
        carbs: "",
        fat: "",
        fiber: "",
        mode: "100",
        serving: "100",
        estimate: false,
        note: "",
      };
      screen = { name: "custom" };
      render();
    };
  }
  const quick = app.querySelector<HTMLButtonElement>("#path-quick");
  if (quick) {
    quick.onclick = () => {
      screen = { name: "quick" };
      render();
    };
  }
  const estimate = app.querySelector<HTMLButtonElement>("#path-estimate");
  if (estimate) {
    estimate.onclick = () => {
      estimateName = missingName();
      estimateResult = null;
      estimateError = "";
      screen = { name: "estimate" };
      render();
    };
  }
}

function entryToFood(entry: LogEntry): Food {
  const factor = entry.grams > 0 ? 100 / entry.grams : 0;
  return {
    id: entry.foodId,
    name: entry.name,
    kcal: entry.nutrients.kcal * factor,
    protein: entry.nutrients.protein === null ? null : entry.nutrients.protein * factor,
    carbs: entry.nutrients.carbs === null ? null : entry.nutrients.carbs * factor,
    fat: entry.nutrients.fat === null ? null : entry.nutrients.fat * factor,
    fiber: entry.nutrients.fiber === null ? null : entry.nutrients.fiber * factor,
    source: entry.source,
    sourceId: entry.sourceId,
  };
}

function bindPortion(): void {
  const adjust = app.querySelector<HTMLButtonElement>("#adjust-ref");
  if (adjust && screen.name === "portion" && screen.food.reference) {
    adjust.onclick = () => {
      const recipe = referenceRecipes.find((item) => item.id === (screen.name === "portion" ? screen.food.sourceId : ""));
      if (!recipe) return;
      screen = { name: "reference", recipe: structuredClone(recipe) };
      render();
    };
  }
  const grams = app.querySelector<HTMLInputElement>("#grams");
  const live = app.querySelector("#live");
  if (!grams || screen.name !== "portion" || !live) return;
  const food = screen.food;
  const update = () => {
    const value = Number(grams.value);
    if (!Number.isFinite(value) || value < 0) return;
    const scaled = scaleNutrients(food, value);
    live.innerHTML = `
      <div class="goal-kcal" data-testid="portion-kcal">${Math.round(scaled.kcal)} kcal</div>
      <div class="macros">
        <div class="macro"><b>${formatMacro(scaled.protein)}</b><span>Proteína</span></div>
        <div class="macro"><b>${formatMacro(scaled.carbs)}</b><span>Carbohidratos</span></div>
        <div class="macro"><b>${formatMacro(scaled.fat)}</b><span>Grasa</span></div>
      </div>
      <p class="subtle">Valores por 100 g: ${Math.round(food.kcal)} kcal · P ${formatMacro(food.protein)} · C ${formatMacro(food.carbs)} · G ${formatMacro(food.fat)}</p>
    `;
  };
  grams.oninput = update;
  const save = app.querySelector<HTMLButtonElement>("#save-portion");
  if (save) {
    save.onclick = async () => {
      const value = Number(grams.value);
      const meal = (app.querySelector<HTMLSelectElement>("#meal")?.value ?? "almuerzo") as MealId;
      if (!Number.isFinite(value) || value <= 0 || value > 5000) return;
      const current = screen.name === "portion" ? screen : null;
      if (!current) return;
      const entry: LogEntry = {
        id: current.entry ? current.entry.id : uid(),
        date,
        meal,
        foodId: food.id,
        name: food.name,
        grams: value,
        nutrients: scaleNutrients(food, value),
        source: food.source,
        sourceId: food.sourceId,
        note: food.note,
      };
      const next = state();
      const entries = current.entry ? next.entries.map((item) => (item.id === entry.id ? entry : item)) : [...next.entries, entry];
      await saveState({
        ...next,
        entries,
        settings: { ...next.settings, recentFoods: rememberRecent(next.settings.recentFoods, food, value) },
      });
      screen = { name: "tab", tab: "hoy" };
      render();
    };
  }
  const fav = app.querySelector<HTMLButtonElement>("#toggle-fav");
  if (fav && screen.name === "portion") {
    fav.onclick = async () => {
      const next = state();
      await saveState({ ...next, settings: { ...next.settings, favoriteIds: toggleFavorite(next.settings.favoriteIds, food.id) } });
      render();
    };
  }
}

async function recognizeFile(file: File): Promise<void> {
  finishPhotoPick();
  releaseCamera();
  photoError = "";
  identified = [];
  labelDraft = null;
  busy = true;
  if (photoPreview.startsWith("blob:")) URL.revokeObjectURL(photoPreview);
  photoPreview = "";
  render();
  try {
    const image = await fileToJpegBase64(file);
    photoPreview = `data:image/jpeg;base64,${image.base64}`;
    render();
    if (photoMode === "etiqueta") {
      const reading = await readNutritionLabel(image.base64, image.mimeType, settings().geminiKey);
      labelDraft = reading;
      customDraft = {
        name: reading.name,
        kcal: String(reading.kcal),
        protein: reading.protein === null ? "" : String(reading.protein),
        carbs: reading.carbs === null ? "" : String(reading.carbs),
        fat: reading.fat === null ? "" : String(reading.fat),
        fiber: reading.fiber === null ? "" : String(reading.fiber),
        mode: reading.perServing ? "serving" : "100",
        serving: reading.servingGrams ? String(reading.servingGrams) : "100",
        estimate: false,
        note: "Valores leídos de la foto de la etiqueta. Revísalos y corrígelos antes de guardar.",
      };
      screen = { name: "custom" };
    } else {
      const items = await identifyFoods(image.base64, image.mimeType, settings().geminiKey);
      identified = items.map((item) => ({
        ...item,
        matches: searchFoods(allFoods(), item.name, 5),
      }));
      if (!identified.length) photoError = "No reconocí alimentos. Puedes buscar a mano, leer una etiqueta o sumar kcal.";
    }
  } catch (error) {
    photoError = error instanceof Error ? error.message : "No se pudo leer la foto.";
  } finally {
    busy = false;
    render();
    scheduleHiddenLock();
  }
}

function bindPhoto(): void {
  const modePlate = app.querySelector<HTMLButtonElement>("#mode-plato");
  if (modePlate) {
    modePlate.onclick = () => {
      photoMode = "plato";
      render();
    };
  }
  const modeLabel = app.querySelector<HTMLButtonElement>("#mode-etiqueta");
  if (modeLabel) {
    modeLabel.onclick = () => {
      photoMode = "etiqueta";
      render();
    };
  }
  const consent = app.querySelector<HTMLButtonElement>("#consent-accept");
  if (consent) {
    consent.onclick = async () => {
      const next = state();
      await saveState({ ...next, settings: { ...next.settings, photoConsent: true } });
      render();
    };
  }
  const open = app.querySelector<HTMLButtonElement>("#open-camera");
  if (open) {
    open.onclick = async () => {
      cameraError = "";
      const video = app.querySelector<HTMLVideoElement>("#cam");
      if (!video) return;
      try {
        releaseCamera();
        cameraStream = await startCamera(video);
        render();
      } catch (error) {
        cameraError = cameraHelp(cameraFailure(error));
        render();
      }
    };
  }
  const take = app.querySelector<HTMLButtonElement>("#take-photo");
  if (take) {
    take.onclick = async () => {
      const video = app.querySelector<HTMLVideoElement>("#cam");
      if (!video) return;
      try {
        const file = await captureVideoFrame(video);
        releaseCamera();
        await recognizeFile(file);
      } catch (error) {
        photoError = error instanceof Error ? error.message : "No se pudo tomar la foto.";
        render();
      }
    };
  }
  const input = app.querySelector<HTMLInputElement>("#photo");
  if (input) {
    input.addEventListener("pointerdown", () => markPhotoPick());
    input.addEventListener("click", () => markPhotoPick());
    input.addEventListener("cancel", () => finishPhotoPick());
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) {
        finishPhotoPick();
        return;
      }
      releaseCamera();
      await recognizeFile(file);
    };
  }
  app.querySelectorAll<HTMLButtonElement>("[data-research]").forEach((button) => {
    button.onclick = () => {
      const item = identified[Number(button.dataset.research)];
      query = item?.name ?? "";
      screen = { name: "tab", tab: "buscar" };
      render();
    };
  });
}

function numberOrNull(id: string): number | null {
  const value = app.querySelector<HTMLInputElement>(id)?.value ?? "";
  if (value.trim() === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function bindCustom(): void {
  const save = app.querySelector<HTMLButtonElement>("#save-custom");
  if (!save) return;
  save.onclick = async () => {
    const name = (app.querySelector<HTMLInputElement>("#c-name")?.value ?? "").replace(/[<>]/g, "").replace(/\s+/g, " ").trim().slice(0, 120);
    const kcal = numberOrNull("#c-kcal");
    if (!name || kcal === null || kcal < 0 || kcal > 900) return;
    let nutrients: Nutrients = {
      kcal,
      protein: numberOrNull("#c-protein"),
      carbs: numberOrNull("#c-carbs"),
      fat: numberOrNull("#c-fat"),
      fiber: numberOrNull("#c-fiber"),
    };
    const mode = app.querySelector<HTMLSelectElement>("#c-mode")?.value;
    if (mode === "serving") {
      const serving = Number(app.querySelector<HTMLInputElement>("#c-serving")?.value);
      nutrients = perServingToPer100(nutrients, serving);
    }
    const estimate = Boolean(customDraft?.estimate || screen.name === "estimate");
    const food: CustomFood = {
      id: `custom-${uid()}`,
      name: name.slice(0, 120),
      ...nutrients,
      source: estimate ? "Estimación de IA, revisada por ti" : "Etiqueta del producto, ingresada por ti",
      sourceId: "Alimento propio",
      note: estimate ? "Estimación de IA por 100 g. No es un dato de laboratorio." : customDraft?.note || undefined,
      custom: true,
    };
    const next = state();
    await saveState({ ...next, customFoods: [...next.customFoods, food] });
    customDraft = null;
    estimateResult = null;
    screen = { name: "portion", food, meal: pendingMeal };
    render();
  };
}

function bindQuick(): void {
  const save = app.querySelector<HTMLButtonElement>("#save-quick");
  if (!save) return;
  save.onclick = async () => {
    const name = (app.querySelector<HTMLInputElement>("#q-name")?.value ?? "").replace(/[<>]/g, "").replace(/\s+/g, " ").trim().slice(0, 120);
    const kcal = numberOrNull("#q-kcal");
    const gramsRaw = numberOrNull("#q-grams");
    const meal = (app.querySelector<HTMLSelectElement>("#q-meal")?.value ?? pendingMeal) as MealId;
    if (!name || kcal === null || kcal < 0 || kcal > 5000) return;
    const grams = gramsRaw && gramsRaw > 0 ? gramsRaw : 100;
    const entry: LogEntry = {
      id: uid(),
      date,
      meal,
      foodId: `quick-${uid()}`,
      name: name.slice(0, 120),
      grams,
      nutrients: {
        kcal,
        protein: numberOrNull("#q-protein"),
        carbs: numberOrNull("#q-carbs"),
        fat: numberOrNull("#q-fat"),
        fiber: null,
      },
      source: "Registro rápido, kcal escritas por ti",
      sourceId: "Rápido",
    };
    const next = state();
    await saveState({ ...next, entries: [...next.entries, entry] });
    flash = "Calorías agregadas.";
    screen = { name: "tab", tab: "hoy" };
    render();
  };
}

function bindEstimate(): void {
  const run = app.querySelector<HTMLButtonElement>("#run-estimate");
  if (!run) return;
  run.onclick = async () => {
    estimateName = app.querySelector<HTMLInputElement>("#est-name")?.value.trim() ?? "";
    estimateError = "";
    estimateResult = null;
    busy = true;
    render();
    try {
      estimateResult = await estimateFoodPer100(estimateName, settings().geminiKey);
      customDraft = {
        name: estimateResult.name,
        kcal: String(estimateResult.kcal),
        protein: estimateResult.protein === null ? "" : String(estimateResult.protein),
        carbs: estimateResult.carbs === null ? "" : String(estimateResult.carbs),
        fat: estimateResult.fat === null ? "" : String(estimateResult.fat),
        fiber: estimateResult.fiber === null ? "" : String(estimateResult.fiber),
        mode: "100",
        serving: "100",
        estimate: true,
        note: estimateResult.note,
      };
    } catch (error) {
      estimateError = error instanceof Error ? error.message : "No se pudo estimar.";
    } finally {
      busy = false;
      render();
    }
  };
}

function bindRecipe(): void {
  if (screen.name === "recipe") {
    const nameInput = app.querySelector<HTMLInputElement>("#r-name");
    const cookedInput = app.querySelector<HTMLInputElement>("#r-cooked");
    if (nameInput) nameInput.oninput = () => {
      draftName = nameInput.value;
    };
    if (cookedInput) cookedInput.oninput = () => {
      draftCooked = cookedInput.value;
    };
    const q = app.querySelector<HTMLInputElement>("#r-q");
    const results = app.querySelector("#r-results");
    if (q && results) {
      q.oninput = () => {
        const hits = searchFoods([...state().customFoods, ...foods.filter((food) => !food.reference)], q.value, 6);
        results.innerHTML = hits
          .map((food) => `<button class="food" data-pick="${escapeHtml(food.id)}"><b>${escapeHtml(food.name)}</b><span>${Math.round(food.kcal)} kcal / 100 g</span></button>`)
          .join("");
        results.querySelectorAll<HTMLButtonElement>("[data-pick]").forEach((button) => {
          button.onclick = () => {
            const food = findFood(button.dataset.pick ?? "") ?? foods.find((item) => item.id === button.dataset.pick);
            if (!food) return;
            const grams = Number(app.querySelector<HTMLInputElement>("#r-grams")?.value);
            if (!Number.isFinite(grams) || grams <= 0) return;
            draftName = app.querySelector<HTMLInputElement>("#r-name")?.value ?? draftName;
            draftCooked = app.querySelector<HTMLInputElement>("#r-cooked")?.value ?? draftCooked;
            draftRecipe.push({
              foodId: food.id,
              name: food.name,
              grams,
              per100: { kcal: food.kcal, protein: food.protein, carbs: food.carbs, fat: food.fat, fiber: food.fiber },
              source: food.source,
              sourceId: food.sourceId,
            });
            render();
          };
        });
      };
    }
    app.querySelectorAll<HTMLButtonElement>("[data-drop-ing]").forEach((button) => {
      button.onclick = () => {
        draftRecipe.splice(Number(button.dataset.dropIng), 1);
        render();
      };
    });
    const save = app.querySelector<HTMLButtonElement>("#save-recipe");
    if (save) {
      save.onclick = async () => {
        const name = (app.querySelector<HTMLInputElement>("#r-name")?.value ?? "").replace(/[<>]/g, "").replace(/\s+/g, " ").trim().slice(0, 120);
        const cookedWeight = Number(app.querySelector<HTMLInputElement>("#r-cooked")?.value);
        if (!name || !draftRecipe.length || !Number.isFinite(cookedWeight) || cookedWeight <= 0) return;
        const recipe: Recipe = {
          id: screen.name === "recipe" && screen.recipe ? screen.recipe.id : uid(),
          name: name.slice(0, 120),
          cookedWeight,
          ingredients: draftRecipe,
        };
        const next = state();
        const recipes = next.recipes.some((item) => item.id === recipe.id)
          ? next.recipes.map((item) => (item.id === recipe.id ? recipe : item))
          : [...next.recipes, recipe];
        await saveState({ ...next, recipes });
        draftRecipe = [];
        draftName = "";
        draftCooked = "";
        screen = { name: "tab", tab: "mas" };
        render();
      };
    }
  }

  const eat = app.querySelector<HTMLButtonElement>("#save-recipe-eat");
  if (eat && screen.name === "recipe-eat") {
    eat.onclick = async () => {
      const grams = Number(app.querySelector<HTMLInputElement>("#grams")?.value);
      const meal = (app.querySelector<HTMLSelectElement>("#meal")?.value ?? "almuerzo") as MealId;
      const recipe = screen.name === "recipe-eat" ? screen.recipe : null;
      if (!recipe || !Number.isFinite(grams) || grams <= 0) return;
      const nutrients = recipePortion(recipe.ingredients, recipe.cookedWeight, grams);
      const next = state();
      await saveState({
        ...next,
        entries: [
          ...next.entries,
          {
            id: uid(),
            date,
            meal,
            foodId: `recipe-${recipe.id}`,
            name: recipe.name,
            grams,
            nutrients,
            source: "Receta propia, calculada con los ingredientes pesados",
            sourceId: recipe.id,
          },
        ],
      });
      screen = { name: "tab", tab: "hoy" };
      render();
    };
  }
}

function bindReference(): void {
  const save = app.querySelector<HTMLButtonElement>("#save-ref");
  if (!save || screen.name !== "reference") return;
  save.onclick = async () => {
    if (screen.name !== "reference") return;
    const recipe = screen.recipe;
    const ingredients = recipe.ingredients.map((item, index) => {
      const grams = Number(app.querySelector<HTMLInputElement>(`[data-ref-grams="${index}"]`)?.value);
      return { ...item, grams: Number.isFinite(grams) && grams >= 0 ? grams : item.grams };
    });
    const cookedWeight = Number(app.querySelector<HTMLInputElement>("#ref-yield")?.value);
    if (!Number.isFinite(cookedWeight) || cookedWeight <= 0) return;
    const saved: Recipe = {
      id: uid(),
      name: `${recipe.name} (ajustada)`,
      cookedWeight,
      ingredients,
      referenceId: recipe.referenceId,
    };
    const next = state();
    await saveState({ ...next, recipes: [...next.recipes, saved] });
    flash = "Receta guardada. Puedes registrarla desde Más.";
    screen = { name: "tab", tab: "mas" };
    render();
  };
}

function calorieFloorNow(): number {
  const profile = state().profile;
  if (!profile) return 1200;
  const targets = calculateTargets(profile);
  return Math.max(profile.sex === "mujer" ? 1200 : 1500, targets.bmr);
}

function readAppearanceForm(): Partial<Appearance> {
  const displayName = app.querySelector<HTMLInputElement>("#display-name");
  const accent = app.querySelector<HTMLInputElement>("#accent-color");
  const reduceMotion = app.querySelector<HTMLInputElement>("#reduce-motion");
  const current = appearanceFromSettings(settings());
  const themeAccent = PALETTES[current.theme][resolveMode(current.colorMode, prefersDarkScheme())].accent.toLowerCase();
  const accentValue = (accent?.value ?? current.accentColor).toLowerCase();
  return {
    displayName: displayName ? displayName.value : current.displayName,
    accentColor: accent ? (!current.accentColor && accentValue === themeAccent ? "" : accentValue) : current.accentColor,
    reduceMotion: reduceMotion ? reduceMotion.checked : current.reduceMotion,
  };
}

async function saveAppearancePatch(patch: Partial<Appearance>, message = "Apariencia guardada."): Promise<void> {
  const next = state();
  const appearance = appearanceFromSettings({ ...next.settings, ...readAppearanceForm(), ...patch });
  await saveState({ ...next, settings: { ...next.settings, ...appearance } });
  syncAppearance(appearance);
  flash = message;
  render();
}

function bindAppearance(): void {
  const save = app.querySelector<HTMLButtonElement>("#save-appearance");
  if (!save) return;
  app.querySelectorAll<HTMLElement>("[data-swatch]").forEach((dot) => {
    const color = dot.dataset.swatch;
    if (color) dot.style.background = color;
  });
  save.onclick = async () => {
    await saveAppearancePatch({});
  };
  app.querySelectorAll<HTMLButtonElement>("[data-mode]").forEach((button) => {
    button.onclick = () => void saveAppearancePatch({ colorMode: button.dataset.mode as Appearance["colorMode"] });
  });
  app.querySelectorAll<HTMLButtonElement>("[data-theme]").forEach((button) => {
    button.onclick = () => void saveAppearancePatch({ theme: button.dataset.theme as Appearance["theme"], accentColor: "" });
  });
  app.querySelectorAll<HTMLButtonElement>("[data-font]").forEach((button) => {
    button.onclick = () => void saveAppearancePatch({ typeface: button.dataset.font as Appearance["typeface"] });
  });
  app.querySelectorAll<HTMLButtonElement>("[data-text-size]").forEach((button) => {
    button.onclick = () => void saveAppearancePatch({ textSize: button.dataset.textSize as Appearance["textSize"] });
  });
  const reset = app.querySelector<HTMLButtonElement>("#accent-reset");
  if (reset) reset.onclick = () => void saveAppearancePatch({ accentColor: "" });
  const motion = app.querySelector<HTMLInputElement>("#reduce-motion");
  if (motion) {
    motion.onchange = () => void saveAppearancePatch({ reduceMotion: motion.checked });
  }
  const nameInput = app.querySelector<HTMLInputElement>("#display-name");
  if (nameInput) {
    nameInput.onchange = () => void saveAppearancePatch({ displayName: nameInput.value });
  }
  const bgFile = app.querySelector<HTMLInputElement>("#bg-file");
  if (bgFile) {
    bgFile.addEventListener("pointerdown", () => markPhotoPick());
    bgFile.onchange = async () => {
      const file = bgFile.files?.[0];
      finishPhotoPick();
      if (!file) return;
      try {
        const image = await fileToSafeBackground(file);
        const next = state();
        await saveState({ ...next, settings: { ...next.settings, backgroundImage: image } });
        syncAppearance();
        flash = "Fondo guardado en este teléfono.";
      } catch (error) {
        flash = error instanceof Error ? error.message : "No se pudo usar esa imagen.";
      }
      render();
    };
  }
  const overlay = app.querySelector<HTMLInputElement>("#bg-overlay");
  if (overlay) {
    overlay.onchange = async () => {
      const next = state();
      const value = Number(overlay.value);
      await saveState({ ...next, settings: { ...next.settings, backgroundOverlay: Number.isFinite(value) ? value : 55 } });
      syncAppearance();
      render();
    };
  }
  const clearBg = app.querySelector<HTMLButtonElement>("#bg-clear");
  if (clearBg) {
    clearBg.onclick = async () => {
      const next = state();
      await saveState({ ...next, settings: { ...next.settings, backgroundImage: "" } });
      syncAppearance();
      flash = "Fondo propio quitado.";
      render();
    };
  }
  app.querySelectorAll<HTMLInputElement>("[data-hoy]").forEach((input) => {
    input.onchange = async () => {
      const next = state();
      const hoy = { ...sanitizeHoySections(next.settings.hoySections), [input.dataset.hoy as string]: input.checked };
      await saveState({ ...next, settings: { ...next.settings, hoySections: sanitizeHoySections(hoy) } });
      render();
    };
  });
}

function bindSettings(): void {
  const saveGoal = app.querySelector<HTMLButtonElement>("#save-goal");
  if (saveGoal) {
    saveGoal.onclick = async () => {
      const goal = Number(app.querySelector<HTMLInputElement>("#goal")?.value);
      const floor = calorieFloorNow();
      if (!Number.isFinite(goal) || goal < floor) {
        flash = `La meta no puede quedar por debajo de ${floor} kcal.`;
        render();
        return;
      }
      const next = state();
      await saveState({ ...next, settings: { ...next.settings, goalKcal: Math.round(goal) } });
      flash = "Meta guardada.";
      render();
    };
  }
  const saveKey = app.querySelector<HTMLButtonElement>("#save-key");
  if (saveKey) {
    saveKey.onclick = async () => {
      const next = state();
      const geminiKey = app.querySelector<HTMLInputElement>("#gemini")?.value.trim() ?? "";
      await saveState({ ...next, settings: { ...next.settings, geminiKey } });
      flash = "Clave guardada cifrada en este teléfono.";
      render();
    };
  }
  const exportBtn = app.querySelector<HTMLButtonElement>("#export");
  if (exportBtn) {
    exportBtn.onclick = async () => {
      const pin = app.querySelector<HTMLInputElement>("#backup-pin")?.value ?? "";
      try {
        const backup = await exportEncryptedBackup(pin);
        const blob = new Blob([JSON.stringify(backup)], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = `mi-plato-${todayISO()}.json`;
        link.click();
        URL.revokeObjectURL(url);
        flash = "Copia cifrada exportada. No incluye la clave de la foto.";
      } catch (error) {
        flash = error instanceof Error ? error.message : "No se pudo exportar.";
      }
      render();
    };
  }
  const importInput = app.querySelector<HTMLInputElement>("#import");
  if (importInput) {
    importInput.onchange = async () => {
      const file = importInput.files?.[0];
      const pin = app.querySelector<HTMLInputElement>("#backup-pin")?.value ?? "";
      if (!file) return;
      try {
        await importEncryptedBackup(await file.text(), pin);
        flash = "Copia importada.";
        screen = { name: "tab", tab: "hoy" };
      } catch (error) {
        flash = error instanceof Error ? error.message : "No se pudo importar.";
      }
      render();
    };
  }
  const deleteBtn = app.querySelector<HTMLButtonElement>("#delete-all");
  if (deleteBtn) {
    deleteBtn.onclick = () => {
      confirmDelete = "settings";
      render();
    };
  }
  const settingsCancel = app.querySelector<HTMLButtonElement>("#settings-delete-cancel");
  if (settingsCancel) {
    settingsCancel.onclick = () => {
      confirmDelete = null;
      render();
    };
  }
  const settingsGo = app.querySelector<HTMLButtonElement>("#settings-delete-go");
  if (settingsGo) {
    settingsGo.onclick = async () => {
      const checked = app.querySelector<HTMLInputElement>("#settings-delete-check")?.checked;
      if (!checked) {
        flash = "Marca la casilla para confirmar el borrado.";
        render();
        return;
      }
      await deleteAllData();
      location.reload();
    };
  }
  const keepOpen = app.querySelector<HTMLInputElement>("#keep-open");
  if (keepOpen) {
    keepOpen.onchange = async () => {
      sessionPrefs = { ...sessionPrefs, keepOpen: keepOpen.checked };
      await writeSessionPrefs(sessionPrefs);
      if (sessionPrefs.keepOpen) await rememberOpenSession();
      else await forgetOpenSession();
      flash = sessionPrefs.keepOpen
        ? "La sesión quedará abierta en este dispositivo."
        : "La próxima vez la app pedirá el PIN.";
      render();
      restartAutoLock();
    };
  }
  const autoLock = app.querySelector<HTMLSelectElement>("#auto-lock");
  if (autoLock) {
    autoLock.onchange = async () => {
      sessionPrefs = { ...sessionPrefs, autoLockMs: Number(autoLock.value) };
      await writeSessionPrefs(sessionPrefs);
      flash = "Tiempo de bloqueo guardado.";
      render();
      restartAutoLock();
    };
  }
}

function bindWeights(): void {
  const save = app.querySelector<HTMLButtonElement>("#save-weight");
  if (!save) return;
  save.onclick = async () => {
    const kg = Number(app.querySelector<HTMLInputElement>("#w-kg")?.value);
    const dateValue = app.querySelector<HTMLInputElement>("#w-date")?.value ?? todayISO();
    const waistRaw = app.querySelector<HTMLInputElement>("#w-waist")?.value ?? "";
    const waistCm = waistRaw.trim() === "" ? null : Number(waistRaw);
    if (!Number.isFinite(kg) || kg < 35 || kg > 250) {
      flash = "Revisa el peso. Debe estar entre 35 y 250 kg.";
      render();
      return;
    }
    if (waistCm !== null && (!Number.isFinite(waistCm) || waistCm < 40 || waistCm > 200)) {
      flash = "Revisa la cintura.";
      render();
      return;
    }
    const next = state();
    const weights = [...next.weights.filter((item) => item.date !== dateValue), { id: uid(), date: dateValue, kg, waistCm }];
    let profile = next.profile;
    let nextSettings = next.settings;
    if (profile) {
      profile = { ...profile, weightKg: kg, waistCm: waistCm ?? profile.waistCm };
      const targets = calculateTargets(profile);
      nextSettings = {
        ...nextSettings,
        goalKcal: targets.kcal,
        proteinGoal: targets.proteinG,
        carbGoal: targets.carbG,
        fatGoal: targets.fatG,
      };
    }
    await saveState({ ...next, weights, profile, settings: nextSettings });
    flash = "Peso guardado. La meta se recalculó con el peso nuevo.";
    render();
  };
}

function bindBarcodeLookup(): void {
  const open = app.querySelector<HTMLButtonElement>("#open-barcode-camera");
  if (open) {
    open.onclick = async () => {
      cameraError = "";
      const video = app.querySelector<HTMLVideoElement>("#cam");
      if (!video) return;
      try {
        releaseCamera();
        cameraStream = await startCamera(video);
        render();
      } catch (error) {
        cameraError = cameraHelp(cameraFailure(error));
        render();
      }
    };
  }
  const lookup = app.querySelector<HTMLButtonElement>("#lookup");
  if (!lookup) return;
  lookup.onclick = async () => {
    const code = app.querySelector<HTMLInputElement>("#barcode")?.value ?? "";
    const box = app.querySelector("#barcode-result");
    try {
      const food = await lookupBarcode(code);
      if (!food) {
        if (box) box.innerHTML = `<p class="error">No encontré ese producto o no trae calorías.</p>`;
        return;
      }
      offResults = [food, ...offResults.filter((item) => item.id !== food.id)];
      releaseCamera();
      screen = { name: "portion", food, meal: pendingMeal };
      render();
    } catch (error) {
      if (box) box.innerHTML = `<p class="error">${escapeHtml(error instanceof Error ? error.message : "Error")}</p>`;
    }
  };
}

async function attachBarcode(): Promise<void> {
  const video = app.querySelector<HTMLVideoElement>("#cam");
  if (!video || !cameraStream || screen.name !== "barcode") return;
  scanner?.stop();
  video.setAttribute("playsinline", "true");
  video.setAttribute("webkit-playsinline", "true");
  video.muted = true;
  video.playsInline = true;
  const started = Date.now();
  while ((!video.videoWidth || !video.videoHeight) && Date.now() - started < 4000) {
    await new Promise((resolve) => window.setTimeout(resolve, 80));
  }
  if (!video.videoWidth || !video.videoHeight || screen.name !== "barcode") return;
  BrowserCodeReader.drawImageOnCanvas = (canvasElementContext, srcElement) => {
    if (srcElement instanceof HTMLVideoElement) {
      canvasElementContext.drawImage(srcElement, 0, 0, srcElement.videoWidth, srcElement.videoHeight);
      return;
    }
    canvasElementContext.drawImage(srcElement, 0, 0);
  };
  const reader = new BrowserMultiFormatReader();
  try {
    scanner = await reader.decodeFromVideoElement(video, (result) => {
      if (!result) return;
      const input = app.querySelector<HTMLInputElement>("#barcode");
      if (input) input.value = result.getText().replace(/\D/g, "").slice(0, 32);
    });
  } catch {
    /* El código también se puede escribir. */
  }
}

function dayLabel(iso: string): string {
  if (iso === todayISO()) return "Hoy";
  const [year, month, day] = iso.split("-").map(Number);
  return new Intl.DateTimeFormat("es-CO", { weekday: "short", day: "numeric", month: "short" }).format(new Date(year, month - 1, day));
}

function lockNowFn(message: string): void {
  pickingPhoto = false;
  window.clearTimeout(photoPickClearTimer);
  window.clearTimeout(hiddenTimer);
  window.clearTimeout(idleTimer);
  releaseCamera();
  lockSession();
  lockMessage = message;
  gate = "lock";
  flash = "";
  render();
}

function autoLockDelay(): number {
  return sessionPrefs.autoLockMs;
}

let bumpLock = () => {};

function restartAutoLock(): void {
  bumpLock();
}

function armLock(): void {
  if (lockArmed) return;
  lockArmed = true;
  const bump = () => {
    window.clearTimeout(idleTimer);
    if (sessionPrefs.keepOpen) return;
    idleTimer = window.setTimeout(() => {
      if (!isUnlocked() || sessionPrefs.keepOpen) return;
      if (holdAutoLock()) {
        bump();
        return;
      }
      void lockAndForgetSession().then(() => lockNowFn("La app se bloqueó por inactividad."));
    }, autoLockDelay());
  };
  bumpLock = bump;
  window.addEventListener("pointerdown", bump);
  window.addEventListener("keydown", bump);
  bump();
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && isUnlocked()) {
      void flushVault();
      if (!sessionPrefs.keepOpen) scheduleHiddenLock();
      return;
    }
    window.clearTimeout(hiddenTimer);
    if (!document.hidden && pickingPhoto) {
      window.clearTimeout(photoPickClearTimer);
      photoPickClearTimer = window.setTimeout(() => {
        const input = document.querySelector<HTMLInputElement>("#photo");
        if (pickingPhoto && !input?.files?.length) finishPhotoPick();
      }, 2000);
    }
  });
  window.addEventListener("pagehide", () => {
    void flushVault();
  });
}

async function boot(): Promise<void> {
  syncAppearance(readStoredAppearance());
  watchAppearanceMedia();
  app.innerHTML = `<p class="subtle">Cargando alimentos…</p>`;
  const response = await fetch(appUrl("data/foods.json"));
  if (!response.ok) throw new Error("No se pudo cargar la base de alimentos.");
  const data = (await response.json()) as { foods: Food[] };
  const aliased = applyAliases(data.foods);
  const catalog = buildReferenceCatalog(aliased);
  if (catalog.missing.length) {
    throw new Error(`Faltan ingredientes para: ${catalog.missing.join(", ")}`);
  }
  referenceRecipes = catalog.recipes;
  foods = [...catalog.foods, ...aliased];
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register(appUrl("sw.js"), { scope: appBase() }).catch(() => undefined);
  }
  await requestPersistentStorage();
  const askPersist = () => {
    if (persistAsked) return;
    persistAsked = true;
    void requestPersistentStorage();
  };
  window.addEventListener("pointerdown", askPersist, { once: true });
  const meta = await readVaultMeta();
  if (!meta) {
    legacy = await readLegacy();
    gate = "privacy";
  } else {
    sessionPrefs = await readSessionPrefs();
    if (await restoreOpenSession()) {
      gate = state().profile ? "app" : "profile";
      syncAppearance();
      armLock();
    } else {
      gate = "lock";
    }
  }
  render();
}

boot().catch((error) => {
  app.innerHTML = `<p class="error">No se pudo abrir la app. ${escapeHtml(error instanceof Error ? error.message : "")}</p>`;
});
