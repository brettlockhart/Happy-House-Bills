<script setup lang="ts">
import { computed, ref, watch } from "vue";
import Icon from "~/components/Icon.vue";
import {
  ACCENT_PRESETS,
  DEFAULT_ACCENT_HEX,
  findAccessibleShades,
  isAccessibleAccent,
  isValidAccentColor,
  normalizeAccentColor,
} from "~/utils/accent";

const props = withDefaults(defineProps<{
  modelValue: string | null;
  accentName?: string | null;
  customAccentColor?: string | null;
  customAccentName?: string | null;
  inheritLabel?: string;
  inheritHint?: string;
  disabled?: boolean;
}>(), {
  inheritLabel: undefined,
  accentName: undefined,
  customAccentColor: undefined,
  customAccentName: undefined,
  inheritHint: "Inherit the household accent.",
  disabled: false,
});

const emit = defineEmits<{
  (e: "update:modelValue" | "update:accentName", value: string | null): void;
  (e: "update", payload: { color: string | null; name: string | null; customColor: string | null; customName: string | null }): void;
}>();

const PRESET_HEXES = new Set(ACCENT_PRESETS.map((preset) => preset.hex));
const customHex = ref(props.modelValue ?? DEFAULT_ACCENT_HEX);
const editingCustom = ref(false);
const draftName = ref("");
const draftColor = ref(props.modelValue ?? DEFAULT_ACCENT_HEX);
const draftHex = ref(props.modelValue ?? DEFAULT_ACCENT_HEX);
const editError = ref<string | null>(null);

watch(
  () => props.modelValue,
  (value) => {
    customHex.value = value ?? DEFAULT_ACCENT_HEX;
    if (!editingCustom.value) {
      draftColor.value = value ?? DEFAULT_ACCENT_HEX;
      draftHex.value = value ?? DEFAULT_ACCENT_HEX;
    }
  },
);

const selected = computed(() => normalizeAccentColor(props.modelValue));
const showInherit = computed(() => Boolean(props.inheritLabel));
const highlighted = computed(() =>
  selected.value ?? (showInherit.value ? null : DEFAULT_ACCENT_HEX),
);
const activeCustomColor = computed(() => {
  const color = selected.value;
  return color && !PRESET_HEXES.has(color) ? color : null;
});
const customColor = computed(
  () => normalizeAccentColor(props.customAccentColor) ?? activeCustomColor.value,
);
const customName = computed(
  () =>
    props.customAccentName?.trim() ||
    (activeCustomColor.value ? props.accentName?.trim() : "") ||
    customColor.value ||
    "",
);
const showCustomSwatch = computed(() => Boolean(customColor.value));
const previewColor = computed(() => {
  if (editingCustom.value) return normalizeAccentColor(draftColor.value) ?? customColor.value;
  return selected.value;
});
const customInvalid = computed(
  () => customHex.value.trim().length > 0 && !isValidAccentColor(customHex.value),
);
const editColorInvalid = computed(() => !isValidAccentColor(draftHex.value));
const editNameInvalid = computed(() => draftName.value.trim().length > 40);
const accessible = computed(() => isAccessibleAccent(previewColor.value));
const selectedSuggestion = ref<string | null>(null);
const suggestionBatch = ref(0);
const suggestionsDismissed = ref(false);
const offerOpen = ref(false);
const suggestionPool = computed(() => {
  if (!previewColor.value || accessible.value) return [];
  return findAccessibleShades(previewColor.value, 40);
});
const contrastSuggestions = computed(() => {
  const pool = suggestionPool.value;
  if (pool.length === 0) return [];
  if (pool.length <= 4) return pool;
  const start = (suggestionBatch.value * 4) % pool.length;
  return Array.from({ length: 4 }, (_, index) => pool[(start + index) % pool.length]!);
});

watch(previewColor, () => {
  selectedSuggestion.value = null;
  suggestionBatch.value = 0;
  suggestionsDismissed.value = false;
  offerOpen.value = false;
});

function emitUpdate(
  color: string | null,
  name: string | null,
  customColorValue: string | null = customColor.value,
  customNameValue: string | null = customName.value,
) {
  const activeName = color ? name : null;
  let nextCustomColor = normalizeAccentColor(customColorValue);
  let nextCustomName = nextCustomColor ? (customNameValue?.trim() || nextCustomColor) : null;
  if (color && !PRESET_HEXES.has(color)) {
    nextCustomColor = color;
    nextCustomName = activeName?.trim() || color;
  }
  emit("update:modelValue", color);
  emit("update:accentName", activeName);
  emit("update", {
    color,
    name: activeName,
    customColor: nextCustomColor,
    customName: nextCustomName,
  });
}

