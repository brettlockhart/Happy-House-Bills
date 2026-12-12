<script setup lang="ts">
import { ref, computed, watch, onUnmounted } from "vue";
import { useConvexQuery, useConvexMutation, useConvexClient } from "convex-vue";
import { api } from "~~/convex/_generated/api";
import { useCurrency } from "~/composables/useCurrency";
import { useDateFormat } from "~/composables/useDateFormat";
import { useAuth } from "~/composables/useAuth";
import { useMembers } from "~/composables/useTeams";
import ImportModal from "~/components/ImportModal.vue";

const { orgCurrency, setOrgCurrency, currencies, currencyMeta } = useCurrency();
const { signOut, emailVerified, sessionToken, userId } = useAuth();
const { data: members } = useMembers();
const convexClient = useConvexClient();

const showImportModal = ref(false);

const isHouseholdAdmin = computed(() => {
  const me = userId.value;
  const member = (members.value as Array<{ userId: string; role: string }>)
    .find((m) => m.userId === me);
  return member?.role === "admin";
});

const verifyResendLoading = ref(false);
const verifyResendError = ref<string | null>(null);
const verifyResendSent = ref(false);
const verifyLinkSent = ref(false);

async function handleResendVerifyCode() {
  if (!sessionToken.value) return;
  verifyResendLoading.value = true;
  verifyResendError.value = null;
  try {
    await convexClient.action(api.authAuth.sendVerificationCode, { sessionToken: sessionToken.value });
    verifyResendSent.value = true;
    verifyLinkSent.value = true;
  } catch (e: unknown) {
    verifyResendError.value = (e as Error)?.message || "Failed to send verification email";
  } finally {
    verifyResendLoading.value = false;
  }
}

// Suggested currencies based on browser language
const TOP_BY_LANG: Record<string, string[]> = {
  en: ["USD", "GBP", "EUR", "CAD", "AUD", "NZD", "INR", "SGD", "HKD", "ZAR", "NGN", "KES", "PKR", "BRL", "MXN", "JPY"],
  fr: ["EUR", "CAD", "CHF", "XOF", "XAF", "MAD", "DZD", "TND"],
  de: ["EUR", "CHF"], es: ["EUR", "MXN", "ARS", "COP", "CLP", "PEN"],
  pt: ["EUR", "BRL"], it: ["EUR"], nl: ["EUR"], ru: ["RUB", "EUR"],
  tr: ["TRY"], ar: ["AED", "SAR", "QAR", "EGP"], ja: ["JPY", "USD"],
  zh: ["CNY", "HKD", "TWD", "SGD"], ko: ["KRW"], hi: ["INR"],
  th: ["THB"], vi: ["VND"], id: ["IDR"], ms: ["MYR", "SGD"],
  fil: ["PHP"], sv: ["SEK"], no: ["NOK"], da: ["DKK"],
  pl: ["PLN"], cs: ["CZK"], hu: ["HUF"], ro: ["RON"],
  bg: ["BGN"], uk: ["UAH"], he: ["ILS"],
};
const GLOBAL_TOP = ["USD", "EUR", "GBP", "CAD", "AUD", "JPY"];
const detectedLang = computed(() => {
  try {
    const locale = (navigator.language || navigator.languages?.[0] || "en-US").toLowerCase();
    return locale.split("-")[0] || "en";
  } catch { return "en"; }
});
const suggestedCurrencies = computed(() => {
  const langCurrencies = TOP_BY_LANG[detectedLang.value] || [];
  const merged = [...new Set([orgCurrency.value, ...langCurrencies, ...GLOBAL_TOP])];
  return merged.filter((c) => currencies.includes(c));
});
const otherCurrencies = computed(() => currencies.filter((c) => !suggestedCurrencies.value.includes(c)));
const { format: dateFormat, setFormat, availableFormats } = useDateFormat();
const bypass = import.meta.dev;

const formatLabels: Record<string, string> = {
  "dd/mm/yyyy": "25/12/2025",
  "mm/dd/yyyy": "12/25/2025",
  "yyyy-mm-dd": "2025-12-25",
  "dd-mm-yyyy": "25-12-2025",
  "dd.mm.yyyy": "25.12.2025",
  "dd mmm yyyy": "25 Dec 2025",
  "mmm dd, yyyy": "December 25, 2025",
};

const orgDetails = useConvexQuery(api.functions.orgs.getOrgDetails, () => ({ bypass }));
const orgName = ref("");
const savingName = ref(false);
const nameError = ref<string | null>(null);
const nameSaved = ref(false);

