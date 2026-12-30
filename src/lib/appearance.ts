function sanitizeLabel(value: unknown, max = 40): string {
  if (typeof value !== "string") return "";
  return value.replace(/[<>]/g, "").replace(/\s+/g, " ").trim().slice(0, max);
}

export const THEME_IDS = ["cobalto", "magenta", "arena", "bosque", "oceano", "atardecer", "lavanda", "tinta"] as const;
export const URBAN_THEMES = ["cobalto", "magenta"] as const;
export const MODE_IDS = ["claro", "oscuro", "automatico"] as const;
export const FONT_IDS = ["sistema", "source-sans", "literata", "nunito", "ibm-plex", "fraunces", "atkinson", "lexend"] as const;
export const TEXT_SIZE_IDS = ["pequeno", "normal", "grande", "muy-grande"] as const;

export type ThemeId = (typeof THEME_IDS)[number];
export type ColorMode = (typeof MODE_IDS)[number];
export type FontId = (typeof FONT_IDS)[number];
export type TextSizeId = (typeof TEXT_SIZE_IDS)[number];

export interface Appearance {
  theme: ThemeId;
  colorMode: ColorMode;
  accentColor: string;
  typeface: FontId;
  textSize: TextSizeId;
  displayName: string;
  reduceMotion: boolean;
}

export interface Palette {
  bg: string;
  card: string;
  ink: string;
  muted: string;
  line: string;
  accent: string;
  accentDark: string;
  green: string;
  greenSoft: string;
  bar: string;
  macro: string;
  btnSecondary: string;
  iconBtn: string;
  inputBg: string;
  navBg: string;
  noticeBg: string;
  noticeInk: string;
  chip: string;
  danger: string;
  shadow: string;
}

export const THEME_LABELS: Record<ThemeId, string> = {
  cobalto: "Cobalto",
  magenta: "Magenta",
  arena: "Arena",
  bosque: "Bosque",
  oceano: "Océano",
  atardecer: "Atardecer",
  lavanda: "Lavanda",
  tinta: "Tinta",
};

export const FONT_LABELS: Record<FontId, string> = {
  sistema: "Sistema",
  "source-sans": "Source Sans 3",
  literata: "Literata",
  nunito: "Nunito",
  "ibm-plex": "IBM Plex Sans",
  fraunces: "Fraunces",
  atkinson: "Atkinson Hyperlegible",
  lexend: "Lexend",
};

export const FONT_STACKS: Record<FontId, string> = {
  sistema: '"Segoe UI", "Helvetica Neue", sans-serif',
  "source-sans": '"Source Sans 3", "Segoe UI", sans-serif',
  literata: '"Literata", "Palatino Linotype", serif',
  nunito: '"Nunito", "Segoe UI", sans-serif',
  "ibm-plex": '"IBM Plex Sans", "Segoe UI", sans-serif',
  fraunces: '"Fraunces", "Palatino Linotype", serif',
  atkinson: '"Atkinson Hyperlegible", "Segoe UI", sans-serif',
  lexend: '"Lexend", "Segoe UI", sans-serif',
};

export const TEXT_SIZE_LABELS: Record<TextSizeId, string> = {
  pequeno: "Pequeño",
  normal: "Normal",
  grande: "Grande",
  "muy-grande": "Muy grande",
};

export const TEXT_SIZE_PX: Record<TextSizeId, string> = {
  pequeno: "15px",
  normal: "16px",
  grande: "18px",
  "muy-grande": "20px",
};

export const DEFAULT_APPEARANCE: Appearance = {
  theme: "cobalto",
  colorMode: "oscuro",
  accentColor: "",
  typeface: "atkinson",
  textSize: "normal",
  displayName: "",
  reduceMotion: false,
};

export function isUrbanTheme(theme: ThemeId): boolean {
  return (URBAN_THEMES as readonly string[]).includes(theme);
}

const STORAGE_KEY = "mi-plato-apariencia";

