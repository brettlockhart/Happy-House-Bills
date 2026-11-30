<script setup lang="ts">
import { reactive, computed } from "vue";
import { useBalance } from "~/composables/useExpenses";
import { formatCurrencyAmount } from "~/composables/useCurrency";

const props = withDefaults(defineProps<{
  isOpen?: boolean;
  currentUserId: string;
  partnerUserId: string;
  partnerName?: string;
}>(), {
  isOpen: false,
  partnerName: "your partner",
});

const emit = defineEmits<{
  (e: "close"): void;
  (e: "submit", settlement: {
    amount: number;
    fromUser: string;
    toUser: string;
  }): void;
}>();

const { balance } = useBalance();

const form = reactive({
  amount: 0,
  fromUser: props.currentUserId,
  toUser: props.partnerUserId,
  notes: "",
});

const balanceText = computed(() => {
  const bal = balance.value;
  if (Math.abs(bal) < 0.01) return "You're all settled up!";
  if (bal > 0) return `You owe ${formatCurrencyAmount(Math.abs(bal))}`;
  return `${props.partnerName} owes you ${formatCurrencyAmount(Math.abs(bal))}`;
});

const suggestedAmount = computed(() => Math.abs(balance.value));
const direction = computed(() => {
  const bal = balance.value;
  if (Math.abs(bal) < 0.01) return "even";
  // If balance > 0, I owe them → I pay them
  // If balance < 0, they owe me → they pay me (but I record it as "they pay me")
  return bal > 0 ? "iPay" : "theyPay";
});

function useSuggestedAmount() {
  if (direction.value === "even") return;
  form.amount = Math.round(suggestedAmount.value * 100) / 100;
  if (direction.value === "iPay") {
    form.fromUser = props.currentUserId;
    form.toUser = props.partnerUserId;
  } else {
    form.fromUser = props.partnerUserId;
    form.toUser = props.currentUserId;
  }
}

function handleSubmit() {
  if (form.amount <= 0) return;
  emit("submit", { ...form });
  form.amount = 0;
  form.notes = "";
  form.fromUser = props.currentUserId;
  form.toUser = props.partnerUserId;
}
</script>

<template>
  <div v-if="isOpen" class="hhb-modal-overlay" @click.self="() => emit('close')">
    <div class="hhb-modal" role="dialog" aria-modal="true" aria-labelledby="settle-title">
      <h2 id="settle-title" class="hhb-modal-title">Settle Up</h2>
      <form class="hhb-stack" @submit.prevent="handleSubmit">
        <div class="settle-balance">
          <p class="settle-balance__text">{{ balanceText }}</p>
        </div>
        <div class="hhb-field">
          <label class="hhb-label" for="settle-amount">Amount</label>
          <input id="settle-amount" v-model.number="form.amount" class="hhb-input" type="number" step="0.01" min="0.01" required>
          <button
            v-if="suggestedAmount > 0"
            type="button"
            class="hhb-btn hhb-btn--sm hhb-btn--secondary settle-suggest"
            @click="useSuggestedAmount"
          >
            Use suggested amount ({{ formatCurrencyAmount(suggestedAmount) }})
          </button>
        </div>
        <div class="hhb-field">
          <label class="hhb-label">Direction</label>
          <div class="settle-direction">
            <label class="settle-direction__option">
              <input v-model="form.fromUser" type="radio" :value="currentUserId" class="settle-radio">
              <span>You pay {{ partnerName }}</span>
            </label>
            <label class="settle-direction__option">
              <input v-model="form.fromUser" type="radio" :value="partnerUserId" class="settle-radio">
              <span>{{ partnerName }} pays you</span>
            </label>
          </div>
        </div>
        <div class="hhb-field">
          <label class="hhb-label" for="settle-notes">Notes <span class="hhb-hint">(optional)</span></label>
          <textarea
            id="settle-notes"
            v-model="form.notes"
            class="hhb-input settle-notes"
            placeholder="e.g. Paid via Venmo, confirmation #12345"
            maxlength="1000"
            rows="2"
          />
        </div>
        <p class="settle-hint">
          Recording a settlement adds it to the ledger. The recipient confirms
          it once they receive the payment, then it's marked as settled.
        </p>
        <div class="hhb-modal-actions">
          <button type="button" class="hhb-btn hhb-btn--secondary" @click="() => emit('close')">Cancel</button>
          <button type="submit" class="hhb-btn hhb-btn--primary">Record Settlement</button>
        </div>
      </form>
    </div>
  </div>
</template>

<style scoped>
.settle-balance {
  padding: var(--hhb-space-3);
  background: var(--hhb-color-bg-alt);
  border-radius: var(--hhb-radius);
  margin-bottom: var(--hhb-space-2);
}
.settle-balance__text {
  font-size: var(--hhb-text-base);
  font-weight: var(--hhb-font-medium);
  margin: 0;
  text-align: center;
}
.settle-suggest {
  margin-top: var(--hhb-space-2);
}
.settle-direction {
  display: flex;
  flex-direction: column;
  gap: var(--hhb-space-2);
}
.settle-direction__option {
  display: flex;
  align-items: center;
  gap: var(--hhb-space-2);
  cursor: pointer;
  font-size: var(--hhb-text-sm);
}
.settle-radio {
  width: 1rem;
  height: 1rem;
  accent-color: var(--hhb-color-primary);
}
.settle-hint {
  font-size: var(--hhb-text-xs);
  color: var(--hhb-color-text-secondary);
  line-height: 1.4;
  margin: var(--hhb-space-1) 0;
}
.settle-notes {
  width: 100%;
  resize: vertical;
  font-family: inherit;
}
</style>