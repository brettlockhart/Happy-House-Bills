<script setup lang="ts">
import { ref, computed } from "vue";
import { useReports } from "~/composables/useReports";
import { useReportBuilder } from "~/composables/useReportBuilder";
import Icon from "~/components/Icon.vue";
import { useModalFocus } from "~/composables/useModalFocus";

const props = defineProps<{ visible: boolean }>();

const emit = defineEmits<{
  (e: "close"): void;
  (e: "created", reportId: string): void;
}>();

const { generate } = useReports();

const {
  config,
  format,
  scheduleCron,
  reportName,
  isScheduled,
  templates,
} = useReportBuilder();

type Step = "template" | "config" | "format" | "schedule";
const step = ref<Step>("template");
const selectedTemplate = ref<string>("");
const isSubmitting = ref(false);
const dialogPanel = ref<HTMLElement | null>(null);
const { handleKeydown } = useModalFocus(dialogPanel, computed(() => props.visible));

const nameError = computed(() => {
  if (!selectedTemplate.value && !reportName.value) {
    return "Select a template or enter a name";
  }
  return "";
});

function nextStep() {
  if (step.value === "template") {
    if (selectedTemplate.value) {
      step.value = "config";
    }
  } else if (step.value === "config") {
    step.value = "format";
  } else if (step.value === "format") {
    step.value = "schedule";
  }
}

function prevStep() {
  if (step.value === "config") step.value = "template";
  else if (step.value === "format") step.value = "config";
  else if (step.value === "schedule") step.value = "format";
}

function selectTemplate(templateId: string) {
  selectedTemplate.value = templateId;
  const template = templates.find((t) => t.id === templateId);
  if (template) {
    reportName.value = template.label;
  }
}

async function submitReport() {
  if (!selectedTemplate.value && !reportName.value) {
    return;
  }
  isSubmitting.value = true;
  try {
    const report = await generate({
      name: reportName.value || templates.find((t) => t.id === selectedTemplate.value)?.label || "Report",
      type: selectedTemplate.value || "custom",
      config: {
        dateRange: config.value.dateRange || "month",
        dateFrom: config.value.dateFrom,
        dateTo: config.value.dateTo,
      },
      format: format.value,
      scheduleCron: isScheduled.value ? scheduleCron.value : undefined,
    });
    emit("created", report.id);
  } finally {
    isSubmitting.value = false;
  }
}

const canSubmit = computed(() => selectedTemplate.value || reportName.value);
</script>