watch(() => orgDetails.data.value, (val) => {
  if (val && typeof val === "object" && "name" in val) {
    orgName.value = (val as { name: string }).name;
    // Sync currency from the org record to localStorage
    const dbCurrency = (val as { baseCurrency?: string }).baseCurrency;
    if (dbCurrency && dbCurrency !== orgCurrency.value) {
      setOrgCurrency(dbCurrency);
    }
    // Sync approval settings from the org record
    const details = val as { approvalThreshold?: number; approvalTimeoutDays?: number };
    if (details.approvalThreshold !== undefined) {
      approvalThreshold.value = details.approvalThreshold;
    }
    if (details.approvalTimeoutDays !== undefined) {
      approvalTimeoutDays.value = details.approvalTimeoutDays;
    }
  }
}, { immediate: true });

// --- Approval threshold ---
const approvalThreshold = ref(0);
const approvalTimeoutDays = ref(0);
const savingApproval = ref(false);
const approvalSaved = ref(false);
const approvalError = ref<string | null>(null);
const updateApprovalMutation = useConvexMutation(api.functions.orgs.updateApprovalSettings);

async function handleSaveApproval() {
  savingApproval.value = true;
  approvalError.value = null;
  approvalSaved.value = false;
  try {
    await updateApprovalMutation.mutate({
      approvalThreshold: approvalThreshold.value || undefined,
      approvalTimeoutDays: approvalTimeoutDays.value || undefined,
      bypass: import.meta.dev,
    });
    approvalSaved.value = true;
    setTimeout(() => { approvalSaved.value = false; }, 2000);
  } catch (e: unknown) {
    approvalError.value = (e as Error)?.message || "Failed to save approval rules";
  } finally {
    savingApproval.value = false;
  }
}

const renameMutation = useConvexMutation(api.functions.orgs.renameOrg);
const currencyMutation = useConvexMutation(api.functions.orgs.updateBaseCurrency);

async function handleRename() {
  if (!orgName.value.trim()) return;
  savingName.value = true;
  nameError.value = null;
  nameSaved.value = false;
  try {
    await renameMutation.mutate({ name: orgName.value.trim(), bypass });
    nameSaved.value = true;
    setTimeout(() => { nameSaved.value = false; }, 2000);
  } catch (e: unknown) {
    nameError.value = (e as Error)?.message || "Failed to rename household";
  } finally {
    savingName.value = false;
  }
}

async function handleCurrencyChange(newCurrency: string) {
  try {
    await currencyMutation.mutate({ baseCurrency: newCurrency, bypass });
    setOrgCurrency(newCurrency);
  } catch { /* revert handled by re-selecting */ }
}

const currentCurrency = computed(() => orgCurrency.value);

// --- Notification preferences ---
const notifPrefs = ref({
  newExpenses: true,
  pendingApprovals: true,
  settleUpReminders: true,
  weeklySummary: false,
});
const notifSaved = ref(false);
async function handleNotifSave() {
  notifSaved.value = true;
  setTimeout(() => { notifSaved.value = false; }, 2000);
}

// --- Export data (SEC-009: email verification required, server-gated) ---
const exporting = ref(false);
const exportError = ref<string | null>(null);
const exportUnlocked = ref(false);
const exportUnlockedAt = ref<number | null>(null);
const exportCodeRequested = ref(false);
const exportCodeSending = ref(false);
const exportCodeVerifying = ref(false);
const exportCodeInput = ref("");
const EXPORT_UNLOCK_DURATION_MS = 15 * 60 * 1000;
let exportExpiryTimer: ReturnType<typeof setTimeout> | null = null;

function clearExportUnlock() {
  exportUnlocked.value = false;
  exportUnlockedAt.value = null;
  if (exportExpiryTimer) {
    clearTimeout(exportExpiryTimer);
    exportExpiryTimer = null;
  }
}

const isExportUnlocked = computed(() => {
  if (!exportUnlocked.value || !exportUnlockedAt.value) return false;
  return Date.now() - exportUnlockedAt.value < EXPORT_UNLOCK_DURATION_MS;
});

function scheduleExportExpiry() {
  if (exportExpiryTimer) clearTimeout(exportExpiryTimer);
  exportExpiryTimer = setTimeout(() => {
    clearExportUnlock();
  }, EXPORT_UNLOCK_DURATION_MS);
}

onUnmounted(() => {
  if (exportExpiryTimer) clearTimeout(exportExpiryTimer);
});

