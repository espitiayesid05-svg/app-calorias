#!/usr/bin/env python3
"""Build the bundled food dataset from USDA FoodData Central downloads.

Nutrition numbers are copied from the USDA files. Spanish names and search
aliases are labels only; they do not change any nutrient value.
"""
from __future__ import annotations

import csv
import json
import re
import unicodedata
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
USDA = Path("/tmp/usda")
OUT = ROOT / "public" / "data" / "foods.json"

ENERGY_IDS = ("1008", "2048", "2047")
NUTRIENT = {
    "1003": "protein",
    "1004": "fat",
    "1005": "carbs",
    "1079": "fiber",
}

# Curated Spanish labels and Colombian search aliases for foods that exist in USDA.
# Values stay those of the cited USDA record.
CURATED = {
    "168070": {
        "name": "Arepa (pan de maíz, restaurante latino)",
        "aliases": ["arepa", "arepa de maiz", "arepa sencilla"],
        "colombia": True,
    },
    "2707828": {
        "name": "Arepa dominicana",
        "aliases": ["arepa dominicana"],
        "colombia": True,
    },
    "168071": {
        "name": "Buñuelos de restaurante latino (pan de levadura frito)",
        "aliases": ["bunuelos", "buñuelos", "bunuelo"],
        "note": "El registro USDA describe buñuelos de pan de levadura frito. El buñuelo de queso colombiano puede ser distinto: ármalo como receta o usa la etiqueta del producto.",
        "colombia": True,
    },
    "168199": {
        "name": "Plátano verde frito",
        "aliases": ["patacon", "patacón", "tostones", "platano verde frito"],
        "note": "Valor USDA de plátano verde frito. Un patacón casero puede variar según el aceite y el grosor.",
        "colombia": True,
    },
    "168200": {
        "name": "Plátano maduro frito (restaurante latino)",
        "aliases": ["platano maduro", "maduro frito", "platano maduro frito"],
        "colombia": True,
    },
    "168215": {
        "name": "Plátano verde crudo",
        "aliases": ["platano verde", "platano verde crudo"],
        "colombia": True,
    },
    "168216": {
        "name": "Plátano verde cocido",
        "aliases": ["platano verde cocido", "platano sancochado"],
        "colombia": True,
    },
    "169130": {
        "name": "Plátano maduro crudo",
        "aliases": ["platano maduro crudo", "platano amarillo"],
        "colombia": True,
    },
    "169131": {
        "name": "Plátano maduro horneado",
        "aliases": ["platano maduro horneado"],
        "colombia": True,
    },
    "169985": {
        "name": "Yuca cruda",
        "aliases": ["yuca", "yuca cruda", "mandioca"],
        "colombia": True,
    },
    "2709564": {
        "name": "Yuca cocida",
        "aliases": ["yuca cocida", "yuca sancochada"],
        "colombia": True,
    },
    "2709565": {
        "name": "Yuca frita",
        "aliases": ["yuca frita"],
        "colombia": True,
    },
    "2709566": {
        "name": "Casabe (pan de yuca)",
        "aliases": ["casabe"],
        "colombia": True,
    },
    "167660": {
        "name": "Empanada de carne (restaurante latino)",
        "aliases": ["empanada", "empanada de carne"],
        "colombia": True,
    },
    "168064": {
        "name": "Arroz con frijoles negros",
        "aliases": ["arroz con frijoles", "moros"],
        "colombia": True,
    },
    "168068": {
        "name": "Sopa de frijol negro",
        "aliases": ["sopa de frijol", "frijol negro"],
        "colombia": True,
    },
    "173859": {
        "name": "Chorizo de cerdo crudo",
        "aliases": ["chorizo", "chorizo crudo"],
        "colombia": True,
    },
    "2706179": {
        "name": "Chorizo",
        "aliases": ["chorizo"],
        "colombia": True,
    },
    "169753": {
        "name": "Arroz blanco cocido, con sal",
        "aliases": ["arroz", "arroz blanco", "arroz cocido"],
        "colombia": True,
    },
    "168877": {
        "name": "Arroz blanco crudo",
        "aliases": ["arroz crudo", "arroz blanco crudo"],
        "colombia": True,
    },
    "171287": {
        "name": "Huevo entero crudo",
        "aliases": ["huevo", "huevo crudo"],
        "colombia": True,
    },
    "173423": {
        "name": "Huevo frito",
        "aliases": ["huevo frito"],
        "colombia": True,
    },
    "173424": {
        "name": "Huevo cocido",
        "aliases": ["huevo cocido", "huevo duro"],
        "colombia": True,
    },
    "171477": {
        "name": "Pechuga de pollo asada, sin piel",
        "aliases": ["pollo", "pechuga", "pollo asado"],
        "colombia": True,
    },
    "171265": {
        "name": "Leche entera",
        "aliases": ["leche", "leche entera"],
        "colombia": True,
    },
    "171705": {
        "name": "Aguacate crudo",
        "aliases": ["aguacate", "aguacate crudo"],
        "colombia": True,
    },
    "173944": {
        "name": "Banano crudo",
        "aliases": ["banano", "banana", "guineo"],
        "colombia": True,
    },
    "170440": {
        "name": "Papa hervida, sin cáscara y sin sal",
        "aliases": ["papa", "papa cocida", "papa salada"],
        "colombia": True,
    },
    "173735": {
        "name": "Frijol negro cocido, sin sal",
        "aliases": ["frijol", "frijoles", "frijol negro", "frijoles negros"],
        "colombia": True,
    },
    "173734": {
        "name": "Frijol negro crudo",
        "aliases": ["frijol crudo", "frijol negro crudo"],
        "colombia": True,
    },
    "169655": {
        "name": "Azúcar blanca",
        "aliases": ["azucar", "azúcar"],
        "note": "Es azúcar granulada USDA. La panela no está en esta base: usa la etiqueta del paquete o crea un alimento propio.",
        "colombia": True,
    },
    "168833": {
        "name": "Azúcar morena",
        "aliases": ["azucar morena"],
        "note": "No es panela. Si usas panela, registra los valores de la etiqueta.",
        "colombia": True,
    },
    "174924": {
        "name": "Pan blanco",
        "aliases": ["pan", "pan blanco"],
        "colombia": True,
    },
    "170845": {
        "name": "Queso mozzarella de leche entera",
        "aliases": ["queso", "mozzarella"],
        "colombia": True,
    },
    "172421": {
        "name": "Lentejas cocidas, sin sal",
        "aliases": ["lentejas", "lenteja"],
        "colombia": True,
    },
    "171284": {
        "name": "Yogur natural de leche entera",
        "aliases": ["yogur", "yogurt"],
        "colombia": True,
    },
    "173142": {
        "name": "Chips de plátano salados",
        "aliases": ["chips de platano", "patacones de paquete"],
        "colombia": True,
    },
    "173152": {
        "name": "Chips de yuca salados",
        "aliases": ["chips de yuca"],
        "colombia": True,
    },
    "167659": {
        "name": "Pollo con arroz (restaurante latino)",
        "aliases": ["pollo con arroz"],
        "colombia": True,
    },
    "168063": {
        "name": "Arroz con leche",
        "aliases": ["arroz con leche"],
        "colombia": True,
    },
    "168069": {
        "name": "Sopa de mondongo (restaurante latino)",
        "aliases": ["mondongo", "sopa de mondongo"],
        "colombia": True,
    },
    "167790": {
        "name": "Pulpa de lulo congelada, sin azúcar",
        "aliases": ["lulo", "naranjilla"],
        "colombia": True,
    },
    "167761": {
        "name": "Guanábana cruda",
        "aliases": ["guanabana", "guanábana"],
        "colombia": True,
    },
    "168196": {
        "name": "Néctar de guanábana enlatado",
        "aliases": ["jugo de guanabana"],
        "colombia": True,
    },
    "169108": {
        "name": "Maracuyá morado crudo",
        "aliases": ["maracuya", "maracuyá", "granadilla"],
        "colombia": True,
    },
}

