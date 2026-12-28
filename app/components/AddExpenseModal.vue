<template>
  <div v-if="isOpen" class="hhb-modal-overlay" @click.self="handleClose">
    <div
      ref="modalRoot"
      class="hhb-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
      @keydown.esc="handleClose"
      @keydown="handleModalKeydown"
    >
      <h2 id="modal-title" class="hhb-modal-title">{{ props.expense ? "Edit Expense" : "Add Expense" }}</h2>
      <form class="hhb-stack" @submit.prevent="handleSubmit">
        <div
          v-if="!props.expense && ocrState.status !== 'idle'"
          class="ocr-status"
          role="status"
          aria-live="polite"
        >
          <div class="ocr-progress">
            <span>{{ ocrStatusText }}</span>
            <progress :value="ocrState.progress" max="100" :aria-label="ocrStatusText" />
          </div>
          <p v-if="ocrState.status === 'error'" class="ocr-error" role="alert">{{ ocrState.error }}</p>
          <p v-if="ocrState.result?.lowConfidence && !liveTotalMismatch" class="ocr-warning">
            <Icon name="alert-triangle" :size="16" /> Please verify the scanned values before saving.
          </p>
          <div v-if="liveTotalMismatch" class="ocr-mismatch" role="alert">
            <p class="ocr-mismatch__title"><Icon name="alert-triangle" :size="16" /> Total doesn't match line items</p>
            <p class="ocr-mismatch__detail">
              Receipt total: <strong>{{ formatCurrency(ocrState.result?.total ?? 0) }}</strong>
              · Items add up to: <strong>{{ formatCurrency(liveItemsTotal) }}</strong>
              · Difference: <strong>{{ formatCurrency(liveTotalMismatch) }}</strong>
            </p>
            <p class="ocr-mismatch__hint">Check the line items above. A price may be missing or incorrect.</p>
          </div>
          <div class="ocr-controls">
            <button
              v-if="ocrState.status === 'error' && receiptFiles.length"
              type="button"
              class="hhb-btn hhb-btn--sm hhb-btn--secondary"
              @click="handleReceiptChange(receiptFiles)"
            >
              Retry scan
            </button>
            <button
              v-if="ocrState.status === 'preprocessing' || ocrState.status === 'uploading' || ocrState.status === 'processing'"
              type="button"
              class="hhb-btn hhb-btn--sm hhb-btn--ghost"
              @click="cancelScan"
            >
              Cancel scan
            </button>
          </div>
        </div>

        <ReceiptUploader
          v-if="!props.expense"
          v-model="receiptFiles"
          @change="handleReceiptChange"
        />

        <p v-if="!props.expense && ocrState.status === 'done' && ocrSourceLabel" class="ocr-source">
          <span class="hhb-badge" :class="ocrSourceLabel.cls"><Icon name="check" :size="12" /> {{ ocrSourceLabel.text }}</span>
        </p>

        <div class="hhb-field hhb-amount-hero">
          <label class="hhb-label" for="exp-amount">Amount</label>
          <input
            id="exp-amount"
            v-model.number="form.amount"
            class="hhb-input hhb-amount-hero__field"
            type="number"
            step="0.01"
            min="0.01"
            max="1000000"
            inputmode="decimal"
            placeholder="0.00"
            required
            @input="markDirty('amount')"
          >
          <div v-if="ocrState.result?.taxTotal !== undefined" class="tax-breakdown">
            <div v-if="ocrState.result.subtotal !== undefined" class="tax-row">
              <span class="tax-row__label">Subtotal</span>
              <span class="tax-row__value">{{ formatCurrency(ocrState.result.subtotal) }}</span>
            </div>
            <div class="tax-row">
              <span class="tax-row__label">
                Tax<span v-if="ocrState.result.taxRate"> ({{ ocrState.result.taxRate }}%)</span>
                <span v-if="ocrState.result.taxInclusive === false" class="tax-row__tag">added</span>
                <span v-else-if="ocrState.result.taxInclusive === true" class="tax-row__tag">included</span>
              </span>
              <span class="tax-row__value">{{ formatCurrency(ocrState.result.taxTotal) }}</span>
            </div>
            <div v-if="ocrState.result.currency" class="tax-row tax-row--currency">
              <span class="tax-row__label">Currency</span>
              <span class="tax-row__value">{{ ocrState.result.currency }}</span>
            </div>
          </div>
        </div>

        <div class="hhb-quick-row">
          <div class="hhb-field hhb-quick-row__date">
            <label class="hhb-label" for="exp-date">Date</label>
            <input id="exp-date" v-model="form.date" class="hhb-input" type="date" required @input="markDirty('date')">
            <p v-if="datePreview && !isDateAmbiguous" class="date-preview">{{ datePreview }}</p>
            <p v-if="dateWarning" class="date-warning">{{ dateWarning }}</p>
            <div v-if="isDateAmbiguous" class="date-ambiguous" role="alert">
              <p class="date-ambiguous__title"><Icon name="alert-triangle" :size="16" /> Ambiguous date. Please confirm</p>
              <p class="date-ambiguous__text">
                Read as: <strong>{{ datePreview }}</strong>
              </p>
              <p v-if="dateSwapPreview" class="date-ambiguous__alt">
                Could also be: <button type="button" class="date-swap-btn" @click="swapDayMonth">{{ dateSwapPreview }}</button>
              </p>
              <p class="date-ambiguous__hint">Tap the alternative if this date looks wrong.</p>
            </div>
          </div>

          <div class="hhb-field hhb-quick-row__category">
            <label class="hhb-label" for="exp-category">Category</label>
            <div class="hhb-row">
              <input id="exp-category" v-model="form.category" type="text" placeholder="Type category name" class="hhb-input" @input="markDirty('category')">
              <button type="button" class="hhb-btn hhb-btn--secondary" @click="categoryPickerOpen = true">Browse</button>
            </div>
            <div v-if="selectedCategory" class="hhb-mt-1">
              <CategoryBadge :category="selectedCategory.name" :color="selectedCategory.color" :icon="selectedCategory.icon" />
            </div>
            <label v-if="!props.expense" class="hhb-autocat-toggle">
              <input v-model="autoCategorise" type="checkbox" class="hhb-autocat-checkbox">
              <span class="hhb-autocat-label">{{ spell("Auto-categorise from receipt") }}</span>
            </label>
          </div>
        </div>

        <CategoryPicker v-model="categoryPickerOpen" @select="handleCategorySelect" />

        <div class="hhb-details" :class="{ 'hhb-details--open': detailsOpen }">
          <button
            type="button"
            class="hhb-details__toggle"
            :aria-expanded="detailsOpen"
            aria-controls="hhb-details-panel"
            @click="toggleDetails"
          >
            <span class="hhb-details__chevron" aria-hidden="true">{{ detailsOpen ? "▾" : "▸" }}</span>
            <span class="hhb-details__label">Details</span>
            <span v-if="autoFilledCount > 0" class="hhb-details__badge">{{ autoFilledCount }} auto-filled</span>
            <span v-else class="hhb-details__hint">Store, notes, split & items</span>
          </button>
          <div
            id="hhb-details-panel"
            class="hhb-details__panel"
            :aria-hidden="!detailsOpen"
          >
            <div class="hhb-details__panel-inner">
              <div v-if="lineItems.length > 0" class="hhb-field">
                <label class="hhb-label">Line items</label>
                <ul class="hhb-line-items-editor">
                  <li
                    v-for="(item, i) in lineItems"
                    :key="i"
                    class="hhb-line-item-edit"
                  >
                    <input
                      v-model="item.description"
                      class="hhb-input hhb-line-item-edit__desc"
                      type="text"
                      placeholder="Description"
                      maxlength="200"
                    >
                    <input
                      v-model.number="item.quantity"
                      class="hhb-input hhb-line-item-edit__qty"
                      type="number"
                      step="1"
                      min="0"
                      inputmode="decimal"
                      placeholder="Qty"
                    >
                    <input
                      v-model.number="item.unitPrice"
                      class="hhb-input hhb-line-item-edit__price"
                      type="number"
                      step="0.01"
                      min="0"
                      inputmode="decimal"
                      placeholder="Unit $"
                    >
                    <input
                      v-model.number="item.totalPrice"
                      class="hhb-input hhb-line-item-edit__total"
                      type="number"
                      step="0.01"
                      min="0"
                      inputmode="decimal"
                      placeholder="Total $"
                    >
                    <label class="hhb-line-item-edit__personal" :title="'Mark item as personal'">
                      <input v-model="item.isPersonal" type="checkbox" class="hhb-line-item-personal-checkbox">
                      <span class="hhb-line-item-personal-icon"><Icon name="user" :size="16" /></span>
                    </label>
                    <button
                      v-if="pendingRemoveIndex !== i"
                      type="button"
                      class="hhb-btn hhb-btn--sm hhb-btn--ghost hhb-line-item-edit__remove"
                      aria-label="Remove line item"
                      @click="pendingRemoveIndex = i"
                    >
                      <Icon name="x" :size="16" />
                    </button>
                    <template v-else>
                      <button
                        type="button"
                        class="hhb-btn hhb-btn--sm hhb-btn--ghost hhb-line-item-edit__confirm-remove"
                        aria-label="Cancel remove"
                        @click="pendingRemoveIndex = null"
                      >
                        <Icon name="x" :size="16" />
                      </button>
                      <button
                        type="button"
                        class="hhb-btn hhb-btn--sm hhb-btn--danger hhb-line-item-edit__confirm-yes"
                        aria-label="Confirm remove"
                        @click="removeLineItem(i)"
                      >
                        <Icon name="check" :size="16" />
                      </button>
                    </template>
                  </li>
                </ul>
                <button type="button" class="hhb-btn hhb-btn--sm hhb-btn--secondary" @click="addLineItem">
                  + Add item
                </button>
              </div>

              <div class="hhb-field">
                <label class="hhb-label" for="exp-store">Store <span class="hhb-hint">(optional)</span></label>
                <input id="exp-store" v-model="form.store" class="hhb-input" type="text" placeholder="e.g. Walmart" maxlength="200" @input="markDirty('store')">
                <p v-if="ocrState.result?.storeNote && !props.expense" class="store-note">{{ ocrState.result.storeNote }}</p>
              </div>

              <div class="hhb-field">
                <label class="hhb-label" for="exp-notes">Notes</label>
                <textarea id="exp-notes" v-model="form.notes" class="hhb-textarea" maxlength="2000" />
              </div>

              <div class="hhb-field">
                <label class="hhb-label" for="exp-share">Your responsibility</label>
                <div class="hhb-share-row">
                  <span class="hhb-share-label">{{ form.isPersonal ? "Personal (100%)" : `${form.share}%` }}</span>
                  <input
                    id="exp-share"
                    v-model.number="form.share"
                    class="hhb-slider"
                    type="range"
                    min="0"
                    max="100"
                    step="1"
                    :disabled="isSaving || form.isPersonal"
                  >
                </div>
                <p class="hhb-hint">
                  <template v-if="form.isPersonal">Marked as personal. Not shared with the group</template>
                  <template v-else>{{ form.share }}% you · {{ 100 - form.share }}% others</template>
                </p>
                <label class="hhb-personal-toggle">
                  <input v-model="form.isPersonal" type="checkbox" class="hhb-personal-checkbox">
                  <span class="hhb-personal-label">Mark as personal (exempt from shared split)</span>
                </label>
              </div>
            </div>
          </div>
        </div>

        <p v-if="submitLocalError || submitError" class="form-error" role="alert">
          {{ submitLocalError || submitError }}
        </p>

        <div class="hhb-modal-actions">
          <button type="button" class="hhb-btn hhb-btn--secondary" :disabled="isSaving" @click="handleClose">Cancel</button>
          <button type="submit" class="hhb-btn hhb-btn--primary" :disabled="isSaving">
            {{ isSaving ? "Saving…" : (props.expense ? "Save" : "Add") }}
          </button>
        </div>

        <div v-if="props.expense" class="hhb-delete-section">
          <button
            v-if="!confirmDelete"
            type="button"
            class="hhb-btn hhb-btn--sm hhb-btn--ghost hhb-delete-btn"
            @click="confirmDelete = true"
          >
            <Icon name="trash" :size="16" /> Delete expense
          </button>
          <div v-else class="hhb-delete-confirm">
            <p class="hhb-delete-confirm__text">Are you sure? This cannot be undone.</p>
            <div class="hhb-delete-confirm__actions">
              <button
                type="button"
                class="hhb-btn hhb-btn--sm hhb-btn--ghost"
                @click="confirmDelete = false"
              >
                Cancel
              </button>
              <button
                type="button"
                class="hhb-btn hhb-btn--sm hhb-btn--danger"
                :disabled="isDeleting"
                @click="handleDelete"
              >
                {{ isDeleting ? "Deleting…" : "Yes, delete" }}
              </button>
            </div>
          </div>
        </div>
      </form>
    </div>
  </div>