function selectPreset(hex: string) {
  customHex.value = hex;
  editingCustom.value = false;
  emitUpdate(hex, null);
}

function selectInherit() {
  customHex.value = DEFAULT_ACCENT_HEX;
  editingCustom.value = false;
  emitUpdate(null, null);
}

function applyCustomHex() {
  const normalized = normalizeAccentColor(customHex.value);
  if (!normalized) return;
  customHex.value = normalized;
  editingCustom.value = false;
  if (PRESET_HEXES.has(normalized)) {
    emitUpdate(normalized, null);
  } else {
    emitUpdate(normalized, normalized, normalized, normalized);
  }
}

function onColorInput(event: Event) {
  const value = (event.target as HTMLInputElement).value;
  customHex.value = value;
}

function selectContrastSuggestion(hex: string) {
  selectedSuggestion.value = hex;
}

function openSuggestions() {
  offerOpen.value = true;
  selectedSuggestion.value = null;
}

function refreshSuggestions() {
  if (suggestionPool.value.length <= 4) return;
  suggestionBatch.value += 1;
  selectedSuggestion.value = null;
}

function dismissSuggestions() {
  suggestionsDismissed.value = true;
  offerOpen.value = false;
  selectedSuggestion.value = null;
}

function applySelectedSuggestion() {
  const hex = selectedSuggestion.value;
  if (!hex) return;
  if (editingCustom.value) {
    draftColor.value = hex;
    draftHex.value = hex;
    selectedSuggestion.value = null;
    return;
  }
  customHex.value = hex;
  if (PRESET_HEXES.has(hex)) {
    emitUpdate(hex, null);
  } else {
    const keepName =
      props.accentName && props.accentName !== activeCustomColor.value
        ? props.accentName
        : customName.value && customName.value !== customColor.value
          ? customName.value
          : hex;
    emitUpdate(hex, keepName, hex, keepName);
  }
  selectedSuggestion.value = null;
}

function handleCustomSwatchClick() {
  if (!customColor.value) return;
  if (selected.value === customColor.value) {
    startEditCustom();
  } else {
    customHex.value = customColor.value;
    emitUpdate(customColor.value, customName.value, customColor.value, customName.value);
  }
}

function startEditCustom() {
  if (!customColor.value) return;
  draftName.value = customName.value;
  draftColor.value = customColor.value;
  draftHex.value = customColor.value;
  editError.value = null;
  editingCustom.value = true;
}

function onDraftColorInput(event: Event) {
  const value = (event.target as HTMLInputElement).value;
  draftColor.value = value;
  draftHex.value = value.toUpperCase();
}

function onDraftHexInput() {
  if (isValidAccentColor(draftHex.value)) {
    draftColor.value = draftHex.value.trim().toUpperCase();
  }
}

function saveCustomEdit() {
  const normalized = normalizeAccentColor(draftHex.value);
  if (!normalized) {
    editError.value = "Enter a 6-digit hex colour.";
    return;
  }
  const name = draftName.value.trim();
  if (name.length > 40) {
    editError.value = "Name must be 40 characters or fewer.";
    return;
  }
  editingCustom.value = false;
  editError.value = null;
  customHex.value = normalized;
  if (PRESET_HEXES.has(normalized)) {
    emitUpdate(normalized, null);
  } else {
    const nextName = name || normalized;
    emitUpdate(normalized, nextName, normalized, nextName);
  }
}

