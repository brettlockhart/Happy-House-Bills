import { useConvexClient, useConvexQuery } from "convex-vue";
import { api } from "~~/convex/_generated/api";
import { computed } from "vue";

export interface PendingInvite {
  _id: string;
  email: string;
  role: "admin" | "member" | "viewer";
  orgName: string;
  expiresAt: number;
  createdAt: number;
}

export function usePendingInvites() {
  const result = useConvexQuery(api.functions.orgs.listPendingInvites, {});

  return {
    data: computed(() => (result.data.value as PendingInvite[] | undefined) ?? []),
    isPending: result.isPending,
    error: result.error,
  };
}

export function useOrgs() {
  const client = useConvexClient();

  return {
    createOrg: (args: { name: string; baseCurrency?: string; householdType?: string; householdDescription?: string }) =>
      client.mutation(api.functions.orgs.createOrg, args),
    invitePartner: (args: {
      email: string;
      orgId: string;
      orgName?: string;
      role?: "admin" | "member" | "viewer";
    }) => client.action(api.functions.orgs.invite, args),
    acceptInvite: (args: { token: string }) =>
      client.action(api.functions.orgs.acceptInvite, args),
  };
}
