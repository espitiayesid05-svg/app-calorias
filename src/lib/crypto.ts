const encoder = new TextEncoder();
const decoder = new TextDecoder();

export const KDF_ITERATIONS = 310_000;
export const MIN_SECRET_LENGTH = 6;

export interface KdfParams {
  name: "PBKDF2";
  hash: "SHA-256";
  iterations: number;
  salt: string;
}

export interface SealedBlob {
  iv: string;
  data: string;
}

export interface VaultMeta {
  version: 1;
  kdf: KdfParams;
  verifier: SealedBlob;
}

function bytesToB64(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function b64ToBytes(value: string): Uint8Array<ArrayBuffer> {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export function randomBytes(length: number): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return bytes;
}

export function newKdfParams(iterations = KDF_ITERATIONS): KdfParams {
  return {
    name: "PBKDF2",
    hash: "SHA-256",
    iterations,
    salt: bytesToB64(randomBytes(16)),
  };
}

export async function deriveKey(secret: string, kdf: KdfParams, extractable = false): Promise<CryptoKey> {
  const material = await crypto.subtle.importKey("raw", encoder.encode(secret), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      hash: kdf.hash,
      salt: b64ToBytes(kdf.salt),
      iterations: kdf.iterations,
    },
    material,
    { name: "AES-GCM", length: 256 },
    extractable,
    extractable ? ["encrypt", "decrypt", "wrapKey"] : ["encrypt", "decrypt"],
  );
}

export async function createDeviceWrapKey(): Promise<CryptoKey> {
  return crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["wrapKey", "unwrapKey"]);
}

export async function wrapVaultKey(vaultKey: CryptoKey, deviceKey: CryptoKey): Promise<SealedBlob> {
  const iv = randomBytes(12);
  const wrapped = await crypto.subtle.wrapKey("raw", vaultKey, deviceKey, { name: "AES-GCM", iv });
  return { iv: bytesToB64(iv), data: bytesToB64(new Uint8Array(wrapped)) };
}

export async function unwrapVaultKey(blob: SealedBlob, deviceKey: CryptoKey): Promise<CryptoKey> {
  return crypto.subtle.unwrapKey(
    "raw",
    b64ToBytes(blob.data),
    deviceKey,
    { name: "AES-GCM", iv: b64ToBytes(blob.iv) },
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

export async function importVaultKey(raw: ArrayBuffer): Promise<CryptoKey> {
  return crypto.subtle.importKey("raw", raw, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}

export async function seal(key: CryptoKey, value: unknown): Promise<SealedBlob> {
  const iv = randomBytes(12);
  const plain = encoder.encode(JSON.stringify(value));
  const cipher = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, plain);
  return { iv: bytesToB64(iv), data: bytesToB64(new Uint8Array(cipher)) };
}

export async function open<T>(key: CryptoKey, blob: SealedBlob): Promise<T> {
  const plain = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: b64ToBytes(blob.iv) },
    key,
    b64ToBytes(blob.data),
  );
  return JSON.parse(decoder.decode(plain)) as T;
}

export async function createVault(secret: string): Promise<{ meta: VaultMeta; key: CryptoKey }> {
  if (secret.length < MIN_SECRET_LENGTH) {
    throw new Error(`El PIN o la frase debe tener al menos ${MIN_SECRET_LENGTH} caracteres.`);
  }
  const kdf = newKdfParams();
  const extractable = await deriveKey(secret, kdf, true);
  const raw = await crypto.subtle.exportKey("raw", extractable);
  const key = await importVaultKey(raw);
  const verifier = await seal(key, { ok: true, app: "mi-plato" });
  return { meta: { version: 1, kdf, verifier }, key };
}

export async function unlockVault(secret: string, meta: VaultMeta): Promise<CryptoKey> {
  const extractable = await deriveKey(secret, meta.kdf, true);
  try {
    const check = await open<{ ok?: boolean; app?: string }>(extractable, meta.verifier);
    if (!check.ok || check.app !== "mi-plato") throw new Error("bad");
  } catch {
    throw new Error("El PIN o la frase no coincide.");
  }
  const raw = await crypto.subtle.exportKey("raw", extractable);
  return importVaultKey(raw);
}

export async function unlockVaultExtractable(secret: string, meta: VaultMeta): Promise<CryptoKey> {
  const key = await deriveKey(secret, meta.kdf, true);
  try {
    const check = await open<{ ok?: boolean; app?: string }>(key, meta.verifier);
    if (!check.ok || check.app !== "mi-plato") throw new Error("bad");
  } catch {
    throw new Error("El PIN o la frase no coincide.");
  }
  return key;
}

export function secretStrength(secret: string): { score: 0 | 1 | 2 | 3; label: string; hint: string } {
  const value = secret.trim();
  if (value.length < MIN_SECRET_LENGTH) {
    return { score: 0, label: "Muy corta", hint: "Usa al menos 6 caracteres. Mejor una frase de varias palabras." };
  }
  const digitsOnly = /^\d+$/.test(value);
  const hasLetter = /\p{L}/u.test(value);
  const hasNumber = /\d/.test(value);
  const hasSymbol = /[^\p{L}\d\s]/u.test(value);
  const words = value.split(/\s+/).filter(Boolean);
  if (value.length >= 12 || words.length >= 3 || (value.length >= 10 && hasLetter && (hasNumber || hasSymbol))) {
    return { score: 3, label: "Fuerte", hint: "Buena frase o PIN largo. No la compartas ni la reutilices." };
  }
  if (value.length >= 8 && !digitsOnly) {
    return { score: 2, label: "Aceptable", hint: "Puedes alargarla con otra palabra o un número para que sea más difícil de adivinar." };
  }
  return {
    score: 1,
    label: "Débil",
    hint: digitsOnly
      ? "Un PIN solo de números se adivina fácil. Prefiere una frase de 10 caracteres o más."
      : "Alárgala. Una frase de varias palabras protege mejor el registro cifrado.",
  };
}

export function secretProblem(secret: string, confirm: string): string | null {
  if (secret.length < MIN_SECRET_LENGTH) {
    return `Usa al menos ${MIN_SECRET_LENGTH} caracteres. Una frase es más segura que un PIN corto.`;
  }
  if (secret !== confirm) return "Las dos escrituras no coinciden.";
  return null;
}
