import { MAX_BACKGROUND_CHARS, sanitizeBackgroundImage } from "./personal";

export const MAX_UPLOAD_BYTES = 8_000_000;
export const MAX_BACKGROUND_SIDE = 1280;
export const MAX_SOURCE_SIDE = 8192;
export const MAX_SOURCE_PIXELS = 16_000_000;
const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);

export function rasterKind(bytes: Uint8Array): "jpeg" | "png" | "webp" | "gif" | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "jpeg";
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "png";
  if (bytes.length >= 6 && bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38) return "gif";
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "webp";
  }
  return null;
}

export function looksLikeSvg(bytes: Uint8Array): boolean {
  const head = new TextDecoder("utf-8", { fatal: false }).decode(bytes.slice(0, 256)).trim().toLowerCase();
  return head.startsWith("<svg") || head.startsWith("<?xml") || head.includes("<svg");
}

export function assertSafeBitmapSize(width: number, height: number): void {
  if (
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    width < 1 ||
    height < 1 ||
    width > MAX_SOURCE_SIDE ||
    height > MAX_SOURCE_SIDE ||
    width * height > MAX_SOURCE_PIXELS
  ) {
    throw new Error("La imagen es demasiado grande para abrirla con seguridad.");
  }
}

export function rejectUnsafeImageFile(file: File, bytes: Uint8Array, maxBytes: number): void {
  if (file.size > maxBytes) throw new Error("La imagen pesa demasiado. Elige una más liviana.");
  const type = (file.type || "").toLowerCase();
  if (type.includes("svg") || type === "image/svg+xml") {
    throw new Error("No se aceptan archivos SVG. Usa una foto JPG, PNG, WebP o GIF.");
  }
  if (type && !ALLOWED_TYPES.has(type) && type !== "image/jpg") {
    throw new Error("Solo se aceptan fotos JPG, PNG, WebP o GIF.");
  }
  if (looksLikeSvg(bytes) || !rasterKind(bytes)) {
    throw new Error("Ese archivo no es una foto válida. Usa JPG, PNG, WebP o GIF.");
  }
}

export async function fileToSafeBackground(file: File): Promise<string> {
  if (file.size > MAX_UPLOAD_BYTES) throw new Error("La imagen pesa demasiado. Elige una de menos de 8 MB.");
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  rejectUnsafeImageFile(file, bytes, MAX_UPLOAD_BYTES);
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  try {
    assertSafeBitmapSize(bitmap.width, bitmap.height);
    const scale = Math.min(1, MAX_BACKGROUND_SIDE / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("No se pudo preparar la imagen.");
    ctx.drawImage(bitmap, 0, 0, width, height);
    let quality = 0.74;
    let dataUrl = canvas.toDataURL("image/jpeg", quality);
    while (dataUrl.length > MAX_BACKGROUND_CHARS && quality > 0.45) {
      quality -= 0.08;
      dataUrl = canvas.toDataURL("image/jpeg", quality);
    }
    const safe = sanitizeBackgroundImage(dataUrl);
    if (!safe) throw new Error("La imagen quedó demasiado grande después de reducirla. Prueba con otra foto.");
    return safe;
  } finally {
    bitmap.close();
  }
}

export function applyCustomBackground(image: string, overlay: number): void {
  const root = document.documentElement;
  const safe = sanitizeBackgroundImage(image);
  if (safe) {
    root.dataset.customBg = "true";
    root.style.setProperty("--custom-bg", `url("${safe}")`);
    root.style.setProperty("--bg-overlay", String(Math.max(0, Math.min(85, overlay)) / 100));
  } else {
    root.dataset.customBg = "false";
    root.style.removeProperty("--custom-bg");
    root.style.setProperty("--bg-overlay", "0");
  }
}
