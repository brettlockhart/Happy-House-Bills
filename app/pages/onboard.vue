<script setup lang="ts">
import { computed, nextTick, ref } from "vue";
import { detectCurrencyFromLocale, useCurrency } from "~/composables/useCurrency";
import { useAuth } from "~/composables/useAuth";
import { useSeedPreferences } from "~/composables/useSeedPreferences";
import { useOrgs } from "~/composables/useOrgs";
import Icon from "~/components/Icon.vue";

const { currencies, currencyMeta, orgCurrency, setOrgCurrency } = useCurrency();
const { signOut } = useAuth();
const { seedPreferencesForNewMembership } = useSeedPreferences();
const { createOrg, invitePartner } = useOrgs();

const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

const TOP_BY_LANG: Record<string, string[]> = {
  en: ["USD", "GBP", "EUR", "CAD", "AUD", "NZD", "INR", "SGD", "HKD", "ZAR", "NGN", "KES", "PKR", "BRL", "MXN", "JPY"],
  fr: ["EUR", "CAD", "CHF", "XOF", "XAF", "MAD", "DZD", "TND"],
  de: ["EUR", "CHF"],
  es: ["EUR", "MXN", "ARS", "COP", "CLP", "PEN", "VES", "DOP", "GTQ", "CRC", "PYG", "BOB", "HNL"],
  pt: ["EUR", "BRL", "AOA", "MZN"],
  it: ["EUR"],
  nl: ["EUR"],
  ru: ["RUB", "EUR"],
  tr: ["TRY"],
  ar: ["AED", "SAR", "QAR", "KWD", "BHD", "OMR", "JOD", "EGP", "DZD", "MAD", "TND"],
  ja: ["JPY", "USD"],
  zh: ["CNY", "HKD", "TWD", "SGD"],
  ko: ["KRW"],
  hi: ["INR"],
  th: ["THB"],
  vi: ["VND"],
  id: ["IDR"],
  ms: ["MYR", "SGD"],
  fil: ["PHP"],
  sv: ["SEK"],
  no: ["NOK"],
  da: ["DKK"],
  pl: ["PLN"],
  cs: ["CZK"],
  hu: ["HUF"],
  ro: ["RON"],
  bg: ["BGN"],
  uk: ["UAH"],
  he: ["ILS"],
};

const GLOBAL_TOP = ["USD", "EUR", "GBP", "CAD", "AUD", "JPY"];

const detectedLang = computed(() => {
  try {
    const locale = (navigator.language || navigator.languages?.[0] || "en-US").toLowerCase();
    return locale.split("-")[0] || "en";
  } catch {
    return "en";
  }
});

const detectedCurrency = detectCurrencyFromLocale();
const selectedCurrency = ref(orgCurrency.value || detectedCurrency);

const suggestedCurrencies = computed(() => {
  const lang = detectedLang.value;
  const langCurrencies = TOP_BY_LANG[lang] || [];
  const merged = [...new Set([detectedCurrency, orgCurrency.value, ...langCurrencies, ...GLOBAL_TOP])];
  return merged.filter((code) => currencies.includes(code));
});

const otherCurrencies = computed(() =>
  currencies.filter((code) => !suggestedCurrencies.value.includes(code)),
);

const langLabel = computed(() => {
  const lang = detectedLang.value;
  if (lang === "en") return "Popular";
  const langNames: Record<string, string> = {
    fr: "Français", de: "Deutsch", es: "Español", pt: "Português",
    it: "Italiano", nl: "Nederlands", ru: "Русский", tr: "Türkçe",
    ar: "العربية", ja: "日本語", zh: "中文", ko: "한국어",
    hi: "हिन्दी", th: "ไทย", vi: "Tiếng Việt", id: "Bahasa Indonesia",
    ms: "Bahasa Melayu", fil: "Filipino", sv: "Svenska", no: "Norsk",
    da: "Dansk", pl: "Polski", cs: "Čeština", hu: "Magyar",
    ro: "Română", bg: "Български", uk: "Українська", he: "עברית",
  };
  return langNames[lang] || "Popular";
});