function sanitizeCsvCell(value: unknown): string {
  let str = String(value ?? "");
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return str.replace(/"/g, '""');
}

async function handleRequestExportCode() {
  if (!sessionToken.value) {
    exportError.value = "You must be signed in to export data.";
    return;
  }
  exportCodeSending.value = true;
  exportError.value = null;
  try {
    await convexClient.action(api.authAuth.requestExportCode, {
      sessionToken: sessionToken.value,
    });
    exportCodeRequested.value = true;
  } catch (e) {
    exportError.value = (e as Error).message || "Failed to send verification code.";
  } finally {
    exportCodeSending.value = false;
  }
}

async function handleVerifyExportCode() {
  if (!sessionToken.value) {
    exportError.value = "You must be signed in to export data.";
    return;
  }
  if (!exportCodeInput.value.trim()) {
    exportError.value = "Please enter the verification code.";
    return;
  }
  exportCodeVerifying.value = true;
  exportError.value = null;
  try {
    await convexClient.action(api.authAuth.verifyExportCode, {
      sessionToken: sessionToken.value,
      code: exportCodeInput.value.trim(),
    });
    exportUnlocked.value = true;
    exportUnlockedAt.value = Date.now();
    exportCodeInput.value = "";
    exportCodeRequested.value = false;
    scheduleExportExpiry();
  } catch (e) {
    exportError.value = (e as Error).message || "Invalid or expired code.";
  } finally {
    exportCodeVerifying.value = false;
  }
}

async function handleExport(format: "csv" | "json") {
  if (!isExportUnlocked.value) {
    exportError.value = "Please verify your email to unlock exports.";
    return;
  }
  if (!sessionToken.value) {
    exportError.value = "You must be signed in to export data.";
    return;
  }
  exporting.value = true;
  exportError.value = null;
  try {
    const result = await convexClient.action(api.authAuth.exportData, {
      sessionToken: sessionToken.value,
    }) as { expenses: Array<Record<string, unknown>>; settlements: Array<Record<string, unknown>> };
    const { expenses, settlements } = result;
    let content: string;
    let mime: string;
    if (format === "csv") {
      const headers = ["date", "amount", "category", "store", "notes", "paidBy", "share", "isPersonal", "status"];
      const rows = expenses.map((e) =>
        headers.map((h) => `"${sanitizeCsvCell(e[h] ?? "")}"`).join(","),
      );
      content = headers.join(",") + "\n" + rows.join("\n");
      mime = "text/csv";
    } else {
      content = JSON.stringify({ expenses, settlements, exportedAt: new Date().toISOString() }, null, 2);
      mime = "application/json";
    }
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `tallyduo-export.${format}`;
    a.click();
    URL.revokeObjectURL(url);
  } catch (e) {
    exportError.value = (e as Error).message || "Export failed. Please try again.";
  } finally {
    exporting.value = false;
  }
}

// --- Delete account ---
const showDeleteConfirm = ref(false);
const deleteConfirmText = ref("");
const deleting = ref(false);
const deleteError = ref<string | null>(null);
const canDelete = computed(() => deleteConfirmText.value.trim().toLowerCase() === "delete my account");

async function handleDeleteAccount() {
  if (!canDelete.value) return;
  deleting.value = true;
  deleteError.value = null;
  try {
    await convexClient.mutation(api.functions.orgs.deleteAccount, {});
    signOut();
  } catch (e: unknown) {
    deleteError.value = (e as Error)?.message || "Failed to delete account";
  } finally {
    deleting.value = false;
  }
}

// --- Preferences ---
const defaultSplit = ref(50);
const autoCategorise = ref(typeof localStorage !== "undefined" ? localStorage.getItem("hhb-auto-categorise") !== "false" : true);
const receiptRetention = ref("forever");

watch(autoCategorise, (val) => {
  if (typeof localStorage !== "undefined") {
    localStorage.setItem("hhb-auto-categorise", String(val));
  }
});

const splitLabel = computed(() => `You ${defaultSplit.value}% · Partner ${100 - defaultSplit.value}%`);
</script>

<template>
  <div class="hhb-page">
    <header class="hhb-page-header">
      <div class="hhb-page-header__nav">
        <h1>Settings</h1>
      </div>
    </header>

    <div class="settings-sections">
      <!-- Household -->
      <section class="settings-section">
        <h2 class="settings-section__title">Household</h2>
        <div class="hhb-field">
          <label class="hhb-label" for="household-name">Household name</label>
          <div class="settings-row">
            <input
              id="household-name"
              v-model="orgName"
              class="hhb-input"
              type="text"
              maxlength="100"
              :disabled="savingName"
              @keyup.enter="handleRename"
            >
            <button
              class="hhb-btn hhb-btn--primary settings-save-btn"
              :disabled="savingName || !orgName.trim()"
              @click="handleRename"
            >
              {{ savingName ? "Saving..." : "Save" }}
            </button>
          </div>
          <p v-if="nameSaved" class="settings-saved">Saved!</p>
          <p v-if="nameError" class="settings-error">{{ nameError }}</p>
        </div>
      </section>

      <!-- Email Verification -->
      <section class="settings-section">
        <h2 class="settings-section__title">Email Verification</h2>
        <div v-if="emailVerified" class="settings-field">
          <div class="settings-field__label">
            <span>Email verified</span>
            <span class="settings-field__desc">Your email has been verified.</span>
          </div>
          <span class="verify-badge verify-badge--ok">&#10003; Verified</span>
        </div>
        <div v-else class="verify-section">
          <p class="settings-field__desc">Verify your email to secure your account.</p>
          <button
            type="button"
            class="hhb-btn hhb-btn--primary hhb-btn--sm"
            :disabled="verifyResendLoading"
            @click="handleResendVerifyCode"
          >
            {{ verifyResendLoading ? "Sending..." : verifyResendSent ? "Email Sent" : "Send Verification Email" }}
          </button>
          <p v-if="verifyResendError" class="settings-error">{{ verifyResendError }}</p>
          <div v-if="verifyLinkSent" class="verify-sent-msg">
            <span class="verify-sent-msg__icon" aria-hidden="true">&#9993;</span>
            <p>We sent a verification link to your email. Click the link to verify your account.</p>
          </div>
        </div>
      </section>

      <!-- Currency -->
      <section class="settings-section">
        <h2 class="settings-section__title">Currency</h2>
        <div class="hhb-field">
          <label class="hhb-label" for="currency-select">Household currency</label>
          <select
            id="currency-select"
            :value="currentCurrency"
            class="hhb-input settings-select"
            @change="handleCurrencyChange(($event.target as HTMLSelectElement).value)"
          >
            <optgroup label="Suggested">
              <option v-for="cur in suggestedCurrencies" :key="'s-' + cur" :value="cur">
                {{ cur }} {{ currencyMeta[cur]?.name }}
              </option>
            </optgroup>
            <optgroup label="All currencies">
              <option v-for="cur in otherCurrencies" :key="'a-' + cur" :value="cur">
                {{ cur }} {{ currencyMeta[cur]?.name }}
              </option>
            </optgroup>
          </select>
          <p class="hhb-hint">
            All amounts are displayed in this currency. Both partners see the same currency.
          </p>
        </div>
      </section>

      <!-- Date Format -->
      <section class="settings-section">
        <h2 class="settings-section__title">Date Format</h2>
        <div class="hhb-field">
          <label class="hhb-label" for="date-format-select">Date display format</label>
          <select
            id="date-format-select"
            v-model="dateFormat"
            class="hhb-input settings-select"
            @change="setFormat(dateFormat)"
          >
            <option v-for="fmt in availableFormats" :key="fmt" :value="fmt">{{ formatLabels[fmt] }}</option>
          </select>
          <p class="hhb-hint">
            How dates are displayed throughout the app.
          </p>
        </div>
      </section>

      <!-- Preferences -->
      <section class="settings-section">
        <h2 class="settings-section__title">Preferences</h2>
        <div class="settings-field">
          <div class="settings-field__label">
            <span>Default split</span>
            <span class="settings-field__desc">{{ splitLabel }}</span>
          </div>
          <input
            v-model.number="defaultSplit"
            class="settings-slider"
            type="range"
            min="0"
            max="100"
            step="1"
          >
        </div>
        <div class="settings-field">
          <div class="settings-field__label">
            <span>Auto-categorise from receipt</span>
            <span class="settings-field__desc">AI suggests a category when you upload a receipt</span>
          </div>
          <label class="settings-toggle">
            <input v-model="autoCategorise" type="checkbox" class="settings-toggle__input">
            <span class="settings-toggle__track" />
          </label>
        </div>
        <div class="settings-field">
          <div class="settings-field__label">
            <span>Receipt image retention</span>
            <span class="settings-field__desc">How long to keep uploaded receipt images</span>
          </div>
          <select v-model="receiptRetention" class="hhb-input settings-select">
            <option value="forever">Keep forever</option>
            <option value="90">Delete after 90 days</option>
            <option value="30">Delete after 30 days</option>
            <option value="none">Don't store images</option>
          </select>
        </div>
      </section>

      <!-- Notifications -->
      <section class="settings-section">
        <h2 class="settings-section__title">Notifications</h2>
        <div class="settings-field">
          <div class="settings-field__label">
            <span>New expenses</span>
            <span class="settings-field__desc">When your partner adds a new expense</span>
          </div>
          <label class="settings-toggle">
            <input v-model="notifPrefs.newExpenses" type="checkbox" class="settings-toggle__input">
            <span class="settings-toggle__track" />
          </label>
        </div>
        <div class="settings-field">
          <div class="settings-field__label">
            <span>Pending approvals</span>
            <span class="settings-field__desc">When an expense needs your approval</span>
          </div>
          <label class="settings-toggle">
            <input v-model="notifPrefs.pendingApprovals" type="checkbox" class="settings-toggle__input">
            <span class="settings-toggle__track" />
          </label>
        </div>
        <div class="settings-field">
          <div class="settings-field__label">
            <span>Settle up reminders</span>
            <span class="settings-field__desc">Periodic reminder to settle your balance</span>
          </div>
          <label class="settings-toggle">
            <input v-model="notifPrefs.settleUpReminders" type="checkbox" class="settings-toggle__input">
            <span class="settings-toggle__track" />
          </label>
        </div>
        <div class="settings-field">
          <div class="settings-field__label">
            <span>Weekly summary</span>
            <span class="settings-field__desc">A weekly spending summary email</span>
          </div>
          <label class="settings-toggle">
            <input v-model="notifPrefs.weeklySummary" type="checkbox" class="settings-toggle__input">
            <span class="settings-toggle__track" />
          </label>
        </div>
        <button class="hhb-btn hhb-btn--primary" @click="handleNotifSave">
          Save notification preferences
        </button>
        <p v-if="notifSaved" class="settings-saved">Saved!</p>
      </section>

      <!-- Approval Thresholds -->
      <section class="settings-section">
        <h2 class="settings-section__title">Approval Rules</h2>
        <p class="settings-field__desc">
          Reduce friction by auto-approving small expenses. Your partner can still review them later.
        </p>

        <div class="settings-field">
          <div class="settings-field__label">
            <span>Auto-approve under</span>
            <span class="settings-field__desc">
              Expenses below this amount are approved automatically. Set to 0 to require approval on everything.
            </span>
          </div>
          <div class="approval-threshold-row">
            <span class="approval-threshold__currency">{{ orgCurrency }}</span>
            <input
              v-if="isHouseholdAdmin"
              v-model.number="approvalThreshold"
              type="number"
              class="hhb-input approval-threshold__input"
              min="0"
              step="1"
              inputmode="decimal"
              placeholder="0"
            >
            <span v-else class="approval-threshold__readonly">{{ approvalThreshold }}</span>
          </div>
        </div>

        <div class="settings-field">
          <div class="settings-field__label">
            <span>Auto-approve after</span>
            <span class="settings-field__desc">
              Pending expenses are auto-approved after this many days of no response. Set to 0 to never auto-approve.
            </span>
          </div>
          <div class="approval-threshold-row">
            <input
              v-if="isHouseholdAdmin"
              v-model.number="approvalTimeoutDays"
              type="number"
              class="hhb-input approval-threshold__input"
              min="0"
              max="90"
              step="1"
              inputmode="decimal"
              placeholder="0"
            >
            <span v-else class="approval-threshold__readonly">{{ approvalTimeoutDays }}</span>
            <span class="approval-threshold__unit">days</span>
          </div>
        </div>

        <template v-if="isHouseholdAdmin">
          <button
            type="button"
            class="hhb-btn hhb-btn--primary"
            :disabled="savingApproval"
            @click="handleSaveApproval"
          >
            {{ savingApproval ? "Saving..." : "Save Rules" }}
          </button>
          <p v-if="approvalSaved" class="settings-saved">Saved!</p>
        </template>
        <p v-else class="settings-field__desc">Only the household admin can change these rules.</p>
        <p v-if="approvalError" class="settings-error" role="alert">{{ approvalError }}</p>
      </section>

      <!-- Export Data -->
      <section class="settings-section">
        <h2 class="settings-section__title">Export Data</h2>
        <p class="hhb-hint">
          Download all your expenses and settlements. Useful for backups or importing into other tools.
        </p>
        <p v-if="!isExportUnlocked" class="hhb-hint" role="alert">
          For security, exports require email verification. Click "Send Code" to receive a verification code at your email address.
        </p>
        <div v-if="exportError" class="settings-error" role="alert">{{ exportError }}</div>
        <div v-if="!isExportUnlocked && !exportCodeRequested" class="settings-export-row">
          <button class="hhb-btn hhb-btn--secondary" :disabled="exportCodeSending" @click="handleRequestExportCode">
            {{ exportCodeSending ? "Sending..." : "Send Code" }}
          </button>
        </div>
        <div v-if="!isExportUnlocked && exportCodeRequested" class="settings-export-verify">
          <p class="hhb-hint">Enter the 6-digit code sent to your email:</p>
          <div class="settings-export-verify-row">
            <input
              v-model="exportCodeInput"
              type="text"
              inputmode="numeric"
              pattern="[0-9]{6}"
              maxlength="6"
              placeholder="123456"
              class="settings-export-code-input"
              aria-label="Export verification code"
            >
            <button class="hhb-btn hhb-btn--primary" :disabled="exportCodeVerifying || !exportCodeInput.trim()" @click="handleVerifyExportCode">
              {{ exportCodeVerifying ? "Verifying..." : "Verify" }}
            </button>
            <button class="hhb-btn hhb-btn--secondary" :disabled="exportCodeSending" @click="handleRequestExportCode">
              Resend
            </button>
          </div>
        </div>
        <div v-if="isExportUnlocked" class="settings-export-row">
          <button class="hhb-btn hhb-btn--secondary settings-export-btn" :disabled="exporting" @click="handleExport('csv')">
            {{ exporting ? "Exporting..." : "Export as CSV" }}
          </button>
          <button class="hhb-btn hhb-btn--secondary settings-export-btn" :disabled="exporting" @click="handleExport('json')">
            {{ exporting ? "Exporting..." : "Export as JSON" }}
          </button>
          <p class="hhb-hint">Export unlocked for 15 minutes.</p>
        </div>
      </section>

      <!-- Import from another app -->
      <section class="settings-section">
        <h2 class="settings-section__title">Import from another app</h2>
        <p class="hhb-hint">
          Switching from Splitwise? Export your data from Splitwise (Settings &rarr; Export Data),
          then import it here. Your expenses, categories, and splits carry over.
        </p>
        <div class="settings-export-row">
          <button class="hhb-btn hhb-btn--secondary settings-export-btn" @click="showImportModal = true">
            Import from Splitwise
          </button>
        </div>
        <ImportModal
          :is-open="showImportModal"
          :current-user-id="userId ?? ''"
          :default-currency="orgCurrency ?? 'USD'"
          @close="showImportModal = false"
        />
      </section>

      <!-- Danger Zone -->
      <section class="settings-section settings-section--danger">
        <h2 class="settings-section__title settings-section__title--danger">Danger Zone</h2>
        <div v-if="!showDeleteConfirm" class="settings-field">
          <div class="settings-field__label">
            <span>Delete account</span>
            <span class="settings-field__desc">
              Permanently delete your household, all expenses, settlements, and receipt images.
            </span>
          </div>
          <button class="hhb-btn hhb-btn--danger" @click="showDeleteConfirm = true">
            Delete Account
          </button>
        </div>
        <div v-else class="delete-confirm">
          <p class="delete-confirm__warning">
            This will permanently delete your household and all data. This cannot be undone.
          </p>
          <div class="delete-confirm__input">
            <input
              v-model="deleteConfirmText"
              class="hhb-input"
              type="text"
              placeholder='Type "delete my account" to confirm'
              :disabled="deleting"
            >
          </div>
          <p v-if="deleteError" class="settings-error">{{ deleteError }}</p>
          <div class="delete-confirm__actions">
            <button class="hhb-btn hhb-btn--secondary" :disabled="deleting" @click="showDeleteConfirm = false; deleteConfirmText = ''">
              Cancel
            </button>
            <button class="hhb-btn hhb-btn--danger settings-delete-btn" :disabled="!canDelete || deleting" @click="handleDeleteAccount">
              {{ deleting ? "Deleting..." : "Permanently Delete" }}
            </button>
          </div>
        </div>
      </section>
    </div>
  </div>
</template>

<style scoped>
.hhb-page {
  width: 100%;
  padding: var(--hhb-space-4);
}

.hhb-page-header {
  padding: var(--hhb-space-4);
  border-bottom: 1px solid var(--hhb-color-border);
  margin-bottom: var(--hhb-space-6);
}

.hhb-page-header__nav {
  display: flex;
  align-items: center;
  gap: var(--hhb-space-4);
}

.hhb-page-header__nav h1 {
  margin: 0;
}

.hhb-back-link {
  font-size: var(--hhb-text-sm);
  color: var(--hhb-color-text-secondary);
  text-decoration: none;
  white-space: nowrap;
}

.hhb-back-link:hover {
  color: var(--hhb-color-primary);
}

.settings-sections {
  display: flex;
  flex-direction: column;
  gap: var(--hhb-space-6);
}

.settings-section {
  padding: var(--hhb-space-5);
  background: var(--hhb-color-bg-elevated);
  border: 1px solid var(--hhb-color-border);
  border-radius: var(--hhb-radius);
}

.settings-section--danger {
  border-color: var(--hhb-color-error);
  border-color: rgba(220, 38, 38, 0.3);
}

.settings-section__title {
  font-size: var(--hhb-text-lg);
  font-weight: var(--hhb-font-semibold);
  margin: 0 0 var(--hhb-space-4);
}

.settings-section__title--danger {
  color: var(--hhb-color-error);
}

.settings-row {
  display: flex;
  gap: var(--hhb-space-2);
  align-items: center;
}

.settings-row .hhb-input {
  flex: 1;
}

.settings-select {
  width: 100%;
  appearance: none;
  -webkit-appearance: none;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 12 12'%3E%3Cpath fill='%2394a3b8' d='M2 4l4 4 4-4'/%3E%3C/svg%3E");
  background-repeat: no-repeat;
  background-position: right 0.75rem center;
  padding-right: 2rem;
}

.settings-saved {
  font-size: var(--hhb-text-sm);
  color: var(--hhb-color-success);
  margin-top: var(--hhb-space-1);
}

.verify-badge {
  display: inline-block;
  padding: 2px 10px;
  border-radius: var(--hhb-radius-full);
  font-size: var(--hhb-text-xs);
  font-weight: var(--hhb-font-medium);
}
.verify-badge--ok {
  background: var(--hhb-color-success-subtle);
  color: var(--hhb-color-success);
}

.verify-section {
  display: flex;
  flex-direction: column;
  gap: var(--hhb-space-3);
}

.verify-sent-msg {
  display: flex;
  align-items: flex-start;
  gap: var(--hhb-space-2);
  padding: var(--hhb-space-3);
  background: var(--hhb-color-warning-subtle);
  border: 1px solid var(--hhb-color-warning);
  border-radius: var(--hhb-radius);
}

.verify-sent-msg__icon {
  font-size: 1.25rem;
  flex-shrink: 0;
}

.verify-sent-msg p {
  font-size: var(--hhb-text-sm);
  color: var(--hhb-color-text-secondary);
  margin: 0;
  line-height: var(--hhb-leading-normal);
}

/* Approval threshold */
.approval-threshold-row {
  display: flex;
  align-items: center;
  gap: var(--hhb-space-2);
}

.approval-threshold__currency {
  font-size: var(--hhb-text-sm);
  font-weight: var(--hhb-font-medium);
  color: var(--hhb-color-text-secondary);
  white-space: nowrap;
}

.approval-threshold__input {
  width: 6rem;
  text-align: center;
}

.approval-threshold__readonly {
  display: inline-block;
  width: 6rem;
  text-align: center;
  font-size: var(--hhb-text-sm);
  font-weight: var(--hhb-font-semibold);
  color: var(--hhb-color-text);
  padding: var(--hhb-space-2);
  background: var(--hhb-color-bg-sunken);
  border-radius: var(--hhb-radius-sm);
}

.approval-threshold__unit {
  font-size: var(--hhb-text-sm);
  color: var(--hhb-color-text-muted);
}

.settings-error {
  font-size: var(--hhb-text-sm);
  color: var(--hhb-color-error);
  margin-top: var(--hhb-space-1);
}

.settings-field {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--hhb-space-4);
  padding: var(--hhb-space-3) 0;
  border-bottom: 1px solid var(--hhb-color-border);
}

