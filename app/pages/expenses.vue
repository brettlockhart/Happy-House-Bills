<script setup lang="ts">
import { ref } from "vue";
import { useAuth } from "~/composables/useAuth";
import { useExpenseDialog } from "~/composables/useExpenseDialog";
import AppTabs from "~/components/AppTabs.vue";
import EntryList from "~/components/EntryList.vue";

const { userId } = useAuth();
const { openEdit } = useExpenseDialog();

type FilterType = "all" | "expenses" | "settlements" | "pending";
const filterType = ref<FilterType>("all");
const tabs = [
  { id: "all", label: "All" },
  { id: "expenses", label: "Expenses" },
  { id: "settlements", label: "Settlements" },
  { id: "pending", label: "Pending" },
] as const;

function setFilterTab(value: string) {
  filterType.value = value as FilterType;
}
</script>

<template>
  <div class="hhb-page">
    <header class="hhb-page-header">
      <div class="hhb-page-header__nav">
        <h1>Expenses</h1>
      </div>
    </header>

    <AppTabs
      :model-value="filterType"
      :tabs="tabs"
      aria-label="Expense filters"
      @update:model-value="setFilterTab"
    />

    <EntryList
      v-model:filter-type="filterType"
      :current-user-id="userId ?? ''"
      hide-type-filter
      @edit="openEdit"
    />
  </div>
</template>