export const PALETTES: Record<ThemeId, { light: Palette; dark: Palette }> = {
  cobalto: {
    light: {
      bg: "#dce6fb",
      card: "#f4f7ff",
      ink: "#0d1b3d",
      muted: "#2c3d66",
      line: "#b7c6ea",
      accent: "#6b3fa0",
      accentDark: "#4c2b78",
      green: "#1f6a38",
      greenSoft: "#e3f3e7",
      bar: "#c9d6f4",
      macro: "#e7eefc",
      btnSecondary: "#d5e0f8",
      iconBtn: "#d5e0f8",
      inputBg: "#ffffff",
      navBg: "rgba(220, 230, 251, 0.94)",
      noticeBg: "#efe6fb",
      noticeInk: "#2d1b4d",
      chip: "#e4d7f6",
      danger: "#9d2b2b",
      shadow: "0 10px 30px rgba(13, 27, 61, 0.12)",
    },
    dark: {
      bg: "#06143a",
      card: "#0d2458",
      ink: "#f4f7ff",
      muted: "#c5d2f0",
      line: "#2a4580",
      accent: "#e0b13a",
      accentDark: "#f3d27a",
      green: "#8fdbad",
      greenSoft: "#1c3324",
      bar: "#173066",
      macro: "#122a5c",
      btnSecondary: "#173066",
      iconBtn: "#173066",
      inputBg: "#0a1c48",
      navBg: "rgba(6, 20, 58, 0.94)",
      noticeBg: "#2a1d55",
      noticeInk: "#f0e6ff",
      chip: "#2c3f78",
      danger: "#ffb4b4",
      shadow: "4px 4px 0 rgba(0, 0, 0, 0.35)",
    },
  },
  magenta: {
    light: {
      bg: "#fde7f4",
      card: "#fff6fb",
      ink: "#3a0d2c",
      muted: "#6a2a52",
      line: "#f0bdd8",
      accent: "#9a1468",
      accentDark: "#74104e",
      green: "#1f6a38",
      greenSoft: "#e3f3e7",
      bar: "#f6cfe4",
      macro: "#fceaf4",
      btnSecondary: "#f8d7ea",
      iconBtn: "#f8d7ea",
      inputBg: "#ffffff",
      navBg: "rgba(253, 231, 244, 0.94)",
      noticeBg: "#fff3c4",
      noticeInk: "#4a3208",
      chip: "#f8d0e6",
      danger: "#9d2b2b",
      shadow: "0 10px 30px rgba(58, 13, 44, 0.12)",
    },
    dark: {
      bg: "#2a0620",
      card: "#4a1038",
      ink: "#fff4fb",
      muted: "#f0c6de",
      line: "#7a2a5c",
      accent: "#f0d84a",
      accentDark: "#f7ea8a",
      green: "#8fdbad",
      greenSoft: "#1c3324",
      bar: "#5c1846",
      macro: "#54143f",
      btnSecondary: "#5c1846",
      iconBtn: "#5c1846",
      inputBg: "#3a0c2c",
      navBg: "rgba(42, 6, 32, 0.94)",
      noticeBg: "#5a3a08",
      noticeInk: "#fff3c4",
      chip: "#6a2050",
      danger: "#ffb4b4",
      shadow: "4px 4px 0 rgba(0, 0, 0, 0.35)",
    },
  },
  arena: {
    light: {
      bg: "#fff6ec",
      card: "#fffdf9",
      ink: "#2b2118",
      muted: "#5c4a3d",
      line: "#ead9c8",
      accent: "#b04e2e",
      accentDark: "#8a3b22",
      green: "#246b3c",
      greenSoft: "#e5f4ea",
      bar: "#f0e2d4",
      macro: "#faf3eb",
      btnSecondary: "#f3e6d8",
      iconBtn: "#f6ebe1",
      inputBg: "#ffffff",
      navBg: "rgba(255, 250, 244, 0.94)",
      noticeBg: "#fff4e8",
      noticeInk: "#5a3b2c",
      chip: "#f8e6dc",
      danger: "#9d2b2b",
      shadow: "0 10px 30px rgba(80, 42, 20, 0.08)",
    },
    dark: {
      bg: "#1b1511",
      card: "#2a221c",
      ink: "#f7efe6",
      muted: "#d2c0b0",
      line: "#4a3b30",
      accent: "#e08a68",
      accentDark: "#f0b49a",
      green: "#7dcea0",
      greenSoft: "#1e3a2a",
      bar: "#3a2e26",
      macro: "#332820",
      btnSecondary: "#3a2e26",
      iconBtn: "#3a2e26",
      inputBg: "#241c17",
      navBg: "rgba(27, 21, 17, 0.94)",
      noticeBg: "#3a2a20",
      noticeInk: "#f0d8c4",
      chip: "#4a3228",
      danger: "#ffb4b4",
      shadow: "0 10px 30px rgba(0, 0, 0, 0.35)",
    },
  },
  bosque: {
    light: {
      bg: "#f3f7f1",
      card: "#fbfffa",
      ink: "#1b2a1d",
      muted: "#3f5342",
      line: "#d3e0d2",
      accent: "#2b6b3c",
      accentDark: "#1e4d2b",
      green: "#1f6a38",
      greenSoft: "#e3f3e7",
      bar: "#dce8db",
      macro: "#eef5ec",
      btnSecondary: "#e4eee3",
      iconBtn: "#e4eee3",
      inputBg: "#ffffff",
      navBg: "rgba(243, 247, 241, 0.94)",
      noticeBg: "#eaf4e8",
      noticeInk: "#23402a",
      chip: "#dcecdc",
      danger: "#9d2b2b",
      shadow: "0 10px 30px rgba(27, 42, 29, 0.08)",
    },
    dark: {
      bg: "#101812",
      card: "#1a261c",
      ink: "#eaf5ea",
      muted: "#b7ccb8",
      line: "#314536",
      accent: "#7dcea0",
      accentDark: "#b6e6c6",
      green: "#8fdbad",
      greenSoft: "#1c3324",
      bar: "#243328",
      macro: "#1f2d22",
      btnSecondary: "#243328",
      iconBtn: "#243328",
      inputBg: "#152018",
      navBg: "rgba(16, 24, 18, 0.94)",
      noticeBg: "#1d3022",
      noticeInk: "#d7efd8",
      chip: "#2a4030",
      danger: "#ffb4b4",
      shadow: "0 10px 30px rgba(0, 0, 0, 0.35)",
    },
  },
  oceano: {
    light: {
      bg: "#f2f7fb",
      card: "#fbfdff",
      ink: "#152433",
      muted: "#3d5163",
      line: "#d0dde8",
      accent: "#1f5f8b",
      accentDark: "#164664",
      green: "#1f6a38",
      greenSoft: "#e3f3e7",
      bar: "#d9e6f0",
      macro: "#eaf2f8",
      btnSecondary: "#e1edf5",
      iconBtn: "#e1edf5",
      inputBg: "#ffffff",
      navBg: "rgba(242, 247, 251, 0.94)",
      noticeBg: "#e7f1f8",
      noticeInk: "#1b3d55",
      chip: "#d7e7f2",
      danger: "#9d2b2b",
      shadow: "0 10px 30px rgba(21, 36, 51, 0.08)",
    },
    dark: {
      bg: "#0e1620",
      card: "#182433",
      ink: "#e8f1f8",
      muted: "#b4c6d6",
      line: "#2d4154",
      accent: "#7eb6dc",
      accentDark: "#b7d7ee",
      green: "#8fdbad",
      greenSoft: "#1c3324",
      bar: "#223244",
      macro: "#1c2b3b",
      btnSecondary: "#223244",
      iconBtn: "#223244",
      inputBg: "#13202c",
      navBg: "rgba(14, 22, 32, 0.94)",
      noticeBg: "#1b2c3d",
      noticeInk: "#d5e7f4",
      chip: "#24384c",
      danger: "#ffb4b4",
      shadow: "0 10px 30px rgba(0, 0, 0, 0.35)",
    },
  },
  atardecer: {
    light: {
      bg: "#fff4ee",
      card: "#fffaf7",
      ink: "#2d1b16",
      muted: "#5c4038",
      line: "#f0d5c8",
      accent: "#c24b32",
      accentDark: "#933624",
      green: "#246b3c",
      greenSoft: "#e5f4ea",
      bar: "#f6ddd2",
      macro: "#fff0e8",
      btnSecondary: "#f8e4da",
      iconBtn: "#f8e4da",
      inputBg: "#ffffff",
      navBg: "rgba(255, 244, 238, 0.94)",
      noticeBg: "#ffe9df",
      noticeInk: "#5c3228",
      chip: "#f8ddd2",
      danger: "#9d2b2b",
      shadow: "0 10px 30px rgba(80, 32, 20, 0.08)",
    },
    dark: {
      bg: "#1c1210",
      card: "#2b1c18",
      ink: "#fbeee8",
      muted: "#e0c2b6",
      line: "#4d342c",
      accent: "#f0a07a",
      accentDark: "#f6c4ae",
      green: "#8fdbad",
      greenSoft: "#1c3324",
      bar: "#3a2822",
      macro: "#33221d",
      btnSecondary: "#3a2822",
      iconBtn: "#3a2822",
      inputBg: "#241714",
      navBg: "rgba(28, 18, 16, 0.94)",
      noticeBg: "#3a241e",
      noticeInk: "#f6d8cc",
      chip: "#4a2e26",
      danger: "#ffb4b4",
      shadow: "0 10px 30px rgba(0, 0, 0, 0.35)",
    },
  },
  lavanda: {
    light: {
      bg: "#f6f3fb",
      card: "#fdfbff",
      ink: "#241b33",
      muted: "#4d4260",
      line: "#ddd4ea",
      accent: "#5d4a8a",
      accentDark: "#43356a",
      green: "#1f6a38",
      greenSoft: "#e3f3e7",
      bar: "#e4dcf0",
      macro: "#f1ecf8",
      btnSecondary: "#ebe4f5",
      iconBtn: "#ebe4f5",
      inputBg: "#ffffff",
      navBg: "rgba(246, 243, 251, 0.94)",
      noticeBg: "#efeaf8",
      noticeInk: "#3a2f52",
      chip: "#e4dcf2",
      danger: "#9d2b2b",
      shadow: "0 10px 30px rgba(36, 27, 51, 0.08)",
    },
    dark: {
      bg: "#14111c",
      card: "#201b2c",
      ink: "#f1ecf8",
      muted: "#c8bdd8",
      line: "#3b3450",
      accent: "#c3b3ea",
      accentDark: "#ddd3f5",
      green: "#8fdbad",
      greenSoft: "#1c3324",
      bar: "#2c263c",
      macro: "#262033",
      btnSecondary: "#2c263c",
      iconBtn: "#2c263c",
      inputBg: "#1a1624",
      navBg: "rgba(20, 17, 28, 0.94)",
      noticeBg: "#2a2438",
      noticeInk: "#e4dcf4",
      chip: "#342c48",
      danger: "#ffb4b4",
      shadow: "0 10px 30px rgba(0, 0, 0, 0.35)",
    },
  },
  tinta: {
    light: {
      bg: "#f4f5f7",
      card: "#ffffff",
      ink: "#1b1f24",
      muted: "#4a515a",
      line: "#d7dbe0",
      accent: "#2f4a63",
      accentDark: "#223648",
      green: "#1f6a38",
      greenSoft: "#e3f3e7",
      bar: "#e2e6ea",
      macro: "#eef0f3",
      btnSecondary: "#e7eaee",
      iconBtn: "#e7eaee",
      inputBg: "#ffffff",
      navBg: "rgba(244, 245, 247, 0.94)",
      noticeBg: "#eceff2",
      noticeInk: "#2a3138",
      chip: "#e1e6eb",
      danger: "#9d2b2b",
      shadow: "0 10px 30px rgba(27, 31, 36, 0.08)",
    },
    dark: {
      bg: "#101214",
      card: "#1b1e22",
      ink: "#f2f4f6",
      muted: "#c0c6ce",
      line: "#343a42",
      accent: "#9bb4c9",
      accentDark: "#c5d5e3",
      green: "#8fdbad",
      greenSoft: "#1c3324",
      bar: "#2a2f35",
      macro: "#23272c",
      btnSecondary: "#2a2f35",
      iconBtn: "#2a2f35",
      inputBg: "#16191c",
      navBg: "rgba(16, 18, 20, 0.94)",
      noticeBg: "#24282d",
      noticeInk: "#e4e8ec",
      chip: "#2e343b",
      danger: "#ffb4b4",
      shadow: "0 10px 30px rgba(0, 0, 0, 0.35)",
    },
  },
};