.settings-field:last-of-type {
  border-bottom: none;
}

.settings-field__label {
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: var(--hhb-text-sm);
  font-weight: var(--hhb-font-medium);
}

.settings-field__desc {
  font-size: var(--hhb-text-xs);
  font-weight: var(--hhb-font-normal);
  color: var(--hhb-color-text-muted);
}

.settings-slider {
  width: 12rem;
  flex-shrink: 0;
  accent-color: var(--hhb-color-primary);
  cursor: pointer;
}

/* Toggle switch */
.settings-toggle {
  display: inline-flex;
  align-items: center;
  flex-shrink: 0;
  cursor: pointer;
  position: relative;
}

.settings-toggle__input {
  position: absolute;
  opacity: 0;
  width: 0;
  height: 0;
}

.settings-toggle__track {
  width: 2.5rem;
  height: 1.375rem;
  background: var(--hhb-color-bg-sunken);
  border-radius: var(--hhb-radius-full);
  position: relative;
  transition: background var(--hhb-transition);
  flex-shrink: 0;
}

.settings-toggle__track::after {
  content: "";
  position: absolute;
  top: 2px;
  left: 2px;
  width: calc(1.375rem - 4px);
  height: calc(1.375rem - 4px);
  background: white;
  border-radius: 50%;
  transition: transform var(--hhb-transition);
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.2);
}

