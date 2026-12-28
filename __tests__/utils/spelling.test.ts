import { describe, it, expect, afterEach } from "vitest";
import {
  getSpellingVariant,
  spellText,
  useSpelling,
} from "../../app/utils/spelling";
import { useCurrency } from "../../app/composables/useCurrency";

describe("locale-aware spelling", () => {
  afterEach(() => {
    localStorage.clear();
  });

  it("uses British spelling for UK, Canadian and other non-US locales", () => {
    expect(getSpellingVariant("en-GB")).toBe("gb");
    expect(getSpellingVariant("en-CA")).toBe("gb");
    expect(getSpellingVariant("en-AU")).toBe("gb");
    expect(getSpellingVariant("fr-CA")).toBe("gb");
    expect(getSpellingVariant("en-GB")).toBe("gb");
    expect(getSpellingVariant("")).toBe("gb");
  });

  it("uses American spelling for en-US locales", () => {
    expect(getSpellingVariant("en-US")).toBe("us");
    expect(getSpellingVariant("en-us")).toBe("us");
    expect(getSpellingVariant("en-US-POSIX")).toBe("us");
  });

  it("derives the variant from the group currency when no explicit override is set", () => {
    localStorage.setItem("hhb-org-currency", "USD");
    expect(getSpellingVariant("en-GB")).toBe("us");
    localStorage.setItem("hhb-org-currency", "CAD");
    expect(getSpellingVariant("en-US")).toBe("gb");
    localStorage.removeItem("hhb-org-currency");
  });

  it("recomputes the reactive spelling variant when group currency changes", () => {
    const { setOrgCurrency } = useCurrency();
    const { variant } = useSpelling();
    localStorage.removeItem("hhb-spelling-variant");
    localStorage.setItem("hhb-org-currency", "USD");
    setOrgCurrency("USD");
    expect(variant.value).toBe("us");
    setOrgCurrency("CAD");
    expect(variant.value).toBe("gb");
  });

  it("supports a stored variant override", () => {
    localStorage.setItem("hhb-spelling-variant", "us");
    expect(getSpellingVariant("en-GB")).toBe("us");
    localStorage.setItem("hhb-spelling-variant", "gb");
    expect(getSpellingVariant("en-US")).toBe("gb");
  });

  it("leaves British copy unchanged in gb mode", () => {
    expect(spellText("Uncategorised expenses are organised by colour.", "gb")).toBe(
      "Uncategorised expenses are organised by colour.",
    );
  });

  it("converts British spellings to American while preserving case", () => {
    expect(
      spellText(
        "Uncategorised expenses need a category; auto-categorise, organised, colour, centre, cancelled, enrol, Nappies.",
        "us",
      ),
    ).toBe(
      "Uncategorized expenses need a category; auto-categorize, organized, color, center, canceled, enroll, Nappies.",
    );
    expect(spellText("CANCELLED and Categorised", "us")).toBe("CANCELED and Categorized");
  });

  it("does not corrupt words that merely contain a spelling fragment", () => {
    expect(spellText("otherwise wise promise exercise noise", "us")).toBe(
      "otherwise wise promise exercise noise",
    );
  });
});
