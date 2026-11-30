import { describe, it, expect } from "vitest";
import { applyOcrToForm, generateFingerprint } from "../../app/utils/ocrParser";

describe("ocrParser", () => {
  describe("applyOcrToForm", () => {
    it("applies total when form has no existing total", () => {
      const result = applyOcrToForm({ total: "45.99", raw: "" }, {});
      expect(result.total).toBe(45.99);
    });

    it("does not overwrite existing total", () => {
      const result = applyOcrToForm({ total: "45.99", raw: "" }, { total: 30 });
      expect(result.total).toBe(30);
    });

    it("applies date when form has no existing date", () => {
      const result = applyOcrToForm({ date: "2025-01-15", raw: "" }, {});
      expect(result.date).toBe("2025-01-15");
    });

    it("applies store when form has no existing store", () => {
      const result = applyOcrToForm({ store: "Woolworths", raw: "" }, {});
      expect(result.store).toBe("Woolworths");
    });
  });

  describe("generateFingerprint", () => {
    it("generates fingerprint from store, date, and total", () => {
      expect(generateFingerprint("Woolworths", "2025-01-15", 45.99)).toBe("Woolworths|2025-01-15|45.99");
    });

    it("returns undefined when all fields are empty", () => {
      expect(generateFingerprint()).toBeUndefined();
    });

    it("handles partial data", () => {
      expect(generateFingerprint("Coles", undefined, undefined)).toBe("Coles||");
    });
  });
});