const currencyHint = computed(() =>
  selectedCurrency.value === detectedCurrency
    ? `We suggested ${detectedCurrency} based on your browser. Change it if needed.`
    : `Suggested for your browser: ${detectedCurrency}. Currently selected: ${selectedCurrency.value}.`,
);

const step = ref<1 | 2>(1);
const householdName = ref("");
const householdType = ref("couples");
const householdDescription = ref("");
const partnerEmail = ref("");
const skipPartner = ref(false);
const isSubmitting = ref(false);
const errorMessage = ref("");
const inviteWarning = ref("");
const groupCreated = ref(false);
const headingRef = ref<HTMLHeadingElement | null>(null);

const householdTypes: Array<{ value: string; label: string; icon: string; desc: string }> = [
  { value: "couples", label: "Couple", icon: "heart", desc: "Married or partnered, sharing all expenses" },
  { value: "coparenting", label: "Co-parenting", icon: "users", desc: "Shared expenses for a child with an ex" },
  { value: "flatmates", label: "Flatmates", icon: "home", desc: "Rent, utilities, groceries" },
  { value: "family", label: "Family", icon: "users", desc: "Parents and children sharing costs" },
  { value: "business", label: "Business partners", icon: "briefcase", desc: "Business partners, shared project" },
  { value: "custom", label: "Custom", icon: "settings", desc: "Any other shared expense arrangement" },
];

function handleSignOut() {
  signOut();
  if (typeof window !== "undefined") window.location.href = "/";
}

const canSubmitStep1 = computed(() => householdName.value.trim().length > 0);
const canSubmitStep2 = computed(() => {
  if (skipPartner.value) return true;
  return EMAIL_PATTERN.test(partnerEmail.value.trim());
});

const submitLabel = computed(() => {
  if (isSubmitting.value) return "Setting up...";
  if (groupCreated.value) {
    return skipPartner.value ? "Continue to dashboard" : "Retry Invite";
  }
  return skipPartner.value ? "Create Group" : "Create & Send Invite";
});

async function focusStepHeading() {
  await nextTick();
  headingRef.value?.focus();
}

async function handleContinue() {
  if (!canSubmitStep1.value) {
    errorMessage.value = "Please enter a group name.";
    return;
  }
  errorMessage.value = "";
  step.value = 2;
  await focusStepHeading();
}

async function handleBack() {
  if (groupCreated.value) return;
  errorMessage.value = "";
  inviteWarning.value = "";
  step.value = 1;
  await focusStepHeading();
}

async function handleCreateHousehold() {
  if (isSubmitting.value) return;
  if (!canSubmitStep1.value) {
    errorMessage.value = "Please enter a group name.";
    return;
  }
  if (!canSubmitStep2.value) {
    errorMessage.value = "Please enter a valid email address or skip for now.";
    return;
  }
  isSubmitting.value = true;
  errorMessage.value = "";
  inviteWarning.value = "";
  try {
    const result = (await createOrg({
      name: householdName.value.trim(),
      baseCurrency: selectedCurrency.value,
      householdType: householdType.value,
      householdDescription: householdDescription.value.trim() || undefined,
    })) as { orgId: string };
    groupCreated.value = true;

    if (!skipPartner.value) {
      try {
        await invitePartner({
          email: partnerEmail.value.trim(),
          orgId: result.orgId,
          orgName: householdName.value.trim(),
        });
      } catch (inviteError: unknown) {
        const detail = (inviteError as Error)?.message;
        inviteWarning.value = detail
          ? `Your group was created, but the invitation could not be sent: ${detail}`
          : "Your group was created, but the invitation could not be sent.";
        return;
      }
    }

    await seedPreferencesForNewMembership(result.orgId);
    setOrgCurrency(selectedCurrency.value);
    if (typeof window !== "undefined") window.location.href = "/";
  } catch (e: unknown) {
    errorMessage.value = (e as Error)?.message || "Failed to create group";
  } finally {
    isSubmitting.value = false;
  }
}
</script>

