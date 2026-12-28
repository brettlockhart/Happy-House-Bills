export type SpellingVariant = "gb" | "us";

const STORAGE_KEY = "hhb-spelling-variant";

const GB_TO_US: Record<string, string> = {
  uncategorised: "uncategorized",
  categorised: "categorized",
  categorise: "categorize",
  categorising: "categorizing",
  recognised: "recognized",
  recognise: "recognize",
  recognising: "recognizing",
  organisation: "organization",
  organisations: "organizations",
  organised: "organized",
  organise: "organize",
  organising: "organizing",
  personalised: "personalized",
  personalise: "personalize",
  customised: "customized",
  customise: "customize",
  normalised: "normalized",
  normalise: "normalize",
  summarised: "summarized",
  summarise: "summarize",
  summarising: "summarizing",
  prioritised: "prioritized",
  prioritise: "prioritize",
  authorised: "authorized",
  authorise: "authorize",
  optimised: "optimized",
  optimise: "optimize",
  minimised: "minimized",
  minimise: "minimize",
  maximised: "maximized",
  maximise: "maximize",
  analysed: "analyzed",
  analyse: "analyze",
  analysing: "analyzing",
  apologised: "apologized",
  apologise: "apologize",
  realised: "realized",
  realise: "realize",
  utilised: "utilized",
  utilise: "utilize",
  serialised: "serialized",
  serialise: "serialize",
  standardised: "standardized",
  standardise: "standardize",
  specialised: "specialized",
  specialise: "specialize",
  emphasised: "emphasized",
  emphasise: "emphasize",
  cancelled: "canceled",
  cancelling: "canceling",
  travelling: "traveling",
  travelled: "traveled",
  traveller: "traveler",
  labelled: "labeled",
  labelling: "labeling",
  modelling: "modeling",
  modelled: "modeled",
  fulfilment: "fulfillment",
  fulfil: "fulfill",
  enrolment: "enrollment",
  enrol: "enroll",
  enrols: "enrolls",
  behaviour: "behavior",
  behaviours: "behaviors",
  colour: "color",
  colours: "colors",
  coloured: "colored",
  favour: "favor",
  favours: "favors",
  favourite: "favorite",
  favourites: "favorites",
  favoured: "favored",
  centre: "center",
  centres: "centers",
  licence: "license",
  licences: "licenses",
  practise: "practice",
  practised: "practiced",
  defence: "defense",
  offence: "offense",
  grey: "gray",
  programme: "program",
  programmes: "programs",
  cheque: "check",
  cheques: "checks",
  jewellery: "jewelry",
  aluminium: "aluminum",
  pyjamas: "pajamas",
  tyre: "tire",
  tyres: "tires",
  kerb: "curb",
  kerbs: "curbs",
};

const PATTERN = new RegExp(
  `\\b(${Object.keys(GB_TO_US)
    .sort((first, second) => second.length - first.length)
    .join("|")})\\b`,
  "gi",
);

export function getSpellingVariant(locale?: string): SpellingVariant {
  if (typeof localStorage !== "undefined") {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === "gb" || stored === "us") return stored;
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
  if (source.length > 1 && source === source.toUpperCase()) {
    return replacement.toUpperCase();
  }
  if (source[0] === source[0]?.toUpperCase()) {
    return `${replacement[0]?.toUpperCase() ?? ""}${replacement.slice(1)}`;
  }
  return replacement;
}

export function spellText(
  text: string,
  variant: SpellingVariant = getSpellingVariant(),
): string {
  if (!text || variant !== "us") return text;
  return text.replace(PATTERN, (match) => {
    const replacement = GB_TO_US[match.toLowerCase()];
    return replacement ? matchCase(match, replacement) : match;
  });
}

export function useSpelling() {
  const variant = getSpellingVariant();
  return {
    variant,
    isAmerican: variant === "us",
    spell: (text: string) => spellText(text, variant),
  };
}