.settings-toggle__input:checked + .settings-toggle__track {
  background: var(--hhb-color-primary);
}

.settings-toggle__input:checked + .settings-toggle__track::after {
  transform: translateX calc(2.5rem - 1.375rem);
}

/* Partner */
.partner-info {
  display: flex;
  flex-direction: column;
  gap: var(--hhb-space-2);
}

.partner-info__row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: var(--hhb-space-2) 0;
  border-bottom: 1px solid var(--hhb-color-border);
}

.partner-info__label {
  font-size: var(--hhb-text-sm);
  color: var(--hhb-color-text-secondary);
}

.partner-info__value {
  font-size: var(--hhb-text-sm);
  font-weight: var(--hhb-font-medium);
}

.partner-active {
  color: var(--hhb-color-success);
}

.partner-pending {
  color: var(--hhb-color-warning);
}

.partner-info__pending,
.partner-info__none {
  font-size: var(--hhb-text-sm);
  color: var(--hhb-color-text-secondary);
  margin: 0;
}

.partner-info__status-msg {
  font-size: var(--hhb-text-sm);
  color: var(--hhb-color-text-muted);
  margin: var(--hhb-space-2) 0 0;
}

/* Partner invite form */
.partner-invite-form {
  display: flex;
  flex-direction: column;
  gap: var(--hhb-space-3);
}

