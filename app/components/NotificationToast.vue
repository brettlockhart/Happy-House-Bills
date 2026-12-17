<script setup lang="ts">
import { useNotifications } from "~/composables/useNotifications";
import { useNotificationPreferences, isWithinQuietHours, isTypeEnabled } from "~/composables/useNotificationPreferences";
import { useConvexMutation } from "convex-vue";
import { api, internal } from "~~/convex/_generated/api";
import { watch, onMounted, ref, computed, onUnmounted } from "vue";
import { useRouter } from "vue-router";
import type { Doc } from "~~/convex/_generated/dataModel";
import Icon from "~/components/Icon.vue";

interface ToastAction {
  label: string;
  icon: string;
  variant: "primary" | "secondary" | "danger";
  handler: (toast: ToastItem) => void;
}

interface ToastItem extends Doc<"notifications"> {
  id: string;
  actions?: ToastAction[];
}

const router = useRouter();
const { notifications, markRead } = useNotifications();
const { preferences } = useNotificationPreferences();

const approveExpense = useConvexMutation(api.functions.expenses.approve);
const rejectExpense = useConvexMutation(api.functions.expenses.reject);
// @ts-expect-error internal mutation reference used with public mutation hook — library type constraint
const acceptInvite = useConvexMutation(internal.functions.orgs.acceptInviteDb);

const toasts = ref<ToastItem[]>([]);
let lastSeenCount = 0;
let batchTimer: ReturnType<typeof setTimeout> | null = null;

const notificationsList = computed(() => notifications.data.value ?? []);

onMounted(() => {
  lastSeenCount = notificationsList.value.length;
});

watch(
  notificationsList,
  (newNotifications) => {
    const newCount = newNotifications.length;
    if (newCount > lastSeenCount) {
      const added = newNotifications.slice(0, newCount - lastSeenCount);
      for (const notification of added) {
        if (!notification.read) {
          const type = notification.type;
          if (!isTypeEnabled(preferences.value, type)) continue;
          if (isWithinQuietHours(preferences.value)) continue;
          const toastId = `${notification._id}-${Date.now()}`;
          toasts.value.push({ ...notification, id: toastId, actions: buildActions(notification) });

          if (batchTimer) clearTimeout(batchTimer);
          batchTimer = setTimeout(() => {
            const index = toasts.value.findIndex((t) => t.id === toastId);
            if (index !== -1) {
              toasts.value.splice(index, 1);
            }
          }, preferences.value.batchWindowMs ?? 5000);
        }
      }
    }
    lastSeenCount = newCount;
  },
);

onUnmounted(() => {
  if (batchTimer) clearTimeout(batchTimer);
});

function dismiss(toastId: string) {
  const index = toasts.value.findIndex((t) => t.id === toastId);
  if (index !== -1) {
    toasts.value.splice(index, 1);
  }
}

function getTypeIcon(type: Doc<"notifications">["type"]) {
  switch (type) {
    case "expense_pending":
    case "expense_approved":
    case "expense_rejected":
      return "banknote";
    case "settlement_created":
      return "receipt";
    case "invite_sent":
      return "user";
    case "goal_alert":
      return "target";
  }
}

function buildActions(notification: Doc<"notifications">): ToastAction[] {
  switch (notification.type) {
    case "expense_pending":
      return [
        { label: "Approve", icon: "check", variant: "primary", handler: (toast) => handleApprove(toast) },
        { label: "Reject", icon: "x", variant: "danger", handler: (toast) => handleReject(toast) },
      ];
    case "expense_approved":
      return [
        { label: "View", icon: "eye", variant: "secondary", handler: (toast) => handleView(toast) },
      ];
    case "expense_rejected":
      return [
        { label: "View", icon: "eye", variant: "secondary", handler: (toast) => handleView(toast) },
      ];
    case "settlement_created":
      return [
        { label: "View", icon: "eye", variant: "secondary", handler: (toast) => handleView(toast) },
      ];
    case "invite_sent":
      return [
        { label: "Accept", icon: "user", variant: "primary", handler: (toast) => handleAcceptInvite(toast) },
      ];
    default:
      return [];
  }
}

async function handleApprove(toast: ToastItem) {
  if (!toast.data?.expenseId) return;
  await approveExpense.mutate({ expenseId: toast.data.expenseId });
  if (!toast.read) markRead(toast._id);
  dismiss(toast.id);
}

async function handleReject(toast: ToastItem) {
  if (!toast.data?.expenseId) return;
  await rejectExpense.mutate({ expenseId: toast.data.expenseId });
  if (!toast.read) markRead(toast._id);
  dismiss(toast.id);
}

