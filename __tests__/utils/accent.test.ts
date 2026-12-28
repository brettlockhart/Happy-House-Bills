
import { describe, it, expect, vi } from "vitest";
import {
  ACCENT_PRESETS,
  applyAccentToDocument,
  checkAccentContrast,
  deriveAccentTokens,
  findAccessibleShades,
  isAccessibleAccent,
  normalizeAccentColor,
} from "../../app/utils/accent";

describe("accent colour utilities", () => {
  it("normalizes valid hex colours and rejects invalid input", () => {
    expect(normalizeAccentColor("#c82f4b")).toBe("#C82F4B");
    expect(normalizeAccentColor(" #1d4ed8 ")).toBe("#1D4ED8");
    expect(normalizeAccentColor("red")).toBeNull();
    expect(normalizeAccentColor("#fff")).toBeNull();
    expect(normalizeAccentColor(null)).toBeNull();
  });

  it("keeps all built-in presets accessible for buttons and surfaces", () => {
    for (const preset of ACCENT_PRESETS) {
      const check = checkAccentContrast(preset.hex);
      expect(check, preset.name).not.toBeNull();
      expect(check?.accessible, `${preset.name} ${preset.hex}`).toBe(true);
      expect(isAccessibleAccent(preset.hex)).toBe(true);
    }
  });

  it("derives foreground and shading tokens", () => {
    const tokens = deriveAccentTokens("#1D4ED8");
    expect(tokens.primary).toBe("#1D4ED8");
    expect(tokens.primaryContrast).toBe("#FFFFFF");
    expect(tokens.primaryDark).not.toBe(tokens.primary);
    expect(tokens.primarySubtle).toContain("#1D4ED8");
    expect(tokens.ring).toContain("rgba(29, 78, 216");
  });

  it("suggests batches of closest accessible shades for low-contrast colours", () => {
    const suggestions = findAccessibleShades("#FFFF00", 4);
    expect(suggestions.length).toBe(4);
    expect(new Set(suggestions).size).toBe(4);
    for (const candidate of suggestions) {
      expect(isAccessibleAccent(candidate)).toBe(true);
      expect(normalizeAccentColor(candidate)).toBe(candidate);
    }
    const nextBatch = findAccessibleShades("#FFFF00", 4, 4);
    expect(nextBatch.length).toBe(4);
    expect(nextBatch.every((hex) => !suggestions.includes(hex))).toBe(true);
    expect(findAccessibleShades("#C82F4B")).toEqual([]);
  });

  it("applies accent custom properties and clears them for null", () => {
    const styles = new Map<string, string>();
    vi.stubGlobal("document", {
      documentElement: {
        style: {
          setProperty: (key: string, value: string) => styles.set(key, value),
          removeProperty: (key: string) => styles.delete(key),
          getPropertyValue: (key: string) => styles.get(key) ?? "",
        },
      },
    });
    applyAccentToDocument("#15803D");
    expect(document.documentElement.style.getPropertyValue("--hhb-color-primary")).toBe("#15803D");
    expect(document.documentElement.style.getPropertyValue("--hhb-color-primary-subtle")).toContain("#15803D");
    applyAccentToDocument(null);
    expect(document.documentElement.style.getPropertyValue("--hhb-color-primary")).toBe("");
    vi.unstubAllGlobals();
  });
});
