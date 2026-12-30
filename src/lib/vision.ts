import { sanitizeLabel } from "./validate";

export interface IdentifiedFood {
  name: string;
  preparation: string;
}

const MODEL = "gemini-3.5-flash-lite";

export function visionEndpoint(): string {
  return `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;
}

export async function identifyFoods(imageBase64: string, mimeType: string, apiKey: string): Promise<IdentifiedFood[]> {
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
    parsed = JSON.parse(text) as typeof parsed;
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

export async function fileToJpegBase64(file: File, maxSide = 1024): Promise<{ base64: string; mimeType: string }> {
  if (!file.type.startsWith("image/")) throw new Error("Elige un archivo de imagen.");
  if (file.size > 12_000_000) throw new Error("La foto es demasiado grande. Elige una más liviana.");
  const bitmap = await createImageBitmap(file);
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
  const buffer = await blob.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return { base64: btoa(binary), mimeType: "image/jpeg" };
}
