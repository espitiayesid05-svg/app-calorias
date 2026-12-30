import { describe, expect, it } from "vitest";
import { assertSafeBitmapSize, looksLikeSvg, rasterKind, rejectUnsafeImageFile } from "../src/lib/background";
import { secretStrength } from "../src/lib/crypto";
import { extractJsonObject, parseEstimateJson, parseLabelJson } from "../src/lib/model-output";
import { lookupBarcode } from "../src/lib/off";
import { sanitizeBackgroundImage, sanitizeHoySections } from "../src/lib/personal";
import { validatePayload } from "../src/lib/validate";

describe("fondo propio", () => {
  it("acepta solo raster y rechaza SVG", () => {
    expect(rasterKind(Uint8Array.from([0xff, 0xd8, 0xff, 0x00]))).toBe("jpeg");
    expect(rasterKind(Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0]))).toBe("png");
    expect(looksLikeSvg(new TextEncoder().encode("<svg xmlns='http://www.w3.org/2000/svg'></svg>"))).toBe(true);
    expect(rasterKind(new TextEncoder().encode("<svg></svg>"))).toBeNull();
    expect(sanitizeBackgroundImage("data:image/svg+xml;base64,PHN2Zz4=")).toBe("");
    expect(sanitizeBackgroundImage("data:image/png;base64,aaaa")).toBe("");
    expect(sanitizeBackgroundImage("data:image/jpeg;base64,aaaa")).toBe("");
    expect(sanitizeBackgroundImage("javascript:alert(1)")).toBe("");
    expect(sanitizeBackgroundImage("data:image/jpeg;base64,/9j/aaaa")).toBe("data:image/jpeg;base64,/9j/aaaa");
  });

  it("rechaza SVG disfrazado y fotos con demasiados píxeles", () => {
    const svg = new File(["<svg xmlns='http://www.w3.org/2000/svg'></svg>"], "fondo.svg", { type: "image/svg+xml" });
    expect(() => rejectUnsafeImageFile(svg, new TextEncoder().encode("<svg></svg>"), 8_000_000)).toThrow(/SVG|foto válida/);
    const fake = new File(["no-es-foto"], "fondo.jpg", { type: "image/jpeg" });
    expect(() => rejectUnsafeImageFile(fake, new TextEncoder().encode("no-es-foto"), 8_000_000)).toThrow(/foto válida/);
    expect(() => assertSafeBitmapSize(9000, 100)).toThrow(/demasiado grande/);
    expect(() => assertSafeBitmapSize(5000, 5000)).toThrow(/demasiado grande/);
    expect(() => assertSafeBitmapSize(1280, 720)).not.toThrow();
  });
});

describe("salida del modelo", () => {
  it("acota una estimación y rechaza valores imposibles", () => {
    const estimate = parseEstimateJson(
      JSON.stringify({ nombre: "<b>Sopa</b>", kcal: 120, proteina: 4, carbohidratos: 18, grasa: 3 }),
      "sopa",
    );
    expect(estimate.name).toBe("bSopa/b");
    expect(estimate.kcal).toBe(120);
    expect(estimate.note).toMatch(/Estimación/);
    expect(() => parseEstimateJson(JSON.stringify({ kcal: 5000 }), "x")).toThrow(/válidas/);
    expect(parseEstimateJson(JSON.stringify({ kcal: 80, proteina: 900 }), "Arepa").protein).toBeNull();
  });

  it("lee una etiqueta y limpia el nombre", () => {
    const label = parseLabelJson(JSON.stringify({ nombre: "Galleta", kcal: 420, porcion_g: 30, por_porcion: true }));
    expect(label.name).toBe("Galleta");
    expect(label.perServing).toBe(true);
    expect(label.servingGrams).toBe(30);
  });

  it("rechaza una respuesta enorme del modelo", () => {
    expect(() => extractJsonObject(`{"kcal":1}${"x".repeat(21_000)}`)).toThrow(/demasiado grande/);
    expect(() => parseEstimateJson(`{"kcal":80,"nombre":"${"a".repeat(9_000)}"}`, "sopa")).toThrow(/no se pudo leer/);
  });
});

describe("copias y Hoy", () => {
  it("guarda fondo, secciones, favoritos y recientes sin aceptar SVG", () => {
    const payload = validatePayload({
      settings: {
        theme: "magenta",
        backgroundImage: "data:image/svg+xml;base64,PHN2Zz4=",
        backgroundOverlay: 140,
        hoySections: { resumen: false, macros: true },
        favoriteIds: ["food-1", "food-1", 3],
        recentFoods: [{ foodId: "food-1", name: "<i>Arepa</i>", grams: 80, kcal: 219, protein: 5, carbs: 37, fat: 5, fiber: 2, source: "USDA", sourceId: "1" }],
      },
      entries: [],
      customFoods: [],
      recipes: [],
    });
    expect(payload.settings.theme).toBe("magenta");
    expect(payload.settings.backgroundImage).toBe("");
    expect(payload.settings.backgroundOverlay).toBe(85);
    expect(payload.settings.favoriteIds).toEqual(["food-1"]);
    expect(payload.settings.recentFoods[0]?.name).toBe("iArepa/i");
    expect(sanitizeHoySections({}).resumen).toBe(true);
  });

  it("limpia nombres de alimentos propios y conserva un fondo JPEG", () => {
    const payload = validatePayload({
      settings: {
        backgroundImage: "data:image/jpeg;base64,/9j/aaaa",
        backgroundOverlay: 40,
        favoriteIds: ["custom-1"],
        recentFoods: [],
        hoySections: { favoritos: true },
      },
      entries: [],
      customFoods: [{
        id: "custom-1",
        name: "<img src=x onerror=alert(1)>Arepa",
        kcal: 200,
        protein: 4,
        carbs: 40,
        fat: 2,
        fiber: 1,
      }],
      recipes: [],
    });
    expect(payload.customFoods[0]?.name).toBe("img src=x onerror=alert(1)Arepa");
    expect(payload.settings.backgroundImage).toBe("data:image/jpeg;base64,/9j/aaaa");
    expect(payload.settings.favoriteIds).toEqual(["custom-1"]);
  });
});

describe("código de barras", () => {
  it("no consulta un código demasiado corto", async () => {
    await expect(lookupBarcode("12")).rejects.toThrow(/válido/);
  });
});

describe("PIN", () => {
  it("marca como débil un PIN corto de números y fuerte una frase", () => {
    expect(secretStrength("123456").score).toBe(1);
    expect(secretStrength("caballo mesa rio").score).toBe(3);
  });
});
