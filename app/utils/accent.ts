export interface AccentPreset {
  id: string;
  name: string;
  hex: string;
}

export const ACCENT_PRESETS: readonly AccentPreset[] = [
  { id: "watermelon", name: "Watermelon", hex: "#C82F4B" },
  { id: "ocean", name: "Ocean", hex: "#2563EB" },
  { id: "forest", name: "Forest", hex: "#15803D" },
  { id: "amber", name: "Amber", hex: "#B45309" },
  { id: "violet", name: "Violet", hex: "#7C3AED" },
  { id: "teal", name: "Teal", hex: "#0F766E" },
  { id: "rose", name: "Rose", hex: "#BE123C" },
  { id: "slate", name: "Slate", hex: "#64748B" },
  { id: "indigo", name: "Indigo", hex: "#4F46E5" },
  { id: "olive", name: "Olive", hex: "#4D7C0F" },
];

export const DEFAULT_ACCENT_HEX = "#C82F4B";

const ACCENT_OVERRIDE_KEYS = [
  "--hhb-color-primary",
  "--hhb-color-primary-dark",
  "--hhb-color-primary-darker",
  "--hhb-color-primary-light",
  "--hhb-color-primary-subtle",
  "--hhb-color-primary-contrast",
  "--hhb-color-primary-hover",
  "--hhb-ring",
  "--hhb-btn-border-sweep",
];

const HEX_PATTERN = /^#([0-9a-f]{6})$/i;

export function normalizeAccentColor(value: string | null | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!HEX_PATTERN.test(trimmed)) return null;
  return trimmed.toUpperCase();
}

export function accentPresetName(hex: string | null | undefined): string | null {
  const normalized = normalizeAccentColor(hex);
  if (!normalized) return null;
  return ACCENT_PRESETS.find((preset) => preset.hex === normalized)?.name ?? null;
}

export function isValidAccentColor(value: string | null | undefined): boolean {
  return typeof value === "string" && HEX_PATTERN.test(value.trim());
}

function hexToRgb(hex: string): [number, number, number] {
  const normalized = normalizeAccentColor(hex) ?? DEFAULT_ACCENT_HEX;
  return [
    parseInt(normalized.slice(1, 3), 16),
    parseInt(normalized.slice(3, 5), 16),
    parseInt(normalized.slice(5, 7), 16),
  ];
}

function rgbToHex(red: number, green: number, blue: number): string {
  const channel = (value: number) =>
    Math.max(0, Math.min(255, Math.round(value)))
      .toString(16)
      .padStart(2, "0");
  return `#${channel(red)}${channel(green)}${channel(blue)}`.toUpperCase();
}

function rgbToHsl(red: number, green: number, blue: number): [number, number, number] {
  const r = red / 255;
  const g = green / 255;
  const b = blue / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const lightness = (max + min) / 2;
  let hue = 0;
  let saturation = 0;
  if (max !== min) {
    const delta = max - min;
    saturation = lightness > 0.5 ? delta / (2 - max - min) : delta / (max + min);
    if (max === r) hue = (g - b) / delta + (g < b ? 6 : 0);
    else if (max === g) hue = (b - r) / delta + 2;
    else hue = (r - g) / delta + 4;
    hue /= 6;
  }
  return [hue, saturation, lightness];
}

function hslToRgb(hue: number, saturation: number, lightness: number): [number, number, number] {
  const toChannel = (p: number, q: number, t: number) => {
    let value = t;
    if (value < 0) value += 1;
    if (value > 1) value -= 1;
    if (value < 1 / 6) return p + (q - p) * 6 * value;
    if (value < 1 / 2) return q;
    if (value < 2 / 3) return p + (q - p) * (2 / 3 - value) * 6;
    return p;
  };
  if (saturation === 0) {
    const value = lightness * 255;
    return [value, value, value];
  }
  const q = lightness < 0.5
    ? lightness * (1 + saturation)
    : lightness + saturation - lightness * saturation;
  const p = 2 * lightness - q;
  return [
    toChannel(p, q, hue + 1 / 3) * 255,
    toChannel(p, q, hue) * 255,
    toChannel(p, q, hue - 1 / 3) * 255,
  ];
}

function adjustLightness(hex: string, delta: number): string {
  const [r, g, b] = hexToRgb(hex);
  const [h, s, l] = rgbToHsl(r, g, b);
  const [nr, ng, nb] = hslToRgb(h, s, Math.max(0.05, Math.min(0.95, l + delta)));
  return rgbToHex(nr, ng, nb);
}

