<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useAuth } from "~/composables/useAuth";
import { useExpenseDialog } from "~/composables/useExpenseDialog";
import { useBalance, usePendingExpenses } from "~/composables/useExpenses";
import { useSettlements } from "~/composables/useSettlements";
import { useMembers } from "~/composables/useTeams";
import { formatCurrencyAmount } from "~/composables/useCurrency";
import AppTabs from "~/components/AppTabs.vue";
import EntryList from "~/components/EntryList.vue";
import Icon from "~/components/Icon.vue";
import SettleUpModal from "~/components/SettleUpModal.vue";

type FilterType = "all" | "expenses" | "settlements" | "pending";
const FILTER_TYPES: readonly FilterType[] = ["all", "expenses", "settlements", "pending"];

function parseFilter(value: unknown): FilterType {
  const raw = Array.isArray(value) ? value[0] : value;
  return typeof raw === "string" && (FILTER_TYPES as readonly string[]).includes(raw)
    ? (raw as FilterType)
    : "all";
}

function parseSettleRequest(value: unknown): boolean {
  const raw = Array.isArray(value) ? value[0] : value;
  return raw === "1" || raw === "true";
}

const route = useRoute();
const router = useRouter();
const { userId, orgId } = useAuth();
const { openEdit } = useExpenseDialog();
const { balance } = useBalance();
const { data: pendingExpenses } = usePendingExpenses();
const { data: members } = useMembers();
const { createSettlement } = useSettlements();

const filterType = ref<FilterType>(parseFilter(route.query.filter));
const tabs = [
  { id: "all", label: "All" },
  { id: "expenses", label: "Expenses" },
  { id: "settlements", label: "Settlements" },
  { id: "pending", label: "Pending" },
] as const;

const pendingApprovalCount = computed(() => (pendingExpenses.value || []).length);

const partnerUserId = computed(() => {
  const other = (members.value || []).find((member) => member.userId !== userId.value);
  return other?.userId ?? "";
});

const balanceText = computed(() => {
  const bal = balance.value;
  if (Math.abs(bal) < 0.01) return "You're all settled up!";
  if (bal > 0) return `You owe ${formatCurrencyAmount(Math.abs(bal))}`;
  return `You are owed ${formatCurrencyAmount(Math.abs(bal))}`;
});

const balanceClass = computed(() => {
  const bal = balance.value;
  if (Math.abs(bal) < 0.01) return "hhb-balance-banner--settled";
  return bal > 0 ? "hhb-balance-banner--owe" : "hhb-balance-banner--owed";
});

const isSettleModalOpen = ref(parseSettleRequest(route.query.settle));

function closeSettleModal() {
  isSettleModalOpen.value = false;
  if (route.query.settle === undefined) return;
  const query = { ...route.query };
  delete query.settle;
  void router.replace({ query });
}

watch(
  () => route.query.settle,
  (value) => {
    if (parseSettleRequest(value)) isSettleModalOpen.value = true;
  },
);

function setFilterTab(value: string) {
  filterType.value = parseFilter(value);
}

function focusPendingApprovals() {
  filterType.value = "pending";
}

watch(filterType, (value) => {
  const current = parseFilter(route.query.filter);
  if (current === value) return;
  const query = { ...route.query };
  if (value === "all") delete query.filter;
  else query.filter = value;
  void router.replace({ query });
});

watch(
  () => route.query.filter,
  (value) => {
    const next = parseFilter(value);
    if (next !== filterType.value) filterType.value = next;
  },
);

async function handleSettleSubmit(settlement: {
  amount: number;
  fromUser: string;
  toUser: string;
}) {
  if (!orgId.value) return;
  await createSettlement({
    ...settlement,
    date: new Date().toISOString(),
  });
  closeSettleModal();
}
</script>

<template>
  <div class="hhb-page">
    <header class="hhb-page-header">
      <div class="hhb-page-header__nav">
        <h1>Expenses</h1>
      </div>
    </header>

    <div class="hhb-balance-banner" :class="balanceClass">
      <span class="hhb-balance-banner__text">{{ balanceText }}</span>
      <button
        v-if="Math.abs(balance) > 0.01"
        type="button"
        class="hhb-btn hhb-btn--primary hhb-btn--sm"
        @click="isSettleModalOpen = true"
      >
        Settle Up
      </button>
    </div>

    <div
      v-if="pendingApprovalCount > 0 && filterType !== 'pending'"
      class="hhb-pending-banner"
      role="status"
    >
      <span class="hhb-pending-banner__icon" aria-hidden="true">
        <Icon name="hourglass" :size="16" />
      </span>
      <span class="hhb-pending-banner__text">
        {{ pendingApprovalCount }} expense{{ pendingApprovalCount > 1 ? "s" : "" }} awaiting your approval
      </span>
      <button
        type="button"
        class="hhb-btn hhb-btn--primary hhb-btn--sm"
        @click="focusPendingApprovals"
      >
        Review pending
      </button>
    </div>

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

    <SettleUpModal
      v-if="userId"
      :is-open="isSettleModalOpen"
      :current-user-id="userId"
      :partner-user-id="partnerUserId"
      @close="closeSettleModal"
      @submit="handleSettleSubmit"
    />
  </div>
</template>

<style scoped>
.hhb-balance-banner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hhb-space-3);
  padding: var(--hhb-space-3) var(--hhb-space-4);
  margin-bottom: var(--hhb-space-3);
  border-radius: var(--hhb-radius);
}

.hhb-balance-banner__text {
  font-size: var(--hhb-text-base);
  font-weight: var(--hhb-font-medium);
}

.hhb-balance-banner--owe {
  background: var(--hhb-color-error-subtle);
  color: var(--hhb-color-error);
}

.hhb-balance-banner--owed {
  background: var(--hhb-color-success-subtle);
  color: var(--hhb-color-success);
}

.hhb-balance-banner--settled {
  background: var(--hhb-color-bg-alt);
  color: var(--hhb-color-text-secondary);
}

.hhb-pending-banner {
  display: flex;
  align-items: center;
  gap: var(--hhb-space-3);
  padding: var(--hhb-space-3) var(--hhb-space-4);
  margin-bottom: var(--hhb-space-3);
  background: var(--hhb-color-warning-subtle);
  border: 1px solid var(--hhb-color-warning);
  border-radius: var(--hhb-radius);
}

.hhb-pending-banner__icon {
  display: inline-flex;
  color: var(--hhb-color-warning);
  flex-shrink: 0;
}

.hhb-pending-banner__text {
  flex: 1;
  font-size: var(--hhb-text-sm);
  color: var(--hhb-color-text);
}

@media (max-width: 640px) {
  .hhb-balance-banner {
    padding: var(--hhb-space-2) var(--hhb-space-3);
  }
  .hhb-balance-banner__text {
    font-size: var(--hhb-text-sm);
  }
}
</style>