.partner-invite-form__desc {
  font-size: var(--hhb-text-sm);
  color: var(--hhb-color-text-secondary);
  margin: 0;
  line-height: var(--hhb-leading-normal);
}

.partner-invite-form__row {
  display: flex;
  gap: var(--hhb-space-2);
}

.partner-invite-form__row .hhb-input {
  flex: 1;
}

.partner-invite-form__error {
  font-size: var(--hhb-text-sm);
  color: var(--hhb-color-error);
  margin: 0;
}

.partner-invite-form__success {
  font-size: var(--hhb-text-sm);
  color: var(--hhb-color-success);
  margin: 0;
  padding: var(--hhb-space-2) var(--hhb-space-3);
  background: var(--hhb-color-success-subtle);
  border-radius: var(--hhb-radius-sm);
}

/* Partner invite status (when sent) */
.partner-invite-status {
  display: flex;
  flex-direction: column;
  gap: var(--hhb-space-3);
}

.partner-invite-status__header {
  display: flex;
  align-items: center;
  gap: var(--hhb-space-2);
  font-size: var(--hhb-text-sm);
}

.partner-invite-status__icon {
  font-size: 1.25rem;
}

.partner-invite-status__msg {
  font-size: var(--hhb-text-sm);
  color: var(--hhb-color-text-muted);
  margin: 0;
  line-height: var(--hhb-leading-normal);
}

