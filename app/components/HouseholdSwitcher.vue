<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted, nextTick } from "vue";
import { useConvexClient } from "convex-vue";
import { api } from "~~/convex/_generated/api";
import Icon from "~/components/Icon.vue";

const props = withDefaults(defineProps<{
  collapsed?: boolean;
}>(), {
  collapsed: false,
});

const convexClient = useConvexClient();
const isOpen = ref(false);
const btnRef = ref<HTMLElement | null>(null);
const dropdownStyle = ref<Record<string, string>>({});
const DROPDOWN_WIDTH = 260;
const DROPDOWN_GAP = 4;
const VIEWPORT_MARGIN = 8;

function positionDropdown() {
  if (!btnRef.value || typeof window === "undefined") return;
  const rect = btnRef.value.getBoundingClientRect();
  const spaceRight = window.innerWidth - rect.right;
  if (spaceRight >= DROPDOWN_WIDTH + DROPDOWN_GAP + VIEWPORT_MARGIN) {
    dropdownStyle.value = {
      top: `${rect.top}px`,
      left: `${rect.right + DROPDOWN_GAP}px`,
    };
    return;
  }
  const maxLeft = Math.max(VIEWPORT_MARGIN, window.innerWidth - DROPDOWN_WIDTH - VIEWPORT_MARGIN);
  dropdownStyle.value = {
    top: `${rect.bottom + DROPDOWN_GAP}px`,
    left: `${Math.min(Math.max(rect.left, VIEWPORT_MARGIN), maxLeft)}px`,
  };
}

watch(isOpen, async (open) => {
  if (open) {
    await nextTick();
    positionDropdown();
    if (typeof window !== "undefined") {
      window.addEventListener("resize", positionDropdown);
    }
  } else if (typeof window !== "undefined") {
    window.removeEventListener("resize", positionDropdown);
  }
});

onUnmounted(() => {
  if (typeof window !== "undefined") {
    window.removeEventListener("resize", positionDropdown);
  }
});
const households = ref<Array<{
  _id: string;
  name: string;
  householdType: string;
  householdDescription: string | null;
  role: string;
}>>([]);
const loading = ref(true);
const showCreateForm = ref(false);
const newHouseholdName = ref("");
const newHouseholdType = ref("custom");
const newHouseholdDescription = ref("");
const creating = ref(false);
const createError = ref<string | null>(null);

const activeHouseholdId = ref<string | null>(
  typeof localStorage !== "undefined"
    ? localStorage.getItem("tallyduo-active-household")
    : null
);

const householdTypes: Array<{ value: string; label: string; icon: string }> = [
  { value: "couples", label: "Couple", icon: "heart" },
  { value: "coparenting", label: "Co-parenting", icon: "users" },
  { value: "flatmates", label: "Flatmates", icon: "home" },
  { value: "family", label: "Family", icon: "users" },
  { value: "business", label: "Business Partners", icon: "briefcase" },
  { value: "custom", label: "Custom", icon: "settings" },
];

function householdTypeLabel(type: string): string {
  return householdTypes.find((t) => t.value === type)?.label || "Custom";
}

function householdTypeIcon(type: string): string {
  return householdTypes.find((t) => t.value === type)?.icon || "settings";
}

async function loadHouseholds() {
  loading.value = true;
  try {
    households.value = await convexClient.query(api.functions.orgs.getOrgs, {}) as typeof households.value;
    // Validate stored household ID — fall back if stale
    if (activeHouseholdId.value && !households.value.find((h) => h._id === activeHouseholdId.value)) {
      activeHouseholdId.value = null;
    }
    if (!activeHouseholdId.value && households.value.length > 0) {
      activeHouseholdId.value = households.value[0]!._id;
    }
    saveActive();
  } catch {
    // Non-critical
  } finally {
    loading.value = false;
  }
}

function saveActive() {
  if (typeof localStorage !== "undefined" && activeHouseholdId.value) {
    localStorage.setItem("tallyduo-active-household", activeHouseholdId.value);
  }
}

const activeHousehold = computed(() => {
  return households.value.find((h) => h._id === activeHouseholdId.value);
});

function switchHousehold(id: string) {
  activeHouseholdId.value = id;
  saveActive();
  isOpen.value = false;
  if (typeof window !== "undefined") {
    window.location.reload();
  }
}

async function handleCreateHousehold() {
  if (!newHouseholdName.value.trim()) return;
  creating.value = true;
  createError.value = null;
  try {
    await convexClient.mutation(api.functions.orgs.createOrg, {
      name: newHouseholdName.value.trim(),
      householdType: newHouseholdType.value,
      householdDescription: newHouseholdDescription.value.trim() || undefined,
    });
    await loadHouseholds();
    showCreateForm.value = false;
    newHouseholdName.value = "";
    newHouseholdDescription.value = "";
  } catch (e: unknown) {
    createError.value = (e as Error)?.message || "Failed to create household";
  } finally {
    creating.value = false;
  }
}

