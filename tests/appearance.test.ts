import { describe, expect, it } from "vitest";
import {
  DEFAULT_APPEARANCE,
  FONT_IDS,
  PALETTES,
  THEME_IDS,
  appearanceFromSettings,
  contrastRatio,
  ensureAccentContrast,
  headerTitle,
  onAccentColor,
  resolveMode,
  sanitizeAppearance,
  sanitizeHexColor,
} from "../src/lib/appearance";
import { validatePayload } from "../src/lib/validate";

describe("apariencia", () => {
  it("usa valores seguros cuando llegan datos raros", () => {
    expect(sanitizeAppearance(null)).toEqual(DEFAULT_APPEARANCE);
    expect(sanitizeHexColor("rojo")).toBe("");
    expect(sanitizeHexColor("#C45C3A")).toBe("#c45c3a");
    const clean = sanitizeAppearance({
      theme: "bosque",
      colorMode: "oscuro",
      accentColor: "#1F5F8B",
      typeface: "literata",
      textSize: "grande",
      displayName: "  Ana  ",
      reduceMotion: true,
    });
    expect(clean.theme).toBe("bosque");
    expect(clean.displayName).toBe("Ana");
    expect(clean.reduceMotion).toBe(true);
    expect(headerTitle("")).toBe("Mi Plato");
    expect(headerTitle("Yesid")).toBe("Yesid");
    expect(resolveMode("automatico", true)).toBe("dark");
    expect(appearanceFromSettings({ theme: "nope" as never }).theme).toBe("cobalto");
    expect(appearanceFromSettings({ theme: "calle" as never }).theme).toBe("cobalto");
    expect(DEFAULT_APPEARANCE.theme).toBe("cobalto");
    expect(DEFAULT_APPEARANCE.colorMode).toBe("oscuro");
  });

  it("incluye la apariencia en la copia validada", () => {
    const payload = validatePayload({
      settings: {
        goalKcal: 1800,
        theme: "oceano",
        colorMode: "claro",
        accentColor: "#1f5f8b",
        typeface: "lexend",
        textSize: "grande",
        displayName: "Camila",
        reduceMotion: true,
      },
      entries: [],
      customFoods: [],
      recipes: [],
    });
    expect(payload.settings.theme).toBe("oceano");
    expect(payload.settings.typeface).toBe("lexend");
    expect(payload.settings.displayName).toBe("Camila");
    expect(payload.settings.reduceMotion).toBe(true);
    expect(payload.settings.goalKcal).toBe(1800);
  });

  it("mantiene contraste suficiente en cada tema", () => {
    for (const theme of THEME_IDS) {
      for (const mode of ["light", "dark"] as const) {
        const palette = PALETTES[theme][mode];
        expect(contrastRatio(palette.ink, palette.bg), `${theme} ${mode} ink/bg`).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(palette.ink, palette.card), `${theme} ${mode} ink/card`).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(palette.muted, palette.bg), `${theme} ${mode} muted/bg`).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(palette.muted, palette.card), `${theme} ${mode} muted/card`).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(palette.noticeInk, palette.noticeBg), `${theme} ${mode} notice`).toBeGreaterThanOrEqual(4.5);
        const onAccent = onAccentColor(palette.accent, palette.ink);
        expect(contrastRatio(onAccent, palette.accent), `${theme} ${mode} accent`).toBeGreaterThanOrEqual(4.5);
        const custom = ensureAccentContrast("#808080");
        expect(contrastRatio(custom.onAccent, custom.accent)).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it("ofrece varias tipografías distintas", () => {
    expect(FONT_IDS.length).toBeGreaterThanOrEqual(6);
    expect(FONT_IDS.length).toBeLessThanOrEqual(8);
  });

  it("incluye temas urbanos y deja los anteriores", () => {
    expect(THEME_IDS).toEqual(expect.arrayContaining(["cobalto", "magenta", "arena", "tinta"]));
    expect(THEME_IDS).not.toContain("calle");
    expect(THEME_IDS).not.toContain("neon");
    expect(THEME_IDS).not.toContain("metro");
  });
});