.partner-invite-status__resent {
  font-size: var(--hhb-text-sm);
  color: var(--hhb-color-success);
  margin: 0;
}

.partner-invite-status__error {
  font-size: var(--hhb-text-sm);
  color: var(--hhb-color-error);
  margin: 0;
}

.partner-invite-actions {
  display: flex;
  gap: var(--hhb-space-2);
}

/* Export */
.settings-export-row {
  display: flex;
  gap: var(--hhb-space-3);
}
.settings-export-btn {
  min-width: 8.5rem;
}

/* Delete */
.delete-confirm {
  display: flex;
  flex-direction: column;
  gap: var(--hhb-space-3);
}

.delete-confirm__warning {
  font-size: var(--hhb-text-sm);
  color: var(--hhb-color-error);
  margin: 0;
  font-weight: var(--hhb-font-medium);
}

.delete-confirm__input {
  margin-bottom: var(--hhb-space-1);
}

.settings-save-btn {
  min-width: 5.5rem;
}

.delete-confirm__actions {
  display: flex;
  gap: var(--hhb-space-3);
}
.settings-delete-btn {
  min-width: 9rem;
}

.hhb-btn--danger {
  color: var(--hhb-color-error);
  border-color: var(--hhb-color-error);
  background: var(--hhb-color-bg-elevated);
}