onMounted(loadHouseholds);
</script>

<template>
  <div class="household-switcher" :class="{ 'is-collapsed': props.collapsed }">
    <!-- Active household button -->
    <button
      ref="btnRef"
      class="household-switcher__btn"
      :aria-expanded="isOpen"
      :aria-label="activeHousehold?.name || 'Select household'"
      :title="activeHousehold?.name || 'Select household'"
      @click="isOpen = !isOpen"
    >
      <span class="household-switcher__icon"><Icon :name="householdTypeIcon(activeHousehold?.householdType || 'custom')" :size="20" /></span>
      <div class="household-switcher__info">
        <span class="household-switcher__name">{{ activeHousehold?.name || "Select household" }}</span>
        <span class="household-switcher__type">{{ householdTypeLabel(activeHousehold?.householdType || "custom") }}</span>
      </div>
      <span class="household-switcher__chevron" :class="{ 'is-open': isOpen }" aria-hidden="true"><Icon name="chevron-down" :size="12" /></span>
    </button>

    <!-- Dropdown — teleported to body to escape sidebar overflow -->
    <Teleport v-if="isOpen" to="body">
      <div class="household-switcher__overlay" @click="isOpen = false" />
      <div class="household-switcher__dropdown" :style="dropdownStyle" @click.stop>
        <ul class="household-switcher__list">
          <li
            v-for="household in households"
            :key="household._id"
            class="household-switcher__item"
            :class="{ 'is-active': household._id === activeHouseholdId }"
            @click="switchHousehold(household._id)"
          >
            <span class="household-switcher__item-icon"><Icon :name="householdTypeIcon(household.householdType)" :size="18" /></span>
            <div class="household-switcher__item-info">
              <span class="household-switcher__item-name">{{ household.name }}</span>
              <span v-if="household.householdDescription" class="household-switcher__item-desc">{{ household.householdDescription }}</span>
            </div>
            <span v-if="household._id === activeHouseholdId" class="household-switcher__item-check" aria-hidden="true"><Icon name="check" :size="16" /></span>
          </li>
        </ul>

      <!-- Create new household -->
      <button
        v-if="!showCreateForm"
        class="household-switcher__create-btn"
        @click="showCreateForm = true"
      >
        <Icon name="plus" :size="16" /> Create new household
      </button>

      <div v-else class="household-switcher__create-form">
        <h3 class="household-switcher__create-title">New Household</h3>
        <div class="household-switcher__field">
          <label class="household-switcher__label">Name</label>
          <input
            v-model="newHouseholdName"
            type="text"
            class="hhb-input"
            placeholder="e.g. Our Home"
            maxlength="100"
          >
        </div>
        <div class="household-switcher__field">
          <label class="household-switcher__label">Type</label>
          <select v-model="newHouseholdType" class="hhb-input">
            <option v-for="t in householdTypes" :key="t.value" :value="t.value">
              {{ t.label }}
            </option>
          </select>
        </div>
        <div class="household-switcher__field">
          <label class="household-switcher__label">Description (optional)</label>
          <input
            v-model="newHouseholdDescription"
            type="text"
            class="hhb-input"
            placeholder="e.g. Expenses for our son Liam"
            maxlength="200"
          >
        </div>
        <p v-if="createError" class="household-switcher__error" role="alert">{{ createError }}</p>
        <div class="household-switcher__create-actions">
          <button type="button" class="hhb-btn hhb-btn--sm hhb-btn--ghost" @click="showCreateForm = false; createError = null">Cancel</button>
          <button
            type="button"
            class="hhb-btn hhb-btn--sm hhb-btn--primary"
            :disabled="creating || !newHouseholdName.trim()"
            @click="handleCreateHousehold"
          >
            {{ creating ? "Creating..." : "Create" }}
          </button>
        </div>
      </div>
      </div>
    </Teleport>
  </div>
</template>

<style scoped>
.household-switcher {
  position: relative;
  margin-bottom: var(--hhb-space-2);
}

.household-switcher__btn {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--hhb-space-2);
  width: 100%;
  padding: var(--hhb-space-2) var(--hhb-space-3);
  background: var(--hhb-color-primary-subtle);
  border: 1px solid var(--hhb-color-primary);
  border-radius: var(--hhb-radius);
  cursor: pointer;
  text-align: left;
  font-family: var(--hhb-font-sans);
  transition: border-color var(--hhb-transition), padding var(--hhb-transition-slow),
    gap var(--hhb-transition-slow);
}

.household-switcher__btn:hover {
  border-color: var(--hhb-color-primary-dark);
}

.household-switcher__icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--hhb-color-primary);
  flex-shrink: 0;
}

.household-switcher__info {
  flex: 1;
  min-width: 0;
  max-width: 20rem;
  max-height: 3rem;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  gap: 0;
  transition: opacity var(--hhb-transition-slow), max-width var(--hhb-transition-slow),
    max-height var(--hhb-transition-slow);
}

