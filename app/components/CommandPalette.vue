<script setup lang="ts">
import { ref, computed, watch, nextTick } from "vue";
import { useRouter } from "vue-router";
import Icon from "~/components/Icon.vue";
import { useExpenseDialog } from "~/composables/useExpenseDialog";
import { useModalFocus } from "~/composables/useModalFocus";

interface PaletteCommand {
  id: string;
  label: string;
  section: string;
  icon: string;
  keywords?: string;
  run: () => void;
}

const props = defineProps<{
  open: boolean;
}>();

const emit = defineEmits<{
  "update:open": [value: boolean];
  "toggle-theme": [];
}>();

const router = useRouter();
const { openAdd } = useExpenseDialog();

const dialogPanel = ref<HTMLElement | null>(null);
const inputEl = ref<HTMLInputElement | null>(null);
const query = ref("");
const activeIndex = ref(0);

const { handleKeydown: trapFocus } = useModalFocus(dialogPanel, computed(() => props.open));

const commands: PaletteCommand[] = [
  {
    id: "nav-dashboard",
    label: "Dashboard",
    section: "Go to",
    icon: "layout-grid",
    keywords: "home expenses list",
    run: () => router.push("/"),
  },
  {
    id: "nav-expenses",
    label: "Expenses",
    section: "Go to",
    icon: "receipt",
    keywords: "transactions history search filter expenses",
    run: () => router.push("/expenses"),
  },
  {
    id: "nav-recurring",
    label: "Recurring",
    section: "Go to",
    icon: "repeat",
    keywords: "bills subscriptions repeating rent",
    run: () => router.push("/recurring"),
  },
  {
    id: "nav-receipts",
    label: "Receipts",
    section: "Go to",
    icon: "image",
    keywords: "receipts vault images scans",
    run: () => router.push("/receipts"),
  },
  {
    id: "nav-activity",
    label: "Activity",
    section: "Go to",
    icon: "activity",
    keywords: "audit history feed log",
    run: () => router.push("/activity"),
  },
  {
    id: "nav-planning",
    label: "Planning",
    section: "Go to",
    icon: "target",
    keywords: "budget targets forecast planning",
    run: () => router.push("/planning"),
  },
  {
    id: "nav-analytics",
    label: "Analytics",
    section: "Go to",
    icon: "trending-up",
    keywords: "reports charts spending insights",
    run: () => router.push("/analytics"),
  },
  {
    id: "nav-sharing",
    label: "Sharing with…",
    section: "Go to",
    icon: "users",
    keywords: "members invite sharing partner",
    run: () => router.push("/partner"),
  },
  {
    id: "nav-billing",
    label: "Billing & plan",
    section: "Go to",
    icon: "credit-card",
    keywords: "subscription upgrade payment",
    run: () => router.push("/billing"),
  },
  {
    id: "settings-group",
    label: "Settings — Group",
    section: "Settings",
    icon: "settings",
    keywords: "settings group name currency date",
    run: () => router.push("/settings"),
  },
  {
    id: "settings-account",
    label: "Settings — Account",
    section: "Settings",
    icon: "user",
    keywords: "settings account password email verification",
    run: () => router.push("/settings?tab=account"),
  },
  {
    id: "settings-preferences",
    label: "Settings — Preferences",
    section: "Settings",
    icon: "sliders",
    keywords: "settings notifications split receipt storage",
    run: () => router.push("/settings?tab=preferences"),
  },
  {
    id: "settings-rules",
    label: "Settings — Rules",
    section: "Settings",
    icon: "shield-check",
    keywords: "settings approval budget period",
    run: () => router.push("/settings?tab=rules"),
  },
  {
    id: "settings-data",
    label: "Settings — Data",
    section: "Settings",
    icon: "hard-drive",
    keywords: "settings export import audit log",
    run: () => router.push("/settings?tab=data"),
  },
  {
    id: "action-add-expense",
    label: "Add expense",
    section: "Actions",
    icon: "plus",
    keywords: "new create expense receipt",
    run: () => openAdd(),
  },
  {
    id: "action-toggle-theme",
    label: "Toggle theme",
    section: "Actions",
    icon: "moon",
    keywords: "dark light appearance",
    run: () => emit("toggle-theme"),
  },
];

const filtered = computed(() => {
  const q = query.value.trim().toLowerCase();
  if (!q) return commands;
  return commands.filter((command) =>
    `${command.label} ${command.keywords ?? ""}`.toLowerCase().includes(q),
  );
});

const activeId = computed(() => {
  const command = filtered.value[activeIndex.value];
  return command ? `palette-option-${command.id}` : undefined;
});

function close() {
  emit("update:open", false);
}

function runCommand(command: PaletteCommand | undefined) {
  if (!command) return;
  close();
  command.run();
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === "Escape") {
    event.preventDefault();
    close();
    return;
  }
  if (event.key === "ArrowDown") {
    event.preventDefault();
    if (filtered.value.length) {
      activeIndex.value = (activeIndex.value + 1) % filtered.value.length;
    }
    return;
  }
  if (event.key === "ArrowUp") {
    event.preventDefault();
    if (filtered.value.length) {
      activeIndex.value = (activeIndex.value - 1 + filtered.value.length) % filtered.value.length;
    }
    return;
  }
  if (event.key === "Enter") {
    event.preventDefault();
    runCommand(filtered.value[activeIndex.value]);
    return;
  }
  trapFocus(event);
}