function isOneOf<T extends string>(value: unknown, allowed: readonly T[]): value is T {
  return typeof value === "string" && (allowed as readonly string[]).includes(value);
}

export function sanitizeHexColor(value: unknown): string {
  if (typeof value !== "string") return "";
  const trimmed = value.trim();
  return /^#[0-9a-fA-F]{6}$/.test(trimmed) ? trimmed.toLowerCase() : "";
}

export function sanitizeAppearance(value: unknown): Appearance {
  const input = typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};
  return {
    theme: isOneOf(input.theme, THEME_IDS) ? input.theme : DEFAULT_APPEARANCE.theme,
    colorMode: isOneOf(input.colorMode, MODE_IDS) ? input.colorMode : DEFAULT_APPEARANCE.colorMode,
    accentColor: sanitizeHexColor(input.accentColor),
    typeface: isOneOf(input.typeface, FONT_IDS) ? input.typeface : DEFAULT_APPEARANCE.typeface,
    textSize: isOneOf(input.textSize, TEXT_SIZE_IDS) ? input.textSize : DEFAULT_APPEARANCE.textSize,
    displayName: sanitizeLabel(input.displayName, 40),
    reduceMotion: input.reduceMotion === true,
  };
}

export function appearanceFromSettings(settings: Partial<Appearance> | null | undefined): Appearance {
  const incoming = { ...DEFAULT_APPEARANCE, ...(settings ?? {}) } as Record<string, unknown>;
  if (incoming.theme === "calle" || incoming.theme === "neon" || incoming.theme === "metro") incoming.theme = "cobalto";
  return sanitizeAppearance(incoming);
}

