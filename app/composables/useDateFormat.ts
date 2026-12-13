import { ref, watch } from "vue";
import { useConvexQuery, useConvexMutation } from "convex-vue";
import { api } from "~~/convex/_generated/api";

export type DateFormat = "dd/mm/yyyy" | "mm/dd/yyyy" | "yyyy-mm-dd" | "dd-mm-yyyy" | "dd.mm.yyyy" | "dd mmm yyyy" | "mmm dd, yyyy";

const STORAGE_KEY = "hhb-date-format";
const ACTIVE_HOUSEHOLD_KEY = "tallyduo-active-household";

const VALID_FORMATS: DateFormat[] = [
  "dd/mm/yyyy",
  "mm/dd/yyyy",
  "yyyy-mm-dd",
  "dd-mm-yyyy",
  "dd.mm.yyyy",
  "dd mmm yyyy",
  "mmm dd, yyyy",
];

function loadFormatFromStorage(): DateFormat {
  if (typeof localStorage === "undefined") return "dd mmm yyyy";
  const stored = localStorage.getItem(STORAGE_KEY) as DateFormat | null;
  if (stored && VALID_FORMATS.includes(stored)) return stored;
  return "dd mmm yyyy";
}

function getActiveOrgId(): string | null {
  if (typeof localStorage === "undefined") return null;
  return localStorage.getItem(ACTIVE_HOUSEHOLD_KEY);
}

export const dateFormat = ref<DateFormat>(loadFormatFromStorage());

export function useDateFormat() {
  const orgId = ref(getActiveOrgId());
  const bypass = import.meta.dev;

  if (typeof window !== "undefined") {
    window.addEventListener("storage", (e: StorageEvent) => {
      if (e.key === ACTIVE_HOUSEHOLD_KEY) {
        orgId.value = e.newValue;
      }
    });
  }

  const prefsQuery = useConvexQuery(
    api.functions.orgs.getMyMembershipPreferences,
    () => ({ orgId: orgId.value ?? "", bypass }),
  );
  const updatePrefsMutation = useConvexMutation(api.functions.orgs.updateMyMembershipPreferences);

  watch(
    () => prefsQuery.data.value,
    (val) => {
      if (val && typeof val === "object" && "dateFormat" in val) {
        const dbFormat = (val as { dateFormat?: string }).dateFormat;
        if (dbFormat && VALID_FORMATS.includes(dbFormat as DateFormat)) {
          dateFormat.value = dbFormat as DateFormat;
          if (typeof localStorage !== "undefined") {
            localStorage.setItem(STORAGE_KEY, dbFormat);
          }
        }
      }
    },
    { immediate: true },
  );

  async function setFormat(f: DateFormat) {
    dateFormat.value = f;
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(STORAGE_KEY, f);
    }
    if (orgId.value) {
      try {
        await updatePrefsMutation.mutate({ orgId: orgId.value, dateFormat: f, bypass });
      } catch {
        // Backend save failed — localStorage still holds the value; user can retry
      }
    }
  }

  return {
    format: dateFormat,
    setFormat,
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

export function isAmbiguousDate(dateStr: string): boolean {
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return false;
  const day = d.getDate();
  if (day > 12) return false;
  const month = d.getMonth() + 1;
  if (month === day) return false;
  const swapped = new Date(d.getFullYear(), day - 1, month);
  if (isNaN(swapped.getTime())) return false;
  const now = new Date();
  const twoYearsAgo = new Date(now.getFullYear() - 2, now.getMonth(), now.getDate());
  const twoYearsAhead = new Date(now.getFullYear() + 2, now.getMonth(), now.getDate());
  return swapped >= twoYearsAgo && swapped <= twoYearsAhead;
}