</template>

<script setup lang="ts">
import { reactive, ref, computed, watch, onUnmounted } from "vue";
import { useGoogleOCR, userTimezone } from "~/composables/useGoogleOCR";
import type { OcrResult, LineItem } from "~/composables/useGoogleOCR";
import { useCategories } from "~/composables/useAdvancedFeatures";
import { useModalFocus } from "~/composables/useModalFocus";
import CategoryPicker from "~/components/CategoryPicker.vue";
import CategoryBadge from "~/components/CategoryBadge.vue";
import ReceiptUploader from "~/components/ReceiptUploader.vue";
import Icon from "~/components/Icon.vue";
import { formatCurrency } from "~/utils/formatting";
import { useSpelling } from "~/utils/spelling";
import { isValidReceiptDate, isAmbiguousDate, formatDatePreference } from "~/composables/useDateFormat";
import { useConvexClient } from "convex-vue";
import { api } from "~~/convex/_generated/api";
import type { Id, Doc } from "~~/convex/_generated/dataModel";

type Category = Doc<"categories">;

const props = withDefaults(defineProps<{
  isOpen?: boolean;
  currentUserId: string;
  isSaving?: boolean;
  submitError?: string | null;
  expense?: {
    id: Id<"expenses">;
    amount: number;
    date: string;
    category: string;
    categoryId?: Id<"categories">;
    notes?: string;
    store?: string;
    share?: number;
    isPersonal?: boolean;
    taxTotal?: number;
    taxInclusive?: boolean;
    taxRate?: number;
    subtotal?: number;
    currency?: string;
    lineItems?: Array<{
      description: string;
      quantity?: number;
      unitPrice?: number;
      totalPrice?: number;
      categoryHint?: string;
    }>;
  };
}>(), {
  isOpen: false,
  isSaving: false,
  submitError: null,
  expense: undefined,
});