<template>
  <transition name="fade">
    <div v-if="visible" class="report-builder-modal">
      <div class="modal-overlay" @click="$emit('close')"/>
      <div
        ref="dialogPanel"
        class="modal-content"
        role="dialog"
        aria-modal="true"
        aria-label="Create custom report"
        @keydown="handleKeydown"
        @keydown.esc="$emit('close')"
      >
        <header class="modal-header">
          <h3 class="modal-title">Create Custom Report</h3>
          <button class="modal-close" aria-label="Close" @click="$emit('close')"><Icon name="x" :size="20" /></button>
        </header>

        <section v-if="step === 'template'" class="modal-body">
          <p class="modal-description">Select a report template or build a custom report.</p>

          <div
            v-for="template in templates"
            :key="template.id"
            class="template-option"
            :class="{ selected: selectedTemplate === template.id }"
            @click="selectTemplate(template.id)"
          >
            <input
              :id="template.id"
              v-model="selectedTemplate"
              type="radio"
              name="template"
              :value="template.id"
              class="template-radio"
            >
            <label :for="template.id" class="template-label">
              <span class="template-name">{{ template.label }}</span>
              <span class="template-desc">{{ template.description }}</span>
            </label>
          </div>

          <p v-if="selectedTemplate" class="template-selected">
            Selected: {{ templates.find((t) => t.id === selectedTemplate)?.label }}
          </p>
          <p v-if="nameError" class="form-error">{{ nameError }}</p>
        </section>

        <section v-if="step === 'config'" class="modal-body">
          <p class="modal-description">Set the date range and filters for your report.</p>

          <div class="form-group">
            <label class="form-label">Date Range</label>
            <select v-model="config.dateRange" class="hhb-input form-select">
              <option value="week">Week</option>
              <option value="month" selected>Month</option>
              <option value="quarter">Quarter</option>
              <option value="year">Year</option>
              <option value="custom">Custom range</option>
            </select>
          </div>

          <div v-if="config.dateRange === 'custom'" class="form-group">
            <label class="form-label">Date From</label>
            <input v-model="config.dateFrom" type="date" class="hhb-input form-input" >
          </div>

          <div v-if="config.dateRange === 'custom'" class="form-group">
            <label class="form-label">Date To</label>
            <input v-model="config.dateTo" type="date" class="hhb-input form-input" >
          </div>

          <div v-else class="form-hint">
            Using preset: {{ config.dateRange }}
          </div>
        </section>

        <section v-if="step === 'format'" class="modal-body">
          <p class="modal-description">Choose the output format for your report.</p>

          <div class="format-option">
            <input id="csv" v-model="format" type="radio" name="format" value="csv" class="format-radio" >
            <label for="csv" class="format-label">CSV (spreadsheets)</label>
          </div>

          <div class="format-option">
            <input id="json" v-model="format" type="radio" name="format" value="json" class="format-radio" >
            <label for="json" class="format-label">JSON (programmatic)</label>
          </div>

          <p v-if="format === 'csv'" class="format-hint">
            CSV includes headers and is compatible with Excel/Google Sheets.
          </p>
          <p v-if="format === 'json'" class="format-hint">
            JSON format includes metadata and is suitable for programmatic consumption.
          </p>
        </section>

        <section v-if="step === 'schedule'" class="modal-body">
          <p class="modal-description">Schedule when the report should be generated and emailed.</p>

          <div class="form-group">
            <label class="form-label">Report Name</label>
            <input
              v-model="reportName"
              type="text"
              class="hhb-input form-input"
              :placeholder="selectedTemplate ? templates.find(t => t.id === selectedTemplate)?.label : 'Enter a name for your custom report'"
            >
          </div>

          <div class="form-group">
            <label class="form-label">
              <input v-model="isScheduled" type="checkbox" > Schedule this report
            </label>
          </div>

          <div v-if="isScheduled" class="form-group">
            <label class="form-label">Cron Schedule</label>
            <input v-model="scheduleCron" type="text" class="hhb-input form-input" placeholder="e.g. 0 6 * * *" >
            <p class="form-hint">
              Leave blank for one-time report. Enter a cron expression (e.g. "0 6 * * *" for daily at 6am).
            </p>
          </div>

          <div v-if="nameError" class="form-error">{{ nameError }}</div>
        </section>

        <div class="modal-footer">
          <button v-if="step !== 'template'" class="hhb-btn hhb-btn--secondary" @click="prevStep">Back</button>
          <button v-if="step !== 'schedule'" class="hhb-btn hhb-btn--primary" @click="nextStep">Next</button>
          <button v-else class="hhb-btn hhb-btn--primary" :disabled="isSubmitting || !canSubmit" @click="submitReport">
            {{ isScheduled ? "Export & Schedule" : "Export" }}
          </button>
          <button class="hhb-btn hhb-btn--secondary" @click="$emit('close')">Cancel</button>
        </div>
      </div>
    </div>
  </transition>
</template>

<style scoped>
.fade-enter-active,
.fade-leave-active {
  transition: opacity var(--hhb-transition);
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}

.report-builder-modal .modal-overlay {
  position: fixed;
  inset: 0;
  background: var(--hhb-color-scrim);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: var(--hhb-z-fullscreen);
}

.report-builder-modal .modal-content {
  background: var(--hhb-color-bg-elevated);
  border: 1px solid var(--hhb-color-border);
  border-radius: var(--hhb-radius-2xl);
  box-shadow: var(--hhb-shadow-xl);
  width: 90%;
  max-width: 32rem;
  max-height: 90vh;
  overflow-y: auto;
}

.report-builder-modal .modal-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: var(--hhb-space-4) var(--hhb-space-5);
  border-bottom: 1px solid var(--hhb-color-border);
}

