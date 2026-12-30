import { assertSafeBitmapSize, rejectUnsafeImageFile } from "./background";
import { extractJsonObject, parseEstimateJson, parseLabelJson, type LabelReading, type NutritionEstimate } from "./model-output";
import { sanitizeLabel } from "./validate";

const MAX_PHOTO_BYTES = 12_000_000;

export interface IdentifiedFood {
  name: string;
  preparation: string;
}

const MODEL = "gemini-3.5-flash-lite";

export function visionEndpoint(): string {
  return `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;
}

export async function identifyFoods(imageBase64: string, mimeType: string, apiKey: string): Promise<IdentifiedFood[]> {
  assertJpegPayload(imageBase64, mimeType);
  if (!apiKey.trim()) throw new Error("Falta la clave de Gemini.");
  if (!navigator.onLine) throw new Error("No hay internet. La foto necesita conexión; el resto de la app sí funciona sin red.");

  const prompt = [
    "Identifica solo los alimentos visibles en este plato.",
    "No estimes calorías, gramos, porciones ni valores nutricionales.",
    "Responde únicamente con JSON válido, sin markdown, con esta forma:",
    '{"alimentos":[{"nombre":"nombre en español","preparacion":"crudo, cocido, frito, asado u otra"}]}',
    "Usa nombres comunes en Colombia cuando aplique.",
    "Si reconoces un plato, usa su nombre: ajiaco, bandeja paisa, sancocho, arepa de maiz, arepa con queso, arepa de choclo, patacon, bunuelo, pandebono, empanada colombiana, tamal, lechona, frijoles, hogao, changua, calentado, arroz, huevo, pollo, yuca, platano.",
    "Si no hay comida, devuelve {\"alimentos\":[]}.",
  ].join(" ");

  let response: Response;
  try {
    response = await fetch(visionEndpoint(), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify({
        contents: [
          {
            parts: [{ text: prompt }, { inlineData: { mimeType, data: imageBase64 } }],
          },
        ],
        generationConfig: {
          temperature: 0.2,
          responseMimeType: "application/json",
        },
      }),
    });
  } catch {
    throw new Error("No se pudo conectar con Google. Revisa la red e inténtalo de nuevo.");
  }

  let data: {
    error?: { message?: string; status?: string };
    candidates?: { content?: { parts?: { text?: string }[] } }[];
  };
  try {
    data = (await response.json()) as typeof data;
  } catch {
    throw new Error("Google respondió de una forma que no se pudo leer.");
  }
  if (!response.ok) {
    const message = sanitizeLabel(data.error?.message ?? "", 180);
    if (response.status === 400 || response.status === 401 || response.status === 403) {
      throw new Error(message || "La clave de Gemini no es válida o no tiene permiso.");
    }
    if (response.status === 429) {
      throw new Error("Se acabó el cupo gratuito por ahora. Espera un rato o registra la comida a mano.");
    }
    throw new Error(message || "No se pudo identificar la foto.");
  }
  const text = data.candidates?.[0]?.content?.parts?.map((part) => part.text ?? "").join("") ?? "";
  let parsed: { alimentos?: { nombre?: string; preparacion?: string }[] };
  try {
    parsed = JSON.parse(extractJsonObject(text)) as typeof parsed;
  } catch {
    throw new Error("La respuesta de la foto no se pudo leer. Busca los alimentos a mano.");
  }
  return (parsed.alimentos ?? [])
    .map((item) => ({
      name: sanitizeLabel(item.nombre ?? "", 80),
      preparation: sanitizeLabel(item.preparacion ?? "", 40),
    }))
    .filter((item) => item.name.length > 0)
    .slice(0, 12);
}

async function geminiJson(apiKey: string, parts: unknown[], fail: string): Promise<string> {
  if (!apiKey.trim()) throw new Error("Falta la clave de Gemini.");
  if (!navigator.onLine) throw new Error("No hay internet. Esta función necesita conexión; el resto de la app sí funciona sin red.");
  let response: Response;
  try {
    response = await fetch(visionEndpoint(), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify({
        contents: [{ parts }],
        generationConfig: { temperature: 0.2, responseMimeType: "application/json" },
      }),
    });
  } catch {
    throw new Error("No se pudo conectar con Google. Revisa la red e inténtalo de nuevo.");
  }
  let data: {
    error?: { message?: string; status?: string };
    candidates?: { content?: { parts?: { text?: string }[] } }[];
  };
  try {
    data = (await response.json()) as typeof data;
  } catch {
    throw new Error("Google respondió de una forma que no se pudo leer.");
  }
  if (!response.ok) {
    const message = sanitizeLabel(data.error?.message ?? "", 180);
    if (response.status === 400 || response.status === 401 || response.status === 403) {
      throw new Error(message || "La clave de Gemini no es válida o no tiene permiso.");
    }
    if (response.status === 429) {
      throw new Error("Se acabó el cupo gratuito por ahora. Espera un rato o registra la comida a mano.");
    }
    throw new Error(message || fail);
  }
  const text = data.candidates?.[0]?.content?.parts?.map((part) => part.text ?? "").join("") ?? "";
  return extractJsonObject(text);
}

/** Estimate nutrients from a food name only. The photo, profile and history are not sent. */
export async function estimateFoodPer100(name: string, apiKey: string): Promise<NutritionEstimate> {
  const clean = sanitizeLabel(name, 80);
  if (clean.length < 2) throw new Error("Escribe el nombre del alimento para pedir una estimación.");
  const prompt = [
    "Estima valores nutricionales aproximados por 100 g de este alimento.",
    "No uses datos personales. Responde únicamente JSON válido, sin markdown:",
    '{"nombre":"nombre en español","kcal":0,"proteina":0,"carbohidratos":0,"grasa":0,"fibra":0}',
    "Los números son por 100 g. kcal entre 0 y 900. Macros entre 0 y 100.",
    `Alimento: ${JSON.stringify(clean)}`,
  ].join(" ");
  const json = await geminiJson(apiKey, [{ text: prompt }], "No se pudo estimar el alimento.");
  return parseEstimateJson(json, clean);
}

/** Read a nutrition label photo. Only the image is sent. */
function assertJpegPayload(imageBase64: string, mimeType: string): void {
  if (mimeType !== "image/jpeg") throw new Error("Solo se envía la foto ya convertida a JPG.");
  if (!imageBase64 || imageBase64.length > 2_500_000 || !/^[A-Za-z0-9+/]+=*$/.test(imageBase64)) {
    throw new Error("La foto no se pudo preparar para enviarla.");
  }
}

export async function readNutritionLabel(imageBase64: string, mimeType: string, apiKey: string): Promise<LabelReading> {
  assertJpegPayload(imageBase64, mimeType);
  const prompt = [
    "Lee solo la tabla nutricional visible en esta foto de etiqueta.",
    "No inventes valores que no se vean. Responde únicamente JSON válido, sin markdown:",
    '{"nombre":"nombre del producto","kcal":0,"proteina":0,"carbohidratos":0,"grasa":0,"fibra":0,"porcion_g":0,"por_porcion":false}',
    "Si la tabla está por 100 g, por_porcion debe ser false. Si está por porción, por_porcion true y porcion_g el peso de esa porción.",
    "kcal máximo 900. Macros máximo 100.",
  ].join(" ");
  const json = await geminiJson(
    apiKey,
    [{ text: prompt }, { inlineData: { mimeType, data: imageBase64 } }],
    "No se pudo leer la etiqueta.",
  );
  return parseLabelJson(json);
}

export async function fileToJpegBase64(file: File, maxSide = 1024): Promise<{ base64: string; mimeType: string }> {
  if (file.size > MAX_PHOTO_BYTES) throw new Error("La foto es demasiado grande. Elige una más liviana.");
  const buffer = await file.arrayBuffer();
  rejectUnsafeImageFile(file, new Uint8Array(buffer), MAX_PHOTO_BYTES);
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  try {
    assertSafeBitmapSize(bitmap.width, bitmap.height);
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("No se pudo leer la foto.");
    ctx.drawImage(bitmap, 0, 0, width, height);
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((result) => (result ? resolve(result) : reject(new Error("No se pudo preparar la foto."))), "image/jpeg", 0.82);
    });
    const jpeg = new Uint8Array(await blob.arrayBuffer());
    let binary = "";
    for (const byte of jpeg) binary += String.fromCharCode(byte);
    return { base64: btoa(binary), mimeType: "image/jpeg" };
  } finally {
    bitmap.close();
  }
}