const modalRoot = ref<HTMLElement | null>(null);
const { handleKeydown: handleModalKeydown } = useModalFocus(
  modalRoot,
  computed(() => props.isOpen),
);

const emit = defineEmits<{
  (e: "close"): void;
  (e: "delete", expenseId: Id<"expenses">): void;
  (e: "submit", expense: {
    id?: Id<"expenses">;
    amount: number;
    date: string;
    category: string;
    categoryId?: Id<"categories">;
    notes?: string;
    paidBy: string;
    share?: number;
    isPersonal?: boolean;
    taxTotal?: number;
    taxInclusive?: boolean;
    taxRate?: number;
    subtotal?: number;
    currency?: string;
    receiptImageId?: Id<"_storage">;
    receiptImageIds?: Id<"_storage">[];
    receiptPHash?: string;
    receiptFingerprint?: string;
    store?: string;
    ocrSource?: string;
    ocrConfidence?: number;
    ocrRawText?: string;
    ocrNeedsReview?: boolean;
    clientRequestId?: string;
    lineItems?: Array<{
      description: string;
      quantity?: number;
      unitPrice?: number;
      totalPrice?: number;
      categoryHint?: string;
    }>;
  }): void;
}>();

const form = reactive({
  amount: 0,
  date: new Date().toISOString().split("T")[0]!,
  category: "other",
  categoryId: undefined as Id<"categories"> | undefined,
  notes: "",
  paidBy: props.currentUserId,
  store: "",
  share: 50,
  isPersonal: false,
  taxTotal: undefined as number | undefined,
  taxInclusive: undefined as boolean | undefined,
  taxRate: undefined as number | undefined,
  subtotal: undefined as number | undefined,
  currency: undefined as string | undefined,
});
const selectedCategory = ref<Category | null>(null);
const categoryPickerOpen = ref(false);
const { data: categories } = useCategories();
const { spell } = useSpelling();
const autoCategorise = ref(
  typeof localStorage !== "undefined" ? localStorage.getItem("hhb-auto-categorise") !== "false" : true,
);