.report-builder-modal .modal-title {
  font-size: var(--hhb-text-xl);
  font-weight: var(--hhb-font-semibold);
  color: var(--hhb-color-text);
}

.report-builder-modal .modal-close {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 2.5rem;
  height: 2.5rem;
  background: none;
  border: none;
  border-radius: var(--hhb-radius);
  color: var(--hhb-color-text-secondary);
  cursor: pointer;
  transition: background var(--hhb-transition), color var(--hhb-transition);
}

.report-builder-modal .modal-close:hover {
  background: var(--hhb-color-bg-sunken);
  color: var(--hhb-color-text);
}

.report-builder-modal .modal-body {
  padding: var(--hhb-space-5);
}

.report-builder-modal .modal-description {
  margin: 0 0 var(--hhb-space-4);
  font-size: var(--hhb-text-sm);
  color: var(--hhb-color-text-secondary);
}

.report-builder-modal .modal-footer {
  display: flex;
  justify-content: flex-end;
  flex-wrap: wrap;
  padding: var(--hhb-space-4) var(--hhb-space-5);
  border-top: 1px solid var(--hhb-color-border);
  gap: var(--hhb-space-2);
}

.report-builder-modal .template-option {
  display: flex;
  align-items: center;
  gap: var(--hhb-space-3);
  padding: var(--hhb-space-3);
  border: 1px solid var(--hhb-color-border);
  border-radius: var(--hhb-radius);
  margin-bottom: var(--hhb-space-2);
  cursor: pointer;
  transition: border-color var(--hhb-transition), background var(--hhb-transition);
}

.report-builder-modal .template-option:hover {
  border-color: var(--hhb-color-border-strong);
}

.report-builder-modal .template-option.selected {
  border-color: var(--hhb-color-primary);
  background: var(--hhb-color-primary-subtle);
}

.report-builder-modal .template-radio {
  accent-color: var(--hhb-color-primary);
}

.report-builder-modal .template-label {
  display: flex;
  flex-direction: column;
  gap: var(--hhb-space-1);
}

.report-builder-modal .template-name {
  font-size: var(--hhb-text-sm);
  font-weight: var(--hhb-font-medium);
  color: var(--hhb-color-text);
}

.report-builder-modal .template-desc {
  font-size: var(--hhb-text-xs);
  color: var(--hhb-color-text-secondary);
}

.report-builder-modal .template-selected {
  margin-top: var(--hhb-space-2);
  font-size: var(--hhb-text-sm);
  color: var(--hhb-color-primary);
}

.report-builder-modal .format-option {
  display: flex;
  align-items: center;
  gap: var(--hhb-space-3);
  padding: var(--hhb-space-3);
  border: 1px solid var(--hhb-color-border);
  border-radius: var(--hhb-radius);
  margin-bottom: var(--hhb-space-2);
  cursor: pointer;
  transition: border-color var(--hhb-transition);
}

.report-builder-modal .format-option:hover {
  border-color: var(--hhb-color-border-strong);
}

.report-builder-modal .format-radio {
  accent-color: var(--hhb-color-primary);
}

.report-builder-modal .format-label {
  font-size: var(--hhb-text-sm);
  color: var(--hhb-color-text-secondary);
}

.report-builder-modal .format-hint {
  font-size: var(--hhb-text-xs);
  color: var(--hhb-color-text-secondary);
  margin-top: var(--hhb-space-2);
}

.report-builder-modal .form-group {
  margin-bottom: var(--hhb-space-4);
}

.report-builder-modal .form-label {
  display: block;
  font-size: var(--hhb-text-sm);
  font-weight: var(--hhb-font-medium);
  color: var(--hhb-color-text);
  margin-bottom: var(--hhb-space-2);
}

.report-builder-modal .form-hint {
  font-size: var(--hhb-text-xs);
  color: var(--hhb-color-text-secondary);
  margin-top: var(--hhb-space-2);
}

.report-builder-modal .form-error {
  font-size: var(--hhb-text-sm);
  color: var(--hhb-color-error);
  margin-top: var(--hhb-space-2);
  display: block;
}

@media (prefers-reduced-motion: reduce) {
  .fade-enter-active,
  .fade-leave-active {
    transition: none;
  }
}
</style>
