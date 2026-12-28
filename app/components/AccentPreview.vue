<script setup lang="ts">
import { computed } from "vue";
import { DEFAULT_ACCENT_HEX, checkAccentContrast, normalizeAccentColor } from "~/utils/accent";

const props = defineProps<{ color: string | null }>();

const previewColor = computed(
  () => normalizeAccentColor(props.color) ?? DEFAULT_ACCENT_HEX,
);
const contrastCheck = computed(() => checkAccentContrast(previewColor.value));
</script>

<template>
  <div class="accent-preview" aria-label="Accent preview">
    <span
      class="accent-preview__button"
      :style="{ backgroundColor: previewColor, color: contrastCheck?.foreground ?? '#fff' }"
    >
      Primary button
    </span>
    <span class="accent-preview__link" :style="{ color: previewColor }">Link text</span>
    <span
      class="accent-preview__badge"
      :style="{
        backgroundColor: `color-mix(in srgb, ${previewColor} 14%, var(--hhb-color-bg-elevated))`,
        color: previewColor,
      }"
    >
      Badge
    </span>
  </div>
</template>

<style scoped>
.accent-preview {
  display: flex;
  align-items: center;
  gap: var(--hhb-space-3);
  flex-wrap: wrap;
  margin-top: var(--hhb-space-2);
  padding: var(--hhb-space-3);
  border: 1px solid var(--hhb-color-border);
  border-radius: var(--hhb-radius);
  background: var(--hhb-color-bg-alt);
  max-width: 26rem;
}

.accent-preview__button {
  padding: 0.4rem 0.8rem;
  border-radius: var(--hhb-radius-btn);
  font-size: var(--hhb-text-xs);
  font-weight: var(--hhb-font-semibold);
}

.accent-preview__link {
  font-size: var(--hhb-text-sm);
  font-weight: var(--hhb-font-semibold);
  text-decoration: underline;
}

.accent-preview__badge {
  padding: 0.15rem 0.55rem;
  border-radius: var(--hhb-radius-full);
  font-size: var(--hhb-text-xs);
  font-weight: var(--hhb-font-semibold);
}
</style>
