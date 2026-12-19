<script setup lang="ts">
import { ref, computed } from "vue";
import { useConvexClient } from "convex-vue";
import { api } from "~~/convex/_generated/api";
import { parseSplitwiseCsv, type SplitwiseRow, type ImportPreview } from "~/utils/splitwiseImport";
import { useModalFocus } from "~/composables/useModalFocus";

const props = withDefaults(defineProps<{
  isOpen?: boolean;
  currentUserId: string;
  defaultCurrency?: string;
}>(), {
  isOpen: false,
  defaultCurrency: "USD",
});

const emit = defineEmits<{
  (e: "close"): void;
  (e: "imported", count: number): void;
}>();

const convexClient = useConvexClient();

type Step = "upload" | "preview" | "importing" | "done";
const step = ref<Step>("upload");
const fileName = ref("");
const parsed = ref<ImportPreview | null>(null);
const allRows = ref<SplitwiseRow[]>([]);
const error = ref<string | null>(null);
const importResult = ref<{ imported: number } | null>(null);
const dialogPanel = ref<HTMLElement | null>(null);
const { handleKeydown } = useModalFocus(dialogPanel, computed(() => props.isOpen));

const MAX_FILE_SIZE = 5 * 1024 * 1024;

const canImport = computed(() => (parsed.value?.validRows ?? 0) > 0 && step.value === "preview");

function handleFileSelect(event: Event) {
  const target = event.target as HTMLInputElement;
  const file = target.files?.[0];
  if (!file) return;

  error.value = null;
  fileName.value = file.name;

  if (file.size > MAX_FILE_SIZE) {
    error.value = `File too large. Maximum size is ${MAX_FILE_SIZE / 1024 / 1024}MB.`;
    return;
  }

  const reader = new FileReader();
  reader.onload = () => {
    const text = reader.result as string;
    try {
      const result = parseSplitwiseCsv(text);
      allRows.value = result.rows;
      const preview: ImportPreview = {
        totalRows: result.rows.length + result.errors.length,
        validRows: result.rows.length,
        errorCount: result.errors.length,
        categories: result.categories,
        currency: result.currency,
        previewRows: result.rows.slice(0, 10),
      };
      parsed.value = preview;
      step.value = "preview";
    } catch (e) {
      error.value = (e as Error).message || "Failed to parse CSV file";
    }
  };
  reader.onerror = () => {
    error.value = "Failed to read file";
  };
  reader.readAsText(file);
}

function reset() {
  step.value = "upload";
  fileName.value = "";
  parsed.value = null;
  allRows.value = [];
  error.value = null;
  importResult.value = null;
}

function handleClose() {
  reset();
  emit("close");
}

async function handleImport() {
  if (!parsed.value || !canImport.value) return;
  step.value = "importing";
  error.value = null;
  try {
    const expenses = allRows.value.map((r) => ({
      amount: r.cost,
      date: r.date,
      category: r.category,
      notes: r.description,
      paidBy: r.paidBy || props.currentUserId,
      currency: r.currency || props.defaultCurrency,
      splitPercent: r.splitPercent ?? undefined,
      importSource: "splitwise",
    }));
    const result = await convexClient.mutation(api.functions.expenses.batchImport, {
      expenses,
      importSource: "splitwise",
    });
    importResult.value = { imported: result.imported };
    step.value = "done";
    emit("imported", result.imported);
  } catch (e) {
    error.value = (e as Error).message || "Import failed";
    step.value = "preview";
  }
}
</script>