<template>
  <div class="onboard-page">
    <div class="onboard-container">
      <div class="onboard-brand">
        <span class="onboard-brand__icon" aria-hidden="true"><Icon name="home" :size="20" /></span>
        <span class="onboard-brand__name">TallyDuo</span>
        <button type="button" class="onboard-logout" @click="handleSignOut">Sign Out</button>
      </div>

      <div v-if="step === 1" class="onboard-step">
        <p class="onboard-progress">Step 1 of 2</p>
        <h1 ref="headingRef" class="onboard-title" tabindex="-1">Welcome to TallyDuo</h1>
        <p class="onboard-subtitle">
          The simple way to track shared expenses,
          see who owes what, and settle up without the spreadsheet.
        </p>

        <form class="onboard-form" @submit.prevent="handleContinue">
          <fieldset class="field-group household-type-fieldset">
            <legend class="field-label">What type of group is this?</legend>
            <div class="household-type-grid" role="radiogroup" aria-label="Group type">
              <label
                v-for="type in householdTypes"
                :key="type.value"
                class="household-type-card"
                :class="{ 'is-selected': householdType === type.value }"
              >
                <input
                  v-model="householdType"
                  type="radio"
                  name="household-type"
                  class="sr-only"
                  :value="type.value"
                >
                <span class="household-type-card__top">
                  <span class="household-type-card__icon" aria-hidden="true">
                    <Icon :name="type.icon" :size="22" />
                  </span>
                  <span v-if="householdType === type.value" class="household-type-card__check" aria-hidden="true">
                    <Icon name="check" :size="14" />
                  </span>
                </span>
                <span class="household-type-card__label">{{ type.label }}</span>
                <span class="household-type-card__desc">{{ type.desc }}</span>
              </label>
            </div>
          </fieldset>

          <div class="field-group">
            <label class="field-label" for="household-name">Group name</label>
            <input
              id="household-name"
              v-model="householdName"
              type="text"
              placeholder="e.g. Our Home"
              maxlength="100"
              autocomplete="organization"
            >
          </div>

          <div v-if="householdType === 'coparenting' || householdType === 'family'" class="field-group">
            <label class="field-label" for="household-desc">Description (optional)</label>
            <input
              id="household-desc"
              v-model="householdDescription"
              type="text"
              placeholder="e.g. Expenses for our son Liam"
              maxlength="200"
            >
          </div>

          <div class="field-group">
            <label class="field-label" for="household-currency">Currency</label>
            <select id="household-currency" v-model="selectedCurrency">
              <optgroup :label="langLabel + ' · Suggested'">
                <option v-for="cur in suggestedCurrencies" :key="cur" :value="cur">
                  {{ cur }} · {{ currencyMeta[cur]?.name }}
                </option>
              </optgroup>
              <optgroup label="All currencies">
                <option v-for="cur in otherCurrencies" :key="cur" :value="cur">
                  {{ cur }} · {{ currencyMeta[cur]?.name }}
                </option>
              </optgroup>
            </select>
            <p class="field-hint">{{ currencyHint }}</p>
          </div>

          <p v-if="errorMessage" class="error-message" role="alert">{{ errorMessage }}</p>

          <button type="submit" class="onboard-btn" :disabled="isSubmitting">
            Continue
          </button>
        </form>
      </div>

      <div v-else-if="step === 2" class="onboard-step">
        <p class="onboard-progress">Step 2 of 2</p>
        <h1 ref="headingRef" class="onboard-title" tabindex="-1">Invite someone</h1>
        <p class="onboard-subtitle">
          Share expenses with {{ householdName || "your group" }}.
          Enter their email to send an invite, or skip this step for now.
        </p>

        <form class="onboard-form" @submit.prevent="handleCreateHousehold">
          <div class="field-group">
            <label class="field-label" for="partner-email">Their email (optional)</label>
            <input
              id="partner-email"
              v-model="partnerEmail"
              type="email"
              placeholder="name@example.com"
              autocomplete="email"
              :disabled="skipPartner"
            >
          </div>

          <label class="onboard-skip">
            <input v-model="skipPartner" type="checkbox">
            <span>Skip for now, I'll invite them later</span>
          </label>

          <p v-if="inviteWarning" class="warning-message" role="status">{{ inviteWarning }}</p>
          <p v-if="errorMessage" class="error-message" role="alert">{{ errorMessage }}</p>

          <button type="submit" class="onboard-btn" :disabled="isSubmitting">
            {{ submitLabel }}
          </button>
        </form>

        <button
          type="button"
          class="onboard-back"
          :disabled="isSubmitting || groupCreated"
          @click="handleBack"
        >
          &larr; Back
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.onboard-page {
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: var(--hhb-space-4);
  font-family: var(--hhb-font-sans);
  background: var(--hhb-color-bg);
  color: var(--hhb-color-text);
}