function channel(value: number): number {
  const scaled = value / 255;
  return scaled <= 0.04045 ? scaled / 12.92 : ((scaled + 0.055) / 1.055) ** 2.4;
}

export function relativeLuminance(hex: string): number {
  const clean = sanitizeHexColor(hex) || "#000000";
  const r = channel(Number.parseInt(clean.slice(1, 3), 16));
  const g = channel(Number.parseInt(clean.slice(3, 5), 16));
  const b = channel(Number.parseInt(clean.slice(5, 7), 16));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(foreground: string, background: string): number {
  const lighter = Math.max(relativeLuminance(foreground), relativeLuminance(background));
  const darker = Math.min(relativeLuminance(foreground), relativeLuminance(background));
  return (lighter + 0.05) / (darker + 0.05);
}

export function resolveMode(mode: ColorMode, prefersDark = false): "light" | "dark" {
  if (mode === "oscuro") return "dark";
  if (mode === "claro") return "light";
  return prefersDark ? "dark" : "light";
}

export function prefersDarkScheme(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: dark)").matches;
}

export function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function motionEnabled(appearance: Appearance): boolean {
  return !appearance.reduceMotion && !prefersReducedMotion();
}

function mixHex(hex: string, toward: string, amount: number): string {
  const a = sanitizeHexColor(hex) || "#000000";
  const b = sanitizeHexColor(toward) || "#000000";
  const mix = (start: number, end: number) => Math.round(start + (end - start) * amount);
  const parts = [1, 3, 5].map((index) => mix(Number.parseInt(a.slice(index, index + 2), 16), Number.parseInt(b.slice(index, index + 2), 16)));
  return `#${parts.map((part) => part.toString(16).padStart(2, "0")).join("")}`;
}

