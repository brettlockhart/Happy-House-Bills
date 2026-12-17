<script setup lang="ts">
import { ref } from "vue";
import Icon from "~/components/Icon.vue";

interface TabItem {
  readonly id: string;
  readonly label: string;
  readonly icon?: string;
}

const props = withDefaults(defineProps<{
  tabs: readonly TabItem[];
  modelValue: string;
  ariaLabel?: string;
  variant?: "underline" | "segmented";
}>(), {
  ariaLabel: "Tabs",
  variant: "underline",
});

const emit = defineEmits<{
  "update:modelValue": [value: string];
}>();

const tabListRef = ref<HTMLElement | null>(null);

function select(id: string) {
  if (props.modelValue !== id) {
    emit("update:modelValue", id);
  }
}

function focusTab(index: number) {
  const buttons = tabListRef.value?.querySelectorAll<HTMLButtonElement>('[role="tab"]');
  buttons?.[index]?.focus();
}

function activateAt(index: number) {
  const tab = props.tabs[index];
  if (!tab) return;
  select(tab.id);
  focusTab(index);
}

function onKeydown(event: KeyboardEvent, index: number) {
  const count = props.tabs.length;
  if (!count) return;
  if (event.key === "ArrowRight") {
    event.preventDefault();
    activateAt((index + 1) % count);
  } else if (event.key === "ArrowLeft") {
    event.preventDefault();
    activateAt((index - 1 + count) % count);
  } else if (event.key === "Home") {
    event.preventDefault();
    activateAt(0);
  } else if (event.key === "End") {
    event.preventDefault();
    activateAt(count - 1);
  }
}
</script>

<template>
  <div
    ref="tabListRef"
    class="hhb-tabs"
    :class="`hhb-tabs--${props.variant}`"
    role="tablist"
    :aria-label="props.ariaLabel"
  >
    <button
      v-for="(tab, index) in props.tabs"
      :key="tab.id"
      type="button"
      class="hhb-tabs__tab"
      :class="{ 'is-active': props.modelValue === tab.id }"
      role="tab"
      :aria-selected="props.modelValue === tab.id"
      :tabindex="props.modelValue === tab.id ? 0 : -1"
      @click="select(tab.id)"
      @keydown="onKeydown($event, index)"
    >
      <Icon v-if="tab.icon" :name="tab.icon" :size="16" />
      <span>{{ tab.label }}</span>
    </button>
  </div>
</template>
