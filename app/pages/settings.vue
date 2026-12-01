<script setup lang="ts">
import { ref, computed, watch } from "vue";
import { useConvexQuery, useConvexMutation } from "convex-vue";
import { api } from "~~/convex/_generated/api";
import { useCurrency } from "~/composables/useCurrency";

const { orgCurrency, setOrgCurrency, currencies, currencyMeta } = useCurrency();
const bypass = import.meta.dev;

const orgDetails = useConvexQuery(api.functions.orgs.getOrgDetails, () => ({ bypass }));
const orgName = ref("");
const savingName = ref(false);
const nameError = ref<string | null>(null);
const nameSaved = ref(false);

watch(() => orgDetails.data.value, (val) => {
  if (val && typeof val === "object" && "name" in val) {
    orgName.value = (val as { name: string }).name;
  }
}, { immediate: true });

const renameMutation = useConvexMutation(api.functions.orgs.renameOrg);
const currencyMutation = useConvexMutation(api.functions.orgs.updateBaseCurrency);

async function handleRename() {
  if (!orgName.value.trim()) return;
  savingName.value = true;
  nameError.value = null;
  nameSaved.value = false;
  try {
    await renameMutation.mutate({ name: orgName.value.trim(), bypass });
    nameSaved.value = true;
    setTimeout(() => { nameSaved.value = false; }, 2000);
  } catch (e: unknown) {
    nameError.value = (e as Error)?.message || "Failed to rename household";
  } finally {
    savingName.value = false;
  }
}

async function handleCurrencyChange(newCurrency: string) {
  try {
    await currencyMutation.mutate({ baseCurrency: newCurrency, bypass });
    setOrgCurrency(newCurrency);
  } catch {
    // Revert on error
  }
}

const currentCurrency = computed(() => orgCurrency.value);
</script>

<template>
  <div class="hhb-page">
    <header class="hhb-page-header">
      <div class="hhb-page-header__nav">
        <NuxtLink to="/" class="hhb-back-link">&larr; Dashboard</NuxtLink>
        <h1>Settings</h1>
      </div>
    </header>

    <div class="settings-sections">
      <!-- Household -->
      <section class="settings-section">
        <h2 class="settings-section__title">Household</h2>
        <div class="hhb-field">
          <label class="hhb-label" for="household-name">Household name</label>
          <div class="settings-row">
            <input
              id="household-name"
              v-model="orgName"
              class="hhb-input"
              type="text"
              maxlength="100"
              :disabled="savingName"
              @keyup.enter="handleRename"
            >
            <button
              class="hhb-btn hhb-btn--primary"
              :disabled="savingName || !orgName.trim()"
              @click="handleRename"
            >
              {{ savingName ? "Saving..." : "Save" }}
            </button>
          </div>
          <p v-if="nameSaved" class="settings-saved">Saved!</p>
          <p v-if="nameError" class="settings-error">{{ nameError }}</p>
        </div>
      </section>

      <!-- Currency -->
      <section class="settings-section">
        <h2 class="settings-section__title">Currency</h2>
        <div class="hhb-field">
          <label class="hhb-label" for="currency-select">Household currency</label>
          <select
            id="currency-select"
            :value="currentCurrency"
            class="hhb-input settings-currency-select"
            @change="handleCurrencyChange(($event.target as HTMLSelectElement).value)"
          >
            <option v-for="cur in currencies" :key="cur" :value="cur">
              {{ cur }} {{ currencyMeta[cur]?.name }}
            </option>
          </select>
          <p class="hhb-hint">
            All amounts are displayed in this currency. Each partner sees the same currency.
          </p>
        </div>
      </section>
    </div>
  </div>
</template>

<style scoped>
.hhb-page {
  max-width: 600px;
  margin: 0 auto;
  padding: var(--hhb-space-4);
}

.hhb-page-header {
  padding: var(--hhb-space-4);
  border-bottom: 1px solid var(--hhb-color-border);
  margin-bottom: var(--hhb-space-6);
}

.hhb-page-header__nav {
  display: flex;
  align-items: center;
  gap: var(--hhb-space-4);
}

.hhb-page-header__nav h1 {
  margin: 0;
}

.hhb-back-link {
  font-size: var(--hhb-text-sm);
  color: var(--hhb-color-text-secondary);
  text-decoration: none;
  white-space: nowrap;
}

.hhb-back-link:hover {
  color: var(--hhb-color-primary);
}

.settings-sections {
  display: flex;
  flex-direction: column;
  gap: var(--hhb-space-6);
}

.settings-section {
  padding: var(--hhb-space-5);
  background: var(--hhb-color-bg-elevated);
  border: 1px solid var(--hhb-color-border);
  border-radius: var(--hhb-radius);
}

.settings-section__title {
  font-size: var(--hhb-text-lg);
  font-weight: var(--hhb-font-semibold);
  margin: 0 0 var(--hhb-space-4);
}

.settings-row {
  display: flex;
  gap: var(--hhb-space-2);
  align-items: center;
}

.settings-row .hhb-input {
  flex: 1;
}

.settings-currency-select {
  width: 100%;
}

.settings-saved {
  font-size: var(--hhb-text-sm);
  color: var(--hhb-color-success);
  margin-top: var(--hhb-space-1);
}

.settings-error {
  font-size: var(--hhb-text-sm);
  color: var(--hhb-color-error);
  margin-top: var(--hhb-space-1);
}
</style>