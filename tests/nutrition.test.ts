import { describe, expect, it } from "vitest";
import { goalProgressPct, perServingToPer100, recipePortion, scaleNutrients, sumNutrients } from "../src/lib/nutrition";
import { normalize, searchFoods } from "../src/lib/search";
import type { Food } from "../src/lib/types";

const arepa = {
  kcal: 219,
  protein: 5.48,
  carbs: 37.14,
  fat: 5.38,
  fiber: 2.6,
};

describe("cálculo por gramos", () => {
  it("escala los valores USDA de la arepa a 80 g", () => {
    const scaled = scaleNutrients(arepa, 80);
    expect(scaled.kcal).toBeCloseTo(175.2, 5);
    expect(scaled.protein).toBeCloseTo(4.384, 5);
    expect(scaled.carbs).toBeCloseTo(29.712, 5);
    expect(scaled.fat).toBeCloseTo(4.304, 5);
  });

  it("deja en cero una porción de 0 g", () => {
    expect(scaleNutrients(arepa, 0).kcal).toBe(0);
  });

  it("rechaza gramos negativos", () => {
    expect(() => scaleNutrients(arepa, -1)).toThrow();
  });
});

describe("recetas", () => {
  it("reparte el total según el peso cocido y los gramos comidos", () => {
    const portion = recipePortion(
      [
        {
          foodId: "a",
          name: "Yuca cocida",
          grams: 200,
          per100: { kcal: 191, protein: 1.42, carbs: 39.6, fat: 3.03, fiber: 1.9 },
          source: "USDA",
          sourceId: "FDC 2709564",
        },
        {
          foodId: "b",
          name: "Arepa",
          grams: 80,
          per100: arepa,
          source: "USDA",
          sourceId: "FDC 168070",
        },
      ],
      250,
      125,
    );
    const totalKcal = 191 * 2 + 219 * 0.8;
    expect(portion.kcal).toBeCloseTo(totalKcal * (125 / 250), 5);
  });
});

describe("etiqueta", () => {
  it("pasa valores por porción a valores por 100 g", () => {
    const per100 = perServingToPer100({ kcal: 150, protein: 3, carbs: 20, fat: 5, fiber: null }, 30);
    expect(per100.kcal).toBeCloseTo(500, 5);
    expect(per100.protein).toBeCloseTo(10, 5);
    expect(per100.fiber).toBeNull();
  });
});

describe("suma del día", () => {
  it("suma calorías y macros", () => {
    const total = sumNutrients([
      scaleNutrients(arepa, 100),
      scaleNutrients({ kcal: 130, protein: 2.69, carbs: 28.17, fat: 0.28, fiber: 0.4 }, 150),
    ]);
    expect(total.kcal).toBeCloseTo(219 + 195, 5);
  });
});

describe("barra de la meta diaria", () => {
  it("llena solo la parte comida, no la barra entera", () => {
    expect(goalProgressPct(247, 1668)).toBeCloseTo((247 / 1668) * 100, 5);
    expect(goalProgressPct(247, 1668)).toBeLessThan(20);
    expect(goalProgressPct(0, 1668)).toBe(0);
    expect(goalProgressPct(1668, 1668)).toBe(100);
    expect(goalProgressPct(2000, 1668)).toBe(100);
    expect(goalProgressPct(247, 0)).toBe(0);
  });
});

describe("búsqueda", () => {
  const foods: Food[] = [
    {
      id: "1",
      name: "Plátano verde frito",
      nameEn: "Plantains, green, fried",
      aliases: ["patacon", "patacón"],
      kcal: 309,
      protein: 1.5,
      carbs: 49.17,
      fat: 11.81,
      fiber: 3.5,
      colombia: true,
      source: "USDA",
      sourceId: "FDC 168199",
    },
    {
      id: "2",
      name: "Yuca cocida",
      aliases: ["yuca sancochada"],
      kcal: 191,
      protein: 1.42,
      carbs: 39.6,
      fat: 3.03,
      fiber: 1.9,
      colombia: true,
      source: "USDA",
      sourceId: "FDC 2709564",
    },
  ];

  it("ignora tildes", () => {
    expect(normalize("Plátano")).toBe("platano");
    expect(searchFoods(foods, "platano")[0]?.id).toBe("1");
    expect(searchFoods(foods, "patacón")[0]?.id).toBe("1");
  });
});