function cancelCustomEdit() {
  editingCustom.value = false;
  editError.value = null;
  if (customColor.value) {
    draftColor.value = customColor.value;
    draftHex.value = customColor.value;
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

    <div class="accent-picker__custom-area">
      <div class="accent-picker__custom-info">
        <span class="accent-picker__label">Custom colour</span>

      </div>
      <div class="accent-picker__custom-controls">
        <div class="accent-picker__custom">
          <input
            id="accent-color-input"
            type="color"
            class="accent-picker__color"
            :value="isValidAccentColor(customHex) ? normalizeAccentColor(customHex) : DEFAULT_ACCENT_HEX"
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
          <button
            type="button"
            class="hhb-btn hhb-btn--secondary hhb-btn--sm"
            :disabled="props.disabled || customInvalid"
            @click="applyCustomHex"
          >
            Apply
          </button>
        </div>
        <p v-if="customInvalid" class="accent-picker__warning" role="alert">
          Enter a 6-digit hex colour, for example #C82F4B.
        </p>
        <div v-if="previewColor && !accessible && !suggestionsDismissed" class="accent-picker__offer-wrap">
          <button
            v-if="!offerOpen"
            type="button"
            class="accent-picker__offer-trigger"
            title="See shades with easier readability"
            aria-label="See shades with easier readability"
            :disabled="props.disabled"
            @click="openSuggestions"
          >
            <Icon name="sparkles" :size="16" />
          </button>
          <div
            v-else-if="contrastSuggestions.length > 0"
            class="accent-picker__offer"
            role="note"
          >
          <p class="accent-picker__suggestion-text">
            For easier reading, here are a few nearby shades. Pick one if you like, or keep your colour as it is.
          </p>
          <div class="accent-picker__offer-row">
            <div class="accent-picker__suggestion-list">
              <button
                v-for="hex in contrastSuggestions"
                :key="hex"
                type="button"
                class="accent-picker__suggestion-swatch"
                :class="{ 'is-selected': selectedSuggestion === hex }"
                :style="{ backgroundColor: hex }"
                :aria-label="`Choose shade ${hex}`"
                :title="hex"
                :aria-pressed="selectedSuggestion === hex"
                :disabled="props.disabled"
                @click="selectContrastSuggestion(hex)"
              />
            </div>
            <div class="accent-picker__offer-actions">
              <button
                type="button"
                class="accent-picker__icon-btn"
                title="Show different shades"
                aria-label="Show different shade suggestions"
                :disabled="props.disabled"
                @click="refreshSuggestions"
              >
                <Icon name="repeat" :size="16" />
              </button>
              <button
                type="button"
                class="accent-picker__icon-btn"
                title="Keep my colour"
                aria-label="Keep my colour and dismiss suggestions"
                :disabled="props.disabled"
                @click="dismissSuggestions"
              >
                <Icon name="x" :size="16" />
              </button>
            </div>
          </div>
          <div v-if="selectedSuggestion" class="accent-picker__suggestion-selected">
            <span
              class="accent-picker__swatch"
              :style="{ backgroundColor: selectedSuggestion }"
              aria-hidden="true"
            />
            <span class="accent-picker__suggestion-selected-hex">{{ selectedSuggestion }}</span>
            <button
              type="button"
              class="hhb-btn hhb-btn--primary hhb-btn--sm"
              :disabled="props.disabled"
              @click="applySelectedSuggestion"
            >
              Apply
            </button>
          </div>
          </div>
        </div>
      </div>
    </div>

    <div v-if="showCustomSwatch" class="accent-picker__custom-swatch-row">
      <button
        v-if="!editingCustom"
        type="button"
        class="accent-picker__preset accent-picker__custom-swatch"
        :class="{ 'is-selected': selected === customColor }"
        :aria-pressed="selected === customColor"
        :aria-label="selected === customColor ? `Edit custom colour ${customName}` : `Use custom colour ${customName}`"
        :title="selected === customColor ? `Click to edit ${customName}` : `Click to use ${customName}`"
        :disabled="props.disabled"
        @click="handleCustomSwatchClick"
      >
        <span class="accent-picker__swatch" :style="{ backgroundColor: customColor ?? DEFAULT_ACCENT_HEX }" aria-hidden="true" />
        <span class="accent-picker__preset-name">{{ customName }}</span>
      </button>
      <div v-else class="accent-picker__editor">
        <input
          type="color"
          class="accent-picker__color"
          :value="isValidAccentColor(draftHex) ? draftHex : customColor ?? DEFAULT_ACCENT_HEX"
          :disabled="props.disabled"
          aria-label="Edit custom accent colour"
          @input="onDraftColorInput"
        >
        <input
          v-model="draftHex"
          type="text"
          class="hhb-input accent-picker__hex"
          placeholder="#C82F4B"
          maxlength="7"
          :disabled="props.disabled"
          aria-label="Edit custom accent hex colour"
          @input="onDraftHexInput"
        >
        <input
          v-model="draftName"
          type="text"
          class="hhb-input accent-picker__name-input"
          placeholder="Colour name"
          maxlength="40"
          :disabled="props.disabled"
          aria-label="Custom accent name"
        >
        <button
          type="button"
          class="hhb-btn hhb-btn--primary hhb-btn--sm"
          :disabled="props.disabled || editColorInvalid || editNameInvalid"
          @click="saveCustomEdit"
        >
          Save
        </button>
        <button
          type="button"
          class="hhb-btn hhb-btn--secondary hhb-btn--sm"
          :disabled="props.disabled"
          @click="cancelCustomEdit"
        >
          Cancel
        </button>
        <p v-if="editError" class="accent-picker__warning accent-picker__warning--full" role="alert">{{ editError }}</p>
      </div>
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

.accent-picker__custom-area {
  display: flex;
  flex-direction: column;
  gap: var(--hhb-space-2);
}

.accent-picker__custom-info {
  display: flex;
  flex-direction: column;
  gap: var(--hhb-space-2);
}

.accent-picker__custom-controls {
  display: flex;
  flex-direction: column;
  gap: var(--hhb-space-2);
}

.accent-picker__custom-swatch-row {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hhb-space-2);
}

.accent-picker__custom-swatch {
  width: auto;
  min-width: 9rem;
}

.accent-picker__editor {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--hhb-space-2);
  width: 100%;
  padding: var(--hhb-space-2);
  border: 1px solid var(--hhb-color-border);
  border-radius: var(--hhb-radius);
  background: var(--hhb-color-bg-alt);
}