PHRASES = [
    ("restaurant, latino,", "restaurante latino,"),
    ("restaurant, mexican,", "restaurante mexicano,"),
    ("restaurant, chinese,", "restaurante chino,"),
    ("restaurant, italian,", "restaurante italiano,"),
    ("fast foods,", "comida rápida,"),
    ("fast food / restaurant", "comida rápida o restaurante"),
    ("without salt", "sin sal"),
    ("with salt", "con sal"),
    ("no added fat", "sin grasa añadida"),
    ("fat added", "con grasa añadida"),
    ("cooked, boiled, drained", "cocido, hervido y escurrido"),
    ("mature seeds", "semillas maduras"),
    ("long-grain", "grano largo"),
    ("medium-grain", "grano mediano"),
    ("short-grain", "grano corto"),
    ("whole milk", "leche entera"),
    ("reduced fat", "bajo en grasa"),
    ("low fat", "bajo en grasa"),
    ("fat free", "sin grasa"),
    ("nonfat", "descremado"),
    ("skim milk", "leche descremada"),
    ("brown sugar", "azúcar morena"),
    ("white rice", "arroz blanco"),
    ("brown rice", "arroz integral"),
    ("black beans", "frijoles negros"),
    ("kidney beans", "frijoles rojos"),
    ("pinto beans", "frijoles pintos"),
    ("green beans", "habichuelas"),
    ("sweet potato", "batata"),
    ("sweet potatoes", "batatas"),
    ("french fried", "a la francesa"),
    ("home-prepared", "preparado en casa"),
    ("ready-to-serve", "listo para servir"),
    ("ready-to-eat", "listo para comer"),
    ("dry mix", "mezcla seca"),
    ("canned", "enlatado"),
    ("frozen", "congelado"),
    ("raw", "crudo"),
    ("cooked", "cocido"),
    ("boiled", "hervido"),
    ("fried", "frito"),
    ("baked", "horneado"),
    ("roasted", "asado"),
    ("grilled", "a la parrilla"),
    ("steamed", "al vapor"),
    ("braised", "guisado"),
    ("stewed", "guisado"),
    ("dried", "seco"),
    ("enriched", "enriquecido"),
    ("unenriched", "sin enriquecer"),
    ("unsweetened", "sin azúcar"),
    ("sweetened", "endulzado"),
    ("plain", "natural"),
    ("salted", "salado"),
    ("unsalted", "sin sal"),
]