.hhb-btn--danger:hover {
  background: var(--hhb-color-error);
  color: white;
}

.hhb-btn--danger:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

@media (max-width: 640px) {
  .hhb-page {
    padding: var(--hhb-space-3);
  }
  .settings-section {
    padding: var(--hhb-space-4);
  }
  .settings-field {
    flex-direction: column;
    gap: var(--hhb-space-2);
  }
  .settings-field__label {
    width: 100%;
  }
  .settings-slider {
    width: 100%;
  }
  .settings-export-row {
    flex-direction: column;
  }
  .settings-export-btn {
    width: 100%;
  }
  .delete-confirm__actions {
    flex-direction: column;
  }
  .settings-delete-btn {
    width: 100%;
  }
}

.settings-export-verify {
  margin-top: var(--hhb-space-3);
}

.settings-export-verify-row {
  display: flex;
  align-items: center;
  gap: var(--hhb-space-2);
  flex-wrap: wrap;
}

.settings-export-code-input {
  width: 8rem;
  padding: var(--hhb-space-2) var(--hhb-space-3);
  border: 1px solid var(--hhb-color-border);
  border-radius: var(--hhb-radius-md);
  font-size: var(--hhb-text-lg);
  letter-spacing: 0.2em;
  text-align: center;
}

.settings-export-code-input:focus {
  outline: 2px solid var(--hhb-color-primary);
  outline-offset: 1px;
}

@media (max-width: 640px) {
  .settings-export-verify-row {
    flex-direction: column;
    align-items: stretch;
  }
  .settings-export-code-input {
    width: 100%;
  }
}
</style>