watch(autoCategorise, (val) => {
  if (typeof localStorage !== "undefined") {
    localStorage.setItem("hhb-auto-categorise", String(val));
  }
});

const categoryNamesForOcr = computed(() => {
  const cats = (categories.value as Category[] | undefined) ?? [];
  return cats.filter((c) => !c.deletedAt).map((c) => c.name);
});
const receiptFiles = ref<File[]>([]);
const { state: ocrState, processReceipt, uploadPending, reset: resetOcr } = useGoogleOCR();
const dirtyFields = new Set<"amount" | "date" | "store" | "category">();
const submitLocalError = ref<string | null>(null);
const lineItems = ref<LineItem[]>([]);
const pendingRemoveIndex = ref<number | null>(null);
const confirmDelete = ref(false);
const isDeleting = ref(false);
const detailsOpen = ref(false);
const userToggledDetails = ref(false);
const storeAutoFilled = ref(false);
let currentOcrResult: OcrResult | undefined;

/** Count of Details fields the receipt scan has auto-filled, to reassure users
 *  they can skip the collapsed panel. Only meaningful for new (non-edit) entries.
 *  `storeAutoFilled` is a reactive flag set when the scan fills the store and
 *  cleared in `markDirty("store")`, so the badge stays correct without relying
 *  on the non-reactive `dirtyFields` Set. */
const autoFilledCount = computed(() => {
  if (props.expense) return 0;
  let n = 0;
  if (form.store && storeAutoFilled.value) n += 1;
  if (lineItems.value.length > 0) n += 1;
  if (form.taxTotal !== undefined) n += 1;
  return n;
});

const liveItemsTotal = computed(() =>
  lineItems.value.reduce((sum, li) => sum + (li.totalPrice || 0), 0),
);
const liveTotalMismatch = computed(() => {
  const receiptTotalStr = ocrState.value?.result?.total;
  if (!receiptTotalStr) return undefined;
  const receiptTotal = parseFloat(receiptTotalStr);
  if (!Number.isFinite(receiptTotal) || lineItems.value.length === 0) return undefined;
  const diff = Math.round((receiptTotal - liveItemsTotal.value) * 100) / 100;
  return Math.abs(diff) > 0.05 ? diff : undefined;
});

const dateWarning = computed(() => {
  if (!form.date) return undefined;
  const result = isValidReceiptDate(form.date);
  return result.warning;
});

const isDateAmbiguous = computed(() => {
  if (!form.date) return false;
  return isAmbiguousDate(form.date);
});

const datePreview = computed(() => {
  if (!form.date) return "";
  return formatDatePreference(form.date, "dd mmm yyyy");
});

const dateSwapPreview = computed(() => {
  if (!form.date) return "";
  const d = new Date(form.date);
  if (isNaN(d.getTime())) return "";
  const day = d.getDate();
  const month = d.getMonth() + 1;
  if (day > 12 || day === month) return "";
  const swapped = new Date(d.getFullYear(), day - 1, month);
  if (isNaN(swapped.getTime())) return "";
  return formatDatePreference(swapped.toISOString(), "dd mmm yyyy");
});

const convexClient = useConvexClient();
const correctionBypass = import.meta.dev;
let ocrRunId = 0;
let ocrPromise: Promise<void> | null = null;
let clientRequestId = "";

watch(() => props.isOpen, () => {
  ocrRunId++;
  resetOcr();
  currentOcrResult = undefined;
  confirmDelete.value = false;
  pendingRemoveIndex.value = null;
  if (props.isOpen) {
    resetForm();
    clientRequestId = crypto.randomUUID();
  }
});

watch(() => props.expense, (exp) => {
  if (exp) {
    form.amount = exp.amount;
    form.date = exp.date;
    form.category = exp.category;
    form.categoryId = exp.categoryId;
    form.notes = exp.notes || "";
    form.store = exp.store || "";
    if (typeof exp.share === "number") form.share = exp.share;
    if (typeof exp.isPersonal === "boolean") form.isPersonal = exp.isPersonal;
    if (typeof exp.taxTotal === "number") form.taxTotal = exp.taxTotal;
    if (typeof exp.taxInclusive === "boolean") form.taxInclusive = exp.taxInclusive;
    if (typeof exp.taxRate === "number") form.taxRate = exp.taxRate;
    if (typeof exp.subtotal === "number") form.subtotal = exp.subtotal;
    if (typeof exp.currency === "string") form.currency = exp.currency;
    if (exp.lineItems?.length) {
      lineItems.value = exp.lineItems.map((li) => ({
        description: li.description,
        quantity: li.quantity ?? 1,
        unitPrice: li.unitPrice ?? 0,
        totalPrice: li.totalPrice ?? 0,
        categoryHint: li.categoryHint ?? "other",
        confidence: 0,
        lowConfidence: false,
        isPersonal: typeof li.isPersonal === "boolean" ? li.isPersonal : undefined,
      }));
    } else {
      lineItems.value = [];
    }
    dirtyFields.clear();
    // Editing existing data: surface everything so nothing is hidden.
    detailsOpen.value = true;
    userToggledDetails.value = false;
    storeAutoFilled.value = false;
  } else {
    lineItems.value = [];
    detailsOpen.value = false;
    userToggledDetails.value = false;
    storeAutoFilled.value = false;
  }
}, { immediate: true });

