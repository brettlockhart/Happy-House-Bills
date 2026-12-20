import { computed } from "vue";
import { useConvexQuery, useConvexMutation } from "convex-vue";
import { api } from "~~/convex/_generated/api";
import type { Doc } from "~~/convex/_generated/dataModel";

export type RecurringExpense = Doc<"recurringExpenses">;

export function useRecurring() {
  const result = useConvexQuery(api.functions.recurring.list, {});
  const createMutation = useConvexMutation(api.functions.recurring.create);
  const updateMutation = useConvexMutation(api.functions.recurring.update);
  const removeMutation = useConvexMutation(api.functions.recurring.remove);
  const recordOccurrenceMutation = useConvexMutation(api.functions.recurring.recordOccurrence);
  const createOccurrenceMutation = useConvexMutation(api.functions.recurring.createOccurrence);

  return {
    items: computed(() => (result.data.value as RecurringExpense[] | undefined) ?? []),
    isLoading: computed(() => result.isPending.value),
    createRecurring: createMutation.mutate,
    updateRecurring: updateMutation.mutate,
    removeRecurring: removeMutation.mutate,
    recordOccurrence: recordOccurrenceMutation.mutate,
    createOccurrence: createOccurrenceMutation.mutate,
  };
}
