<script setup lang="ts">
import { ref, computed, watch, onUnmounted } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useConvexQuery, useConvexMutation, useConvexClient } from "convex-vue";
import { api } from "~~/convex/_generated/api";
import { useCurrency } from "~/composables/useCurrency";
import { useDateFormat } from "~/composables/useDateFormat";
import { useAuth } from "~/composables/useAuth";
import { useAuthClient } from "~/composables/useAuthClient";
import { useTwoFactorSettings } from "~/composables/useTwoFactorSettings";
import { useSpelling } from "~/utils/spelling";
import { accentPresetName } from "~/utils/accent";
import { fetchExportData, requestExportCode, verifyExportCode } from "~/utils/exportFlow";
import { useMembers, useAuditLogs } from "~/composables/useTeams";
import ImportModal from "~/components/ImportModal.vue";
import ConfirmDialog from "~/components/ConfirmDialog.vue";
import Icon from "~/components/Icon.vue";
import AppTabs from "~/components/AppTabs.vue";
import AccentPicker from "~/components/AccentPicker.vue";
import AccentPreview from "~/components/AccentPreview.vue";
import { sanitizeCsvCell } from "~/utils/splitwiseImport";

const { orgCurrency, setOrgCurrency, currencies, currencyMeta } = useCurrency();
const { signOut, emailVerified, isSignedIn, userId, user, twoFactorEnabled } = useAuth();
const { spell, setVariant: setSpellingVariant } = useSpelling();
const spellingPreference = ref<"auto" | "gb" | "us">(
  typeof localStorage !== "undefined" &&
  (localStorage.getItem("hhb-spelling-variant") === "gb" || localStorage.getItem("hhb-spelling-variant") === "us")
    ? (localStorage.getItem("hhb-spelling-variant") as "gb" | "us")
    : "auto",
);

function handleSpellingVariant(value: "auto" | "gb" | "us") {
  spellingPreference.value = value;
  setSpellingVariant(value === "auto" ? null : value);
}
const authClient = useAuthClient();
const { data: members } = useMembers();
const { data: auditLogs } = useAuditLogs();
const convexClient = useConvexClient();

const showImportModal = ref(false);

const route = useRoute();
const router = useRouter();
const settingsTabs = [
  { id: "household", label: "Group" },
  { id: "preferences", label: "Preferences" },
  { id: "rules", label: "Rules" },
  { id: "account", label: "Account" },
  { id: "data", label: "Data" },
] as const;
const settingsTabIds: readonly string[] = settingsTabs.map((tab) => tab.id);
const initialTab = typeof route.query.tab === "string" ? route.query.tab : "";
const activeSettingsTab = ref(settingsTabIds.includes(initialTab) ? initialTab : "household");

watch(
  () => route.query.tab,
  (tab) => {
    if (route.path !== "/settings") return;
    const next = typeof tab === "string" && settingsTabIds.includes(tab) ? tab : "household";
    activeSettingsTab.value = next;
  },
);

watch(activeSettingsTab, (tab) => {
  if (route.path !== "/settings") return;
  const current = typeof route.query.tab === "string" ? route.query.tab : "household";
  if (current === tab) return;
  const query = { ...route.query };
  if (tab === "household") {
    delete query.tab;
  } else {
    query.tab = tab;
  }
  router.replace({ path: "/settings", query });
});

const isHouseholdAdmin = computed(() => {
  const details = orgDetails.data.value as { isAdmin?: boolean } | null | undefined;
  return details?.isAdmin === true;
});

const verifyResendLoading = ref(false);
const verifyResendError = ref<string | null>(null);
const verifyResendSent = ref(false);
const verifyLinkSent = ref(false);

async function handleResendVerifyCode() {
  if (!isSignedIn.value) return;
  verifyResendLoading.value = true;
  verifyResendError.value = null;
  try {
    const email = user.value?.email;
    if (!email) throw new Error("You must be signed in to resend verification.");
    const origin = typeof window !== "undefined" && window.location ? window.location.origin : "https://tallyduo.com";
    const result = await authClient.sendVerificationEmail({
      email,
      callbackURL: `${origin}/verify-email`,
    });
    if (result.error) throw new Error(result.error.message);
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
const groupAccentColor = ref<string | null>(null);
const groupAccentName = ref<string | null>(null);
const groupCustomAccentColor = ref<string | null>(null);
const groupCustomAccentName = ref<string | null>(null);
const groupAccentError = ref<string | null>(null);
const savingGroupAccent = ref(false);
const personalAccentColor = ref<string | null>(null);
const personalAccentName = ref<string | null>(null);
const personalCustomAccentColor = ref<string | null>(null);
const personalCustomAccentName = ref<string | null>(null);
const personalAccentError = ref<string | null>(null);
const savingPersonalAccent = ref(false);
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
    const details = val as {
      approvalThreshold?: number;
      approvalTimeoutDays?: number;
      requireApproval?: boolean;
      budgetPeriodType?: string;
      budgetPeriodStartDay?: number;
      accentColor?: string | null;
      accentName?: string | null;
      customAccentColor?: string | null;
      customAccentName?: string | null;
    };
    groupAccentColor.value = details.accentColor ?? null;
    groupAccentName.value = details.accentName ?? null;
    groupCustomAccentColor.value = details.customAccentColor ?? null;
    groupCustomAccentName.value = details.customAccentName ?? null;
    if (details.approvalThreshold !== undefined) {
      approvalThreshold.value = details.approvalThreshold;
    }
    if (details.approvalTimeoutDays !== undefined) {
      approvalTimeoutDays.value = details.approvalTimeoutDays;
    }
    if (details.requireApproval !== undefined) {
      requireApproval.value = details.requireApproval;
    }
    if (details.budgetPeriodType !== undefined) {
      budgetPeriodType.value = details.budgetPeriodType;
    }
    if (details.budgetPeriodStartDay !== undefined) {
      budgetPeriodStartDay.value = details.budgetPeriodStartDay;
    }
  }
}, { immediate: true });

// --- Approval threshold ---
const approvalThreshold = ref(0);
const approvalTimeoutDays = ref(0);
const requireApproval = ref(true);
const savingApproval = ref(false);
const approvalSaved = ref(false);
const approvalError = ref<string | null>(null);
const updateApprovalMutation = useConvexMutation(api.functions.orgs.updateApprovalSettings);