<template>
  <div v-if="isOpen" class="hhb-modal-overlay" @click.self="handleClose">
    <div
      ref="dialogPanel"
      class="hhb-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-title"
      @keydown="handleKeydown"
      @keydown.esc="handleClose"
    >
      <h2 id="import-title" class="hhb-modal-title">Import from Splitwise</h2>

      <div v-if="error" class="settings-error" role="alert">{{ error }}</div>

      <!-- Step 1: Upload -->
      <div v-if="step === 'upload'" class="import-step">
        <p class="hhb-hint">
          Export your data from Splitwise (Settings &rarr; Export Data), then upload the CSV file here.
          We'll import your expenses, categories, and splits.
        </p>
        <label class="import-file-label" for="import-file">
          <input
            id="import-file"
            type="file"
            accept=".csv,text/csv"
            class="import-file-input"
            aria-label="Choose CSV file"
            @change="handleFileSelect"
          >
          <span class="hhb-btn hhb-btn--primary">Choose CSV file</span>
        </label>
      </div>

      <!-- Step 2: Preview -->
      <div v-if="step === 'preview' && parsed" class="import-step">
        <p class="import-summary">
          Found <strong>{{ parsed.validRows }}</strong> valid expenses
          <span v-if="parsed.errorCount > 0" class="import-errors">
            ({{ parsed.errorCount }} row{{ parsed.errorCount === 1 ? "" : "s" }} with errors were skipped)
          </span>
        </p>
        <p v-if="parsed.currency" class="hhb-hint">Detected currency: {{ parsed.currency }}</p>
        <p v-if="parsed.categories.length > 0" class="hhb-hint">
          Categories: {{ parsed.categories.join(", ") }}
        </p>

        <div v-if="parsed.previewRows.length > 0" class="import-preview-table">
          <table>
            <thead>
              <tr>
                <th scope="col">Date</th>
                <th scope="col">Description</th>
                <th scope="col">Category</th>
                <th scope="col">Amount</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(row, idx) in parsed.previewRows" :key="idx">
                <td>{{ row.date }}</td>
                <td>{{ row.description.slice(0, 40) }}</td>
                <td>{{ row.category }}</td>
                <td>{{ row.currency }} {{ row.cost.toFixed(2) }}</td>
              </tr>
            </tbody>
          </table>
          <p v-if="parsed.validRows > 10" class="hhb-hint">
            Showing first 10 of {{ parsed.validRows }} expenses.
          </p>
        </div>

        <div class="import-actions">
          <button class="hhb-btn hhb-btn--secondary" @click="reset">Back</button>
          <button
            class="hhb-btn hhb-btn--primary"
            :disabled="!canImport"
            @click="handleImport"
          >
            Import {{ parsed.validRows }} expense{{ parsed.validRows === 1 ? "" : "s" }}
          </button>
        </div>
      </div>

      <!-- Step 3: Importing -->
      <div v-if="step === 'importing'" class="import-step">
        <p class="hhb-hint">Importing expenses...</p>
      </div>

      <!-- Step 4: Done -->
      <div v-if="step === 'done' && importResult" class="import-step">
        <p class="import-success">
          Successfully imported <strong>{{ importResult.imported }}</strong> expense{{ importResult.imported === 1 ? "" : "s" }}.
        </p>
        <div class="import-actions">
          <button class="hhb-btn hhb-btn--primary" @click="handleClose">Done</button>
        </div>
      </div>

      <button v-if="step !== 'importing'" class="hhb-btn hhb-btn--secondary import-close" @click="handleClose">
        Cancel
      </button>
    </div>
  </div>
</template>

<style scoped>
.import-step {
  display: flex;
  flex-direction: column;
  gap: var(--hhb-space-3);
  margin-top: var(--hhb-space-3);
}

.import-file-label {
  display: inline-block;
  cursor: pointer;
}

.import-file-input {
  position: absolute;
  width: 1px;
  height: 1px;
  opacity: 0;
  overflow: hidden;
}

.import-summary {
  margin: 0;
}

.import-errors {
  color: var(--hhb-color-error);
  font-size: var(--hhb-text-sm, 0.875rem);
}

.import-preview-table {
  overflow-x: auto;
  border: 1px solid var(--hhb-color-border);
  border-radius: var(--hhb-radius-md, 8px);
  margin-top: var(--hhb-space-2);
}

.import-preview-table table {
  width: 100%;
  border-collapse: collapse;
  font-size: var(--hhb-text-sm, 0.875rem);
}

.import-preview-table th,
.import-preview-table td {
  padding: var(--hhb-space-2, 8px);
  text-align: left;
  border-bottom: 1px solid var(--hhb-color-border);
}

.import-preview-table th {
  background: var(--hhb-color-bg-elevated);
  font-weight: 600;
}

.import-preview-table tbody tr:last-child td {
  border-bottom: none;
}

.import-actions {
  display: flex;
  gap: var(--hhb-space-2);
  justify-content: flex-end;
  margin-top: var(--hhb-space-3);
}

.import-success {
  color: var(--hhb-color-success);
  font-size: var(--hhb-text-lg, 1.125rem);
}

.import-close {
  position: absolute;
  top: var(--hhb-space-3);
  right: var(--hhb-space-3);
}
</style>