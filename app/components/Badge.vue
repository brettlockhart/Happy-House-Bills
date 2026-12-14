<script setup lang="ts">
import { computed } from "vue";

const props = withDefaults(defineProps<{
  variant?: "ok" | "warn" | "muted" | "info" | "primary";
  label?: string;
}>(), {
  variant: "muted",
  label: "",
});

const classes = computed(() => `hhb-badge hhb-badge--${variantMap[props.variant]}`);

const variantMap: Record<string, string> = {
  ok: "success",
  warn: "warning",
  muted: "default",
  info: "info",
  primary: "primary",
};
</script>

<template>
  <span :class="classes">
    <slot>{{ label }}</slot>
  </span>
</template>

<style scoped>
.hhb-badge--default {
  background: var(--hhb-color-bg-sunken);
  color: var(--hhb-color-text-secondary);
  border: 1px solid var(--hhb-color-border);
}

.hhb-badge--primary {
  background: var(--hhb-color-primary-subtle);
  color: var(--hhb-color-primary-dark);
  border-color: transparent;
}
</style>