WORDS = {
    "chicken": "pollo",
    "beef": "carne de res",
    "pork": "cerdo",
    "turkey": "pavo",
    "fish": "pescado",
    "egg": "huevo",
    "eggs": "huevos",
    "milk": "leche",
    "cheese": "queso",
    "yogurt": "yogur",
    "butter": "mantequilla",
    "oil": "aceite",
    "rice": "arroz",
    "bread": "pan",
    "beans": "frijoles",
    "bean": "frijol",
    "lentils": "lentejas",
    "lentil": "lenteja",
    "potato": "papa",
    "potatoes": "papas",
    "corn": "maíz",
    "cornmeal": "harina de maíz",
    "flour": "harina",
    "oats": "avena",
    "oatmeal": "avena",
    "pasta": "pasta",
    "soup": "sopa",
    "salad": "ensalada",
    "sauce": "salsa",
    "sugar": "azúcar",
    "honey": "miel",
    "coffee": "café",
    "tea": "té",
    "juice": "jugo",
    "water": "agua",
    "apple": "manzana",
    "apples": "manzanas",
    "banana": "banano",
    "bananas": "bananos",
    "orange": "naranja",
    "mango": "mango",
    "mangos": "mangos",
    "papaya": "papaya",
    "papayas": "papayas",
    "pineapple": "piña",
    "guava": "guayaba",
    "guavas": "guayabas",
    "avocado": "aguacate",
    "avocados": "aguacates",
    "tomato": "tomate",
    "tomatoes": "tomates",
    "onion": "cebolla",
    "onions": "cebollas",
    "carrot": "zanahoria",
    "carrots": "zanahorias",
    "lettuce": "lechuga",
    "spinach": "espinaca",
    "broccoli": "brócoli",
    "plantains": "plátanos",
    "plantain": "plátano",
    "cassava": "yuca",
    "yuca": "yuca",
    "arepa": "arepa",
    "empanada": "empanada",
    "empanadas": "empanadas",
    "tamale": "tamal",
    "tamales": "tamales",
    "chorizo": "chorizo",
    "sausage": "salchicha",
    "ham": "jamón",
    "bacon": "tocineta",
    "tuna": "atún",
    "salmon": "salmón",
    "shrimp": "camarón",
    "chocolate": "chocolate",
    "cookie": "galleta",
    "cookies": "galletas",
    "cake": "torta",
    "pie": "pastel",
    "ice": "hielo",
    "cream": "crema",
    "nuts": "nueces",
    "peanut": "maní",
    "peanuts": "maní",
    "almond": "almendra",
    "coconut": "coco",
    "lemon": "limón",
    "lime": "lima",
    "strawberry": "fresa",
    "grape": "uva",
    "grapes": "uvas",
    "peach": "durazno",
    "pear": "pera",
    "watermelon": "sandía",
    "melon": "melón",
    "cucumber": "pepino",
    "pepper": "pimentón",
    "garlic": "ajo",
    "mushroom": "champiñón",
    "mushrooms": "champiñones",
    "peas": "arvejas",
    "chickpeas": "garbanzos",
    "tofu": "tofu",
    "wheat": "trigo",
    "white": "blanco",
    "brown": "integral",
    "whole": "entero",
    "fresh": "fresco",
    "canned": "enlatado",
    "cooked": "cocido",
    "raw": "crudo",
    "and": "y",
    "with": "con",
    "without": "sin",
    "or": "o",
    "of": "de",
    "in": "en",
}