export function onAccentColor(accent: string, _ink = "#1b1f24"): string {
  const dark = "#1b1f24";
  return contrastRatio("#ffffff", accent) >= contrastRatio(dark, accent) ? "#ffffff" : dark;
}

export function ensureAccentContrast(accent: string): { accent: string; onAccent: string } {
  let current = sanitizeHexColor(accent) || "#b04e2e";
  for (let step = 0; step < 12; step += 1) {
    const onAccent = onAccentColor(current);
    if (contrastRatio(onAccent, current) >= 4.5) return { accent: current, onAccent };
    current = onAccent === "#ffffff" ? mixHex(current, "#000000", 0.12) : mixHex(current, "#ffffff", 0.12);
  }
  return { accent: current, onAccent: onAccentColor(current) };
}

export function applyAppearance(appearance: Appearance, root: HTMLElement = document.documentElement): void {
  const resolved = resolveMode(appearance.colorMode, prefersDarkScheme());
  const palette = PALETTES[appearance.theme][resolved];
  const ensured = ensureAccentContrast(appearance.accentColor || palette.accent);
  const accent = ensured.accent;
  const accentDark = appearance.accentColor ? mixHex(accent, resolved === "dark" ? "#ffffff" : "#000000", 0.22) : palette.accentDark;
  root.dataset.theme = appearance.theme;
  root.dataset.mode = resolved;
  root.dataset.font = appearance.typeface;
  root.dataset.text = appearance.textSize;
  root.dataset.urban = isUrbanTheme(appearance.theme) ? "true" : "false";
  root.dataset.reduceMotion = motionEnabled(appearance) ? "false" : "true";
  root.style.setProperty("--bg", palette.bg);
  root.style.setProperty("--card", palette.card);
  root.style.setProperty("--ink", palette.ink);
  root.style.setProperty("--muted", palette.muted);
  root.style.setProperty("--line", palette.line);
  root.style.setProperty("--accent", accent);
  root.style.setProperty("--accent-dark", accentDark);
  root.style.setProperty("--on-accent", ensured.onAccent);
  root.style.setProperty("--green", palette.green);
  root.style.setProperty("--green-soft", palette.greenSoft);
  root.style.setProperty("--bar", palette.bar);
  root.style.setProperty("--macro", palette.macro);
  root.style.setProperty("--btn-secondary", palette.btnSecondary);
  root.style.setProperty("--icon-btn", palette.iconBtn);
  root.style.setProperty("--input-bg", palette.inputBg);
  root.style.setProperty("--nav-bg", palette.navBg);
  root.style.setProperty("--notice-bg", palette.noticeBg);
  root.style.setProperty("--notice-ink", palette.noticeInk);
  root.style.setProperty("--chip", palette.chip);
  root.style.setProperty("--danger", palette.danger);
  root.style.setProperty("--shadow", palette.shadow);
  root.style.setProperty("--font", FONT_STACKS[appearance.typeface]);
  root.style.setProperty(
    "--display-font",
    isUrbanTheme(appearance.theme) ? '"Permanent Marker", "Bungee", sans-serif' : FONT_STACKS[appearance.typeface],
  );
  root.style.setProperty("--text-size", TEXT_SIZE_PX[appearance.textSize]);
  const themeColor = document.querySelector('meta[name="theme-color"]');
  if (themeColor) themeColor.setAttribute("content", accent);
  if (isUrbanTheme(appearance.theme)) {
    const wall = new URL(`art/${appearance.theme}-wall.webp`, document.baseURI).href;
    root.style.setProperty("--theme-wall", `url("${wall}")`);
  } else {
    root.style.removeProperty("--theme-wall");
  }
}

export function readStoredAppearance(): Appearance {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? sanitizeAppearance(JSON.parse(raw) as unknown) : { ...DEFAULT_APPEARANCE };
  } catch {
    return { ...DEFAULT_APPEARANCE };
  }
}

export function storeAppearance(appearance: Appearance): void {
  const visual = sanitizeAppearance({ ...appearance, displayName: "" });
  localStorage.setItem(STORAGE_KEY, JSON.stringify(visual));
}

export function headerTitle(displayName: string): string {
  const name = sanitizeLabel(displayName, 40);
  return name || "Mi Plato";
}
