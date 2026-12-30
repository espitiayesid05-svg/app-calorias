import { describe, expect, it } from "vitest";
import {
  createDeviceWrapKey,
  createVault,
  open,
  seal,
  unwrapVaultKey,
  unlockVaultExtractable,
  wrapVaultKey,
} from "../src/lib/crypto";
import { sanitizeSessionPrefs, shiftISO } from "../src/lib/storage";

describe("sesión abierta", () => {
  it("envuelve la clave del cofre con una clave del dispositivo que no se puede exportar", async () => {
    const created = await createVault("frase larga segura");
    const extractable = await unlockVaultExtractable("frase larga segura", created.meta);
    const deviceKey = await createDeviceWrapKey();
    expect(deviceKey.extractable).toBe(false);
    await expect(crypto.subtle.exportKey("raw", deviceKey)).rejects.toThrow();
    const wrapped = await wrapVaultKey(extractable, deviceKey);
    const restored = await unwrapVaultKey(wrapped, deviceKey);
    expect(restored.extractable).toBe(false);
    const blob = await seal(restored, { comida: "ajiaco" });
    expect(await open(created.key, blob)).toEqual({ comida: "ajiaco" });
  });

  it("deja la sesión abierta por defecto y solo acepta tiempos de bloqueo conocidos", () => {
    expect(sanitizeSessionPrefs(undefined)).toEqual({ keepOpen: true, autoLockMs: 300_000 });
    expect(sanitizeSessionPrefs({ keepOpen: false, autoLockMs: 60_000 })).toEqual({ keepOpen: false, autoLockMs: 60_000 });
    expect(sanitizeSessionPrefs({ keepOpen: false, autoLockMs: 12 })).toEqual({ keepOpen: false, autoLockMs: 300_000 });
  });
});

describe("días", () => {
  it("avanza y retrocede sin cambiar de mes por error", () => {
    expect(shiftISO("2026-03-01", -1)).toBe("2026-02-28");
    expect(shiftISO("2026-12-31", 1)).toBe("2027-01-01");
  });
});