def fold(text: str) -> str:
    text = unicodedata.normalize("NFD", text.lower())
    return "".join(ch for ch in text if unicodedata.category(ch) != "Mn")


def translate(description: str) -> str:
    curated_hit = None
    text = description.strip()
    lower = text.lower()
    for src, dst in PHRASES:
        lower = lower.replace(src, dst)
    parts = re.split(r"([^a-záéíóúñü]+)", lower)
    out = []
    for part in parts:
        key = fold(part)
        out.append(WORDS.get(key, part))
    name = "".join(out)
    name = re.sub(r"\s+", " ", name).strip(" ,")
    if name:
        name = name[0].upper() + name[1:]
    return name or description


def prep_of(description: str) -> str:
    d = fold(description)
    if re.search(r"\b(raw|uncooked|dry|uncooked)\b", d) and not re.search(r"\bcooked\b", d):
        if re.search(r"\b(dry|uncooked|raw)\b", d):
            return "crudo"
    if re.search(r"\b(fried|frito)\b", d):
        return "frito"
    if re.search(r"\b(boiled|cooked|baked|roasted|grilled|steamed|braised|prepared)\b", d):
        return "cocido"
    if re.search(r"\braw\b", d):
        return "crudo"
    return ""


def pick_energy(nuts: dict) -> float | None:
    for nid in ENERGY_IDS:
        if nid in nuts and nuts[nid] is not None:
            return float(nuts[nid])
    return None


def load_csv_foods(folder: Path, data_type: str, source_label: str, release: str):
    foods = {}
    with open(folder / "food.csv", newline="", encoding="utf-8") as f:
        for row in csv.DictReader(f):
            if row["data_type"] != data_type:
                continue
            foods[row["fdc_id"]] = {
                "id": f"usda-{row['fdc_id']}",
                "fdcId": int(row["fdc_id"]),
                "nameEn": row["description"],
                "source": source_label,
                "release": release,
                "dataType": data_type,
            }
    nuts = defaultdict(dict)
    with open(folder / "food_nutrient.csv", newline="", encoding="utf-8") as f:
        for row in csv.DictReader(f):
            fid = row["fdc_id"]
            if fid not in foods:
                continue
            nid = row["nutrient_id"]
            if nid in ENERGY_IDS or nid in NUTRIENT:
                if row["amount"] == "":
                    continue
                nuts[fid][nid] = float(row["amount"])
    out = []
    for fid, food in foods.items():
        energy = pick_energy(nuts[fid])
        if energy is None:
            continue
        item = dict(food)
        item["kcal"] = energy
        item["protein"] = nuts[fid].get("1003")
        item["fat"] = nuts[fid].get("1004")
        item["carbs"] = nuts[fid].get("1005")
        item["fiber"] = nuts[fid].get("1079")
        out.append(item)
    return out


