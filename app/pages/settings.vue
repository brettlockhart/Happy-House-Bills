<script setup lang="ts">
import { ref, computed, watch } from "vue";
import { useConvexQuery, useConvexMutation, useConvexClient } from "convex-vue";
import { api } from "~~/convex/_generated/api";
import { useCurrency } from "~/composables/useCurrency";
import { useDateFormat } from "~/composables/useDateFormat";
import { useMembers } from "~/composables/useTeams";
import { useAuth } from "~/composables/useAuth";
import { usePendingInvites, useOrgs } from "~/composables/useOrgs";

const { orgCurrency, setOrgCurrency, currencies, currencyMeta } = useCurrency();
const { userId, signOut, emailVerified, sessionToken } = useAuth();
const convexClient = useConvexClient();

const verifyResendLoading = ref(false);
const verifyResendError = ref<string | null>(null);
const verifyResendSent = ref(false);
const verifyCodeSent = ref(false);
const verifyCodeValue = ref("");
const verifyCodeLoading = ref(false);
const verifyCodeError = ref<string | null>(null);
const verifyCodeSuccess = ref(false);

async function handleResendVerifyCode() {
  if (!sessionToken.value) return;
  verifyResendLoading.value = true;
  verifyResendError.value = null;
  verifyCodeError.value = null;
  verifyCodeSuccess.value = false;
  try {
    await convexClient.action(api.authAuth.sendVerificationCode, { sessionToken: sessionToken.value });
    verifyResendSent.value = true;
    verifyCodeSent.value = true;
    setTimeout(() => { verifyResendSent.value = false; }, 3000);
  } catch (e: unknown) {
    verifyResendError.value = (e as Error)?.message || "Failed to send code";
  } finally {
    verifyResendLoading.value = false;
  }
}

async function handleVerifyCode() {
  if (!sessionToken.value || !verifyCodeValue.value) return;
  verifyCodeLoading.value = true;
  verifyCodeError.value = null;
  verifyCodeSuccess.value = false;
  try {
    await convexClient.action(api.authAuth.verifyEmail, {
      sessionToken: sessionToken.value,
      code: verifyCodeValue.value,
    });
    verifyCodeSuccess.value = true;
    verifyCodeValue.value = "";
    // Update the session in localStorage to reflect verified status
    if (typeof localStorage !== "undefined") {
      const stored = localStorage.getItem("tallyduo-session");
      if (stored) {
        const sessionData = JSON.parse(stored);
        sessionData.emailVerified = true;
        localStorage.setItem("tallyduo-session", JSON.stringify(sessionData));
      }
    }
    // Refresh to update the UI
    setTimeout(() => { window.location.reload(); }, 1500);
  } catch (e: unknown) {
    verifyCodeError.value = (e as Error)?.message || "Invalid or expired code";
  } finally {
    verifyCodeLoading.value = false;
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
const { data: members } = useMembers();
const { data: pendingInvites } = usePendingInvites();
const { invitePartner } = useOrgs();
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
  }
}, { immediate: true });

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

// --- Partner ---
const partner = computed(() => {
  const me = userId.value;
  return (members.value as Array<{ userId: string; role: string; status: string }>)
    .find((m) => m.userId !== me);
});

const activeInvite = computed(() => {
  const invites = pendingInvites.value as Array<{ email: string; status: string; createdAt: number; expiresAt?: number }>;
  return invites.length > 0 ? invites[0] : null;
});

// --- Invite partner ---
const inviteEmail = ref("");
const inviteLoading = ref(false);
const inviteError = ref<string | null>(null);
const inviteSent = ref(false);

