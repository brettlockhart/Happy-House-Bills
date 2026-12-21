import { ref } from "vue";

export function useConvexQuery() {
  return {
    data: ref(null),
    isPending: ref(false),
    error: ref(null),
  };
}

export function useConvexMutation() {
  return {
    mutate: async (_args?: unknown) => ({ ok: true }),
    isPending: ref(false),
    error: ref(null),
  };
}
