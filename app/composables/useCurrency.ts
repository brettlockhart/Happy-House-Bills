import { ref, watch } from "vue";

const STORAGE_KEY = "hhb-org-currency";

const CURRENCY_META: Record<string, { locale: string; name: string }> = {
  USD: { locale: "en-US", name: "US Dollar" },
  AUD: { locale: "en-AU", name: "Australian Dollar" },
  EUR: { locale: "de-DE", name: "Euro" },
  GBP: { locale: "en-GB", name: "British Pound" },
  NZD: { locale: "en-NZ", name: "NZ Dollar" },
  CAD: { locale: "en-CA", name: "Canadian Dollar" },
  JPY: { locale: "ja-JP", name: "Japanese Yen" },
  CHF: { locale: "de-CH", name: "Swiss Franc" },
  CNY: { locale: "zh-CN", name: "Chinese Yuan" },
  SGD: { locale: "en-SG", name: "Singapore Dollar" },
  HKD: { locale: "en-HK", name: "Hong Kong Dollar" },
  INR: { locale: "en-IN", name: "Indian Rupee" },
  KRW: { locale: "ko-KR", name: "South Korean Won" },
  THB: { locale: "th-TH", name: "Thai Baht" },
  IDR: { locale: "id-ID", name: "Indonesian Rupiah" },
  MYR: { locale: "ms-MY", name: "Malaysian Ringgit" },
  PHP: { locale: "en-PH", name: "Philippine Peso" },
  VND: { locale: "vi-VN", name: "Vietnamese Dong" },
  TWD: { locale: "zh-TW", name: "Taiwan Dollar" },
  PKR: { locale: "en-PK", name: "Pakistani Rupee" },
  BDT: { locale: "bn-BD", name: "Bangladeshi Taka" },
  LKR: { locale: "en-LK", name: "Sri Lankan Rupee" },
  NPR: { locale: "ne-NP", name: "Nepalese Rupee" },
  KHR: { locale: "km-KH", name: "Cambodian Riel" },
  LAK: { locale: "lo-LA", name: "Lao Kip" },
  MMK: { locale: "my-MM", name: "Myanmar Kyat" },
  MNT: { locale: "mn-MN", name: "Mongolian Tögrög" },
  FJD: { locale: "en-FJ", name: "Fijian Dollar" },
  PGK: { locale: "en-PG", name: "Papua New Guinean Kina" },
  WST: { locale: "en-WS", name: "Samoan Tala" },
  SEK: { locale: "sv-SE", name: "Swedish Krona" },
  NOK: { locale: "nb-NO", name: "Norwegian Krone" },
  DKK: { locale: "da-DK", name: "Danish Krone" },
  PLN: { locale: "pl-PL", name: "Polish Złoty" },
  CZK: { locale: "cs-CZ", name: "Czech Koruna" },
  HUF: { locale: "hu-HU", name: "Hungarian Forint" },
  RON: { locale: "ro-RO", name: "Romanian Leu" },
  BGN: { locale: "bg-BG", name: "Bulgarian Lev" },
  UAH: { locale: "uk-UA", name: "Ukrainian Hryvnia" },
  RUB: { locale: "ru-RU", name: "Russian Ruble" },
  TRY: { locale: "tr-TR", name: "Turkish Lira" },
  GEL: { locale: "ka-GE", name: "Georgian Lari" },
  AMD: { locale: "hy-AM", name: "Armenian Dram" },
  AZN: { locale: "az-AZ", name: "Azerbaijani Manat" },
  BYN: { locale: "be-BY", name: "Belarusian Ruble" },
  KZT: { locale: "kk-KZ", name: "Kazakhstani Tenge" },
  UZS: { locale: "uz-UZ", name: "Uzbekistani Som" },
  ILS: { locale: "he-IL", name: "Israeli Shekel" },
  AED: { locale: "ar-AE", name: "UAE Dirham" },
  SAR: { locale: "ar-SA", name: "Saudi Riyal" },
  QAR: { locale: "ar-QA", name: "Qatari Riyal" },
  KWD: { locale: "ar-KW", name: "Kuwaiti Dinar" },
  BHD: { locale: "ar-BH", name: "Bahraini Dinar" },
  OMR: { locale: "ar-OM", name: "Omani Rial" },
  JOD: { locale: "ar-JO", name: "Jordanian Dinar" },
  EGP: { locale: "ar-EG", name: "Egyptian Pound" },
  TND: { locale: "ar-TN", name: "Tunisian Dinar" },
  DZD: { locale: "ar-DZ", name: "Algerian Dinar" },
  MAD: { locale: "ar-MA", name: "Moroccan Dirham" },
  ZAR: { locale: "en-ZA", name: "South African Rand" },
  NGN: { locale: "en-NG", name: "Nigerian Naira" },
  KES: { locale: "sw-KE", name: "Kenyan Shilling" },
  GHS: { locale: "en-GH", name: "Ghanaian Cedi" },
  ETB: { locale: "am-ET", name: "Ethiopian Birr" },
  TZS: { locale: "sw-TZ", name: "Tanzanian Shilling" },
  UGX: { locale: "en-UG", name: "Ugandan Shilling" },
  RWF: { locale: "rw-RW", name: "Rwandan Franc" },
  AOA: { locale: "pt-AO", name: "Angolan Kwanza" },
  MZN: { locale: "pt-MZ", name: "Mozambican Metical" },
  MUR: { locale: "en-MU", name: "Mauritian Rupee" },
  SCR: { locale: "en-SC", name: "Seychellois Rupee" },
  ZWG: { locale: "en-ZW", name: "Zimbabwean Gold" },
  BRL: { locale: "pt-BR", name: "Brazilian Real" },
  MXN: { locale: "es-MX", name: "Mexican Peso" },
  ARS: { locale: "es-AR", name: "Argentine Peso" },
  COP: { locale: "es-CO", name: "Colombian Peso" },
  CLP: { locale: "es-CL", name: "Chilean Peso" },
  PEN: { locale: "es-PE", name: "Peruvian Sol" },
  UYU: { locale: "es-UY", name: "Uruguayan Peso" },
  VES: { locale: "es-VE", name: "Venezuelan Bolívar" },
  DOP: { locale: "es-DO", name: "Dominican Peso" },
  GTQ: { locale: "es-GT", name: "Guatemalan Quetzal" },
  CRC: { locale: "es-CR", name: "Costa Rican Colón" },
  PYG: { locale: "es-PY", name: "Paraguayan Guaraní" },
  BOB: { locale: "es-BO", name: "Bolivian Boliviano" },
  HNL: { locale: "es-HN", name: "Honduran Lempira" },
  JMD: { locale: "en-JM", name: "Jamaican Dollar" },
  TTD: { locale: "en-TT", name: "Trinidad Dollar" },
  BBD: { locale: "en-BB", name: "Barbadian Dollar" },
  BSD: { locale: "en-BS", name: "Bahamian Dollar" },
  BZD: { locale: "en-BZ", name: "Belize Dollar" },
  XOF: { locale: "fr-SN", name: "West African CFA Franc" },
  XAF: { locale: "fr-CM", name: "Central African CFA Franc" },
  XCD: { locale: "en-GD", name: "East Caribbean Dollar" },
  XPF: { locale: "fr-PF", name: "CFP Franc" },
  GIP: { locale: "en-GI", name: "Gibraltar Pound" },
  FKP: { locale: "en-FK", name: "Falkland Islands Pound" },
  SHP: { locale: "en-SH", name: "Saint Helena Pound" },
  TVD: { locale: "en-TV", name: "Tuvaluan Dollar" },
};