async function handleInvitePartner() {
  if (!inviteEmail.value.includes("@")) {
    inviteError.value = "Please enter a valid email address";
    return;
  }
  inviteLoading.value = true;
  inviteError.value = null;
  try {
    const details = orgDetails.data.value as { name?: string } | null;
    await invitePartner({
      email: inviteEmail.value.trim(),
      orgId: "",
      orgName: details?.name || "TallyDuo",
    });
    inviteSent.value = true;
    inviteEmail.value = "";
  } catch (e: unknown) {
    inviteError.value = (e as Error)?.message || "Failed to send invitation";
  } finally {
    inviteLoading.value = false;
  }
}

async function handleResendInvite() {
  if (!activeInvite.value) return;
  inviteLoading.value = true;
  inviteError.value = null;
  try {
    const details = orgDetails.data.value as { name?: string } | null;
    await invitePartner({
      email: activeInvite.value.email,
      orgId: "",
      orgName: details?.name || "TallyDuo",
    });
    inviteSent.value = true;
    setTimeout(() => { inviteSent.value = false; }, 3000);
  } catch (e: unknown) {
    inviteError.value = (e as Error)?.message || "Failed to resend invitation";
  } finally {
    inviteLoading.value = false;
  }
}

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

// --- Export data ---
const exporting = ref(false);
async function handleExport(format: "csv" | "json") {
  exporting.value = true;
  try {
    const expenses = await convexClient.query(api.functions.expenses.list, {}) as Array<Record<string, unknown>>;
    const settlements = await convexClient.query(api.functions.settlements.list, {}) as Array<Record<string, unknown>>;
    let content: string;
    let mime: string;
    if (format === "csv") {
      const headers = ["date", "amount", "category", "store", "notes", "paidBy", "share", "isPersonal", "status"];
      const rows = expenses.map((e) =>
        headers.map((h) => `"${String(e[h] ?? "").replace(/"/g, '""')}"`).join(","),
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
  } catch { /* export failed silently */ } finally {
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
          <div class="verify-actions">
            <button
              type="button"
              class="hhb-btn hhb-btn--primary hhb-btn--sm"
              :disabled="verifyResendLoading"
              @click="handleResendVerifyCode"
            >
              {{ verifyResendLoading ? "Sending..." : verifyResendSent ? "Sent!" : "Send Verification Code" }}
            </button>
          </div>
          <p v-if="verifyResendError" class="settings-error">{{ verifyResendError }}</p>
          <div v-if="verifyResendSent || verifyCodeSent" class="verify-code-input">
            <label class="hhb-label" for="verify-code-input">Enter the 6-digit code from your email</label>
            <div class="verify-code-row">
              <input
                id="verify-code-input"
                v-model="verifyCodeValue"
                type="text"
                class="hhb-input verify-code-field"
                placeholder="123456"
                maxlength="6"
                inputmode="numeric"
                :disabled="verifyCodeLoading"
              >
              <button
                type="button"
                class="hhb-btn hhb-btn--primary hhb-btn--sm"
                :disabled="verifyCodeLoading || !verifyCodeValue"
                @click="handleVerifyCode"
              >
                {{ verifyCodeLoading ? "Verifying..." : "Verify" }}
              </button>
            </div>
            <p v-if="verifyCodeError" class="settings-error">{{ verifyCodeError }}</p>
            <p v-if="verifyCodeSuccess" class="settings-saved">Email verified successfully!</p>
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

      <!-- Partner -->
      <section class="settings-section">
        <h2 class="settings-section__title">Partner</h2>

        <!-- Partner exists and is active -->
        <div v-if="partner && partner.status === 'active'" class="partner-info">
          <div class="partner-info__row">
            <span class="partner-info__label">Name</span>
            <span class="partner-info__value">{{ partner.userId }}</span>
          </div>
          <div class="partner-info__row">
            <span class="partner-info__label">Role</span>
            <span class="partner-info__value">{{ partner.role }}</span>
          </div>
          <div class="partner-info__row">
            <span class="partner-info__label">Status</span>
            <span class="partner-info__value partner-active">Active</span>
          </div>
        </div>

        <!-- Partner exists but pending (accepted invite but not fully set up) -->
        <div v-else-if="partner && partner.status === 'pending'" class="partner-info">
          <div class="partner-info__row">
            <span class="partner-info__label">Name</span>
            <span class="partner-info__value">{{ partner.userId }}</span>
          </div>
          <div class="partner-info__row">
            <span class="partner-info__label">Status</span>
            <span class="partner-info__value partner-pending">Pending</span>
          </div>
          <p class="partner-info__status-msg">
            Waiting for your partner to complete their setup.
          </p>
        </div>

        <!-- No partner — invitation has been sent -->
        <div v-else-if="activeInvite" class="partner-info">
          <div class="partner-invite-status">
            <div class="partner-invite-status__header">
              <span class="partner-invite-status__icon" aria-hidden="true">&#9993;</span>
              <span>Invitation sent to <strong>{{ activeInvite.email }}</strong></span>
            </div>
            <p class="partner-invite-status__msg">
              We're waiting for your partner to accept the invitation.
              They'll receive an email with a link to join your household.
            </p>
            <p v-if="inviteSent" class="partner-invite-status__resent" role="status">
              Invitation resent successfully.
            </p>
            <p v-if="inviteError" class="partner-invite-status__error" role="alert">{{ inviteError }}</p>
            <div class="partner-invite-actions">
              <button
                type="button"
                class="hhb-btn hhb-btn--sm hhb-btn--secondary"
                :disabled="inviteLoading"
                @click="handleResendInvite"
              >
                {{ inviteLoading ? "Sending..." : "Resend Invitation" }}
              </button>
            </div>
          </div>
        </div>

        <!-- No partner and no invitation sent — show invite form -->
        <div v-else class="partner-invite-form">
          <p class="partner-invite-form__desc">
            Invite your partner to share expenses together. They'll receive
            an email with a link to join your household.
          </p>
          <div class="partner-invite-form__row">
            <input
              v-model="inviteEmail"
              type="email"
              class="hhb-input"
              placeholder="partner@example.com"
              :disabled="inviteLoading"
            >
            <button
              type="button"
              class="hhb-btn hhb-btn--primary"
              :disabled="inviteLoading || !inviteEmail.includes('@')"
              @click="handleInvitePartner"
            >
              {{ inviteLoading ? "Sending..." : "Send Invitation" }}
            </button>
          </div>
          <p v-if="inviteError" class="partner-invite-form__error" role="alert">{{ inviteError }}</p>
          <p v-if="inviteSent" class="partner-invite-form__success" role="status">
            Invitation sent! Your partner will receive an email shortly.
          </p>
        </div>
      </section>

      <!-- Export Data -->
      <section class="settings-section">
        <h2 class="settings-section__title">Export Data</h2>
        <p class="hhb-hint">
          Download all your expenses and settlements. Useful for backups or importing into other tools.
        </p>
        <div class="settings-export-row">
          <button class="hhb-btn hhb-btn--secondary settings-export-btn" :disabled="exporting" @click="handleExport('csv')">
            {{ exporting ? "Exporting..." : "Export as CSV" }}
          </button>
          <button class="hhb-btn hhb-btn--secondary settings-export-btn" :disabled="exporting" @click="handleExport('json')">
            {{ exporting ? "Exporting..." : "Export as JSON" }}
          </button>
        </div>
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
  max-width: 768px;
  margin: 0 auto;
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

.verify-actions {
  display: flex;
  gap: var(--hhb-space-2);
}

.verify-code-input {
  display: flex;
  flex-direction: column;
  gap: var(--hhb-space-2);
  padding-top: var(--hhb-space-3);
  border-top: 1px solid var(--hhb-color-border);
}

.verify-code-row {
  display: flex;
  gap: var(--hhb-space-2);
  align-items: center;
}

.verify-code-field {
  width: 8rem;
  text-align: center;
  font-size: var(--hhb-text-xl);
  letter-spacing: 0.5rem;
  font-weight: var(--hhb-font-semibold);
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
</style>