import { computed, ref, type ComputedRef } from "vue";
import { useCurrency } from "~/composables/useCurrency";

export type SpellingVariant = "gb" | "us";

const STORAGE_KEY = "hhb-spelling-variant";
const CURRENCY_KEY = "hhb-org-currency";

const GB_TO_US: Record<string, string> = {
  uncategorised: "uncategorized", categorised: "categorized", categorise: "categorize",
  categorising: "categorizing", recognised: "recognized", recognise: "recognize",
  recognising: "recognizing", organisation: "organization", organisations: "organizations",
  organised: "organized", organise: "organize", organising: "organizing",
  personalised: "personalized", personalise: "personalize", customised: "customized",
  customise: "customize", normalised: "normalized", normalise: "normalize",
  summarised: "summarized", summarise: "summarize", summarising: "summarizing",
  prioritised: "prioritized", prioritise: "prioritize", authorised: "authorized",
  authorise: "authorize", optimised: "optimized", optimise: "optimize",
  minimised: "minimized", minimise: "minimize", maximised: "maximized",
  maximise: "maximize", analysed: "analyzed", analyse: "analyze", analysing: "analyzing",
  apologised: "apologized", apologise: "apologize", realised: "realized", realise: "realize",
  utilised: "utilized", utilise: "utilize", serialised: "serialized", serialise: "serialize",
  standardised: "standardized", standardise: "standardize", specialised: "specialized",
  specialise: "specialize", emphasised: "emphasized", emphasise: "emphasize",
  cancelled: "canceled", cancelling: "canceling", travelling: "traveling",
  travelled: "traveled", traveller: "traveler", labelled: "labeled", labelling: "labeling",
  modelling: "modeling", modelled: "modeled", fulfilment: "fulfillment", fulfil: "fulfill",
  enrolment: "enrollment", enrol: "enroll", enrols: "enrolls", behaviour: "behavior",
  behaviours: "behaviors", colour: "color", colours: "colors", coloured: "colored",
  favour: "favor", favours: "favors", favourite: "favorite", favourites: "favorites",
  favoured: "favored", centre: "center", centres: "centers", licence: "license",
  licences: "licenses", practise: "practice", practised: "practiced", defence: "defense",
  offence: "offense", grey: "gray", programme: "program", programmes: "programs",
  cheque: "check", cheques: "checks", jewellery: "jewelry", aluminium: "aluminum",
  pyjamas: "pajamas", tyre: "tire", tyres: "tires", kerb: "curb", kerbs: "curbs",
};

const PATTERN = new RegExp(
  `\\b(${Object.keys(GB_TO_US).sort((first, second) => second.length - first.length).join("|")})\\b`,
  "gi",
);

const storedOverride = ref<SpellingVariant | null>(readStoredOverride());

function readStoredOverride(): SpellingVariant | null {
  if (typeof localStorage === "undefined") return null;
  const stored = localStorage.getItem(STORAGE_KEY);
  return stored === "gb" || stored === "us" ? stored : null;
}

export function getSpellingVariant(locale?: string, currencyOverride?: string): SpellingVariant {
  if (typeof localStorage !== "undefined") {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === "gb" || stored === "us") return stored;
  }
  if (currencyOverride !== undefined || typeof localStorage !== "undefined") {
    const currency = (currencyOverride ?? localStorage.getItem(CURRENCY_KEY))?.trim().toUpperCase();
    if (currency === "USD") return "us";
    if (currency && ["CAD", "GBP", "AUD", "NZD"].includes(currency)) return "gb";
  }
  const detected =
    locale ??
    (typeof navigator !== "undefined"
      ? navigator.language || navigator.languages?.[0] || ""
      : "");
  const normalized = detected.trim().toLowerCase();
  if (normalized === "en-us" || normalized.startsWith("en-us-")) return "us";
  return "gb";
}

function matchCase(source: string, replacement: string): string {
  if (source.length > 1 && source === source.toUpperCase()) return replacement.toUpperCase();
  if (source[0] === source[0]?.toUpperCase()) {
    return `${replacement[0]?.toUpperCase() ?? ""}${replacement.slice(1)}`;
  }
  return replacement;
}

export function spellText(text: string, variant: SpellingVariant = getSpellingVariant()): string {
  if (!text || variant !== "us") return text;
  return text.replace(PATTERN, (match) => {
    const replacement = GB_TO_US[match.toLowerCase()];
    return replacement ? matchCase(match, replacement) : match;
  });
}

export function setSpellingVariant(variant: SpellingVariant | null): void {
  if (typeof localStorage === "undefined") return;
  if (variant) localStorage.setItem(STORAGE_KEY, variant);
  else localStorage.removeItem(STORAGE_KEY);
  storedOverride.value = variant;
}

export function useSpelling(): {
  variant: ComputedRef<SpellingVariant>;
  isAmerican: ComputedRef<boolean>;
  spell: (text: string) => string;
  setVariant: (variant: SpellingVariant | null) => void;
} {
  const { orgCurrency } = useCurrency();
  const variant = computed<SpellingVariant>(() =>
    storedOverride.value ?? getSpellingVariant(undefined, orgCurrency.value),
  );
  return {
    variant,
    isAmerican: computed(() => variant.value === "us"),
    spell: (text: string) => spellText(text, variant.value),
    setVariant: setSpellingVariant,
  };
}
