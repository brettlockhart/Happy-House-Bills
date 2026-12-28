import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useConvexQuery } from "convex-vue";
import { api } from "~~/convex/_generated/api";
import { applyAccentToDocument, normalizeAccentColor } from "~/utils/accent";

const ACTIVE_HOUSEHOLD_KEY = "tallyduo-active-household";
const LAST_ACCENT_KEY = "hhb-accent-last";

function cacheKey(orgId: string | null): string {
  return orgId ? `hhb-accent-${orgId}` : LAST_ACCENT_KEY;
}

interface AccentThemeData {
  orgId?: string;
  effectiveAccentColor?: string | null;
}

export function useAccentTheme() {
  const activeOrgId = ref<string | null>(
    typeof localStorage !== "undefined" ? localStorage.getItem(ACTIVE_HOUSEHOLD_KEY) : null,
  );
  const bypass = import.meta.dev;
  const themeQuery = useConvexQuery(api.functions.orgs.getActiveAccentTheme, () => ({
    orgId: activeOrgId.value ?? undefined,
    bypass,
  }));
  const themeData = computed(
    () => (themeQuery.data.value as AccentThemeData | undefined) ?? null,
  );
  const effectiveAccent = computed(() =>
    normalizeAccentColor(themeData.value?.effectiveAccentColor ?? null),
  );

  if (typeof localStorage !== "undefined") {
    const cached = localStorage.getItem(cacheKey(activeOrgId.value));
    if (cached) applyAccentToDocument(cached);
  }

  watch([effectiveAccent, themeData], () => {
    applyAccentToDocument(effectiveAccent.value);
    if (typeof localStorage !== "undefined") {
      const orgId = themeData.value?.orgId ?? activeOrgId.value;
      if (effectiveAccent.value) {
        localStorage.setItem(cacheKey(orgId), effectiveAccent.value);
        localStorage.setItem(LAST_ACCENT_KEY, effectiveAccent.value);
      } else if (orgId) {
        localStorage.removeItem(cacheKey(orgId));
      }
    }
  });

  function handleStorage(event: StorageEvent) {
    if (event.key !== ACTIVE_HOUSEHOLD_KEY) return;
    activeOrgId.value = event.newValue;
    if (typeof localStorage !== "undefined" && event.newValue) {
      const cached = localStorage.getItem(cacheKey(event.newValue));
      applyAccentToDocument(cached);
    }
  }

  onMounted(() => {
    if (typeof window !== "undefined") {
      window.addEventListener("storage", handleStorage);
    }
  });

  onBeforeUnmount(() => {
    if (typeof window !== "undefined") {
      window.removeEventListener("storage", handleStorage);
    }
  });

  return { activeOrgId, effectiveAccent };
}