const CURRENCIES = Object.keys(CURRENCY_META).sort();

function detectCurrencyFromLocale(): string {
  try {
    const locale = navigator.language || navigator.languages?.[0] || "en-US";
    // Map locale to currency — covers major regions
    const LOCALE_TO_CURRENCY: Record<string, string> = {
      "en-AU": "AUD", "en-NZ": "NZD", "en-GB": "GBP", "en-CA": "CAD",
      "en-US": "USD", "en-EU": "EUR", "en-IE": "EUR", "en-DE": "EUR",
      "en-FR": "EUR", "en-ES": "EUR", "en-IT": "EUR", "en-NL": "EUR",
      "en-AT": "EUR", "en-BE": "EUR", "en-FI": "EUR", "en-GR": "EUR",
      "en-PT": "EUR", "en-SK": "EUR", "en-SI": "EUR", "en-LU": "EUR",
      "de-DE": "EUR", "de-AT": "EUR", "fr-FR": "EUR", "fr-BE": "EUR",
      "es-ES": "EUR", "it-IT": "EUR", "nl-NL": "EUR", "fi-FI": "EUR",
      "el-GR": "EUR", "pt-PT": "EUR", "sk-SK": "EUR", "sl-SI": "EUR",
      "lu-LU": "EUR", "en-JP": "JPY", "ja-JP": "JPY",
      "en-IN": "INR", "hi-IN": "INR",
      "en-CN": "CNY", "zh-CN": "CNY", "zh-HK": "HKD", "zh-TW": "TWD",
      "en-SG": "SGD", "en-HK": "HKD", "en-KR": "KRW", "ko-KR": "KRW",
      "en-TH": "THB", "th-TH": "THB", "en-ID": "IDR", "id-ID": "IDR",
      "en-MY": "MYR", "ms-MY": "MYR", "en-PH": "PHP", "fil-PH": "PHP",
      "en-VN": "VND", "vi-VN": "VND", "en-PK": "PKR", "ur-PK": "PKR",
      "en-BD": "BDT", "bn-BD": "BDT", "en-LK": "LKR", "si-LK": "LKR",
      "en-IL": "ILS", "he-IL": "ILS", "en-AE": "AED", "ar-AE": "AED",
      "en-SA": "SAR", "ar-SA": "SAR", "en-QA": "QAR", "ar-QA": "QAR",
      "en-KW": "KWD", "ar-KW": "KWD", "en-BH": "BHD", "ar-BH": "BHD",
      "en-OM": "OMR", "ar-OM": "OMR", "en-JO": "JOD", "ar-JO": "JOD",
      "en-EG": "EGP", "ar-EG": "EGP", "en-ZA": "ZAR", "af-ZA": "ZAR",
      "en-NG": "NGN", "en-KE": "KES", "sw-KE": "KES", "en-GH": "GHS",
      "en-BR": "BRL", "pt-BR": "BRL", "en-MX": "MXN", "es-MX": "MXN",
      "en-AR": "ARS", "es-AR": "ARS", "en-CO": "COP", "es-CO": "COP",
      "en-CL": "CLP", "es-CL": "CLP", "en-PE": "PEN", "es-PE": "PEN",
      "en-UY": "UYU", "es-UY": "UYU", "en-VE": "VES", "es-VE": "VES",
      "en-DO": "DOP", "es-DO": "DOP", "en-GT": "GTQ", "es-GT": "GTQ",
      "en-CR": "CRC", "es-CR": "CRC", "en-PY": "PYG", "es-PY": "PYG",
      "en-BO": "BOB", "es-BO": "BOB", "en-HN": "HNL", "es-HN": "HNL",
      "en-JM": "JMD", "en-TT": "TTD", "en-BS": "BSD", "en-BZ": "BZD",
      "en-CH": "CHF", "de-CH": "CHF", "fr-CH": "CHF", "it-CH": "CHF",
      "en-SE": "SEK", "sv-SE": "SEK", "en-NO": "NOK", "nb-NO": "NOK",
      "nn-NO": "NOK", "en-DK": "DKK", "da-DK": "DKK",
      "en-PL": "PLN", "pl-PL": "PLN", "en-CZ": "CZK", "cs-CZ": "CZK",
      "en-HU": "HUF", "hu-HU": "HUF", "en-RO": "RON", "ro-RO": "RON",
      "en-BG": "BGN", "bg-BG": "BGN", "en-UA": "UAH", "uk-UA": "UAH",
      "en-RU": "RUB", "ru-RU": "RUB", "en-TR": "TRY", "tr-TR": "TRY",
      "en-GE": "GEL", "ka-GE": "GEL", "en-AM": "AMD", "hy-AM": "AMD",
      "en-AZ": "AZN", "az-AZ": "AZN", "en-BY": "BYN", "be-BY": "BYN",
      "en-KZ": "KZT", "kk-KZ": "KZT", "en-UZ": "UZS", "uz-UZ": "UZS",
      "en-AU": "AUD", "en-NZ": "NZD", "en-FJ": "FJD", "en-PG": "PGK",
      "en-WS": "WST", "en-MO": "MNT", "mn-MN": "MNT",
      "en-KH": "KHR", "km-KH": "KHR", "en-LA": "LAK", "lo-LA": "LAK",
      "en-MM": "MMK", "my-MM": "MMK", "en-ET": "ETB", "am-ET": "ETB",
      "en-TZ": "TZS", "sw-TZ": "TZS", "en-UG": "UGX", "en-RW": "RWF",
      "en-AO": "AOA", "en-MZ": "MZN", "en-MU": "MUR", "en-SC": "SCR",
      "en-DZ": "DZD", "ar-DZ": "DZD", "en-MA": "MAD", "ar-MA": "MAD",
      "en-TN": "TND", "ar-TN": "TND",
    };
    const result = LOCALE_TO_CURRENCY[locale];
    if (result && CURRENCIES.includes(result)) return result;
    // Try just the language part
    const langPart = locale.split("-")[0];
    if (langPart === "en" && locale.includes("CA")) return "CAD";
    if (langPart === "en" && locale.includes("AU")) return "AUD";
    if (langPart === "en" && locale.includes("NZ")) return "NZD";
    if (langPart === "en" && locale.includes("GB")) return "GBP";
  } catch { /* locale detection unavailable */ }
  return "USD";
}