.household-switcher__name {
  font-size: var(--hhb-text-sm);
  font-weight: var(--hhb-font-semibold);
  color: var(--hhb-color-text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.household-switcher__type {
  font-size: var(--hhb-text-xs);
  color: var(--hhb-color-text-secondary);
}

.household-switcher__chevron {
  display: inline-flex;
  align-items: center;
  color: var(--hhb-color-primary);
  max-width: 0.75rem;
  overflow: hidden;
  transition: transform var(--hhb-transition), opacity var(--hhb-transition-slow),
    max-width var(--hhb-transition-slow);
  flex-shrink: 0;
}

.household-switcher__chevron.is-open {
  transform: rotate(180deg);
}

.household-switcher__overlay {
  position: fixed;
  inset: 0;
  z-index: var(--hhb-z-overlay);
  background: transparent;
}

.household-switcher__dropdown {
  position: fixed;
  z-index: var(--hhb-z-dropdown);
  width: 260px;
  max-height: 70vh;
  overflow-y: auto;
  background: var(--hhb-color-bg-elevated);
  border: 1px solid var(--hhb-color-primary);
  border-radius: var(--hhb-radius);
  box-shadow: var(--hhb-shadow-xl);
  padding: var(--hhb-space-2);
}

.household-switcher__list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.household-switcher__item {
  display: flex;
  align-items: center;
  gap: var(--hhb-space-2);
  padding: var(--hhb-space-2) var(--hhb-space-3);
  border-radius: var(--hhb-radius-sm);
  cursor: pointer;
  transition: background var(--hhb-transition);
}

.household-switcher__item:hover {
  background: var(--hhb-color-bg-alt);
}

.household-switcher__item.is-active {
  background: var(--hhb-color-primary-subtle);
}

.household-switcher__item-icon {
  display: inline-flex;
  flex-shrink: 0;
}

.household-switcher__item-info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 0;
}

.household-switcher__item-name {
  font-size: var(--hhb-text-sm);
  font-weight: var(--hhb-font-medium);
  color: var(--hhb-color-text);
}

.household-switcher__item-desc {
  font-size: var(--hhb-text-xs);
  color: var(--hhb-color-text-muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.household-switcher__item-check {
  color: var(--hhb-color-primary);
  font-size: var(--hhb-text-sm);
  flex-shrink: 0;
}

.household-switcher__create-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: var(--hhb-space-1);
  width: 100%;
  margin-top: var(--hhb-space-2);
  padding: var(--hhb-space-2);
  background: none;
  border: 1px dashed var(--hhb-color-border-strong);
  border-radius: var(--hhb-radius-sm);
  color: var(--hhb-color-text-secondary);
  font-size: var(--hhb-text-sm);
  font-family: var(--hhb-font-sans);
  cursor: pointer;
  transition: all var(--hhb-transition);
}

.household-switcher__create-btn:hover {
  background: var(--hhb-color-bg-alt);
  border-color: var(--hhb-color-primary);
  color: var(--hhb-color-primary);
}

.household-switcher__create-form {
  margin-top: var(--hhb-space-2);
  padding-top: var(--hhb-space-2);
  border-top: 1px solid var(--hhb-color-border);
}

.household-switcher__create-title {
  font-size: var(--hhb-text-sm);
  font-weight: var(--hhb-font-semibold);
  margin: 0 0 var(--hhb-space-3);
}

.household-switcher__field {
  display: flex;
  flex-direction: column;
  gap: var(--hhb-space-1);
  margin-bottom: var(--hhb-space-3);
}

.household-switcher__label {
  font-size: var(--hhb-text-xs);
  color: var(--hhb-color-text-secondary);
  font-weight: var(--hhb-font-medium);
}

.household-switcher__error {
  font-size: var(--hhb-text-xs);
  color: var(--hhb-color-error);
  margin: var(--hhb-space-1) 0;
}

.household-switcher__create-actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--hhb-space-2);
}

.household-switcher.is-collapsed .household-switcher__btn {
  padding: var(--hhb-space-2) var(--hhb-space-2);
  gap: 0;
}

.household-switcher.is-collapsed .household-switcher__info,
.household-switcher.is-collapsed .household-switcher__chevron {
  opacity: 0;
  max-width: 0;
}

.household-switcher.is-collapsed .household-switcher__info {
  max-height: 0;
}

@media (max-width: 768px) {
  .household-switcher.is-collapsed .household-switcher__btn {
    padding: var(--hhb-space-2) var(--hhb-space-3);
    gap: var(--hhb-space-2);
  }

  .household-switcher.is-collapsed .household-switcher__info {
    opacity: 1;
    max-width: 20rem;
    max-height: 3rem;
  }

  .household-switcher.is-collapsed .household-switcher__chevron {
    opacity: 1;
    max-width: 0.75rem;
  }
}
</style>