function relativeLuminance(red: number, green: number, blue: number): number {
  const toLinear = (value: number) => {
    const channel = value / 255;
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * toLinear(red) + 0.7152 * toLinear(green) + 0.0722 * toLinear(blue);
}

function contrastRatio(hexA: string, hexB: string): number {
  const lumA = relativeLuminance(...hexToRgb(hexA));
  const lumB = relativeLuminance(...hexToRgb(hexB));
  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return (lighter + 0.05) / (darker + 0.05);
}

export interface AccentContrastCheck {
  foreground: string;
  foregroundRatio: number;
  surfaceRatio: number;
  darkSurfaceRatio: number;
  accessible: boolean;
}

export function checkAccentContrast(hex: string): AccentContrastCheck | null {
  const normalized = normalizeAccentColor(hex);
  if (!normalized) return null;
  const whiteRatio = contrastRatio(normalized, "#FFFFFF");
  const darkRatio = contrastRatio(normalized, "#1C1917");
  const foreground = whiteRatio >= darkRatio ? "#FFFFFF" : "#1C1917";
  const foregroundRatio = Math.max(whiteRatio, darkRatio);
  const surfaceRatio = contrastRatio(normalized, "#FAFAF9");
  const darkSurfaceRatio = contrastRatio(normalized, "#0F0F12");
  return {
    foreground,
    foregroundRatio: Math.round(foregroundRatio * 100) / 100,
    surfaceRatio: Math.round(surfaceRatio * 100) / 100,
    darkSurfaceRatio: Math.round(darkSurfaceRatio * 100) / 100,
    accessible: foregroundRatio >= 4.5 && surfaceRatio >= 3 && darkSurfaceRatio >= 3,
  };
}

export function isAccessibleAccent(hex: string | null | undefined): boolean {
  if (!hex) return true;
  const check = checkAccentContrast(hex);
  return check?.accessible ?? false;
}

export interface AccentTokens {
  primary: string;
  primaryDark: string;
  primaryDarker: string;
  primaryLight: string;
  primarySubtle: string;
  primaryContrast: string;
  primaryHover: string;
  ring: string;
  sweep: string;
}

export function deriveAccentTokens(hex: string): AccentTokens {
  const normalized = normalizeAccentColor(hex) ?? DEFAULT_ACCENT_HEX;
  if (normalized === DEFAULT_ACCENT_HEX) {
    return {
      primary: "#C82F4B",
      primaryDark: "#A8253E",
      primaryDarker: "#8C1D33",
      primaryLight: "#D03A55",
      primarySubtle: "#FDECEF",
      primaryContrast: "#FFFFFF",
      primaryHover: "#A8253E",
      ring: "0 0 0 3px rgba(200, 47, 75, 0.3)",
      sweep: "#FF8FA0",
    };
  }
  const check = checkAccentContrast(normalized);
  const [red, green, blue] = hexToRgb(normalized);
  return {
    primary: normalized,
    primaryDark: adjustLightness(normalized, -0.08),
    primaryDarker: adjustLightness(normalized, -0.16),
    primaryLight: adjustLightness(normalized, 0.06),
    primarySubtle: `color-mix(in srgb, ${normalized} 14%, var(--hhb-color-bg-elevated))`,
    primaryContrast: check?.foreground ?? "#FFFFFF",
    primaryHover: adjustLightness(normalized, -0.08),
    ring: `0 0 0 3px rgba(${red}, ${green}, ${blue}, 0.3)`,
    sweep: adjustLightness(normalized, 0.28),
  };
}

export function findAccessibleShades(hex: string, limit = 5): string[] {
  const normalized = normalizeAccentColor(hex);
  if (!normalized || isAccessibleAccent(normalized)) return [];
  const [red, green, blue] = hexToRgb(normalized);
  const [hue, saturation, lightness] = rgbToHsl(red, green, blue);
  const candidates: Array<{ hex: string; distance: number }> = [];
  const seen = new Set<string>();
  for (let step = 1; step <= 80; step++) {
    for (const direction of [-1, 1] as const) {
      const nextLightness = lightness + direction * step * 0.01;
      if (nextLightness <= 0 || nextLightness >= 1) continue;
      const [r, g, b] = hslToRgb(hue, saturation, nextLightness);
      const candidate = rgbToHex(r, g, b);
      if (seen.has(candidate)) continue;
      seen.add(candidate);
      if (isAccessibleAccent(candidate)) {
        candidates.push({ hex: candidate, distance: step });
      }
    }
    if (candidates.length >= limit && step >= 10) break;
  }
  return candidates
    .sort((first, second) => first.distance - second.distance)
    .slice(0, limit)
    .map((candidate) => candidate.hex);
}

export function applyAccentToDocument(hex: string | null | undefined): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  const normalized = normalizeAccentColor(hex);
  if (!normalized) {
    for (const key of ACCENT_OVERRIDE_KEYS) root.style.removeProperty(key);
    return;
  }
  const tokens = deriveAccentTokens(normalized);
  root.style.setProperty("--hhb-color-primary", tokens.primary);
  root.style.setProperty("--hhb-color-primary-dark", tokens.primaryDark);
  root.style.setProperty("--hhb-color-primary-darker", tokens.primaryDarker);
  root.style.setProperty("--hhb-color-primary-light", tokens.primaryLight);
  root.style.setProperty("--hhb-color-primary-subtle", tokens.primarySubtle);
  root.style.setProperty("--hhb-color-primary-contrast", tokens.primaryContrast);
  root.style.setProperty("--hhb-color-primary-hover", tokens.primaryHover);
  root.style.setProperty("--hhb-ring", tokens.ring);
  root.style.setProperty("--hhb-btn-border-sweep", tokens.sweep);
}
