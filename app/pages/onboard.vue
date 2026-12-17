<script setup lang="ts">
import { ref, computed } from "vue";
import { useCurrency } from "~/composables/useCurrency";
import { useAuth } from "~/composables/useAuth";
import { useSeedPreferences } from "~/composables/useSeedPreferences";
import Icon from "~/components/Icon.vue";

const { currencies, currencyMeta, orgCurrency } = useCurrency();
const { signOut } = useAuth();
const { seedPreferencesForNewMembership } = useSeedPreferences();

// Top currencies grouped by language family for easy selection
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

// Always-show top currencies regardless of language
const GLOBAL_TOP = ["USD", "EUR", "GBP", "CAD", "AUD", "JPY"];

const detectedLang = computed(() => {
  try {
    const locale = (navigator.language || navigator.languages?.[0] || "en-US").toLowerCase();
    return locale.split("-")[0] || "en";
  } catch { return "en"; }
});

const suggestedCurrencies = computed(() => {
  const lang = detectedLang.value;
  const langCurrencies = TOP_BY_LANG[lang] || [];
  // Merge global tops with language-specific, deduplicate, keep detected currency first
  const merged = [...new Set([orgCurrency.value, ...langCurrencies, ...GLOBAL_TOP])];
  return merged.filter((c) => currencies.includes(c));
});

const otherCurrencies = computed(() => {
  return currencies.filter((c) => !suggestedCurrencies.value.includes(c));
});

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

const step = ref(1);
const householdName = ref("");
const householdType = ref("couples");
const householdDescription = ref("");
const partnerEmail = ref("");
const skipPartner = ref(false);
const selectedCurrency = ref(orgCurrency.value);
const isSubmitting = ref(false);
const errorMessage = ref("");

const householdTypes: Array<{ value: string; label: string; icon: string; desc: string }> = [
  { value: "couples", label: "Couple", icon: "heart", desc: "Married or partnered, sharing all expenses" },
  { value: "coparenting", label: "Co-parenting", icon: "users", desc: "Shared expenses for a child with an ex" },
  { value: "flatmates", label: "Flatmates", icon: "home", desc: "Rent, utilities, groceries" },
  { value: "family", label: "Family", icon: "users", desc: "Parents + children sharing costs" },
  { value: "business", label: "Business", icon: "briefcase", desc: "Business partners, shared project" },
  { value: "custom", label: "Custom", icon: "settings", desc: "Any other shared expense arrangement" },
];

const { createOrg, invitePartner } = useOrgs();

function handleSignOut() {
  signOut();
  window.location.href = "/";
}

const canSubmitStep1 = computed(() => householdName.value.trim().length > 0);
const canSubmitStep2 = computed(() => {
  if (skipPartner.value) return true;
  return partnerEmail.value.includes("@");
});

