import type { Food } from "./types";

export function normalize(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9ñ\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function haystack(food: Food): string {
  return normalize([food.name, food.nameEn ?? "", ...(food.aliases ?? [])].join(" "));
}

export function searchFoods(foods: Food[], query: string, limit = 40): Food[] {
  const q = normalize(query);
  if (!q) {
    return [...foods.filter((food) => food.reference), ...foods.filter((food) => food.colombia && !food.reference)].slice(0, limit);
  }
  const tokens = q.split(" ").filter(Boolean);
  const scored: { food: Food; score: number }[] = [];
  for (const food of foods) {
    const text = haystack(food);
    if (!tokens.every((token) => text.includes(token))) continue;
    const name = normalize(food.name);
    let score = 0;
    if (name === q) score += 100;
    if (name.startsWith(q)) score += 40;
    if (name.includes(q)) score += 20;
    if (food.reference) score += 36;
    if (food.colombia) score += 16;
    if ((food.aliases ?? []).some((alias) => normalize(alias) === q)) score += 40;
    if ((food.aliases ?? []).some((alias) => normalize(alias).startsWith(q))) score += 12;
    score -= Math.min(name.length, 40) / 40;
    scored.push({ food, score });
  }
  scored.sort((a, b) => b.score - a.score || a.food.name.localeCompare(b.food.name, "es"));
  return scored.slice(0, limit).map((item) => item.food);
}