.accent-picker__name-input {
  width: 9rem;
  font-size: var(--hhb-text-xs);
}

.accent-picker__warning--full {
  flex-basis: 100%;
}
.accent-picker__warning p {
  margin: 0;
}

.accent-picker__suggestion-text {
  line-height: var(--hhb-leading-normal);
}

.accent-picker__offer-wrap {
  display: flex;
  flex-direction: column;
  gap: var(--hhb-space-2);
}

.accent-picker__offer-trigger {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  align-self: flex-start;
  width: 2.1rem;
  height: 2.1rem;
  border: 1px solid var(--hhb-color-border-strong);
  border-radius: var(--hhb-radius-full);
  background: var(--hhb-color-bg-alt);
  color: var(--hhb-color-primary-dark);
  cursor: pointer;
}

.accent-picker__offer-trigger:hover {
  background: var(--hhb-color-primary-subtle);
  border-color: var(--hhb-color-primary);
}

.accent-picker__offer-trigger:focus-visible {
  outline: 2px solid var(--hhb-color-primary);
  outline-offset: 2px;
}

.accent-picker__offer {
  padding: var(--hhb-space-3);
  border: 1px solid var(--hhb-color-border);
  border-radius: var(--hhb-radius);
  background: var(--hhb-color-bg-alt);
  color: var(--hhb-color-text-secondary);
  font-size: var(--hhb-text-xs);
}

.accent-picker__offer-row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--hhb-space-2);
  flex-wrap: wrap;
  margin-top: var(--hhb-space-2);
}

.accent-picker__offer-actions {
  display: flex;
  gap: var(--hhb-space-1);
}

.accent-picker__icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 2.1rem;
  height: 2.1rem;
  border: 1px solid var(--hhb-color-border-strong);
  border-radius: var(--hhb-radius);
  background: var(--hhb-color-bg);
  color: var(--hhb-color-text-secondary);
  cursor: pointer;
}

.accent-picker__icon-btn:hover {
  background: var(--hhb-color-bg-elevated);
  color: var(--hhb-color-text);
}

.accent-picker__suggestion-list {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hhb-space-2);
}

.accent-picker__suggestion-swatch {
  width: 2.4rem;
  height: 2.4rem;
  padding: 0;
  border: 2px solid var(--hhb-color-border-strong);
  border-radius: var(--hhb-radius);
  cursor: pointer;
}

.accent-picker__suggestion-swatch:hover {
  border-color: var(--hhb-color-text-secondary);
}

.accent-picker__suggestion-swatch.is-selected {
  outline: 2px solid var(--hhb-color-text);
  outline-offset: 2px;
}

.accent-picker__suggestion-selected {
  display: flex;
  align-items: center;
  gap: var(--hhb-space-2);
  margin-top: var(--hhb-space-2);
  padding: var(--hhb-space-2);
  border: 1px solid var(--hhb-color-border);
  border-radius: var(--hhb-radius);
  background: var(--hhb-color-bg-alt);
  width: fit-content;
}

.accent-picker__suggestion-selected-hex {
  font-family: var(--hhb-font-mono);
  font-size: var(--hhb-text-xs);
  color: var(--hhb-color-text-secondary);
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