.onboard-container {
  max-width: 34rem;
  width: 100%;
}

.onboard-brand {
  display: flex;
  align-items: center;
  gap: var(--hhb-space-2);
  font-size: var(--hhb-text-xl);
  font-weight: var(--hhb-font-bold);
  color: var(--hhb-color-primary);
  margin-bottom: var(--hhb-space-6);
}

.onboard-brand__name {
  flex: 1;
}

.onboard-logout {
  background: none;
  border: 1px solid var(--hhb-color-border);
  border-radius: var(--hhb-radius);
  padding: var(--hhb-space-1) var(--hhb-space-3);
  font-size: var(--hhb-text-sm);
  font-family: var(--hhb-font-sans);
  font-weight: var(--hhb-font-medium);
  color: var(--hhb-color-text-secondary);
  cursor: pointer;
  transition: border-color var(--hhb-transition), color var(--hhb-transition);
  min-height: 44px;
}

.onboard-logout:hover {
  color: var(--hhb-color-text);
  border-color: var(--hhb-color-border-strong);
}

.onboard-brand__icon {
  display: inline-flex;
}

.onboard-step {
  background: var(--hhb-color-bg-elevated);
  border: 1px solid var(--hhb-color-border);
  border-radius: var(--hhb-radius-lg);
  padding: var(--hhb-space-8);
  box-shadow: var(--hhb-shadow-sm);
}

.onboard-progress {
  margin: 0 0 var(--hhb-space-2);
  font-size: var(--hhb-text-xs);
  font-weight: var(--hhb-font-semibold);
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: var(--hhb-color-primary);
}

.onboard-title {
  font-size: var(--hhb-text-2xl);
  font-weight: var(--hhb-font-bold);
  margin: 0 0 var(--hhb-space-3);
  color: var(--hhb-color-text);
}

.onboard-title:focus {
  outline: none;
}

.onboard-subtitle {
  font-size: var(--hhb-text-sm);
  color: var(--hhb-color-text-secondary);
  line-height: var(--hhb-leading-relaxed);
  margin: 0 0 var(--hhb-space-6);
}

.onboard-form {
  display: flex;
  flex-direction: column;
  gap: var(--hhb-space-4);
}

.field-group {
  display: flex;
  flex-direction: column;
  gap: var(--hhb-space-1);
  min-width: 0;
}

.household-type-fieldset {
  border: 0;
  margin: 0;
  padding: 0;
}

.field-group label,
.field-label {
  font-size: var(--hhb-text-sm);
  font-weight: var(--hhb-font-medium);
  color: var(--hhb-color-text-secondary);
}

.field-label {
  display: block;
  margin-bottom: var(--hhb-space-1);
}

.field-group > input:not([type="radio"]),
.field-group > select {
  width: 100%;
  padding: var(--hhb-space-3);
  border: 1px solid var(--hhb-color-border);
  border-radius: var(--hhb-radius);
  font-size: var(--hhb-text-base);
  font-family: var(--hhb-font-sans);
  color: var(--hhb-color-text);
  background: var(--hhb-color-bg);
  transition: border-color var(--hhb-transition);
}

.field-group > input:not([type="radio"]):focus,
.field-group > select:focus {
  outline: none;
  border-color: var(--hhb-color-primary);
  box-shadow: var(--hhb-ring);
}

.field-group > input:not([type="radio"]):focus-visible,
.field-group > select:focus-visible {
  outline: 2px solid var(--hhb-color-primary);
  outline-offset: 2px;
}

.field-group > input:not([type="radio"]):disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.household-type-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--hhb-space-3);
}

