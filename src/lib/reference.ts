import { COLOMBIAN_RECIPES, type ReferenceRecipe } from "../data/colombian-recipes";
import { INGREDIENT_ALIASES } from "../data/aliases";
import { recipePortion } from "./nutrition";
import type { Food, Recipe, RecipeIngredient } from "./types";

export function applyAliases(foods: Food[]): Food[] {
  return foods.map((food) => {
    const fdc = food.sourceId.replace(/^FDC\s+/, "");
    const extra = INGREDIENT_ALIASES[fdc];
    if (!extra) return food;
    const aliases = [...new Set([...(food.aliases ?? []), ...extra])];
    return { ...food, aliases, colombia: true };
  });
}

function ingredientFromFood(food: Food, grams: number, label: string): RecipeIngredient {
  return {
    foodId: food.id,
    name: label,
    grams,
    per100: { kcal: food.kcal, protein: food.protein, carbs: food.carbs, fat: food.fat, fiber: food.fiber },
    source: food.source,
    sourceId: food.sourceId,
  };
}

export function recipeFromReference(reference: ReferenceRecipe, foods: Food[]): Recipe | null {
  const ingredients: RecipeIngredient[] = [];
  for (const item of reference.ingredients) {
    const food = foods.find((entry) => entry.sourceId === `FDC ${item.fdcId}`);
    if (!food) return null;
    ingredients.push(ingredientFromFood(food, item.grams, item.label));
  }
  return {
    id: reference.id,
    name: reference.name,
    cookedWeight: reference.yieldGrams,
    ingredients,
    referenceId: reference.id,
  };
}

export function referenceFood(recipe: Recipe, reference: ReferenceRecipe): Food {
  const per100 = recipePortion(recipe.ingredients, recipe.cookedWeight, 100);
  return {
    id: `ref-${reference.id}`,
    name: reference.name,
    aliases: reference.aliases,
    colombia: true,
    reference: true,
    note: reference.note,
    kcal: per100.kcal,
    protein: per100.protein,
    carbs: per100.carbs,
    fat: per100.fat,
    fiber: per100.fiber,
    source: "Receta de referencia calculada con ingredientes USDA",
    sourceId: reference.id,
  };
}

export function buildReferenceCatalog(foods: Food[]): { recipes: Recipe[]; foods: Food[]; missing: string[] } {
  const recipes: Recipe[] = [];
  const built: Food[] = [];
  const missing: string[] = [];
  for (const reference of COLOMBIAN_RECIPES) {
    const recipe = recipeFromReference(reference, foods);
    if (!recipe) {
      missing.push(reference.id);
      continue;
    }
    recipes.push(recipe);
    built.push(referenceFood(recipe, reference));
  }
  return { recipes, foods: built, missing };
}