onUnmounted(() => {
  ocrRunId++;
  resetOcr();
});

function markDirty(field: "amount" | "date" | "store" | "category") {
  dirtyFields.add(field);
  if (field === "store") storeAutoFilled.value = false;
}

function toggleDetails() {
  detailsOpen.value = !detailsOpen.value;
  userToggledDetails.value = true;
}

function swapDayMonth() {
  if (!form.date) return;
  const d = new Date(form.date);
  if (isNaN(d.getTime())) return;
  const day = d.getDate();
  const month = d.getMonth() + 1;
  if (day > 12 || day === month) return;
  const swapped = new Date(d.getFullYear(), day - 1, month);
  if (isNaN(swapped.getTime())) return;
  form.date = swapped.toISOString().split("T")[0]!;
  dirtyFields.add("date");

  // Record the correction for future AI date disambiguation
  const originalDay = d.getDate();
  const originalMonth = d.getMonth() + 1;
  const wasDayFirst = originalDay <= 12 && originalDay < originalMonth;
  const convention = wasDayFirst ? "mm/dd" : "dd/mm";
  convexClient.mutation(api.dateLearning.recordCorrection, {
    store: form.store || undefined,
    timezone: userTimezone,
    convention,
    bypass: correctionBypass,
  }).catch(() => { /* non-critical */ });
}

/** Record a positive confirmation when the user saves an ambiguous date without swapping. */
function confirmDateConvention() {
  if (!form.date || !isDateAmbiguous.value) return;
  const d = new Date(form.date);
  if (isNaN(d.getTime())) return;
  const day = d.getDate();
  const month = d.getMonth() + 1;
  const convention = day < month ? "dd/mm" : "mm/dd";
  convexClient.mutation(api.dateLearning.recordConfirmation, {
    store: form.store || undefined,
    timezone: userTimezone,
    convention,
    bypass: correctionBypass,
  }).catch(() => { /* non-critical */ });
}

function resetForm() {
  form.amount = 0;
  form.date = new Date().toISOString().split("T")[0]!;
  form.category = "other";
  form.categoryId = undefined;
  form.notes = "";
  form.paidBy = props.currentUserId;
  form.store = "";
  form.share = 50;
  form.isPersonal = false;
  form.taxTotal = undefined;
  form.taxInclusive = undefined;
  form.taxRate = undefined;
  form.subtotal = undefined;
  form.currency = undefined;
  selectedCategory.value = null;
  receiptFiles.value = [];
  dirtyFields.clear();
  submitLocalError.value = null;
  lineItems.value = [];
  if (!props.expense) detailsOpen.value = false;
  userToggledDetails.value = false;
  storeAutoFilled.value = false;
}

// When a scan detects line items, surface them automatically so the user can
// review (and catch total mismatches) without hunting for the collapsed panel.
// Don't override an explicit collapse the user made mid-scan.
watch([() => ocrState.value?.status, () => lineItems.value.length], ([status, count]) => {
  if (!props.expense && !userToggledDetails.value && status === "done" && count > 0) {
    detailsOpen.value = true;
  }
});

const ocrStatusText = computed(() => {
  const status = ocrState.value.status;
  if (status === "preprocessing") return "Preprocessing image...";
  if (status === "uploading") return "Uploading receipt...";
  if (status === "processing") return "Running OCR...";
  if (status === "done") {
    const source = currentOcrResult?.source;
    return source === "openrouter"
      ? "OCR complete. Read with AI (OpenRouter)"
      : "OCR complete. Review fields";
  }
  if (status === "error") return "OCR failed";
  return "";
});

const ocrSourceLabel = computed(() => {
  const source = currentOcrResult?.source;
  if (!source) return null;
  return source === "openrouter"
    ? { text: "Read with AI (OpenRouter)", cls: "hhb-badge--success" }
    : null;
});

function handleClose() {
  if (props.isSaving || isDeleting.value) return;
  ocrRunId++;
  resetOcr();
  confirmDelete.value = false;
  emit("close");
}

async function handleDelete() {
  if (!props.expense || isDeleting.value) return;
  isDeleting.value = true;
  try {
    emit("delete", props.expense.id);
  } finally {
    isDeleting.value = false;
  }
}

function cancelScan() {
  ocrRunId++;
  resetOcr();
  currentOcrResult = undefined;
}

async function handleReceiptChange(files: File[]) {
  const runId = ++ocrRunId;
  receiptFiles.value = files;
  resetOcr();
  currentOcrResult = undefined;
  submitLocalError.value = null;
  if (!files?.length) return;

  ocrPromise = (async () => {
    try {
      const { result } = await processReceipt(files, form, categoryNamesForOcr.value);
      if (runId !== ocrRunId || !result) return;
      currentOcrResult = result;

      // AI suggestions never overwrite fields the user has edited.
      if (result.total && !dirtyFields.has("amount")) {
        const amount = Number.parseFloat(result.total);
        if (Number.isFinite(amount) && amount > 0 && amount <= 1_000_000) form.amount = amount;
      }
      if (result.date && !dirtyFields.has("date") && !Number.isNaN(Date.parse(result.date))) {
        form.date = result.date;
      }
      if (result.store && !dirtyFields.has("store")) { form.store = result.store; storeAutoFilled.value = true; }
      if (!result.store && !dirtyFields.has("store") && result.storeNote) { form.store = "Unknown store"; storeAutoFilled.value = true; }
      if (result.taxTotal !== undefined) form.taxTotal = result.taxTotal;
      if (result.taxInclusive !== undefined) form.taxInclusive = result.taxInclusive;
      if (result.taxRate !== undefined) form.taxRate = result.taxRate;
      if (result.subtotal !== undefined) form.subtotal = result.subtotal;
      if (result.currency) form.currency = result.currency;
      if (result.lineItems?.length) {
        lineItems.value = result.lineItems.map((li) => ({ ...li }));
      }
      // Auto-categorise: use AI's suggested category if it matches an org category,
      // otherwise fall back to mapping from the AI's category hint
      if (autoCategorise.value && !dirtyFields.has("category")) {
        const cats = categories.value as Category[];
        let matched: Category | null = null;
        if (result.suggestedCategory) {
          matched = cats.find(
            (c) => !c.deletedAt && c.name.toLowerCase() === result.suggestedCategory!.toLowerCase(),
          ) || null;
        }
        if (!matched) {
          matched = matchCategoryFromHint(result.lineItems?.[0]?.categoryHint, cats);
        }
        if (matched) {
          form.category = matched.name;
          form.categoryId = matched._id;
          selectedCategory.value = matched;
        }
      }
    } catch {
      // Error is rendered from ocrState; attachments remain available where uploaded.
    }
  })();
  await ocrPromise;
}