async function handleSaveApproval() {
  savingApproval.value = true;
  approvalError.value = null;
  approvalSaved.value = false;
  try {
    const threshold = Number(approvalThreshold.value);
    const timeoutDays = Number(approvalTimeoutDays.value);
    await updateApprovalMutation.mutate({
      approvalThreshold: Number.isFinite(threshold) ? threshold : 0,
      approvalTimeoutDays: Number.isFinite(timeoutDays) ? timeoutDays : 0,
      requireApproval: requireApproval.value,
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

// --- Budget period ---
const budgetPeriodType = ref("calendar_month");
const budgetPeriodStartDay = ref(1);
const savingBudgetPeriod = ref(false);
const budgetPeriodSaved = ref(false);
const budgetPeriodError = ref<string | null>(null);
const updateBudgetPeriodMutation = useConvexMutation(api.functions.orgs.updateBudgetPeriod);

async function handleSaveBudgetPeriod() {
  savingBudgetPeriod.value = true;
  budgetPeriodError.value = null;
  budgetPeriodSaved.value = false;
  try {
    const payload: {
      budgetPeriodType: "calendar_month" | "rolling_30" | "infinite";
      budgetPeriodStartDay?: number;
      bypass: boolean;
    } = {
      budgetPeriodType: budgetPeriodType.value as "calendar_month" | "rolling_30" | "infinite",
      bypass: import.meta.dev,
    };
    if (budgetPeriodType.value === "calendar_month") {
      const startDay = Number(budgetPeriodStartDay.value);
      payload.budgetPeriodStartDay = Number.isFinite(startDay) ? startDay : 1;
    }
    await updateBudgetPeriodMutation.mutate(payload);
    budgetPeriodSaved.value = true;
    setTimeout(() => { budgetPeriodSaved.value = false; }, 2000);
  } catch (e: unknown) {
    budgetPeriodError.value = (e as Error)?.message || "Failed to save budget period";
  } finally {
    savingBudgetPeriod.value = false;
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
    nameError.value = (e as Error)?.message || "Failed to rename group";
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

async function handleRequestExportCode() {
  exportCodeSending.value = true;
  exportError.value = null;
  try {
    await requestExportCode({
      isSignedIn: isSignedIn.value,
      emailVerified: emailVerified.value,
      request: () => convexClient.action(api.authAuth.requestExportCode, {}),
    });
    exportCodeRequested.value = true;
  } catch (e) {
    exportError.value = (e as Error).message || "Failed to send verification code.";
  } finally {
    exportCodeSending.value = false;
  }
}

async function handleVerifyExportCode() {
  exportCodeVerifying.value = true;
  exportError.value = null;
  try {
    await verifyExportCode({
      isSignedIn: isSignedIn.value,
      emailVerified: emailVerified.value,
      code: exportCodeInput.value,
      verify: (code) => convexClient.action(api.authAuth.verifyExportCode, { code }),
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
  exporting.value = true;
  exportError.value = null;
  try {
    const result = await fetchExportData({
      isSignedIn: isSignedIn.value,
      emailVerified: emailVerified.value,
      unlocked: isExportUnlocked.value,
      exportData: () => convexClient.action(api.authAuth.exportData, {}) as Promise<{
        expenses: Array<Record<string, unknown>>;
        settlements: Array<Record<string, unknown>>;
      }>,
    });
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

// --- Change password ---
const showPasswordChange = ref(false);
const currentPassword = ref("");
const newPassword = ref("");
const confirmPassword = ref("");
const showCurrentPassword = ref(false);
const showNewPassword = ref(false);
const changingPassword = ref(false);
const passwordError = ref<string | null>(null);
const passwordChanged = ref(false);

async function handleChangePassword() {
  passwordError.value = null;
  if (!isSignedIn.value) {
    passwordError.value = "You must be signed in to change your password.";
    return;
  }
  if (!currentPassword.value || !newPassword.value) {
    passwordError.value = "Please fill in all fields.";
    return;
  }
  if (newPassword.value !== confirmPassword.value) {
    passwordError.value = "New passwords do not match.";
    return;
  }
  changingPassword.value = true;
  try {
    const result = await authClient.changePassword({
      currentPassword: currentPassword.value,
      newPassword: newPassword.value,
    });
    if (result.error) throw new Error(result.error.message || "Failed to change password.");
    passwordChanged.value = true;
    showPasswordChange.value = false;
    currentPassword.value = "";
    newPassword.value = "";
    confirmPassword.value = "";
    setTimeout(() => { passwordChanged.value = false; }, 5000);
  } catch (e) {
    passwordError.value = (e as Error).message || "Failed to change password.";
  } finally {
    changingPassword.value = false;
  }
}

function resetPasswordForm() {
  currentPassword.value = "";
  newPassword.value = "";
  confirmPassword.value = "";
  passwordError.value = null;
  showCurrentPassword.value = false;
  showNewPassword.value = false;
}
// --- Two-factor authentication ---
const {
  isTwoFactorEnabled,
  showTwoFactorSetup,
  setupData: twoFactorSetupData,
  qrDataUri: twoFactorQrDataUri,
  password: twoFactorPassword,
  code: twoFactorCode,
  setupLoading: twoFactorSetupLoading,
  setupError: twoFactorSetupError,
  success: twoFactorSetupSuccess,
  showDisable: showTwoFactorDisable,
  disablePassword: twoFactorDisablePassword,
  disableLoading: twoFactorDisableLoading,
  disableError: twoFactorDisableError,
  resetSetup: resetTwoFactorSetup,
  startSetup: handleStartTwoFactorSetup,
  confirmSetup: handleConfirmTwoFactorSetup,
  disable: handleDisableTwoFactor,
} = useTwoFactorSettings(authClient, twoFactorEnabled);


// --- Delete account ---
const showDeleteConfirm = ref(false);
const deleteConfirmText = ref("");
const deleting = ref(false);
const deleteError = ref<string | null>(null);
const canDelete = computed(() => deleteConfirmText.value.trim().toLowerCase() === "delete my account");
const currentOrgId = computed(() => {
  const details = orgDetails.data.value as { orgId?: string } | null | undefined;
  return details?.orgId ?? userId.value ?? "";
});

async function handleDeleteAccount() {
  if (!canDelete.value || !currentOrgId.value) return;
  deleting.value = true;
  deleteError.value = null;
  try {
    await convexClient.mutation(api.functions.orgs.deleteAccount, {
      orgId: currentOrgId.value,
    });
    signOut();
  } catch (e: unknown) {
    deleteError.value = (e as Error)?.message || "Failed to delete account";
  } finally {
    deleting.value = false;
  }
}

// --- Transfer household ownership (3.18) ---
const transferOwnershipMutation = useConvexMutation(api.functions.orgs.transferOwnership);
const showTransferConfirm = ref(false);
const transferTargetUserId = ref("");
const transferType = ref<"full" | "member-only">("full");
const transferring = ref(false);
const transferError = ref<string | null>(null);

const transferableMembers = computed(() => {
  const me = userId.value;
  return (members.value as Array<{ userId: string; role: string; status: string }>)
    .filter((m) => m.userId !== me && m.status === "active");
});

function handleTransferOwnership() {
  if (!transferTargetUserId.value) {
    transferError.value = "Please select a member to transfer ownership to.";
    return;
  }
  transferError.value = null;
  showTransferConfirm.value = true;
}

async function confirmTransferOwnership() {
  if (!transferTargetUserId.value) return;
  transferring.value = true;
  transferError.value = null;
  try {
    await transferOwnershipMutation.mutate({
      orgId: userId.value ?? "",
      targetUserId: transferTargetUserId.value,
      transferType: transferType.value,
    });
    showTransferConfirm.value = false;
    transferTargetUserId.value = "";
  } catch (e: unknown) {
    transferError.value = (e as Error)?.message || "Failed to transfer ownership";
    showTransferConfirm.value = false;
  } finally {
    transferring.value = false;
  }
}

// --- Audit log formatting ---
function formatAuditTimestamp(ts: unknown): string {
  if (typeof ts !== "number") return "";
  return new Date(ts).toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatAuditAction(action: unknown): string {
  if (typeof action !== "string") return String(action ?? "");
  const labels: Record<string, string> = {
    transferOwnership: "Transfer ownership",
    deleteAccount: "Delete account",
  };
  return labels[action] ?? action;
}

// --- Preferences ---
const splitSettings = useConvexQuery(api.functions.orgs.getSplitSettings, () => ({ bypass }));
const updateSplitMutation = useConvexMutation(api.functions.orgs.updateSplit);

const activeOrgId = ref(typeof localStorage !== "undefined" ? localStorage.getItem("tallyduo-active-household") : null);
const effectiveOrgId = computed(() => activeOrgId.value || currentOrgId.value || "");
const groupAccentLabel = computed(() => {
  if (!groupAccentColor.value) return "Watermelon (default)";
  if (groupAccentName.value) return `${groupAccentName.value} (${groupAccentColor.value})`;
  const name = accentPresetName(groupAccentColor.value);
  return name ? `${name} (${groupAccentColor.value})` : groupAccentColor.value;
});
if (typeof window !== "undefined") {
  window.addEventListener("storage", (e: StorageEvent) => {
    if (e.key === "tallyduo-active-household") {
      activeOrgId.value = e.newValue;
    }
  });
}
const membershipPrefs = useConvexQuery(
  api.functions.orgs.getMyMembershipPreferences,
  () => ({ orgId: effectiveOrgId.value, bypass }),
);
const updateMembershipPrefsMutation = useConvexMutation(api.functions.orgs.updateMyMembershipPreferences);

const defaultSplit = ref(50);
const savingSplit = ref(false);
const splitError = ref<string | null>(null);
const splitSaved = ref(false);

watch(() => splitSettings.data.value, (val) => {
  if (val && typeof val === "object" && "defaultSplit" in val) {
    defaultSplit.value = (val as { defaultSplit: number }).defaultSplit;
  }
}, { immediate: true });

async function handleSaveSplit() {
  savingSplit.value = true;
  splitError.value = null;
  splitSaved.value = false;
  try {
    await updateSplitMutation.mutate({ split: defaultSplit.value, bypass });
    splitSaved.value = true;
    setTimeout(() => { splitSaved.value = false; }, 2000);
  } catch (e: unknown) {
    splitError.value = (e as Error)?.message || "Failed to save default split";
  } finally {
    savingSplit.value = false;
  }
}

const autoCategorise = ref(typeof localStorage !== "undefined" ? localStorage.getItem("hhb-auto-categorise") !== "false" : true);
const savingAutoCategorise = ref(false);
const autoCategoriseError = ref<string | null>(null);

watch(() => membershipPrefs.data.value, (val) => {
  if (val && typeof val === "object") {
    if ("autoCategorise" in val) {
      const dbVal = (val as { autoCategorise?: boolean }).autoCategorise;
      if (dbVal !== undefined && dbVal !== null) {
        autoCategorise.value = dbVal;
      }
    }
    if ("accentColor" in val) {
      const accent = (val as { accentColor?: string | null }).accentColor;
      personalAccentColor.value = typeof accent === "string" ? accent : null;
      const name = (val as { accentName?: string | null }).accentName;
      personalAccentName.value = typeof name === "string" ? name : null;
      const customColor = (val as { customAccentColor?: string | null }).customAccentColor;
      personalCustomAccentColor.value = typeof customColor === "string" ? customColor : null;
      const customName = (val as { customAccentName?: string | null }).customAccentName;
      personalCustomAccentName.value = typeof customName === "string" ? customName : null;
    }
  }
}, { immediate: true });

type AccentUpdatePayload = {
  color: string | null;
  name: string | null;
  customColor: string | null;
  customName: string | null;
};

async function handleGroupAccentUpdate(payload: AccentUpdatePayload) {
  const previous = {
    color: groupAccentColor.value,
    name: groupAccentName.value,
    customColor: groupCustomAccentColor.value,
    customName: groupCustomAccentName.value,
  };
  groupAccentColor.value = payload.color;
  groupAccentName.value = payload.name;
  groupCustomAccentColor.value = payload.customColor;
  groupCustomAccentName.value = payload.customName;
  groupAccentError.value = null;
  savingGroupAccent.value = true;
  try {
    await convexClient.mutation(api.functions.orgs.updateOrgAccent, {
      accentColor: payload.color,
      accentName: payload.name,
      customAccentColor: payload.customColor,
      customAccentName: payload.customName,
      bypass,
    });
  } catch (e: unknown) {
    groupAccentColor.value = previous.color;
    groupAccentName.value = previous.name;
    groupCustomAccentColor.value = previous.customColor;
    groupCustomAccentName.value = previous.customName;
    groupAccentError.value = (e as Error)?.message || spell("Failed to save group accent colour");
  } finally {
    savingGroupAccent.value = false;
  }
}

async function handlePersonalAccentUpdate(payload: AccentUpdatePayload) {
  const previous = {
    color: personalAccentColor.value,
    name: personalAccentName.value,
    customColor: personalCustomAccentColor.value,
    customName: personalCustomAccentName.value,
  };
  personalAccentColor.value = payload.color;
  personalAccentName.value = payload.name;
  personalCustomAccentColor.value = payload.customColor;
  personalCustomAccentName.value = payload.customName;
  personalAccentError.value = null;
  const orgId = effectiveOrgId.value;
  if (!orgId) {
    personalAccentColor.value = previous.color;
    personalAccentName.value = previous.name;
    personalCustomAccentColor.value = previous.customColor;
    personalCustomAccentName.value = previous.customName;
    personalAccentError.value = spell("No active group selected");
    return;
  }
  savingPersonalAccent.value = true;
  try {
    await updateMembershipPrefsMutation.mutate({
      orgId,
      accentColor: payload.color,
      accentName: payload.name,
      customAccentColor: payload.customColor,
      customAccentName: payload.customName,
      bypass,
    });
  } catch (e: unknown) {
    personalAccentColor.value = previous.color;
    personalAccentName.value = previous.name;
    personalCustomAccentColor.value = previous.customColor;
    personalCustomAccentName.value = previous.customName;
    personalAccentError.value = (e as Error)?.message || spell("Failed to save accent colour");
  } finally {
    savingPersonalAccent.value = false;
  }
}

async function handleAutoCategorise(val: boolean) {
  autoCategorise.value = val;
  if (typeof localStorage !== "undefined") {
    localStorage.setItem("hhb-auto-categorise", String(val));
  }
  if (!effectiveOrgId.value) return;
  savingAutoCategorise.value = true;
  autoCategoriseError.value = null;
  try {
    await updateMembershipPrefsMutation.mutate({ orgId: activeOrgId.value, autoCategorise: val, bypass });
  } catch (e: unknown) {
    autoCategoriseError.value = (e as Error)?.message || spell("Failed to save auto-categorise preference");
  } finally {
    savingAutoCategorise.value = false;
  }
}

const { usage: storageUsage, downloadAllReceipts, downloadReceipt } = useStorage();
const downloadingAll = ref(false);
const storageError = ref<string | null>(null);

const storagePercent = computed(() => {
  const data = storageUsage.data.value as { percent?: number } | null;
  return data?.percent ?? 0;
});

const storageUsedLabel = computed(() => {
  const data = storageUsage.data.value as { usedBytes?: number; quotaBytes?: number } | null;
  if (!data) return "Loading…";
  const usedMB = Math.round((data.usedBytes ?? 0) / (1024 * 1024));
  const quotaMB = Math.round((data.quotaBytes ?? 0) / (1024 * 1024));
  return `${usedMB} MB of ${quotaMB} MB used (${storagePercent.value}%)`;
});

async function handleDownloadAll() {
  downloadingAll.value = true;
  storageError.value = null;
  try {
    const urls = await downloadAllReceipts();
    for (let i = 0; i < urls.length; i++) {
      const url = urls[i]!;
      await downloadReceipt(url, `receipt-${i + 1}`);
    }
  } catch (e: unknown) {
    storageError.value = (e as Error)?.message || "Failed to download receipts";
  } finally {
    downloadingAll.value = false;
  }
}

const splitLabel = computed(() => `You ${defaultSplit.value}% · Others ${100 - defaultSplit.value}%`);
</script>

<template>
  <div class="hhb-page">
    <header class="hhb-page-header">
      <div class="hhb-page-header__nav">
        <h1>Settings</h1>
      </div>
    </header>

    <AppTabs v-model="activeSettingsTab" :tabs="settingsTabs" aria-label="Settings categories" />

    <div class="hhb-setting" role="tabpanel">
      <!-- Household -->
      <section v-if="activeSettingsTab === 'household'" class="hhb-setting-section">
        <h2 class="hhb-setting-section__title">Group</h2>
        <div class="hhb-setting-row">
          <div class="hhb-setting-row__label">
            <span>Group name</span>
            <span class="hhb-setting-row__desc">Shown at the top of your dashboard and in notifications.</span>
          </div>
          <div class="hhb-setting-row__control">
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
                type="button"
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
        </div>

        <div class="hhb-setting-row">
          <div class="hhb-setting-row__label">
            <span>Group currency</span>
            <span class="hhb-setting-row__desc">All amounts are displayed in this currency. Everyone in the group sees the same currency.</span>
          </div>
          <div class="hhb-setting-row__control">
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
          </div>
        </div>

        <div class="hhb-setting-row">
          <div class="hhb-setting-row__label">
            <span>{{ spell("Group accent colour") }}</span>
            <span class="hhb-setting-row__desc">Accent colour for everyone in this group. Members can override it for themselves.</span>
            <AccentPreview :color="groupAccentColor ?? '#C82F4B'" />
          </div>
          <div class="hhb-setting-row__control">
            <AccentPicker
              v-if="isHouseholdAdmin"
              :model-value="groupAccentColor"
              :accent-name="groupAccentName"
              :custom-accent-color="groupCustomAccentColor"
              :custom-accent-name="groupCustomAccentName"
              :disabled="savingGroupAccent"
              @update="handleGroupAccentUpdate"
            />
            <span v-else class="settings-readonly settings-accent-readonly">
              <span
                class="settings-accent-swatch"
                :style="{ backgroundColor: groupAccentColor || '#C82F4B' }"
                aria-hidden="true"
              />
              {{ groupAccentLabel }}
            </span>
            <p v-if="groupAccentError" class="settings-error" role="alert">{{ groupAccentError }}</p>
            <p v-else-if="!isHouseholdAdmin" class="hhb-setting-row__desc">Only the group admin can change the group accent colour.</p>
          </div>
        </div>

        <div class="hhb-setting-row">
          <div class="hhb-setting-row__label">
            <span>Date display format</span>
            <span class="hhb-setting-row__desc">How dates are displayed throughout the app.</span>
          </div>
          <div class="hhb-setting-row__control">
            <select
              id="date-format-select"
              v-model="dateFormat"
              class="hhb-input settings-select"
              @change="setFormat(dateFormat)"
            >
              <option v-for="fmt in availableFormats" :key="fmt" :value="fmt">{{ formatLabels[fmt] }}</option>
            </select>
          </div>
        </div>
      </section>

      <!-- Email Verification -->
      <section v-if="activeSettingsTab === 'account'" class="hhb-setting-section">
        <h2 class="hhb-setting-section__title">Email Verification</h2>
        <div v-if="emailVerified" class="hhb-setting-row">
          <div class="hhb-setting-row__label">
            <span>Email verified</span>
            <span class="hhb-setting-row__desc">Your email has been verified.</span>
          </div>
          <div class="hhb-setting-row__control">
            <span class="verify-badge verify-badge--ok"><Icon name="check" :size="12" /> Verified</span>
          </div>
        </div>
        <div v-else class="hhb-setting-row">
          <div class="hhb-setting-row__label">
            <span>Verify your email</span>
            <span class="hhb-setting-row__desc">Verify your email to secure your account.</span>
          </div>
          <div class="hhb-setting-row__control">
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
              <span class="verify-sent-msg__icon" aria-hidden="true"><Icon name="mail" :size="20" /></span>
              <p>We sent a verification link to your email. Click the link to verify your account.</p>
            </div>
          </div>
        </div>
      </section>

      <!-- Preferences -->
      <section v-if="activeSettingsTab === 'preferences'" class="hhb-setting-section">
        <h2 class="hhb-setting-section__title">Preferences</h2>
        <div class="hhb-setting-row">
          <div class="hhb-setting-row__label">
            <span>Default split</span>
            <span class="hhb-setting-row__desc">{{ splitLabel }}</span>
          </div>
          <div class="hhb-setting-row__control">
            <input
              v-model.number="defaultSplit"
              class="settings-slider"
              type="range"
              min="0"
              max="100"
              step="1"
              aria-label="Your share of the default split"
            >
            <div v-if="isHouseholdAdmin" class="settings-inline">
              <button
                type="button"
                class="hhb-btn hhb-btn--primary settings-save-btn"
                :disabled="savingSplit"
                @click="handleSaveSplit"
              >
                {{ savingSplit ? "Saving..." : "Save Split" }}
              </button>
              <span v-if="splitSaved" class="settings-saved">Saved!</span>
            </div>
            <p v-else class="hhb-setting-row__desc">Only the group admin can change the default split.</p>
            <p v-if="splitError" class="settings-error" role="alert">{{ splitError }}</p>
          </div>
        </div>

        <div class="hhb-setting-row">
          <div class="hhb-setting-row__label">
            <span>{{ spell("Auto-categorise from receipt") }}</span>
            <span class="hhb-setting-row__desc">AI suggests a category when you upload a receipt.</span>
          </div>
          <div class="hhb-setting-row__control">
            <label class="settings-toggle">
              <input
                :checked="autoCategorise"
                type="checkbox"
                class="settings-toggle__input"
                :disabled="savingAutoCategorise"
                :aria-label="spell('Auto-categorise from receipt')"
                @change="handleAutoCategorise(($event.target as HTMLInputElement).checked)"
              >
              <span class="settings-toggle__track" />
            </label>
            <p v-if="autoCategoriseError" class="settings-error" role="alert">{{ autoCategoriseError }}</p>
          </div>
        </div>

        <div class="hhb-setting-row">
          <div class="hhb-setting-row__label">
            <span>{{ spell("Your accent colour") }}</span>
            <span class="hhb-setting-row__desc">Override the group accent colour on this device for your account.</span>
            <AccentPreview :color="personalAccentColor ?? groupAccentColor ?? '#C82F4B'" />
          </div>
          <div class="hhb-setting-row__control">
            <AccentPicker
              :model-value="personalAccentColor"
              :accent-name="personalAccentName"
              :custom-accent-color="personalCustomAccentColor"
              :custom-accent-name="personalCustomAccentName"
              inherit-label="Use group accent"
              inherit-hint="Use the group's accent colour, or the app default if none is set."
              :disabled="savingPersonalAccent"
              @update="handlePersonalAccentUpdate"
            />
            <p v-if="personalAccentError" class="settings-error" role="alert">{{ personalAccentError }}</p>
          </div>
        </div>

        <div class="hhb-setting-row">
          <div class="hhb-setting-row__label">
            <span>English spelling</span>
            <span class="hhb-setting-row__desc">Choose British English (default for UK, Canada, Australia and New Zealand) or American English. Auto uses your browser locale and group currency.</span>
          </div>
          <div class="hhb-setting-row__control">
            <select
              class="hhb-input settings-select"
              aria-label="English spelling"
              :value="spellingPreference"
              @change="handleSpellingVariant(($event.target as HTMLSelectElement).value as 'auto' | 'gb' | 'us')"
            >
              <option value="auto">Auto</option>
              <option value="gb">British English</option>
              <option value="us">American English</option>
            </select>
          </div>
        </div>

        <div class="hhb-setting-row">
          <div class="hhb-setting-row__label">
            <span>Receipt storage</span>
            <span class="hhb-setting-row__desc">{{ storageUsedLabel }}</span>
          </div>
          <div class="hhb-setting-row__control">
            <div class="settings-storage-meter">
              <div class="settings-storage-bar">
                <div
                  class="settings-storage-bar__fill"
                  :class="{ 'settings-storage-bar__fill--warning': storagePercent >= 80, 'settings-storage-bar__fill--full': storagePercent >= 100 }"
                  :style="{ width: `${Math.min(storagePercent, 100)}%` }"
                />
              </div>
              <div class="settings-inline">
                <button
                  type="button"
                  class="hhb-btn hhb-btn--secondary"
                  :disabled="downloadingAll"
                  @click="handleDownloadAll"
                >
                  {{ downloadingAll ? "Preparing…" : "Download all" }}
                </button>
              </div>
            </div>
            <p v-if="storagePercent >= 80" class="settings-storage-warn" role="alert">
              {{ storagePercent >= 100 ? "Storage full — delete receipts or " : "Storage almost full — consider downloading or deleting receipts, or " }}
              <NuxtLink to="/billing" class="settings-storage-warn__link">upgrade your plan</NuxtLink>.
            </p>
            <p v-if="storageError" class="settings-error" role="alert">{{ storageError }}</p>
          </div>
        </div>
      </section>

      <!-- Notifications -->
      <section v-if="activeSettingsTab === 'preferences'" class="hhb-setting-section">
        <h2 class="hhb-setting-section__title">Notifications</h2>
        <p class="hhb-setting-section__desc">Choose which emails you would like to receive about group activity.</p>
        <div class="hhb-setting-row">
          <div class="hhb-setting-row__label">
            <span>New expenses</span>
            <span class="hhb-setting-row__desc">When another member adds a new expense</span>
          </div>
          <div class="hhb-setting-row__control">
            <label class="settings-toggle">
              <input v-model="notifPrefs.newExpenses" type="checkbox" class="settings-toggle__input" aria-label="New expenses">
              <span class="settings-toggle__track" />
            </label>
          </div>
        </div>
        <div class="hhb-setting-row">
          <div class="hhb-setting-row__label">
            <span>Pending approvals</span>
            <span class="hhb-setting-row__desc">When an expense needs your approval</span>
          </div>
          <div class="hhb-setting-row__control">
            <label class="settings-toggle">
              <input v-model="notifPrefs.pendingApprovals" type="checkbox" class="settings-toggle__input" aria-label="Pending approvals">
              <span class="settings-toggle__track" />
            </label>
          </div>
        </div>
        <div class="hhb-setting-row">
          <div class="hhb-setting-row__label">
            <span>Settle up reminders</span>
            <span class="hhb-setting-row__desc">Periodic reminder to settle your balance</span>
          </div>
          <div class="hhb-setting-row__control">
            <label class="settings-toggle">
              <input v-model="notifPrefs.settleUpReminders" type="checkbox" class="settings-toggle__input" aria-label="Settle up reminders">
              <span class="settings-toggle__track" />
            </label>
          </div>
        </div>
        <div class="hhb-setting-row">
          <div class="hhb-setting-row__label">
            <span>Weekly summary</span>
            <span class="hhb-setting-row__desc">A weekly spending summary email</span>
          </div>
          <div class="hhb-setting-row__control">
            <label class="settings-toggle">
              <input v-model="notifPrefs.weeklySummary" type="checkbox" class="settings-toggle__input" aria-label="Weekly summary">
              <span class="settings-toggle__track" />
            </label>
          </div>
        </div>
        <div class="hhb-setting-actions">
          <button type="button" class="hhb-btn hhb-btn--primary" @click="handleNotifSave">
            Save notification preferences
          </button>
          <p v-if="notifSaved" class="settings-saved">Saved!</p>
        </div>
      </section>

      <!-- Approval Rules -->
      <section v-if="activeSettingsTab === 'rules'" class="hhb-setting-section">
        <h2 class="hhb-setting-section__title">Approval Rules</h2>
        <p class="hhb-setting-section__desc">
          Reduce friction by auto-approving small expenses. Other members can still review them later.
        </p>

        <div class="hhb-setting-row">
          <div class="hhb-setting-row__label">
            <span>Require approval</span>
            <span class="hhb-setting-row__desc">
              When enabled, expenses need another member's approval before they count. Disable for high-trust groups where all expenses are auto-approved.
            </span>
          </div>
          <div class="hhb-setting-row__control">
            <label v-if="isHouseholdAdmin" class="settings-toggle settings-toggle--labelled">
              <input v-model="requireApproval" type="checkbox" class="settings-toggle__input" aria-label="Require approval">
              <span class="settings-toggle__track" />
              <span class="settings-toggle__label">{{ requireApproval ? "On" : "Off" }}</span>
            </label>
            <span v-else class="settings-readonly">{{ requireApproval ? "On" : "Off" }}</span>
          </div>
        </div>

        <template v-if="requireApproval">
          <div class="hhb-setting-row">
            <div class="hhb-setting-row__label">
              <span>Auto-approve under</span>
              <span class="hhb-setting-row__desc">
                Expenses below this amount are approved automatically. Set to 0 to require approval on everything.
              </span>
            </div>
            <div class="hhb-setting-row__control">
              <div class="settings-input-group">
                <span class="settings-input-group__addon">{{ orgCurrency }}</span>
                <input
                  v-if="isHouseholdAdmin"
                  v-model.number="approvalThreshold"
                  type="number"
                  class="hhb-input settings-input-group__input"
                  min="0"
                  step="1"
                  inputmode="decimal"
                  placeholder="0"
                  aria-label="Auto-approve under amount"
                >
                <span v-else class="settings-readonly">{{ approvalThreshold }}</span>
              </div>
            </div>
          </div>

          <div class="hhb-setting-row">
            <div class="hhb-setting-row__label">
              <span>Auto-approve after</span>
              <span class="hhb-setting-row__desc">
                Pending expenses are auto-approved after this many days of no response. Set to 0 to never auto-approve.
              </span>
            </div>
            <div class="hhb-setting-row__control">
              <div class="settings-input-group">
                <input
                  v-if="isHouseholdAdmin"
                  v-model.number="approvalTimeoutDays"
                  type="number"
                  class="hhb-input settings-input-group__input"
                  min="0"
                  max="90"
                  step="1"
                  inputmode="decimal"
                  placeholder="0"
                  aria-label="Auto-approve after days"
                >
                <span v-else class="settings-readonly">{{ approvalTimeoutDays }}</span>
                <span class="settings-input-group__addon">days</span>
              </div>
            </div>
          </div>
        </template>

        <div v-if="isHouseholdAdmin" class="hhb-setting-actions">
          <button
            type="button"
            class="hhb-btn hhb-btn--primary"
            :disabled="savingApproval"
            @click="handleSaveApproval"
          >
            {{ savingApproval ? "Saving..." : "Save Rules" }}
          </button>
          <p v-if="approvalSaved" class="settings-saved">Saved!</p>
        </div>
        <p v-else class="hhb-setting-section__desc">Only the group admin can change these rules.</p>
        <p v-if="approvalError" class="settings-error" role="alert">{{ approvalError }}</p>
      </section>

      <!-- Budget Period -->
      <section v-if="activeSettingsTab === 'rules'" class="hhb-setting-section">
        <h2 class="hhb-setting-section__title">Budget Period</h2>
        <p class="hhb-setting-section__desc">
          Controls how spending limits and budget goals are calculated. Calendar month is the default for most groups.
        </p>

        <div class="hhb-setting-row">
          <div class="hhb-setting-row__label">
            <span>Period type</span>
            <span class="hhb-setting-row__desc">
              Calendar month resets on the 1st (or a custom day). Rolling 30 days tracks the last 30 days from today. Infinite has no period cap.
            </span>
          </div>
          <div class="hhb-setting-row__control">
            <select
              v-if="isHouseholdAdmin"
              v-model="budgetPeriodType"
              class="hhb-input settings-select"
              aria-label="Period type"
            >
              <option value="calendar_month">Calendar month</option>
              <option value="rolling_30">Rolling 30 days</option>
              <option value="infinite">Infinite (no period cap)</option>
            </select>
            <span v-else class="settings-readonly">
              {{ budgetPeriodType === "rolling_30" ? "Rolling 30 days" : budgetPeriodType === "infinite" ? "Infinite" : "Calendar month" }}
            </span>
          </div>
        </div>

        <div v-if="budgetPeriodType === 'calendar_month' && isHouseholdAdmin" class="hhb-setting-row">
          <div class="hhb-setting-row__label">
            <span>Period start day</span>
            <span class="hhb-setting-row__desc">
              Day of the month the budget resets (1-28). Use 1 for standard calendar months.
            </span>
          </div>
          <div class="hhb-setting-row__control">
            <div class="settings-input-group">
              <input
                v-model.number="budgetPeriodStartDay"
                type="number"
                class="hhb-input settings-input-group__input"
                min="1"
                max="28"
                step="1"
                inputmode="decimal"
                placeholder="1"
                aria-label="Period start day"
              >
              <span class="settings-input-group__addon">of month</span>
            </div>
          </div>
        </div>

        <div v-if="isHouseholdAdmin" class="hhb-setting-actions">
          <button
            type="button"
            class="hhb-btn hhb-btn--primary"
            :disabled="savingBudgetPeriod"
            @click="handleSaveBudgetPeriod"
          >
            {{ savingBudgetPeriod ? "Saving..." : "Save Period" }}
          </button>
          <p v-if="budgetPeriodSaved" class="settings-saved">Saved!</p>
        </div>
        <p v-else class="hhb-setting-section__desc">Only the group admin can change the budget period.</p>
        <p v-if="budgetPeriodError" class="settings-error" role="alert">{{ budgetPeriodError }}</p>
      </section>

      <!-- Password -->
      <section v-if="activeSettingsTab === 'account'" class="hhb-setting-section">
        <h2 class="hhb-setting-section__title">Password</h2>
        <p v-if="passwordChanged" class="settings-saved" role="status">Password changed successfully. All other sessions have been signed out.</p>
        <div class="hhb-setting-row">
          <div class="hhb-setting-row__label">
            <span>Change password</span>
            <span class="hhb-setting-row__desc">Update your password. All other devices will be signed out.</span>
          </div>
          <div class="hhb-setting-row__control">
            <button
              v-if="!showPasswordChange"
              type="button"
              class="hhb-btn hhb-btn--secondary"
              @click="showPasswordChange = true"
            >
              Change Password
            </button>
            <div v-else class="settings-password-form">
              <div v-if="passwordError" class="settings-error" role="alert">{{ passwordError }}</div>
              <div class="hhb-field">
                <label class="hhb-label" for="current-password">Current password</label>
                <div class="password-input-row">
                  <input
                    id="current-password"
                    v-model="currentPassword"
                    :type="showCurrentPassword ? 'text' : 'password'"
                    class="hhb-input"
                    autocomplete="current-password"
                    required
                  >
                  <button
                    type="button"
                    class="hhb-btn hhb-btn--secondary settings-password-toggle"
                    :aria-label="showCurrentPassword ? 'Hide password' : 'Show password'"
                    @click="showCurrentPassword = !showCurrentPassword"
                  >{{ showCurrentPassword ? "Hide" : "Show" }}</button>
                </div>
              </div>
              <div class="hhb-field">
                <label class="hhb-label" for="new-password">New password</label>
                <div class="password-input-row">
                  <input
                    id="new-password"
                    v-model="newPassword"
                    :type="showNewPassword ? 'text' : 'password'"
                    class="hhb-input"
                    autocomplete="new-password"
                    required
                  >
                  <button
                    type="button"
                    class="hhb-btn hhb-btn--secondary settings-password-toggle"
                    :aria-label="showNewPassword ? 'Hide password' : 'Show password'"
                    @click="showNewPassword = !showNewPassword"
                  >{{ showNewPassword ? "Hide" : "Show" }}</button>
                </div>
              </div>
              <div class="hhb-field">
                <label class="hhb-label" for="confirm-password">Confirm new password</label>
                <input
                  id="confirm-password"
                  v-model="confirmPassword"
                  type="password"
                  class="hhb-input"
                  autocomplete="new-password"
                  required
                >
              </div>
              <div class="settings-password-actions">
                <button
                  type="button"
                  class="hhb-btn hhb-btn--secondary"
                  :disabled="changingPassword"
                  @click="showPasswordChange = false; resetPasswordForm()"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  class="hhb-btn hhb-btn--primary"
                  :disabled="changingPassword || !currentPassword || !newPassword || !confirmPassword"
                  @click="handleChangePassword"
                >
                  {{ changingPassword ? "Changing..." : "Change Password" }}
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- Two-factor authentication -->
      <section v-if="activeSettingsTab === 'account'" class="hhb-setting-section">
        <h2 class="hhb-setting-section__title">Two-factor authentication</h2>
        <p v-if="twoFactorSetupSuccess" class="settings-saved" role="status">Two-factor authentication settings updated.</p>
        <div class="hhb-setting-row">
          <div class="hhb-setting-row__label">
            <span>Authenticator app (TOTP)</span>
            <span class="hhb-setting-row__desc">
              Add a time-based one-time code as a second step when signing in. Required for app administrators.
            </span>
          </div>
          <div class="hhb-setting-row__control">
            <span class="settings-2fa-status">{{ isTwoFactorEnabled ? "Enabled" : "Disabled" }}</span>
            <button
              v-if="!isTwoFactorEnabled && !showTwoFactorSetup"
              type="button"
              class="hhb-btn hhb-btn--secondary"
              @click="showTwoFactorSetup = true; twoFactorSetupError = null"
            >
              Enable 2FA
            </button>
            <button
              v-else-if="isTwoFactorEnabled && !showTwoFactorDisable"
              type="button"
              class="hhb-btn hhb-btn--secondary"
              @click="showTwoFactorDisable = true; twoFactorDisableError = null"
            >
              Disable 2FA
            </button>

            <div v-if="showTwoFactorSetup" class="settings-password-form">
              <p v-if="twoFactorSetupError" class="settings-error" role="alert">{{ twoFactorSetupError }}</p>
              <template v-if="!twoFactorSetupData">
                <div class="hhb-field">
                  <label class="hhb-label" for="two-factor-password">Confirm your password</label>
                  <input
                    id="two-factor-password"
                    v-model="twoFactorPassword"
                    type="password"
                    class="hhb-input"
                    autocomplete="current-password"
                    required
                  >
                </div>
                <div class="settings-password-actions">
                  <button
                    type="button"
                    class="hhb-btn hhb-btn--secondary"
                    :disabled="twoFactorSetupLoading"
                    @click="resetTwoFactorSetup"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    class="hhb-btn hhb-btn--primary"
                    :disabled="twoFactorSetupLoading || !twoFactorPassword"
                    @click="handleStartTwoFactorSetup"
                  >
                    {{ twoFactorSetupLoading ? "Preparing..." : "Continue" }}
                  </button>
                </div>
              </template>
              <template v-else>
                <p class="hhb-setting-section__desc">
                  Add this account to your authenticator app using the URI below, then confirm with a code.
                </p>
                <div
                  v-if="twoFactorQrDataUri"
                  class="settings-2fa-qr"
                  role="img"
                  aria-label="QR code for authenticator setup"
                  :style="{ backgroundImage: `url(${twoFactorQrDataUri})` }"
                />
                <code class="settings-2fa-uri">{{ twoFactorSetupData.totpURI }}</code>
                <div v-if="twoFactorSetupData.backupCodes.length" class="settings-2fa-backup">
                  <h3 class="hhb-setting-section__subtitle">Backup codes</h3>
                  <p class="hhb-setting-section__desc">Store these somewhere safe. Each can be used once.</p>
                  <ul class="settings-2fa-codes">
                    <li v-for="code in twoFactorSetupData.backupCodes" :key="code">{{ code }}</li>
                  </ul>
                </div>
                <div class="hhb-field">
                  <label class="hhb-label" for="two-factor-confirm-code">Authentication code</label>
                  <input
                    id="two-factor-confirm-code"
                    v-model="twoFactorCode"
                    type="text"
                    class="hhb-input"
                    inputmode="numeric"
                    autocomplete="one-time-code"
                    required
                  >
                </div>
                <div class="settings-password-actions">
                  <button
                    type="button"
                    class="hhb-btn hhb-btn--secondary"
                    :disabled="twoFactorSetupLoading"
                    @click="resetTwoFactorSetup"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    class="hhb-btn hhb-btn--primary"
                    :disabled="twoFactorSetupLoading || !twoFactorCode"
                    @click="handleConfirmTwoFactorSetup"
                  >
                    {{ twoFactorSetupLoading ? "Verifying..." : "Verify and enable 2FA" }}
                  </button>
                </div>
              </template>
            </div>

            <div v-if="showTwoFactorDisable" class="settings-password-form">
              <p v-if="twoFactorDisableError" class="settings-error" role="alert">{{ twoFactorDisableError }}</p>
              <div class="hhb-field">
                <label class="hhb-label" for="two-factor-disable-password">Confirm your password</label>
                <input
                  id="two-factor-disable-password"
                  v-model="twoFactorDisablePassword"
                  type="password"
                  class="hhb-input"
                  autocomplete="current-password"
                  required
                >
              </div>
              <div class="settings-password-actions">
                <button
                  type="button"
                  class="hhb-btn hhb-btn--secondary"
                  :disabled="twoFactorDisableLoading"
                  @click="showTwoFactorDisable = false; twoFactorDisablePassword = ''; twoFactorDisableError = null"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  class="hhb-btn hhb-btn--primary"
                  :disabled="twoFactorDisableLoading || !twoFactorDisablePassword"
                  @click="handleDisableTwoFactor"
                >
                  {{ twoFactorDisableLoading ? "Disabling..." : "Disable 2FA" }}
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- Export Data -->
      <section v-if="activeSettingsTab === 'data'" class="hhb-setting-section">
        <h2 class="hhb-setting-section__title">Export Data</h2>
        <p class="hhb-setting-section__desc">
          Download all your expenses and settlements. Useful for backups or importing into other tools.
        </p>
        <p v-if="!isExportUnlocked" class="hhb-setting-section__desc" role="alert">
          For security, exports require email verification. Click "Send Code" to receive a verification code at your email address.
        </p>
        <p v-if="exportError" class="settings-error" role="alert">{{ exportError }}</p>
        <div v-if="!isExportUnlocked && !exportCodeRequested" class="hhb-setting-actions">
          <button
            type="button"
            class="hhb-btn hhb-btn--primary"
            :disabled="exportCodeSending"
            @click="handleRequestExportCode"
          >
            {{ exportCodeSending ? "Sending..." : "Send Code" }}
          </button>
        </div>
        <div v-if="!isExportUnlocked && exportCodeRequested" class="settings-export-verify">
          <p class="hhb-setting-section__desc">Enter the 6-digit code sent to your email:</p>
          <div class="settings-export-verify-row">
            <input
              v-model="exportCodeInput"
              type="text"
              inputmode="numeric"
              pattern="[0-9]{6}"
              maxlength="6"
              placeholder="123456"
              class="hhb-input settings-export-code-input"
              aria-label="Export verification code"
            >
            <button
              type="button"
              class="hhb-btn hhb-btn--primary"
              :disabled="exportCodeVerifying || !exportCodeInput.trim()"
              @click="handleVerifyExportCode"
            >
              {{ exportCodeVerifying ? "Verifying..." : "Verify" }}
            </button>
            <button
              type="button"
              class="hhb-btn hhb-btn--secondary"
              :disabled="exportCodeSending"
              @click="handleRequestExportCode"
            >
              Resend
            </button>
          </div>
        </div>
        <div v-if="isExportUnlocked" class="hhb-setting-actions">
          <button
            type="button"
            class="hhb-btn hhb-btn--secondary"
            :disabled="exporting"
            @click="handleExport('csv')"
          >
            {{ exporting ? "Exporting..." : "Export as CSV" }}
          </button>
          <button
            type="button"
            class="hhb-btn hhb-btn--secondary"
            :disabled="exporting"
            @click="handleExport('json')"
          >
            {{ exporting ? "Exporting..." : "Export as JSON" }}
          </button>
          <span class="hhb-hint">Export unlocked for 15 minutes.</span>
        </div>
      </section>

      <!-- Import from another app -->
      <section v-if="activeSettingsTab === 'data'" class="hhb-setting-section">
        <h2 class="hhb-setting-section__title">Import from another app</h2>
        <p class="hhb-setting-section__desc">
          Switching from Splitwise? Export your data from Splitwise (Settings → Export Data),
          then import it here. Your expenses, categories, and splits carry over.
        </p>
        <div class="hhb-setting-actions">
          <button type="button" class="hhb-btn hhb-btn--secondary" @click="showImportModal = true">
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

      <!-- Audit Log (admin only) -->
      <section v-if="isHouseholdAdmin && activeSettingsTab === 'data'" class="hhb-setting-section">
        <h2 class="hhb-setting-section__title">Audit Log</h2>
        <p class="hhb-setting-section__desc">
          Recent administrative actions in your group.
        </p>
        <div v-if="(auditLogs as Array<Record<string, unknown>>).length === 0" class="audit-empty">
          No audit log entries yet.
        </div>
        <div v-else class="audit-table-wrap">
          <table class="audit-table audit-table--responsive">
            <thead>
              <tr>
                <th>Date</th>
                <th>Action</th>
                <th>User</th>
                <th>Resource</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="(log, idx) in (auditLogs as Array<Record<string, unknown>>)"
                :key="idx"
              >
                <td class="audit-table__date" data-label="Date">{{ formatAuditTimestamp(log.createdAt) }}</td>
                <td class="audit-table__action" data-label="Action">{{ formatAuditAction(log.action) }}</td>
                <td class="audit-table__user" data-label="User"><span class="hhb-truncate" :title="String(log.userId ?? '')">{{ log.userId }}</span></td>
                <td class="audit-table__resource" data-label="Resource"><span class="hhb-truncate" :title="String(log.resource ?? '')">{{ log.resource ?? '—' }}</span></td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <!-- Danger Zone (Account tab, bottom) -->
      <section v-if="activeSettingsTab === 'account'" class="hhb-setting-section">
        <h2 class="hhb-setting-section__title hhb-setting-section__title--danger">Danger Zone</h2>
        <div v-if="!showDeleteConfirm" class="hhb-setting-row">
          <div class="hhb-setting-row__label">
            <span>Delete account</span>
            <span class="hhb-setting-row__desc">
              Permanently delete your group, all expenses, settlements, and receipt images.
            </span>
          </div>
          <div class="hhb-setting-row__control">
            <button type="button" class="hhb-btn hhb-btn--danger" @click="showDeleteConfirm = true">
              Delete Account
            </button>
          </div>
        </div>
        <div v-else class="delete-confirm">
          <p class="delete-confirm__warning">
            This will permanently delete your group and all data. This cannot be undone.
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
            <button
              type="button"
              class="hhb-btn hhb-btn--secondary"
              :disabled="deleting"
              @click="showDeleteConfirm = false; deleteConfirmText = ''"
            >
              Cancel
            </button>
            <button
              type="button"
              class="hhb-btn hhb-btn--danger settings-delete-btn"
              :disabled="!canDelete || deleting"
              @click="handleDeleteAccount"
            >
              {{ deleting ? "Deleting..." : "Permanently Delete" }}
            </button>
          </div>
        </div>
      </section>

      <!-- Transfer Ownership (admin only) -->
      <section v-if="isHouseholdAdmin && activeSettingsTab === 'account'" class="hhb-setting-section">
        <h2 class="hhb-setting-section__title hhb-setting-section__title--danger">Transfer Ownership</h2>
        <p class="hhb-setting-section__desc">
          Transfer group ownership to another active member. This is rate-limited for security.
        </p>
        <div v-if="transferableMembers.length === 0" class="hhb-setting-section__desc">
          No other active members are available to receive ownership.
        </div>
        <div v-else class="settings-form">
          <div class="hhb-field">
            <label class="hhb-label" for="transfer-target">Transfer to</label>
            <select
              id="transfer-target"
              v-model="transferTargetUserId"
              class="hhb-input settings-select"
              :disabled="transferring"
              aria-label="Select member to transfer ownership to"
            >
              <option value="" disabled>Select a member</option>
              <option
                v-for="member in transferableMembers"
                :key="member.userId"
                :value="member.userId"
              >
                {{ member.userId }} ({{ member.role }})
              </option>
            </select>
          </div>
          <div class="hhb-field">
            <label class="hhb-label" for="transfer-type">Transfer type</label>
            <select
              id="transfer-type"
              v-model="transferType"
              class="hhb-input settings-select"
              :disabled="transferring"
              aria-label="Transfer type"
            >
              <option value="full">Full — target becomes admin, you become member</option>
              <option value="member-only">Member-only — transfer paying subscription only</option>
            </select>
          </div>
          <div class="hhb-setting-actions">
            <button
              type="button"
              class="hhb-btn hhb-btn--danger"
              :disabled="transferring || !transferTargetUserId"
              @click="handleTransferOwnership"
            >
              {{ transferring ? "Transferring..." : "Transfer Ownership" }}
            </button>
          </div>
          <p v-if="transferError" class="settings-error" role="alert">{{ transferError }}</p>
        </div>
      </section>
    </div>

    <ConfirmDialog
      :is-open="showTransferConfirm"
      title="Transfer group ownership"
      :message="`Are you sure you want to transfer ownership to ${transferTargetUserId}? This action is rate-limited and may be irreversible.`"
      confirm-label="Transfer"
      variant="danger"
      @close="showTransferConfirm = false"
      @confirm="confirmTransferOwnership"
    />
  </div>
</template>

<style scoped>
.settings-row {
  display: flex;
  align-items: center;
  gap: var(--hhb-space-2);
}

.settings-row .hhb-input {
  flex: 1;
  min-width: 0;
}

.settings-row .hhb-btn {
  flex-shrink: 0;
}

.settings-save-btn {
  min-width: 5.5rem;
}

.settings-select {
  width: 100%;
  appearance: none;
  -webkit-appearance: none;
  padding-right: 2rem;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%236B6560' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M6 9l6 6 6-6'/%3E%3C/svg%3E");
  background-repeat: no-repeat;
  background-position: right 0.75rem center;
  background-size: 1rem;
}

.settings-saved {
  margin: 0;
  font-size: var(--hhb-text-sm);
  font-weight: var(--hhb-font-medium);
  color: var(--hhb-color-success);
}

.settings-error {
  margin: 0;
  font-size: var(--hhb-text-sm);
  color: var(--hhb-color-error);
}

.settings-inline {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--hhb-space-3);
}

.settings-slider {
  width: 100%;
  accent-color: var(--hhb-color-primary);
  cursor: pointer;
}

.settings-accent-readonly {
  display: inline-flex;
  align-items: center;
  gap: var(--hhb-space-2);
}

.settings-accent-swatch {
  width: 1rem;
  height: 1rem;
  border-radius: var(--hhb-radius-full);
  border: 1px solid var(--hhb-color-border-strong);
  flex: 0 0 auto;
}

.settings-readonly {
  align-self: flex-end;
  display: inline-flex;
  align-items: center;
  padding: var(--hhb-space-2) var(--hhb-space-3);
  border-radius: var(--hhb-radius);
  background: var(--hhb-color-bg-sunken);
  color: var(--hhb-color-text);
  font-size: var(--hhb-text-sm);
  font-weight: var(--hhb-font-medium);
}

.settings-toggle {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: var(--hhb-space-2);
  align-self: flex-end;
  flex-shrink: 0;
  cursor: pointer;
}

.settings-toggle--labelled {
  min-width: 6rem;
  justify-content: flex-end;
}

.settings-toggle__input {
  position: absolute;
  opacity: 0;
  width: 0;
  height: 0;
}

.settings-toggle__track {
  position: relative;
  width: 2.5rem;
  height: 1.375rem;
  flex-shrink: 0;
  border-radius: var(--hhb-radius-full);
  background: var(--hhb-color-border-strong);
  transition: background var(--hhb-transition);
}

.settings-toggle__track::after {
  content: "";
  position: absolute;
  top: 2px;
  left: 2px;
  width: 1.125rem;
  height: 1.125rem;
  border-radius: 50%;
  background: var(--hhb-color-primary-contrast);
  transition: transform var(--hhb-transition);
}

.settings-toggle__input:checked + .settings-toggle__track {
  background: var(--hhb-color-primary);
}

.settings-toggle__input:checked + .settings-toggle__track::after {
  transform: translateX(1.125rem);
}

.settings-toggle__input:focus-visible + .settings-toggle__track {
  outline: 2px solid var(--hhb-color-primary);
  outline-offset: 2px;
}

.settings-toggle__input:disabled + .settings-toggle__track {
  opacity: 0.5;
  cursor: not-allowed;
}

.settings-toggle__label {
  font-size: var(--hhb-text-sm);
  font-weight: var(--hhb-font-medium);
  color: var(--hhb-color-text);
}

.settings-storage-meter {
  display: flex;
  flex-direction: column;
  gap: var(--hhb-space-2);
}

.settings-storage-bar {
  width: 100%;
  height: 0.5rem;
  overflow: hidden;
  border-radius: var(--hhb-radius-full);
  background: var(--hhb-color-border);
}

.settings-storage-bar__fill {
  height: 100%;
  border-radius: var(--hhb-radius-full);
  background: var(--hhb-color-primary);
  transition: width var(--hhb-transition-slow);
}

.settings-storage-bar__fill--warning {
  background: var(--hhb-color-warning);
}

.settings-storage-bar__fill--full {
  background: var(--hhb-color-error);
}

.settings-storage-warn {
  margin: 0;
  font-size: var(--hhb-text-sm);
  color: var(--hhb-color-warning);
  line-height: var(--hhb-leading-normal);
}

.settings-storage-warn__link {
  color: var(--hhb-color-primary);
  font-weight: var(--hhb-font-medium);
}

.verify-badge {
  display: inline-flex;
  align-items: center;
  gap: var(--hhb-space-1);
  align-self: flex-end;
  padding: 0.2rem 0.65rem;
  border-radius: var(--hhb-radius-full);
  font-size: var(--hhb-text-xs);
  font-weight: var(--hhb-font-medium);
}

.verify-badge--ok {
  background: var(--hhb-color-success-subtle);
  color: var(--hhb-color-success);
}

.verify-sent-msg {
  display: flex;
  align-items: flex-start;
  gap: var(--hhb-space-2);
  padding: var(--hhb-space-3);
  border-radius: var(--hhb-radius);
  background: var(--hhb-color-info-subtle);
  color: var(--hhb-color-info);
  font-size: var(--hhb-text-sm);
  line-height: var(--hhb-leading-normal);
}

.verify-sent-msg p {
  margin: 0;
}

.verify-sent-msg__icon {
  display: inline-flex;
  flex-shrink: 0;
}

.settings-input-group {
  display: flex;
  align-items: center;
  gap: var(--hhb-space-2);
  align-self: flex-end;
}

.settings-input-group__addon {
  font-size: var(--hhb-text-sm);
  font-weight: var(--hhb-font-medium);
  color: var(--hhb-color-text-secondary);
  white-space: nowrap;
}

.settings-input-group__input {
  width: 7rem;
  text-align: center;
  flex-shrink: 0;
}

.settings-password-form {
  display: flex;
  flex-direction: column;
  gap: var(--hhb-space-3);
}

.password-input-row {
  display: flex;
  align-items: center;
  gap: var(--hhb-space-2);
}

.password-input-row .hhb-input {
  flex: 1;
  min-width: 0;
}

.settings-password-toggle {
  flex-shrink: 0;
  padding-inline: var(--hhb-space-3);
}

.settings-password-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: var(--hhb-space-2);
}

.settings-export-verify {
  display: flex;
  flex-direction: column;
  gap: var(--hhb-space-2);
}

.settings-export-verify-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--hhb-space-2);
}

.settings-export-code-input {
  width: 10rem;
  letter-spacing: 0.1em;
  font-variant-numeric: tabular-nums;
}

.settings-form {
  display: flex;
  flex-direction: column;
  gap: var(--hhb-space-4);
  max-width: 22rem;
}

.delete-confirm {
  display: flex;
  flex-direction: column;
  gap: var(--hhb-space-3);
  max-width: 28rem;
  padding: var(--hhb-space-4);
  border: 1px solid var(--hhb-color-error);
  border-radius: var(--hhb-radius);
  background: var(--hhb-color-error-subtle);
}

.delete-confirm__warning {
  margin: 0;
  font-size: var(--hhb-text-sm);
  font-weight: var(--hhb-font-medium);
  color: var(--hhb-color-error);
  line-height: var(--hhb-leading-normal);
}

.delete-confirm__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hhb-space-2);
}

.settings-delete-btn {
  min-width: 9rem;
}

.audit-empty {
  padding: var(--hhb-space-4) 0;
  font-size: var(--hhb-text-sm);
  color: var(--hhb-color-text-secondary);
}

.audit-table-wrap {
  overflow-x: auto;
}

.audit-table {
  width: 100%;
  border-collapse: collapse;
  font-size: var(--hhb-text-sm);
}

.audit-table th {
  padding: var(--hhb-space-2) var(--hhb-space-3);
  border-bottom: 1px solid var(--hhb-color-border-strong);
  text-align: left;
  font-size: var(--hhb-text-xs);
  font-weight: var(--hhb-font-semibold);
  letter-spacing: var(--hhb-letter-wide);
  text-transform: uppercase;
  color: var(--hhb-color-text-secondary);
  white-space: nowrap;
}

.audit-table td {
  padding: var(--hhb-space-3);
  border-bottom: 1px solid var(--hhb-color-border);
  color: var(--hhb-color-text);
  vertical-align: top;
}

.audit-table__date {
  white-space: nowrap;
  color: var(--hhb-color-text-secondary);
}

.audit-table__user {
  color: var(--hhb-color-text-secondary);
  font-family: var(--hhb-font-mono);
  font-size: var(--hhb-text-xs);
}

@media (max-width: 720px) {
  .settings-toggle,
  .settings-readonly,
  .verify-badge,
  .settings-input-group {
    align-self: flex-start;
  }

  .settings-form,
  .delete-confirm {
    max-width: 100%;
  }

  .settings-row {
    flex-wrap: wrap;
  }

  .settings-export-code-input {
    width: 100%;
  }

  .settings-password-actions {
    justify-content: flex-start;
  }

  .audit-table-wrap {
    overflow-x: visible;
  }

  .audit-table--responsive thead {
    display: none;
  }

  .audit-table--responsive,
  .audit-table--responsive tbody,
  .audit-table--responsive tr,
  .audit-table--responsive td {
    display: block;
    width: 100%;
  }

  .audit-table--responsive tbody {
    display: flex;
    flex-direction: column;
    gap: var(--hhb-space-2);
  }

  .audit-table--responsive tr {
    padding: var(--hhb-space-3);
    border: 1px solid var(--hhb-color-border);
    border-radius: var(--hhb-radius);
    background: var(--hhb-color-bg-elevated);
  }

  .audit-table--responsive td {
    display: flex;
    justify-content: space-between;
    gap: var(--hhb-space-3);
    padding: 0.3rem 0;
    border-bottom: none;
    text-align: right;
    word-break: break-word;
  }

  .audit-table--responsive td::before {
    content: attr(data-label);
    flex: 0 0 auto;
    text-align: left;
    font-size: var(--hhb-text-xs);
    font-weight: var(--hhb-font-semibold);
    color: var(--hhb-color-text-muted);
  }

  .audit-table__date {
    white-space: normal;
  }
}

.settings-2fa-status {
  font-size: var(--hhb-text-sm);
  font-weight: var(--hhb-font-medium);
  color: var(--hhb-color-text-secondary);
}

.settings-2fa-qr {
  width: 12rem;
  height: 12rem;
  max-width: 100%;
  background-color: #fff;
  background-size: contain;
  background-repeat: no-repeat;
  background-position: center;
  border: 1px solid var(--hhb-color-border);
  border-radius: var(--hhb-radius);
}

.settings-2fa-uri {
  display: block;
  padding: var(--hhb-space-2);
  border: 1px solid var(--hhb-color-border);
  border-radius: var(--hhb-radius);
  background: var(--hhb-color-bg-alt);
  font-size: var(--hhb-text-xs);
  word-break: break-all;
}

.settings-2fa-backup {
  display: flex;
  flex-direction: column;
  gap: var(--hhb-space-1);
}

.settings-2fa-codes {
  margin: 0;
  padding-left: var(--hhb-space-5);
  font-family: var(--hhb-font-mono);
  font-size: var(--hhb-text-sm);
}

@media (prefers-reduced-motion: reduce) {
  .settings-toggle__track,
  .settings-toggle__track::after,
  .settings-storage-bar__fill {
    transition: none;
  }
}
</style>
