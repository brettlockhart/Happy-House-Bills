import { computed, ref } from "vue";
import { useConvexClient } from "convex-vue";
import { api } from "~~/convex/_generated/api";
import { useAuth } from "~/composables/useAuth";

export interface SystemHealth {
  status: "healthy" | "degraded";
  timestamp: number;
  metrics: {
    totalUsers: number;
    activeUsers: number;
    activeSessions: number;
    expenseCount: number;
    totalStorageBytes: number;
    indexAccessible: boolean;
  };
  benchmark: {
    elapsedMs: number;
    avgTimePerRecord: number;
    recordCount: number;
  };
}

export function usePerformance() {
  const client = useConvexClient();
  const { sessionToken } = useAuth();

  const health = ref<SystemHealth | null>(null);
  const isLoading = ref(false);
  const error = ref<string | null>(null);

  const status = computed(() => health.value?.status ?? "healthy");
  const isHealthy = computed(() => status.value === "healthy");
  const isDegraded = computed(() => status.value === "degraded");

  async function refresh(): Promise<void> {
    isLoading.value = true;
    error.value = null;
    try {
      const res = await client.query(api.admin.getSystemHealth, {
        sessionToken: sessionToken.value ?? "",
      }) as SystemHealth;
      health.value = res;
    } catch (err) {
      error.value = err instanceof Error ? err.message : "Failed to load system health";
    } finally {
      isLoading.value = false;
    }
  }

  return {
    health,
    isLoading,
    error,
    status,
    isHealthy,
    isDegraded,
    refresh,
  };
}

export function usePerformanceMonitoring() {
  const { isHealthy } = usePerformance();
  const status = computed(() => isHealthy.value ? "healthy" : "degraded");
  return { status };
}