function handleCategorySelect(category: Category) {
  form.category = category.name;
  form.categoryId = category._id;
  selectedCategory.value = category;
  dirtyFields.add("category");
}

/** Map an AI category hint to the closest matching org category by name. */
function matchCategoryFromHint(
  hint: string | undefined,
  cats: Category[] | undefined,
): Category | null {
  if (!hint || !cats || cats.length === 0) return null;
  const hintMap: Record<string, string[]> = {
    groceries: ["grocer", "food", "supermarket", "market"],
    utilities: ["utilit", "bill", "electric", "gas", "water", "internet", "phone"],
    housing: ["housing", "rent", "mortgage", "body corp", "rates"],
    transport: ["transport", "fuel", "car", "transit", "rideshare", "parking", "toll"],
    dining: ["dining", "restaurant", "takeaway", "coffee", "fast food"],
    health: ["health", "pharmacy", "doctor", "dental", "gym", "medical", "optical"],
    shopping: ["shopping", "clothing", "electronics", "gift", "retail"],
    household: ["household", "cleaning", "maintenance", "garden", "furniture", "hardware"],
    childcare: ["childcare", "child", "school", "nappies", "diapers", "kids", "baby"],
    pet: ["pet", "vet", "animal"],
    entertainment: ["entertainment", "streaming", "game", "event", "movie", "music"],
    travel: ["travel", "flight", "hotel", "holiday", "accommodation"],
    "personal care": ["personal care", "hair", "beauty", "skincare", "cosmetic", "salon"],
    education: ["education", "tuition", "course", "book", "learning", "school fees"],
    business: ["business", "office", "software", "equipment", "professional"],
    insurance: ["insurance", "premium", "cover"],
    savings: ["saving", "investment", "goal"],
    other: [],
  };
  const keywords = hintMap[hint] || [];
  if (keywords.length === 0) return null;
  for (const cat of cats) {
    if (cat.deletedAt) continue;
    const name = cat.name.toLowerCase();
    if (keywords.some((kw) => name.includes(kw))) return cat;
  }
  return null;
}

function addLineItem() {
  lineItems.value.push({
    description: "",
    quantity: 1,
    unitPrice: 0,
    totalPrice: 0,
    categoryHint: "other",
    confidence: 0,
    lowConfidence: true,
  });
}

function removeLineItem(index: number) {
  lineItems.value.splice(index, 1);
  pendingRemoveIndex.value = null;
}

async function handleSubmit() {
  if (props.isSaving) return;
  submitLocalError.value = null;

  // Record positive confirmation for ambiguous dates before saving
  confirmDateConvention();

  // A valid manual entry can save immediately. Otherwise wait briefly for the
  // current scan to supply the amount rather than creating an empty expense.
  if ((!form.amount || form.amount <= 0) && ocrPromise) {
    try { await ocrPromise; } catch { /* validation below handles failure */ }
  }

  const amount = Number(form.amount);
  if (!Number.isFinite(amount) || amount <= 0 || amount > 1_000_000 || Math.round(amount * 100) !== amount * 100) {
    submitLocalError.value = "Enter a valid amount greater than 0, up to 1,000,000, with at most two decimals.";
    return;
  }

  let result = currentOcrResult;
  if (result && !result.storageIds?.length) {
    try {
      const uploaded = await uploadPending();
      result = { ...result, storageId: uploaded.storageId, storageIds: uploaded.storageIds };
      currentOcrResult = result;
    } catch (e) {
      submitLocalError.value = e instanceof Error ? e.message : "Receipt upload failed. Try again.";
      return;
    }
  }

  emit("submit", {
    id: props.expense?.id,
    ...form,
    amount,
    share: form.share,
    receiptImageId: result?.storageId as Id<"_storage"> | undefined,
    receiptImageIds: result?.storageIds ? [...result.storageIds] as Id<"_storage">[] : undefined,
    ocrSource: result?.source,
    ocrConfidence: result?.confidence,
    ocrRawText: result?.rawText,
    ocrNeedsReview: result ? !!result.lowConfidence : false,
    clientRequestId: clientRequestId || undefined,
    lineItems: lineItems.value.length > 0
      ? lineItems.value
          .filter((li) => li.description.trim())
          .map((li) => ({
            description: li.description,
            quantity: li.quantity,
            unitPrice: li.unitPrice,
            totalPrice: li.totalPrice,
            categoryHint: li.categoryHint,
            isPersonal: li.isPersonal,
          }))
      : undefined,
  });
}
</script>