const orgCurrency = ref<string>(
  typeof localStorage !== "undefined"
    ? (localStorage.getItem(STORAGE_KEY) || detectCurrencyFromLocale())
    : "USD",
);

watch(orgCurrency, (val) => {
  if (typeof localStorage !== "undefined") {
    localStorage.setItem(STORAGE_KEY, val);
  }
});

export function useCurrency() {
  return {
    orgCurrency,
    setOrgCurrency: (c: string) => { orgCurrency.value = c; },
    currencies: CURRENCIES,
    currencyMeta: CURRENCY_META,
  };
}

/**
 * Format a monetary amount using the group's currency and its native locale.
 *
 * Uses Intl.NumberFormat with style: "currency" so that:
 * - Digit grouping is locale-correct (Indian lakh/crore, Swiss apostrophe, European NBSP, etc.)
 * - Decimal places match the currency (0 for JPY/KRW/VND, 3 for KWD/BHD, 2 for most)
 * - Symbol placement is correct (prefix $, suffix €, etc.)
 * - RTL currencies (Arabic/Persian) are handled by Intl
 *
 * For RTL currencies, the result should be wrapped in <bdi> in HTML to prevent
 * the symbol from jumping in mixed-direction layouts.
 */
export function formatCurrencyAmount(
  amount: number,
  currency: string = orgCurrency.value,
): string {
  if (!Number.isFinite(amount)) amount = 0;
  const meta = CURRENCY_META[currency];
  const locale = meta?.locale ?? "en-US";
  try {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency,
    }).format(amount);
  } catch {
    // Invalid currency code or unsupported locale. Fall back to plain formatting.
    const formatted = new Intl.NumberFormat("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(Math.abs(amount));
    return amount < 0 ? `-${currency} ${formatted}` : `${currency} ${formatted}`;
  }
}
