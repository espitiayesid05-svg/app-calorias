export interface ReferenceIngredient {
  fdcId: string;
  grams: number;
  label: string;
}

export interface ReferenceRecipe {
  id: string;
  name: string;
  aliases: string[];
  yieldGrams: number;
  note: string;
  ingredients: ReferenceIngredient[];
}

const NOTE =
  "Receta de referencia armada con ingredientes USDA. No es un análisis de laboratorio del plato. Puedes cambiar ingredientes y gramos.";

export const COLOMBIAN_RECIPES: ReferenceRecipe[] = [
  {
    id: "ajiaco",
    name: "Ajiaco santafereño",
    aliases: ["ajiaco", "ajiaco bogotano"],
    yieldGrams: 700,
    note: `${NOTE} No incluye guascas: no hay un registro USDA para esa hierba.`,
    ingredients: [
      { fdcId: "172389", grams: 150, label: "Pollo cocido" },
      { fdcId: "170440", grams: 220, label: "Papa cocida" },
      { fdcId: "169999", grams: 80, label: "Mazorca" },
      { fdcId: "172238", grams: 8, label: "Alcaparras" },
      { fdcId: "170859", grams: 20, label: "Crema de leche" },
      { fdcId: "171705", grams: 40, label: "Aguacate" },
    ],
  },
  {
    id: "bandeja-paisa",
    name: "Bandeja paisa",
    aliases: ["bandeja paisa", "bandeja"],
    yieldGrams: 620,
    note: NOTE,
    ingredients: [
      { fdcId: "173736", grams: 120, label: "Fríjol cocido" },
      { fdcId: "169753", grams: 150, label: "Arroz cocido" },
      { fdcId: "171799", grams: 80, label: "Carne molida cocida" },
      { fdcId: "167914", grams: 25, label: "Tocineta" },
      { fdcId: "332864", grams: 40, label: "Chorizo" },
      { fdcId: "173423", grams: 50, label: "Huevo frito" },
      { fdcId: "168200", grams: 70, label: "Plátano maduro frito" },
      { fdcId: "168070", grams: 60, label: "Arepa" },
      { fdcId: "171705", grams: 40, label: "Aguacate" },
    ],
  },
  {
    id: "sancocho",
    name: "Sancocho",
    aliases: ["sancocho", "sancocho de gallina"],
    yieldGrams: 750,
    note: NOTE,
    ingredients: [
      { fdcId: "172389", grams: 160, label: "Pollo cocido" },
      { fdcId: "170440", grams: 120, label: "Papa" },
      { fdcId: "2709564", grams: 120, label: "Yuca" },
      { fdcId: "168216", grams: 80, label: "Plátano verde cocido" },
      { fdcId: "169999", grams: 70, label: "Mazorca" },
    ],
  },
  {
    id: "arepa-maiz",
    name: "Arepa de maíz",
    aliases: ["arepa", "arepa de maiz", "arepa sencilla"],
    yieldGrams: 100,
    note: `${NOTE} El agua de la masa no suma calorías y no está en la lista.`,
    ingredients: [{ fdcId: "169694", grams: 70, label: "Harina de maíz" }],
  },
  {
    id: "arepa-queso",
    name: "Arepa de maíz con queso",
    aliases: ["arepa con queso", "arepa de queso"],
    yieldGrams: 120,
    note: NOTE,
    ingredients: [
      { fdcId: "169694", grams: 65, label: "Harina de maíz" },
      { fdcId: "172223", grams: 30, label: "Queso fresco" },
    ],
  },
  {
    id: "arepa-choclo",
    name: "Arepa de choclo",
    aliases: ["arepa de choclo", "arepa choclo"],
    yieldGrams: 110,
    note: NOTE,
    ingredients: [
      { fdcId: "169998", grams: 90, label: "Maíz tierno" },
      { fdcId: "172223", grams: 20, label: "Queso fresco" },
    ],
  },
  {
    id: "patacon",
    name: "Patacón",
    aliases: ["patacon", "patacón", "tostón"],
    yieldGrams: 120,
    note: `${NOTE} Usa el plátano verde frito de USDA. El aceite casero puede cambiar el resultado.`,
    ingredients: [{ fdcId: "168199", grams: 120, label: "Plátano verde frito" }],
  },
  {
    id: "bunuelo",
    name: "Buñuelo colombiano",
    aliases: ["bunuelo", "buñuelo", "buñuelo colombiano"],
    yieldGrams: 90,
    note: `${NOTE} No incluye el aceite que absorbe al freír. Si lo pesas, agrégalo.`,
    ingredients: [
      { fdcId: "172223", grams: 45, label: "Queso fresco" },
      { fdcId: "169698", grams: 25, label: "Almidón de maíz" },
      { fdcId: "171287", grams: 25, label: "Huevo" },
    ],
  },
  {
    id: "pandebono",
    name: "Pandebono",
    aliases: ["pandebono", "pan de bono"],
    yieldGrams: 100,
    note: NOTE,
    ingredients: [
      { fdcId: "2512377", grams: 40, label: "Harina de yuca" },
      { fdcId: "170290", grams: 15, label: "Harina de maíz" },
      { fdcId: "172223", grams: 35, label: "Queso fresco" },
      { fdcId: "171287", grams: 15, label: "Huevo" },
    ],
  },
  {
    id: "empanada-colombiana",
    name: "Empanada colombiana",
    aliases: ["empanada", "empanada colombiana", "empanada de carne"],
    yieldGrams: 90,
    note: `${NOTE} No incluye todo el aceite de la fritura.`,
    ingredients: [
      { fdcId: "169694", grams: 40, label: "Harina de maíz" },
      { fdcId: "170440", grams: 25, label: "Papa" },
      { fdcId: "171799", grams: 25, label: "Carne molida" },
    ],
  },
  {
    id: "tamal",
    name: "Tamal",
    aliases: ["tamal", "tamal tolimense"],
    yieldGrams: 220,
    note: NOTE,
    ingredients: [
      { fdcId: "169694", grams: 80, label: "Harina de maíz" },
      { fdcId: "168231", grams: 40, label: "Cerdo cocido" },
      { fdcId: "172389", grams: 30, label: "Pollo cocido" },
      { fdcId: "170440", grams: 25, label: "Papa" },
      { fdcId: "170394", grams: 15, label: "Zanahoria" },
      { fdcId: "170420", grams: 15, label: "Arveja" },
    ],
  },
  {
    id: "lechona",
    name: "Lechona",
    aliases: ["lechona", "lechona tolimense"],
    yieldGrams: 180,
    note: NOTE,
    ingredients: [
      { fdcId: "168261", grams: 80, label: "Cerdo cocido" },
      { fdcId: "170420", grams: 40, label: "Arveja" },
      { fdcId: "169753", grams: 40, label: "Arroz" },
      { fdcId: "2705895", grams: 15, label: "Chicharrón" },
    ],
  },
  {
    id: "frijoles",
    name: "Frijoles",
    aliases: ["frijoles", "frijol", "frijoles antioqueños"],
    yieldGrams: 250,
    note: NOTE,
    ingredients: [
      { fdcId: "173736", grams: 200, label: "Fríjol cocido" },
      { fdcId: "170000", grams: 20, label: "Cebolla" },
      { fdcId: "170457", grams: 30, label: "Tomate" },
    ],
  },
  {
    id: "hogao",
    name: "Hogao",
    aliases: ["hogao", "guiso"],
    yieldGrams: 120,
    note: NOTE,
    ingredients: [
      { fdcId: "170000", grams: 50, label: "Cebolla" },
      { fdcId: "170457", grams: 70, label: "Tomate" },
      { fdcId: "171029", grams: 8, label: "Aceite" },
      { fdcId: "169230", grams: 3, label: "Ajo" },
    ],
  },
  {
    id: "changua",
    name: "Changua",
    aliases: ["changua", "caldo de huevo"],
    yieldGrams: 280,
    note: NOTE,
    ingredients: [
      { fdcId: "171265", grams: 220, label: "Leche" },
      { fdcId: "171287", grams: 50, label: "Huevo" },
      { fdcId: "169997", grams: 2, label: "Cilantro" },
      { fdcId: "174924", grams: 20, label: "Pan" },
    ],
  },
  {
    id: "calentado",
    name: "Calentado",
    aliases: ["calentado", "calentao"],
    yieldGrams: 330,
    note: NOTE,
    ingredients: [
      { fdcId: "169753", grams: 120, label: "Arroz" },
      { fdcId: "173736", grams: 100, label: "Fríjol" },
      { fdcId: "173423", grams: 50, label: "Huevo frito" },
      { fdcId: "168070", grams: 60, label: "Arepa" },
    ],
  },
];

export const AGUAPANELA_NOTE =
  "No hay panela en USDA FoodData Central. Para la aguapanela, crea un alimento con los datos de la etiqueta de tu panela y arma la receta con el agua. No usamos azúcar morena como si fuera panela.";
