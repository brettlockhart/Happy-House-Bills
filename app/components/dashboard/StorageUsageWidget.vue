<script setup lang="ts">
import { computed } from "vue";
import { useConvexQuery } from "convex-vue";
import { api } from "~~/convex/_generated/api";
import { useAuth } from "~/composables/useAuth";
import Icon from "~/components/Icon.vue";

const { orgId } = useAuth();
const storageQuery = useConvexQuery(api.functions.orgs.getStorageUsage, () => ({
  orgId: orgId?.value ?? "",
  bypass: import.meta.dev,
}));

const isLoading = computed(() => storageQuery.isPending.value);
const errorMessage = computed(() => storageQuery.error.value?.message ?? null);

const usage = computed(() => {
  const data = storageQuery.data.value as
    | { usedBytes?: number; quotaBytes?: number; percent?: number }
    | null
    | undefined;
  const usedBytes = data?.usedBytes ?? 0;
  const quotaBytes = data?.quotaBytes ?? 0;
  const percent = data?.percent ?? 0;
  const usedMb = Math.round(usedBytes / (1024 * 1024));
  const quotaMb = Math.round(quotaBytes / (1024 * 1024));
  return {
    usedBytes,
    quotaBytes,
    percent: Math.max(0, Math.min(100, percent)),
    label: quotaBytes > 0 ? `${usedMb} MB of ${quotaMb} MB used` : "Storage quota unavailable",
  };
});
</script>

<template>
  <article class="hhb-card hhb-card--pad dashboard-card" :aria-busy="isLoading">
    <h2 class="dashboard-card__label">Storage usage</h2>
    <div class="dashboard-card__body">
      <p v-if="isLoading" class="dashboard-card__loading">Loading storage usage…</p>
      <div v-else-if="errorMessage" class="dashboard-widget-empty">
        <p class="dashboard-widget-empty__title">Unable to load storage usage</p>
        <p>Please try again in a moment.</p>
      </div>
      <template v-else>
        <p class="dashboard-card__value">{{ usage.percent }}% used</p>
        <div class="hhb-progress dashboard-card__progress">
          <div class="hhb-progress-fill" :style="{ width: `${usage.percent}%` }" />
        </div>
        <p class="dashboard-card__hint">{{ usage.label }}</p>
      </template>
    </div>
    <NuxtLink to="/settings" class="dashboard-card__link">
      Manage storage <Icon name="arrow-right" :size="14" />
    </NuxtLink>
  </article>
</template>