watch(query, () => {
  activeIndex.value = 0;
});

watch(
  () => props.open,
  async (isOpen) => {
    if (isOpen) {
      query.value = "";
      activeIndex.value = 0;
      await nextTick();
      inputEl.value?.focus();
    }
  },
);
</script>

<template>
  <Teleport to="body">
    <Transition name="hhb-flyout">
      <div v-if="props.open" class="hhb-cmdk-overlay" @click.self="close">
        <div
          ref="dialogPanel"
          class="hhb-cmdk"
          role="dialog"
          aria-modal="true"
          aria-label="Command palette"
          @keydown="onKeydown"
        >
          <div class="hhb-cmdk__search">
            <Icon name="search" :size="18" />
            <input
              ref="inputEl"
              v-model="query"
              class="hhb-cmdk__input"
              type="text"
              placeholder="Search pages, settings and actions…"
              role="combobox"
              aria-label="Search commands"
              aria-expanded="true"
              aria-controls="hhb-cmdk-list"
              :aria-activedescendant="activeId"
              autocomplete="off"
              spellcheck="false"
            >
          </div>

          <ul id="hhb-cmdk-list" class="hhb-cmdk__list" role="listbox">
            <template v-for="(command, index) in filtered" :key="command.id">
              <li
                v-if="index === 0 || filtered[index - 1]?.section !== command.section"
                class="hhb-cmdk__section"
                role="presentation"
              >
                {{ command.section }}
              </li>
              <li
                :id="`palette-option-${command.id}`"
                class="hhb-cmdk__item"
                :class="{ 'is-active': index === activeIndex }"
                role="option"
                :aria-selected="index === activeIndex"
                @mouseenter="activeIndex = index"
                @click="runCommand(command)"
              >
                <span class="hhb-cmdk__icon" aria-hidden="true"><Icon :name="command.icon" :size="18" /></span>
                <span class="hhb-cmdk__label">{{ command.label }}</span>
              </li>
            </template>
            <li v-if="filtered.length === 0" class="hhb-cmdk__empty" role="presentation">
              No commands found
            </li>
          </ul>

          <div class="hhb-cmdk__footer" aria-hidden="true">
            <span>↑↓ navigate</span>
            <span>↵ select</span>
            <span>esc close</span>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.hhb-cmdk-overlay {
  position: fixed;
  inset: 0;
  z-index: var(--hhb-z-popover);
  display: flex;
  justify-content: center;
  align-items: flex-start;
  padding: 15vh var(--hhb-space-4) var(--hhb-space-4);
  background: var(--hhb-color-scrim);
}

.hhb-cmdk {
  width: min(34rem, 100%);
  max-height: 70vh;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background: var(--hhb-color-bg-elevated);
  border: 1px solid var(--hhb-color-border-strong);
  border-radius: var(--hhb-radius-lg);
  box-shadow: var(--hhb-shadow-xl);
}

.hhb-cmdk__search {
  display: flex;
  align-items: center;
  gap: var(--hhb-space-3);
  padding: var(--hhb-space-3) var(--hhb-space-4);
  border-bottom: 1px solid var(--hhb-color-border);
  color: var(--hhb-color-text-secondary);
}

.hhb-cmdk__input {
  flex: 1;
  min-width: 0;
  border: none;
  outline: none;
  background: transparent;
  color: var(--hhb-color-text);
  font-size: var(--hhb-text-base);
  font-family: var(--hhb-font-sans);
}

.hhb-cmdk__list {
  list-style: none;
  margin: 0;
  padding: var(--hhb-space-2);
  overflow-y: auto;
}

.hhb-cmdk__section {
  padding: var(--hhb-space-2) var(--hhb-space-3) var(--hhb-space-1);
  font-size: var(--hhb-text-xs);
  font-weight: var(--hhb-font-semibold);
  letter-spacing: var(--hhb-letter-wide);
  text-transform: uppercase;
  color: var(--hhb-color-text-secondary);
}

.hhb-cmdk__item {
  display: flex;
  align-items: center;
  gap: var(--hhb-space-3);
  padding: var(--hhb-space-2) var(--hhb-space-3);
  border-radius: var(--hhb-radius-sm);
  font-size: var(--hhb-text-sm);
  color: var(--hhb-color-text);
  cursor: pointer;
}

.hhb-cmdk__item.is-active {
  background: var(--hhb-color-primary-subtle);
  color: var(--hhb-color-primary-dark);
}

.hhb-cmdk__icon {
  display: inline-flex;
  color: var(--hhb-color-text-secondary);
}

.hhb-cmdk__item.is-active .hhb-cmdk__icon {
  color: var(--hhb-color-primary);
}

.hhb-cmdk__empty {
  padding: var(--hhb-space-5) var(--hhb-space-3);
  text-align: center;
  font-size: var(--hhb-text-sm);
  color: var(--hhb-color-text-secondary);
}

.hhb-cmdk__footer {
  display: flex;
  gap: var(--hhb-space-4);
  padding: var(--hhb-space-2) var(--hhb-space-4);
  border-top: 1px solid var(--hhb-color-border);
  font-size: var(--hhb-text-xs);
  color: var(--hhb-color-text-secondary);
}
</style>