<style scoped>
.hhb-modal form { gap: var(--hhb-space-4); }
.hhb-mt-1 { margin-top: var(--hhb-space-1); }
.ocr-status {
  padding: var(--hhb-space-3);
  background: var(--hhb-color-bg-alt);
  border-radius: var(--hhb-radius);
  border: 1px solid var(--hhb-color-border);
}
.ocr-progress {
  display: flex;
  flex-direction: column;
  gap: var(--hhb-space-1);
  font-size: var(--hhb-text-sm);
}
.ocr-progress progress { width: 100%; height: 0.375rem; accent-color: var(--hhb-color-primary); }
.ocr-error, .form-error, .date-warning { color: var(--hhb-color-error); font-size: var(--hhb-text-sm); margin-top: var(--hhb-space-1); }
.date-warning { color: var(--hhb-color-warning); }
.store-note { color: var(--hhb-color-text-secondary); font-size: var(--hhb-text-xs); margin-top: var(--hhb-space-1); font-style: italic; }
.date-preview { color: var(--hhb-color-text-secondary); font-size: var(--hhb-text-sm); margin-top: var(--hhb-space-1); }
.date-ambiguous {
  margin-top: var(--hhb-space-2);
  padding: var(--hhb-space-2) var(--hhb-space-3);
  background: var(--hhb-color-warning-subtle);
  border: 1px solid var(--hhb-color-warning);
  border-radius: var(--hhb-radius-sm);
}
.date-ambiguous__title { color: var(--hhb-color-warning); font-weight: var(--hhb-font-medium); font-size: var(--hhb-text-sm); margin: 0; }
.date-ambiguous__text { font-size: var(--hhb-text-sm); margin: var(--hhb-space-1) 0 0; }
.date-ambiguous__alt { font-size: var(--hhb-text-sm); margin: var(--hhb-space-1) 0 0; }
.date-swap-btn {
  background: none;
  border: 1px solid var(--hhb-color-warning);
  border-radius: var(--hhb-radius-sm);
  padding: 2px 8px;
  cursor: pointer;
  font-size: var(--hhb-text-sm);
  color: var(--hhb-color-warning);
  min-height: 0;
}
.date-swap-btn:hover {
  background: var(--hhb-color-warning);
  color: var(--hhb-color-primary-contrast);
}
.date-ambiguous__hint { font-size: var(--hhb-text-xs); color: var(--hhb-color-text-secondary); margin: var(--hhb-space-1) 0 0; }
.ocr-warning { color: var(--hhb-color-warning); font-size: var(--hhb-text-sm); margin-top: var(--hhb-space-1); }
.ocr-mismatch {
  margin-top: var(--hhb-space-2);
  padding: var(--hhb-space-2) var(--hhb-space-3);
  background: var(--hhb-color-warning-subtle);
  border: 1px solid var(--hhb-color-warning);
  border-radius: var(--hhb-radius-sm);
}
.ocr-mismatch__title { color: var(--hhb-color-warning); font-weight: var(--hhb-font-medium); font-size: var(--hhb-text-sm); margin: 0; }
.ocr-mismatch__detail { font-size: var(--hhb-text-sm); margin: var(--hhb-space-1) 0 0; }
.ocr-mismatch__hint { font-size: var(--hhb-text-xs); color: var(--hhb-color-text-secondary); margin: var(--hhb-space-1) 0 0; }
.ocr-controls { display: flex; gap: var(--hhb-space-2); margin-top: var(--hhb-space-2); }

.tax-breakdown {
  margin-top: var(--hhb-space-2);
  padding: var(--hhb-space-2) var(--hhb-space-3);
  background: var(--hhb-color-bg-alt);
  border-radius: var(--hhb-radius-sm);
  font-size: var(--hhb-text-sm);
}
.tax-row {
  display: flex;
  justify-content: space-between;
  padding: 2px 0;
}
.tax-row__label {
  color: var(--hhb-color-text-secondary);
}
.tax-row__value {
  font-variant-numeric: tabular-nums;
}
.tax-row__tag {
  display: inline-block;
  margin-left: 4px;
  padding: 0 4px;
  border-radius: var(--hhb-radius-sm);
  background: var(--hhb-color-bg-sunken);
  color: var(--hhb-color-text-muted);
  font-size: var(--hhb-text-xs);
}
.tax-row--currency {
  border-top: 1px solid var(--hhb-color-border);
  margin-top: var(--hhb-space-1);
  padding-top: var(--hhb-space-1);
}

.hhb-autocat-toggle {
  display: flex;
  align-items: center;
  gap: var(--hhb-space-2);
  margin-top: var(--hhb-space-2);
  cursor: pointer;
  font-size: var(--hhb-text-sm);
  color: var(--hhb-color-text-secondary);
}
.hhb-autocat-checkbox {
  width: 1rem;
  height: 1rem;
  accent-color: var(--hhb-color-primary);
  cursor: pointer;
}
.hhb-autocat-label {
  user-select: none;
}