function handleView(toast: ToastItem) {
  if (toast.data?.expenseId) {
    router.push(`/expenses/${toast.data.expenseId}`);
  } else if (toast.data?.settlementId) {
    router.push(`/settlements/${toast.data.settlementId}`);
  }
  if (!toast.read) markRead(toast._id);
  dismiss(toast.id);
}

async function handleAcceptInvite(toast: ToastItem) {
  if (!toast.data?.inviteToken) return;
  await acceptInvite.mutate({ token: toast.data.inviteToken });
  if (!toast.read) markRead(toast._id);
  dismiss(toast.id);
}
</script>

<template>
  <Teleport to="body">
    <TransitionGroup
      name="toast"
      tag="div"
      class="toast-stack"
      aria-live="polite"
    >
      <div
        v-for="toast in toasts"
        :key="toast.id"
        class="toast-card"
        @click="dismiss(toast.id)"
      >
        <div class="toast-card__body">
          <span class="toast-card__icon" aria-hidden="true">
            <Icon :name="getTypeIcon(toast.type)" :size="20" />
          </span>
          <div class="toast-card__content">
            <p class="toast-card__title">{{ toast.title }}</p>
            <p v-if="toast.body" class="toast-card__text">{{ toast.body }}</p>
          </div>
          <button
            type="button"
            class="toast-card__dismiss"
            aria-label="Dismiss"
            @click.stop="dismiss(toast.id)"
          >
            <Icon name="x" :size="18" />
          </button>
        </div>
        <div v-if="toast.actions?.length" class="toast-card__actions">
          <button
            v-for="action in toast.actions"
            :key="action.label"
            type="button"
            :class="['hhb-btn', 'hhb-btn--sm', `hhb-btn--${action.variant}`]"
            @click.stop="action.handler(toast)"
          >
            {{ action.label }}
          </button>
        </div>
      </div>
    </TransitionGroup>
  </Teleport>
</template>

<style scoped>
.toast-stack {
  position: fixed;
  bottom: var(--hhb-space-4);
  right: var(--hhb-space-4);
  z-index: var(--hhb-z-toast);
  display: flex;
  flex-direction: column;
  gap: var(--hhb-space-2);
  width: 20rem;
  max-width: calc(100vw - var(--hhb-space-8));
  pointer-events: none;
}

.toast-card {
  pointer-events: auto;
  background: var(--hhb-color-bg-elevated);
  border: 1px solid var(--hhb-color-border);
  border-radius: var(--hhb-radius-lg);
  box-shadow: var(--hhb-shadow-lg);
  padding: var(--hhb-space-4);
  cursor: pointer;
}

.toast-card__body {
  display: flex;
  align-items: flex-start;
  gap: var(--hhb-space-3);
}

.toast-card__icon {
  display: inline-flex;
  margin-top: 0.125rem;
  color: var(--hhb-color-primary);
}

.toast-card__content {
  flex: 1;
  min-width: 0;
}

.toast-card__title {
  margin: 0;
  font-size: var(--hhb-text-sm);
  font-weight: var(--hhb-font-semibold);
  color: var(--hhb-color-text);
}

.toast-card__text {
  margin: var(--hhb-space-1) 0 0;
  font-size: var(--hhb-text-sm);
  color: var(--hhb-color-text-secondary);
  line-height: var(--hhb-leading-normal);
}

.toast-card__dismiss {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 2rem;
  height: 2rem;
  flex-shrink: 0;
  border: none;
  border-radius: var(--hhb-radius-sm);
  background: none;
  color: var(--hhb-color-text-muted);
  cursor: pointer;
  transition: background var(--hhb-transition), color var(--hhb-transition);
}

.toast-card__dismiss:hover {
  background: var(--hhb-color-bg-sunken);
  color: var(--hhb-color-text);
}

.toast-card__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hhb-space-2);
  margin-top: var(--hhb-space-3);
}

.toast-enter-active,
.toast-leave-active {
  transition: opacity var(--hhb-transition-slow), transform var(--hhb-transition-slow);
}

.toast-enter-from,
.toast-leave-to {
  opacity: 0;
  transform: translateX(100%);
}

.toast-leave-active {
  position: absolute;
  width: 100%;
}

.toast-move {
  transition: transform var(--hhb-transition);
}

@media (prefers-reduced-motion: reduce) {
  .toast-enter-active,
  .toast-leave-active,
  .toast-move {
    transition: none;
  }
}
</style>