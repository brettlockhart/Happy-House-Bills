<script setup lang="ts">
import { computed, ref, watch } from "vue";
import {
  ACCENT_PRESETS,
  DEFAULT_ACCENT_HEX,
  checkAccentContrast,
  isAccessibleAccent,
  isValidAccentColor,
  normalizeAccentColor,
} from "~/utils/accent";

const props = withDefaults(defineProps<{
  modelValue: string | null;
  inheritLabel?: string;
  inheritHint?: string;
  disabled?: boolean;
}>(), {
  inheritLabel: undefined,
  inheritHint: "Inherit the household accent.",
  disabled: false,
});

const emit = defineEmits<{
  (e: "update:modelValue", value: string | null): void;
}>();

const customHex = ref(props.modelValue ?? "");
watch(
  () => props.modelValue,
  (value) => {
    customHex.value = value ?? "";
  },
);

const selected = computed(() => normalizeAccentColor(props.modelValue));
const showInherit = computed(() => Boolean(props.inheritLabel));
const highlighted = computed(() =>
  selected.value ?? (showInherit.value ? null : DEFAULT_ACCENT_HEX),
);
const contrastCheck = computed(() => (selected.value ? checkAccentContrast(selected.value) : null));
const customInvalid = computed(
  () => customHex.value.trim().length > 0 && !isValidAccentColor(customHex.value),
);
const accessible = computed(() => isAccessibleAccent(selected.value));

function selectPreset(hex: string) {
  customHex.value = hex;
  emit("update:modelValue", hex);
}

function selectInherit() {
  customHex.value = "";
  emit("update:modelValue", null);
}

function applyCustomHex() {
  const normalized = normalizeAccentColor(customHex.value);
  if (!normalized) return;
  customHex.value = normalized;
  emit("update:modelValue", normalized);
}

function onColorInput(event: Event) {
  const value = (event.target as HTMLInputElement).value;
  customHex.value = value;
  if (isValidAccentColor(value)) {
    emit("update:modelValue", value.toUpperCase());
  }
}
</script>

<template>
  <div class="accent-picker">
    <div class="accent-picker__presets" role="group" aria-label="Accent colour presets">
      <button
        v-for="preset in ACCENT_PRESETS"
        :key="preset.id"
        type="button"
        class="accent-picker__preset"
        :class="{ 'is-selected': highlighted === preset.hex }"
        :aria-pressed="highlighted === preset.hex"
        :aria-label="preset.name"
        :title="preset.name"
        :disabled="props.disabled"
        @click="selectPreset(preset.hex)"
      >
        <span class="accent-picker__swatch" :style="{ backgroundColor: preset.hex }" aria-hidden="true" />
        <span class="accent-picker__preset-name">{{ preset.name }}</span>
      </button>
    </div>

    <button
      v-if="showInherit"
      type="button"
      class="accent-picker__inherit"
      :class="{ 'is-selected': !selected }"
      :aria-pressed="!selected"
      :title="inheritHint"
      :disabled="props.disabled"
      @click="selectInherit"
    >
      <span class="accent-picker__swatch accent-picker__swatch--inherit" aria-hidden="true" />
      {{ inheritLabel }}
    </button>

    <div class="accent-picker__custom">
      <label class="accent-picker__label" for="accent-color-input">Custom colour</label>
      <input
        id="accent-color-input"
        type="color"
        class="accent-picker__color"
        :value="selected ?? '#C82F4B'"
        :disabled="props.disabled"
        aria-label="Choose custom accent colour"
        @input="onColorInput"
      >
      <input
        v-model="customHex"
        type="text"
        class="hhb-input accent-picker__hex"
        placeholder="#C82F4B"
        maxlength="7"
        :disabled="props.disabled"
        aria-label="Custom accent hex colour"
        @change="applyCustomHex"
      >
      <button type="button" class="hhb-btn hhb-btn--secondary hhb-btn--sm" :disabled="props.disabled || customInvalid" @click="applyCustomHex">
        Apply
      </button>
    </div>

    <p v-if="customInvalid" class="accent-picker__warning" role="alert">
      Enter a 6-digit hex colour, for example #C82F4B.
    </p>
    <p v-else-if="selected && !accessible" class="accent-picker__warning" role="alert">
      This colour has low contrast and may be hard to read. Choose a darker or lighter shade.
    </p>

    <div v-if="selected" class="accent-picker__preview" aria-label="Accent preview">
      <span class="accent-picker__preview-button" :style="{ backgroundColor: selected, color: contrastCheck?.foreground ?? '#fff' }">
        Primary button
      </span>
      <span class="accent-picker__preview-link" :style="{ color: selected }">Link text</span>
      <span class="accent-picker__preview-badge" :style="{ backgroundColor: `color-mix(in srgb, ${selected} 14%, var(--hhb-color-bg-elevated))`, color: selected }">
        Badge
      </span>
    </div>
  </div>