.hhb-line-items-editor {
  list-style: none;
  margin: 0 0 var(--hhb-space-2);
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: var(--hhb-space-1);
}
.hhb-line-item-edit {
  display: flex;
  gap: var(--hhb-space-1);
  align-items: center;
}
.hhb-line-item-edit__desc { flex: 1; min-width: 0; }
.hhb-line-item-edit__qty { width: 3.5rem; flex-shrink: 0; }
.hhb-line-item-edit__price { width: 4.5rem; flex-shrink: 0; }
.hhb-line-item-edit__total { width: 4.5rem; flex-shrink: 0; }
.hhb-line-item-edit__remove { flex-shrink: 0; color: var(--hhb-color-error); }
.hhb-line-item-edit__confirm-remove { flex-shrink: 0; color: var(--hhb-color-text-secondary); }
.hhb-line-item-edit__confirm-yes { flex-shrink: 0; padding: 0.25rem 0.5rem; }
.hhb-line-item-edit__personal {
  display: flex;
  align-items: center;
  flex-shrink: 0;
  cursor: pointer;
  border-radius: var(--hhb-radius-sm);
  padding: 0.15rem;
}
.hhb-line-item-personal-checkbox {
  display: none;
}
.hhb-line-item-personal-icon {
  font-size: var(--hhb-text-base);
  opacity: 0.35;
  transition: opacity var(--hhb-transition);
}
.hhb-line-item-personal-checkbox:checked + .hhb-line-item-personal-icon {
  opacity: 1;
}
.hhb-personal-toggle {
  display: flex;
  align-items: center;
  gap: var(--hhb-space-2);
  margin-top: var(--hhb-space-2);
  cursor: pointer;
  font-size: var(--hhb-text-sm);
  color: var(--hhb-color-text-secondary);
}
.hhb-personal-checkbox {
  width: 1rem;
  height: 1rem;
  accent-color: var(--hhb-color-primary);
  cursor: pointer;
}
.hhb-personal-label {
  user-select: none;
}
@media (max-width: 480px) {
  .hhb-line-item-edit { flex-wrap: wrap; }
  .hhb-line-item-edit__desc { width: 100%; flex-basis: 100%; }
}

.hhb-delete-section {
  margin-top: var(--hhb-space-4);
  padding-top: var(--hhb-space-4);
  border-top: 1px solid var(--hhb-color-border);
}
.hhb-delete-btn {
  color: var(--hhb-color-error);
  opacity: 0.7;
}
.hhb-delete-btn:hover {
  opacity: 1;
}
.hhb-delete-confirm {
  display: flex;
  flex-direction: column;
  gap: var(--hhb-space-2);
}
.hhb-delete-confirm__text {
  color: var(--hhb-color-error);
  font-size: var(--hhb-text-sm);
  margin: 0;
}
.hhb-delete-confirm__actions {
  display: flex;
  gap: var(--hhb-space-2);
}
.hhb-btn--danger {
  color: var(--hhb-color-error);
  border-color: var(--hhb-color-error);
}
.hhb-btn--danger:hover {
  background: var(--hhb-color-error);
  color: var(--hhb-color-primary-contrast);
}

/* --- Hero amount field --- */
.hhb-amount-hero__field {
  font-size: var(--hhb-text-2xl, 1.5rem);
  font-weight: var(--hhb-font-semibold, 600);
  padding: var(--hhb-space-3) var(--hhb-space-3);
  font-variant-numeric: tabular-nums;
}

/* --- Compact Date + Category row --- */
.hhb-quick-row {
  display: grid;
  grid-template-columns: minmax(0, 11rem) minmax(0, 1fr);
  gap: var(--hhb-space-4);
  align-items: start;
}
.hhb-quick-row__date,
.hhb-quick-row__category {
  margin: 0;
}
@media (max-width: 480px) {
  .hhb-quick-row {
    grid-template-columns: 1fr;
  }
}

/* --- Collapsible Details disclosure --- */
.hhb-details {
  border-top: 1px solid var(--hhb-color-border);
  padding-top: var(--hhb-space-2);
}
.hhb-details__toggle {
  display: flex;
  align-items: center;
  gap: var(--hhb-space-2);
  width: 100%;
  background: none;
  border: none;
  padding: var(--hhb-space-2) 0;
  cursor: pointer;
  color: var(--hhb-color-text);
  font-size: var(--hhb-text-sm);
  font-weight: var(--hhb-font-medium);
  text-align: left;
  min-height: 0;
}
.hhb-details__toggle:hover {
  color: var(--hhb-color-primary);
}
.hhb-details__chevron {
  display: inline-block;
  width: 1em;
  text-align: center;
  color: var(--hhb-color-text-secondary);
}
.hhb-details__label {
  font-weight: var(--hhb-font-medium);
}
.hhb-details__badge {
  margin-left: auto;
  font-size: var(--hhb-text-xs);
  font-weight: var(--hhb-font-medium);
  color: var(--hhb-color-success);
  background: var(--hhb-color-success-subtle);
  border-radius: var(--hhb-radius-sm);
  padding: 2px var(--hhb-space-2);
  white-space: nowrap;
}
.hhb-details__hint {
  margin-left: auto;
  font-size: var(--hhb-text-xs);
  color: var(--hhb-color-text-muted);
  font-weight: normal;
}
/* Animated height via grid rows (no measured heights needed). */
.hhb-details__panel {
  display: grid;
  grid-template-rows: 0fr;
  visibility: hidden;
  transition: grid-template-rows var(--hhb-transition),
              visibility 0s linear var(--hhb-transition);
}
.hhb-details--open .hhb-details__panel {
  grid-template-rows: 1fr;
  visibility: visible;
  transition: grid-template-rows var(--hhb-transition),
              visibility 0s linear 0s;
}
.hhb-details__panel-inner {
  overflow: hidden;
  display: flex;
  flex-direction: column;
  gap: var(--hhb-space-4);
  padding-top: var(--hhb-space-2);
}
@media (prefers-reduced-motion: reduce) {
  .hhb-details__panel {
    transition: none;
  }
}
</style>
