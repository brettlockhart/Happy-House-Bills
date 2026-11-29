import { ref, watch } from "vue";

export type DateFormat = "dd/mm/yyyy" | "mm/dd/yyyy" | "yyyy-mm-dd" | "dd-mm-yyyy" | "dd.mm.yyyy" | "dd mmm yyyy" | "mmm dd, yyyy";

const STORAGE_KEY = "hhb-date-format";

const VALID_FORMATS: DateFormat[] = [
  "dd/mm/yyyy",
  "mm/dd/yyyy",
  "yyyy-mm-dd",
  "dd-mm-yyyy",
  "dd.mm.yyyy",
  "dd mmm yyyy",
  "mmm dd, yyyy",
];

function loadFormat(): DateFormat {
  if (typeof localStorage === "undefined") return "dd mmm yyyy";
  const stored = localStorage.getItem(STORAGE_KEY) as DateFormat | null;
  if (stored && VALID_FORMATS.includes(stored)) return stored;
  // Default to a format showing the month name — makes day/month swap errors
  // obvious at a glance ("25 Dec" can't be confused with "Dec 25" the way "25/12" can).
  return "dd mmm yyyy";
}

export const dateFormat = ref<DateFormat>(loadFormat());

watch(dateFormat, (val) => {
  if (typeof localStorage !== "undefined") {
    localStorage.setItem(STORAGE_KEY, val);
  }
});

export function useDateFormat() {
  return {
    format: dateFormat,
    setFormat: (f: DateFormat) => { dateFormat.value = f; },
    availableFormats: VALID_FORMATS,
  };
}

export function formatDatePreference(date: string | number, format?: DateFormat): string {
  const d = typeof date === "number" ? new Date(date) : new Date(date);
  if (isNaN(d.getTime())) return "Invalid date";
  const fmt = format ?? dateFormat.value;
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const yyyy = String(d.getFullYear());
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const monthsFull = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const mmm = months[d.getMonth()]!;
  const mmmFull = monthsFull[d.getMonth()]!;
  switch (fmt) {
    case "dd/mm/yyyy": return `${dd}/${mm}/${yyyy}`;
    case "mm/dd/yyyy": return `${mm}/${dd}/${yyyy}`;
    case "yyyy-mm-dd": return `${yyyy}-${mm}-${dd}`;
    case "dd-mm-yyyy": return `${dd}-${mm}-${yyyy}`;
    case "dd.mm.yyyy": return `${dd}.${mm}.${yyyy}`;
    case "dd mmm yyyy": return `${dd} ${mmm} ${yyyy}`;
    case "mmm dd, yyyy": return `${mmmFull} ${d.getDate()}, ${yyyy}`;
    default: return `${mm}/${dd}/${yyyy}`;
  }
}

export function isValidReceiptDate(dateStr: string): { valid: boolean; warning?: string } {
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return { valid: false, warning: "Invalid date" };
  const now = new Date();
  const futureLimit = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  const pastLimit = new Date(now.getFullYear() - 2, 0, 1);
  if (d > futureLimit) return { valid: true, warning: "Date is in the future — please verify" };
  if (d < pastLimit) return { valid: true, warning: "Date is over 2 years old — please verify" };
  return { valid: true };
}

/**
 * Returns true if the ISO date could result from an ambiguous day/month swap.
 * Only relevant for dates where day ≤ 12 (since day >12 is unambiguous).
 * Checks whether swapping day and month would produce a different valid date
 * that is also "recent" (within 2 years), meaning the AI could have plausibly
 * picked the wrong interpretation.
 */
export function isAmbiguousDate(dateStr: string): boolean {
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return false;
  const day = d.getDate();
  if (day > 12) return false; // day is unambiguous
  const month = d.getMonth() + 1;
  if (month === day) return false; // swapping gives the same date
  // Would swapping day and month produce a valid date?
  const swapped = new Date(d.getFullYear(), day - 1, month);
  if (isNaN(swapped.getTime())) return false; // invalid date after swap (e.g. swapped month=30)
  // Is the swapped date also plausibly recent (within 2 years)?
  const now = new Date();
  const twoYearsAgo = new Date(now.getFullYear() - 2, now.getMonth(), now.getDate());
  const twoYearsAhead = new Date(now.getFullYear() + 2, now.getMonth(), now.getDate());
  return swapped >= twoYearsAgo && swapped <= twoYearsAhead;
}