.household-type-card {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.35rem;
  padding: var(--hhb-space-3);
  border: 1px solid var(--hhb-color-border);
  border-radius: var(--hhb-radius);
  background: var(--hhb-color-bg);
  cursor: pointer;
  text-align: left;
  font-family: var(--hhb-font-sans);
  transition: border-color var(--hhb-transition), background var(--hhb-transition),
    box-shadow var(--hhb-transition);
}

.household-type-card:hover {
  border-color: var(--hhb-color-primary);
  background: var(--hhb-color-bg-alt);
}

.household-type-card:focus-within {
  outline: 2px solid var(--hhb-color-primary);
  outline-offset: 2px;
}

.household-type-card.is-selected {
  border-color: var(--hhb-color-primary);
  background: var(--hhb-color-primary-subtle);
  box-shadow: 0 0 0 1px var(--hhb-color-primary) inset;
}

.household-type-card__top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  min-height: 1.5rem;
}

.household-type-card__icon {
  display: inline-flex;
  color: var(--hhb-color-primary);
}

.household-type-card__check {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 1.25rem;
  height: 1.25rem;
  border-radius: var(--hhb-radius-full);
  background: var(--hhb-color-primary);
  color: var(--hhb-color-primary-contrast);
}

.household-type-card__label {
  font-size: var(--hhb-text-sm);
  font-weight: var(--hhb-font-semibold);
  color: var(--hhb-color-text);
}

.household-type-card__desc {
  font-size: var(--hhb-text-xs);
  color: var(--hhb-color-text-muted);
  line-height: var(--hhb-leading-normal);
}

.field-hint {
  margin: 0;
  font-size: var(--hhb-text-xs);
  color: var(--hhb-color-text-muted);
}

.onboard-skip {
  display: flex;
  align-items: center;
  gap: var(--hhb-space-2);
  font-size: var(--hhb-text-sm);
  color: var(--hhb-color-text-secondary);
  cursor: pointer;
}

.onboard-skip input {
  width: 1rem;
  height: 1rem;
  accent-color: var(--hhb-color-primary);
}

.onboard-btn {
  padding: var(--hhb-space-3) var(--hhb-space-5);
  background: var(--hhb-color-primary);
  color: var(--hhb-color-primary-contrast);
  border: none;
  border-radius: var(--hhb-radius);
  font-size: var(--hhb-text-base);
  font-weight: var(--hhb-font-semibold);
  font-family: var(--hhb-font-sans);
  cursor: pointer;
  transition: background var(--hhb-transition);
  min-height: 44px;
  min-width: 8rem;
}

.onboard-btn:hover:not(:disabled) {
  background: var(--hhb-color-primary-dark);
}

.onboard-btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.onboard-back {
  display: block;
  width: 100%;
  margin-top: var(--hhb-space-3);
  padding: var(--hhb-space-2);
  background: none;
  border: none;
  color: var(--hhb-color-text-muted);
  font-size: var(--hhb-text-sm);
  font-family: var(--hhb-font-sans);
  cursor: pointer;
  text-align: center;
  min-height: 44px;
}

.onboard-back:hover:not(:disabled) {
  color: var(--hhb-color-text);
}

.onboard-back:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.error-message,
.warning-message {
  margin: 0;
  padding: var(--hhb-space-2) var(--hhb-space-3);
  border-radius: var(--hhb-radius-sm);
  font-size: var(--hhb-text-sm);
  line-height: var(--hhb-leading-normal);
}

.error-message {
  color: var(--hhb-color-error);
  background: var(--hhb-color-error-subtle, rgba(220, 38, 38, 0.08));
}

.warning-message {
  color: var(--hhb-color-warning);
  background: var(--hhb-color-warning-subtle, rgba(245, 158, 11, 0.12));
}

@media (max-width: 520px) {
  .onboard-step {
    padding: var(--hhb-space-5);
  }

  .household-type-grid {
    grid-template-columns: 1fr;
  }
}

@media (pointer: coarse) {
  .onboard-logout,
  .onboard-btn,
  .onboard-back {
    min-height: 44px;
  }
}
</style>
