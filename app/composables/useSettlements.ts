import { computed } from "vue";
import { useConvexQuery, useConvexMutation } from "convex-vue";
import { api } from "~~/convex/_generated/api";
import type { Doc } from "~~/convex/_generated/dataModel";

type Settlement = Doc<"settlements">;

export function useSettlements() {
  const result = useConvexQuery(api.functions.settlements.list, {});
  const createMutation = useConvexMutation(api.functions.settlements.create);
  const confirmMutation = useConvexMutation(api.functions.settlements.confirm);
  const cancelMutation = useConvexMutation(api.functions.settlements.cancel);
  const reminderQuery = useConvexQuery(api.settleUpReminders.getReminder, () => ({
    bypass: import.meta.dev,
  }));
  const createReminderMutation = useConvexMutation(api.settleUpReminders.createReminder);
  const deleteReminderMutation = useConvexMutation(api.settleUpReminders.deleteReminder);

  return {
    data: computed(() => (result.data.value as Settlement[] | undefined) ?? []),
    isLoading: computed(() => result.isPending.value || createMutation.isPending.value),
    createSettlement: createMutation.mutate,
    confirmSettlement: confirmMutation.mutate,
    cancelSettlement: cancelMutation.mutate,
    reminder: computed(() => reminderQuery.data.value),
    createReminder: createReminderMutation.mutate,
    deleteReminder: deleteReminderMutation.mutate,
  };
}
