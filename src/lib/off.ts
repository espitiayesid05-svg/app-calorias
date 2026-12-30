import { sanitizeLabel, safeNutrient } from "./validate";
import type { Food } from "./types";

const SOURCE = "Open Food Facts (datos colaborativos)";

interface OffProduct {
  code?: string;
  product_name?: string;
  product_name_es?: string;
  brands?: string | string[];
  nutriments?: Record<string, number | string | undefined>;
}

function num(value: unknown, max: number): number | null {
  return safeNutrient(value, max);
}

function brandText(brands: OffProduct["brands"]): string {
  if (Array.isArray(brands)) return brands.join(", ");
  return brands ?? "";
}

export function productToFood(product: OffProduct): Food | null {
  const nutrients = product.nutriments ?? {};
  const kcal = num(nutrients["energy-kcal_100g"], 900) ?? num(nutrients["energy-kcal"], 900);
  if (kcal === null) return null;
  const name = sanitizeLabel(product.product_name_es || product.product_name || "", 100);
  if (!name) return null;
  const brand = sanitizeLabel(brandText(product.brands), 60);
  const code = String(product.code ?? "").replace(/\D/g, "").slice(0, 32);
  return {
    id: `off-${code || name}`,
    name: brand ? `${name} (${brand})` : name,
    kcal,
    protein: num(nutrients["proteins_100g"], 100),
    carbs: num(nutrients["carbohydrates_100g"], 100),
    fat: num(nutrients["fat_100g"], 100),
    fiber: num(nutrients["fiber_100g"], 100),
    source: SOURCE,
    sourceId: code ? `Código ${code}` : "Open Food Facts",
    sourceUrl: code ? `https://world.openfoodfacts.org/product/${code}` : "https://world.openfoodfacts.org",
    license: "Open Database License (ODbL)",
    crowd: true,
    note: "Dato colaborativo: revísalo con la etiqueta del empaque.",
  };
}

export async function lookupBarcode(barcode: string): Promise<Food | null> {
  const code = barcode.replace(/\D/g, "").slice(0, 32);
  if (code.length < 8) throw new Error("Escribe un código de barras válido.");
  const url = `https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=code,product_name,product_name_es,brands,nutriments`;
  let response: Response;
  try {
    response = await fetch(url);
  } catch {
    throw new Error("No hay conexión para buscar el producto.");
  }
  if (!response.ok) throw new Error("No se pudo consultar Open Food Facts.");
  const data = (await response.json()) as { status?: number; product?: OffProduct };
  if (data.status !== 1 || !data.product) return null;
  return productToFood({ ...data.product, code });
}

export async function searchProducts(query: string): Promise<Food[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  const url =
    "https://world.openfoodfacts.org/cgi/search.pl?" +
    new URLSearchParams({
      search_terms: q,
      search_simple: "1",
      action: "process",
      json: "1",
      page_size: "20",
      fields: "code,product_name,product_name_es,brands,nutriments",
    }).toString();
  let response: Response;
  try {
    response = await fetch(url);
  } catch {
    throw new Error("No hay conexión para buscar productos.");
  }
  if (!response.ok) throw new Error("La búsqueda de productos no respondió. Revisa tu conexión.");
  const data = (await response.json()) as { products?: OffProduct[] };
  return (data.products ?? []).map(productToFood).filter((food): food is Food => food !== null);
}