async function handleCreateHousehold() {
  if (!canSubmitStep1.value) return;
  isSubmitting.value = true;
  errorMessage.value = "";
  try {
    const result = await createOrg({
      name: householdName.value.trim(),
      baseCurrency: selectedCurrency.value,
      householdType: householdType.value,
      householdDescription: householdDescription.value.trim() || undefined,
    }) as { orgId: string };
    if (!skipPartner.value && partnerEmail.value.includes("@")) {
      await invitePartner({
        email: partnerEmail.value.trim(),
        orgId: result.orgId,
        orgName: householdName.value.trim(),
      }).catch(() => { /* invite is optional */ });
    }
    await seedPreferencesForNewMembership(result.orgId);
    window.location.href = "/";
  } catch (e: unknown) {
    errorMessage.value = (e as Error)?.message || "Failed to create household";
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
        <button class="onboard-logout" @click="handleSignOut">Sign Out</button>
      </div>

      <div v-if="step === 1" class="onboard-step">
        <h1 class="onboard-title">Welcome to TallyDuo</h1>
        <p class="onboard-subtitle">
          The simple way to track shared expenses,
          see who owes what, and settle up without the spreadsheet.
        </p>

        <form class="onboard-form" @submit.prevent="step = 2">
          <div class="field-group">
            <label>What type of household is this?</label>
            <div class="household-type-grid">
              <button
                v-for="t in householdTypes"
                :key="t.value"
                type="button"
                class="household-type-card"
                :class="{ 'is-selected': householdType === t.value }"
                @click="householdType = t.value"
              >
                <span class="household-type-card__icon"><Icon :name="t.icon" :size="24" /></span>
                <span class="household-type-card__label">{{ t.label }}</span>
                <span class="household-type-card__desc">{{ t.desc }}</span>
              </button>
            </div>
          </div>

          <div class="field-group">
            <label for="household-name">Household name</label>
            <input
              id="household-name"
              v-model="householdName"
              type="text"
              placeholder="e.g. Our Home"
              maxlength="100"
            >
          </div>

          <div v-if="householdType === 'coparenting' || householdType === 'family'" class="field-group">
            <label for="household-desc">Description (optional)</label>
            <input
              id="household-desc"
              v-model="householdDescription"
              type="text"
              placeholder="e.g. Expenses for our son Liam"
              maxlength="200"
            >
          </div>

          <div class="field-group">
            <label for="household-currency">Currency</label>
            <select id="household-currency" v-model="selectedCurrency">
              <optgroup :label="langLabel + ' · Suggested'">
                <option v-for="cur in suggestedCurrencies" :key="cur" :value="cur">
                  {{ cur }} {{ currencyMeta[cur]?.name }}
                </option>
              </optgroup>
              <optgroup label="All currencies">
                <option v-for="cur in otherCurrencies" :key="cur" :value="cur">
                  {{ cur }} {{ currencyMeta[cur]?.name }}
                </option>
              </optgroup>
            </select>
            <p class="field-hint">We detected {{ selectedCurrency }} based on your browser. Change if needed.</p>
          </div>

          <button type="submit" class="onboard-btn" :disabled="!canSubmitStep1">
            Continue
          </button>
        </form>
      </div>

      <div v-else-if="step === 2" class="onboard-step">
        <h1 class="onboard-title">Invite your partner</h1>
        <p class="onboard-subtitle">
          Share expenses with {{ householdName || "your partner" }}.
          Enter their email to send an invite, or skip this step for now.
        </p>

        <form class="onboard-form" @submit.prevent="handleCreateHousehold">
          <div class="field-group">
            <label for="partner-email">Partner's email (optional)</label>
            <input
              id="partner-email"
              v-model="partnerEmail"
              type="email"
              placeholder="partner@example.com"
              :disabled="skipPartner"
            >
          </div>

          <label class="onboard-skip">
            <input v-model="skipPartner" type="checkbox">
            <span>Skip for now, I'll invite them later</span>
          </label>

          <button type="submit" class="onboard-btn" :disabled="!canSubmitStep2 || isSubmitting">
            {{ isSubmitting ? "Setting up..." : skipPartner ? "Create Household" : "Create & Send Invite" }}
          </button>

          <p v-if="errorMessage" class="error-message">{{ errorMessage }}</p>
        </form>

        <button class="onboard-back" @click="step = 1">&larr; Back</button>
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
  max-width: 26rem;
  width: 100%;
}

.onboard-brand {
  display: flex;
  align-items: center;
  gap: var(--hhb-space-2);
  font-size: var(--hhb-text-xl);
  font-weight: var(--hhb-font-bold);
  color: var(--hhb-color-primary);
  margin-bottom: var(--hhb-space-8);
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
  transition: all var(--hhb-transition);
  min-height: 36px;
}

.onboard-logout:hover {
  color: var(--hhb-color-text);
  border-color: var(--hhb-color-border-strong);
}

.onboard-brand__icon {
  font-size: 1.25rem;
}

.onboard-step {
  background: var(--hhb-color-bg-elevated);
  border: 1px solid var(--hhb-color-border);
  border-radius: var(--hhb-radius-lg);
  padding: var(--hhb-space-8);
  box-shadow: var(--hhb-shadow-md);
}

.onboard-title {
  font-size: var(--hhb-text-2xl);
  font-weight: var(--hhb-font-bold);
  margin: 0 0 var(--hhb-space-3);
  color: var(--hhb-color-text);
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
}

.field-group label {
  font-size: var(--hhb-text-sm);
  font-weight: var(--hhb-font-medium);
  color: var(--hhb-color-text-secondary);
}

.field-group input,
.field-group select {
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

.field-group input:focus,
.field-group select:focus {

/* Household type cards */
.household-type-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: var(--hhb-space-2);
}

.household-type-card {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
  padding: var(--hhb-space-3);
  border: 1px solid var(--hhb-color-border);
  border-radius: var(--hhb-radius);
  background: var(--hhb-color-bg);
  cursor: pointer;
  text-align: left;
  font-family: var(--hhb-font-sans);
  transition: all var(--hhb-transition);
}

.household-type-card:hover {
  border-color: var(--hhb-color-primary);
  background: var(--hhb-color-bg-alt);
}

.household-type-card.is-selected {
  border-color: var(--hhb-color-primary);
  background: var(--hhb-color-primary-subtle);
}

.household-type-card__icon {
  font-size: 1.5rem;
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

@media (max-width: 480px) {
  .household-type-grid {
    grid-template-columns: 1fr;
  }
}
  outline: none;
  border-color: var(--hhb-color-primary);
  box-shadow: var(--hhb-ring);
}

.field-hint {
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
  color: white;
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
}

.onboard-back:hover {
  color: var(--hhb-color-text);
}

.error-message {
  color: var(--hhb-color-error);
  font-size: var(--hhb-text-sm);
  text-align: center;
  margin: 0;
}

@media (max-width: 640px) {
  .onboard-page {
    padding: var(--hhb-space-3);
    align-items: flex-start;
  }
  .onboard-brand {
    margin-bottom: var(--hhb-space-4);
    margin-top: var(--hhb-space-4);
  }
  .onboard-step {
    padding: var(--hhb-space-5);
  }
}
</style>