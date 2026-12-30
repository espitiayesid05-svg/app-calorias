import { describe, expect, it } from "vitest";
import dataset from "../public/data/foods.json";
import { createVault, open, seal, unlockVault } from "../src/lib/crypto";
import { delayAfterFailures, registerFailure, shouldHoldAutoLock } from "../src/lib/lockout";
import { productToFood } from "../src/lib/off";
import { bmi, calculateTargets, mifflinStJeor, profileProblem } from "../src/lib/profile";
import { applyAliases, buildReferenceCatalog } from "../src/lib/reference";
import { searchFoods } from "../src/lib/search";
import type { Food } from "../src/lib/types";
import { isEncryptedBackup, sanitizeLabel, validatePayload } from "../src/lib/validate";

const foods = applyAliases(dataset.foods as Food[]);

describe("cifrado", () => {
  it("abre el cofre con el PIN correcto y rechaza uno distinto", async () => {
    const created = await createVault("clave-segura");
    const blob = await seal(created.key, { peso: 70 });
    const opened = await unlockVault("clave-segura", created.meta);
    expect(await open(opened, blob)).toEqual({ peso: 70 });
    await expect(unlockVault("otra-clave", created.meta)).rejects.toThrow(/no coincide/);
  });
});

describe("intentos de PIN", () => {
  it("empieza a esperar después de varios fallos", () => {
    expect(delayAfterFailures(4)).toBe(0);
    expect(delayAfterFailures(5)).toBe(5000);
    expect(delayAfterFailures(6)).toBe(10000);
    const next = registerFailure({ failures: 4, lockedUntil: 0 }, 1_000);
    expect(next.failures).toBe(5);
    expect(next.lockedUntil).toBe(6_000);
  });
});

describe("bloqueo automático", () => {
  it("no interrumpe una foto en curso", () => {
    expect(shouldHoldAutoLock({ pickingPhoto: true, recognizingPhoto: false })).toBe(true);
    expect(shouldHoldAutoLock({ pickingPhoto: false, recognizingPhoto: true })).toBe(true);
    expect(shouldHoldAutoLock({ pickingPhoto: false, recognizingPhoto: false })).toBe(false);
  });
});

describe("perfil", () => {
  it("calcula Mifflin-St Jeor y no deja la meta por debajo del mínimo", () => {
    const woman = mifflinStJeor({ weightKg: 60, heightCm: 160, age: 30, sex: "mujer" });
    expect(woman).toBeCloseTo(1289, 5);
    const targets = calculateTargets({
      weightKg: 50,
      heightCm: 150,
      age: 70,
      sex: "mujer",
      activity: "sedentario",
      goal: "bajar",
      pace: "rapido",
      waistCm: null,
    });
    expect(targets.kcal).toBeGreaterThanOrEqual(1200);
    expect(targets.limited).toBe(true);
    expect(bmi(70, 170)).toBeCloseTo(24.2, 1);
    expect(profileProblem({
      weightKg: 70,
      heightCm: 170,
      age: 16,
      sex: "hombre",
      activity: "ligero",
      goal: "mantener",
      pace: "lento",
      waistCm: null,
    })).toMatch(/adultas/);
  });
});

describe("copias y textos externos", () => {
  it("rechaza una copia incompleta y limpia nombres", () => {
    expect(() => validatePayload({ entries: [{ id: "1" }] })).toThrow();
    expect(sanitizeLabel("<img src=x onerror=alert(1)>", 80)).toBe("img src=x onerror=alert(1)");
    expect(isEncryptedBackup({ app: "mi-plato", version: 1 })).toBe(false);
  });

  it("descarta productos colaborativos con calorías imposibles", () => {
    expect(productToFood({ product_name: "Raro", nutriments: { "energy-kcal_100g": 5000 } })).toBeNull();
    const food = productToFood({ code: "770123", product_name_es: "Galleta", nutriments: { "energy-kcal_100g": 420, proteins_100g: 6 } });
    expect(food?.kcal).toBe(420);
    expect(food?.crowd).toBe(true);
  });
});

describe("platos colombianos", () => {
  const catalog = buildReferenceCatalog(foods);

  it("arma todas las recetas de referencia con ingredientes USDA", () => {
    expect(catalog.missing).toEqual([]);
    expect(catalog.foods.length).toBeGreaterThanOrEqual(16);
    const ajiaco = catalog.foods.find((food) => food.id === "ref-ajiaco");
    expect(ajiaco?.reference).toBe(true);
    expect(ajiaco?.kcal).toBeGreaterThan(0);
    expect(ajiaco?.note).toMatch(/referencia/i);
  });

  it("encuentra platos y alias colombianos primero", () => {
    const catalogFoods = [...catalog.foods, ...foods];
    expect(searchFoods(catalogFoods, "ajiaco")[0]?.id).toBe("ref-ajiaco");
    expect(searchFoods(catalogFoods, "bandeja paisa")[0]?.id).toBe("ref-bandeja-paisa");
    expect(searchFoods(catalogFoods, "patacon")[0]?.reference).toBe(true);
    const frijol = searchFoods(catalogFoods, "frijol")[0];
    expect(frijol?.colombia).toBe(true);
    const arveja = searchFoods(foods, "arveja")[0];
    expect(arveja?.name.toLowerCase()).toMatch(/arveja|guisante|pea/);
    expect(searchFoods(foods, "guineo")[0]?.colombia).toBe(true);
    expect(searchFoods(foods, "ahuyama")[0]?.colombia).toBe(true);
    expect(searchFoods(foods, "mazorca")[0]?.colombia).toBe(true);
  });
});