def load_survey(path: Path):
    data = json.loads(path.read_text(encoding="utf-8"))
    out = []
    for food in data["SurveyFoods"]:
        nuts = {}
        for n in food.get("foodNutrients") or []:
            nid = str(n.get("nutrient", {}).get("id", ""))
            amount = n.get("amount")
            if amount is None:
                continue
            if nid in ENERGY_IDS or nid in NUTRIENT:
                nuts[nid] = float(amount)
        energy = pick_energy(nuts)
        if energy is None:
            continue
        out.append(
            {
                "id": f"usda-{food['fdcId']}",
                "fdcId": int(food["fdcId"]),
                "nameEn": food["description"],
                "source": "USDA FoodData Central, FNDDS 2021-2023",
                "release": "FNDDS 2021-2023",
                "dataType": "survey_fndds_food",
                "kcal": energy,
                "protein": nuts.get("1003"),
                "fat": nuts.get("1004"),
                "carbs": nuts.get("1005"),
                "fiber": nuts.get("1079"),
            }
        )
    return out


def finish(item: dict) -> dict:
    curated = CURATED.get(str(item["fdcId"]), {})
    name = curated.get("name") or translate(item["nameEn"])
    aliases = list(curated.get("aliases") or [])
    # Always searchable by the original USDA description.
    search_bits = [name, item["nameEn"], *aliases]
    prep = prep_of(item["nameEn"])
    colombia = bool(curated.get("colombia")) or bool(
        re.search(
            r"arepa|plantain|cassava|yuca|yucca|empanada|tamale|chorizo|bunuelo|platano|frijol|guayaba|lulo|guanabana|maracuya|aguacate|maduro",
            fold(" ".join(search_bits)),
        )
    )
    record = {
        "id": item["id"],
        "name": name,
        "nameEn": item["nameEn"],
        "aliases": aliases,
        "kcal": round(item["kcal"], 2),
        "protein": None if item["protein"] is None else round(item["protein"], 2),
        "carbs": None if item["carbs"] is None else round(item["carbs"], 2),
        "fat": None if item["fat"] is None else round(item["fat"], 2),
        "fiber": None if item["fiber"] is None else round(item["fiber"], 2),
        "prep": prep,
        "colombia": colombia,
        "source": item["source"],
        "sourceId": f"FDC {item['fdcId']}",
        "sourceUrl": f"https://fdc.nal.usda.gov/food-details/{item['fdcId']}/nutrients",
        "license": "CC0 1.0 (dominio público, USDA)",
    }
    if curated.get("note"):
        record["note"] = curated["note"]
    return record


def main() -> None:
    sr_dir = next((USDA / "sr").glob("FoodData_Central_sr_legacy_food_csv_*"))
    fd_dir = next((USDA / "foundation").glob("FoodData_Central_foundation_food_csv_*"))
    items = []
    items += load_csv_foods(
        sr_dir,
        "sr_legacy_food",
        "USDA FoodData Central, SR Legacy",
        "SR Legacy, abril 2018",
    )
    items += load_csv_foods(
        fd_dir,
        "foundation_food",
        "USDA FoodData Central, Foundation Foods",
        "Foundation Foods, octubre 2026",
    )
    items += load_survey(USDA / "survey" / "surveyDownload.json")
    records = [finish(item) for item in items]
    records.sort(key=lambda r: (not r["colombia"], r["name"]))
    payload = {
        "generatedFrom": [
            "USDA FoodData Central SR Legacy CSV, abril 2018",
            "USDA FoodData Central Foundation Foods CSV, 29 octubre 2026",
            "USDA FoodData Central FNDDS JSON, 2021-2023",
        ],
        "citation": "U.S. Department of Agriculture, Agricultural Research Service. FoodData Central. fdc.nal.usda.gov.",
        "license": "CC0 1.0 Universal",
        "count": len(records),
        "foods": records,
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"wrote {len(records)} foods to {OUT} ({OUT.stat().st_size} bytes)")
    # sanity: curated ids present
    ids = {r["sourceId"] for r in records}
    missing = [k for k in CURATED if f"FDC {k}" not in ids]
    print("missing curated", missing)
    colombia = sum(1 for r in records if r["colombia"])
    print("colombia-tagged", colombia)


if __name__ == "__main__":
    main()