</template>

<style scoped>
.accent-picker {
  display: flex;
  flex-direction: column;
  gap: var(--hhb-space-3);
  width: 100%;
  max-width: 26rem;
}

.accent-picker__presets {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(7.5rem, 1fr));
  gap: var(--hhb-space-2);
}

.accent-picker__preset {
  display: flex;
  align-items: center;
  gap: var(--hhb-space-2);
  padding: 0.4rem 0.55rem;
  border: 1px solid var(--hhb-color-border);
  border-radius: var(--hhb-radius);
  background: var(--hhb-color-bg);
  color: var(--hhb-color-text);
  font: inherit;
  font-size: var(--hhb-text-xs);
  text-align: left;
  cursor: pointer;
}

.accent-picker__preset:hover {
  background: var(--hhb-color-bg-alt);
}

.accent-picker__preset.is-selected {
  border-color: var(--hhb-color-primary);
  background: var(--hhb-color-primary-subtle);
  font-weight: var(--hhb-font-semibold);
}

.accent-picker__swatch {
  width: 1.1rem;
  height: 1.1rem;
  border-radius: var(--hhb-radius-full);
  flex: 0 0 auto;
  border: 1px solid rgba(0, 0, 0, 0.15);
}

.accent-picker__swatch--inherit {
  background: repeating-conic-gradient(var(--hhb-color-bg-sunken) 0% 25%, var(--hhb-color-bg-elevated) 0% 50%) 50% / 8px 8px;
}

.accent-picker__inherit {
  display: inline-flex;
  align-items: center;
  gap: var(--hhb-space-2);
  align-self: flex-start;
  padding: 0.35rem 0.65rem;
  border: 1px solid var(--hhb-color-border);
  border-radius: var(--hhb-radius);
  background: var(--hhb-color-bg);
  color: var(--hhb-color-text-secondary);
  font: inherit;
  font-size: var(--hhb-text-xs);
  cursor: pointer;
}

.accent-picker__inherit.is-selected {
  border-color: var(--hhb-color-primary);
  background: var(--hhb-color-primary-subtle);
  color: var(--hhb-color-text);
  font-weight: var(--hhb-font-semibold);
}

.accent-picker__custom {
  display: flex;
  align-items: center;
  gap: var(--hhb-space-2);
  flex-wrap: wrap;
}

.accent-picker__label {
  font-size: var(--hhb-text-xs);
  font-weight: var(--hhb-font-medium);
  color: var(--hhb-color-text-secondary);
}

.accent-picker__color {
  width: 2.5rem;
  height: 2.25rem;
  padding: 0;
  border: 1px solid var(--hhb-color-border-strong);
  border-radius: var(--hhb-radius);
  background: transparent;
  cursor: pointer;
}

.accent-picker__hex {
  width: 7rem;
  font-family: var(--hhb-font-mono);
  font-size: var(--hhb-text-sm);
}

.accent-picker__warning {
  margin: 0;
  font-size: var(--hhb-text-xs);
  color: var(--hhb-color-warning);
}

.accent-picker__preview {
  display: flex;
  align-items: center;
  gap: var(--hhb-space-3);
  flex-wrap: wrap;
  padding: var(--hhb-space-3);
  border: 1px solid var(--hhb-color-border);
  border-radius: var(--hhb-radius);
  background: var(--hhb-color-bg-alt);
}

.accent-picker__preview-button {
  padding: 0.4rem 0.8rem;
  border-radius: var(--hhb-radius-btn);
  font-size: var(--hhb-text-xs);
  font-weight: var(--hhb-font-semibold);
}

.accent-picker__preview-link {
  font-size: var(--hhb-text-sm);
  font-weight: var(--hhb-font-semibold);
  text-decoration: underline;
}

.accent-picker__preview-badge {
  padding: 0.15rem 0.55rem;
  border-radius: var(--hhb-radius-full);
  font-size: var(--hhb-text-xs);
  font-weight: var(--hhb-font-semibold);
}
</style>
