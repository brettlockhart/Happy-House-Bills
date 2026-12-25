import { useConvexClient } from "convex-vue";
import { api } from "~~/convex/_generated/api";

export function useSeedPreferences() {
  const convexClient = useConvexClient();

  async function seedPreferencesForNewMembership(orgId: string) {
    const bypass = import.meta.dev;
    try {
      const defaults = await convexClient.query(api.functions.orgs.getMyPreferenceDefaults, {}) as
        | { dateFormat?: string; autoCategorise?: boolean }
        | null;
      if (defaults) {
        await convexClient.mutation(api.functions.orgs.seedMembershipPreferences, { orgId, bypass });
      } else {
        const lsDateFormat = typeof localStorage !== "undefined" ? localStorage.getItem("hhb-date-format") : null;
        const lsAutoCategorise = typeof localStorage !== "undefined"
          ? localStorage.getItem("hhb-auto-categorise") !== "false"
          : true;
        try {
          await convexClient.mutation(api.functions.orgs.updateMyPreferenceDefaults, {
            dateFormat: lsDateFormat ?? undefined,
            autoCategorise: lsAutoCategorise,
          });
        } catch {
          // User defaults are optional; membership preferences still seed below.
        }
        await convexClient.mutation(api.functions.orgs.updateMyMembershipPreferences, {
          orgId,
          dateFormat: lsDateFormat ?? undefined,
          autoCategorise: lsAutoCategorise,
          bypass,
        });
      }
    } catch {
      // Seeding is non-critical — user can set preferences in settings later
    }
  }

  return { seedPreferencesForNewMembership };
}