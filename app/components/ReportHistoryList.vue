<script setup lang="ts">
import { computed, ref } from "vue";
import { useReports } from "~/composables/useReports";
import type { Doc } from "~~/convex/_generated/dataModel";

type Report = Doc<"reports">;

const emit = defineEmits<{
  (e: "delete", reportId: string): void;
}>();

const {
  data: reportsData,
  isLoading: reportsIsLoading,
  getDownloadUrl,
} = useReports();

const downloadingId = ref<string | null>(null);

const reportData = computed<Report[]>(() => reportsData.value ?? []);

function formatStatus(status: string): { text: string; color: string } {
  const statusMap: Record<string, { text: string; color: string }> = {
    generating: { text: "Generating...", color: "var(--hhb-color-warning)" },
    ready: { text: "Ready", color: "var(--hhb-color-success)" },
    failed: { text: "Failed", color: "var(--hhb-color-error)" },
  };
  return statusMap[status] ?? { text: status, color: "var(--hhb-color-text-secondary)" };
}

async function downloadReport(reportId: string) {
  downloadingId.value = reportId;
  try {
    const result = (await getDownloadUrl({ reportId })) as { downloadUrl?: string } | undefined;
    const url = result?.downloadUrl;
    if (url && typeof window !== "undefined") {
      window.open(url, "_blank", "noopener,noreferrer");
    }
  } finally {
    downloadingId.value = null;
  }
}

function handleDelete(reportId: string) {
  emit("delete", reportId);
}
</script>

<template>
  <section class="report-history-list">
    <header class="report-history-header">
      <h2 class="report-history-title">Report History</h2>
    </header>

    <div v-if="reportsIsLoading" class="loading-state">
      <p>Loading report history...</p>
    </div>

    <div v-else-if="reportData.length === 0" class="empty-state">
      <p class="empty-title">No reports generated yet</p>
      <p class="empty-subtitle">Create a report using the Export button above.</p>
    </div>

    <div v-else class="report-table-wrap">
      <table class="report-table">
      <thead>
        <tr>
          <th>Name</th>
          <th>Type</th>
          <th>Format</th>
          <th>Status</th>
          <th>Created</th>
          <th>Actions</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="report in reportData" :key="report._id" class="report-row">
          <td class="report-name">{{ report.name }}</td>
          <td class="report-type">{{ report.type }}</td>
          <td class="report-format">{{ report.format }}</td>
          <td>
            <span class="status-badge" :style="{ color: formatStatus(report.status).color }">
              {{ formatStatus(report.status).text }}
            </span>
          </td>
          <td class="report-date">{{ report.createdAt ? new Date(report.createdAt).toLocaleDateString() : "-" }}</td>
          <td class="report-actions">
            <button
              v-if="report.status === 'ready'"
              class="hhb-btn hhb-btn--secondary hhb-btn--sm"
              :disabled="downloadingId === report._id"
              @click="downloadReport(report._id)"
            >
              {{ downloadingId === report._id ? "Opening..." : "Download" }}
            </button>
            <button
              class="hhb-btn hhb-btn--danger hhb-btn--sm"
              @click="handleDelete(report._id)"
            >
              Delete
            </button>
          </td>
        </tr>
      </tbody>
      </table>
    </div>
  </section>
</template>

<style scoped>
.report-history-list {
  background: var(--hhb-color-bg-elevated);
  border: 1px solid var(--hhb-color-border);
  border-radius: var(--hhb-radius-lg);
  overflow: hidden;
}

.report-history-header {
  padding: var(--hhb-space-4) var(--hhb-space-5);
  border-bottom: 1px solid var(--hhb-color-border);
}

.report-history-title {
  font-size: var(--hhb-text-base);
  font-weight: var(--hhb-font-semibold);
  color: var(--hhb-color-text);
  margin: 0;
}

.loading-state,
.empty-state {
  padding: var(--hhb-space-8) var(--hhb-space-5);
  text-align: center;
  color: var(--hhb-color-text-secondary);
}

.empty-title {
  font-size: var(--hhb-text-sm);
  font-weight: var(--hhb-font-medium);
  color: var(--hhb-color-text);
  margin: 0 0 var(--hhb-space-1);
}

.empty-subtitle {
  font-size: var(--hhb-text-sm);
  margin: 0;
}

.report-table-wrap {
  overflow-x: auto;
}

.report-table {
  width: 100%;
  border-collapse: collapse;
}

.report-table th,
.report-table td {
  padding: var(--hhb-space-3) var(--hhb-space-5);
  text-align: left;
  font-size: var(--hhb-text-sm);
  color: var(--hhb-color-text-secondary);
}

.report-table th {
  font-size: var(--hhb-text-xs);
  font-weight: var(--hhb-font-semibold);
  letter-spacing: var(--hhb-letter-wide);
  text-transform: uppercase;
  color: var(--hhb-color-text-secondary);
  background: var(--hhb-color-bg-alt);
  white-space: nowrap;
}

.report-row {
  border-bottom: 1px solid var(--hhb-color-border);
}

.report-row:last-child {
  border-bottom: none;
}

.report-name {
  font-weight: var(--hhb-font-medium);
  color: var(--hhb-color-text);
}

.report-type,
.report-format,
.report-date {
  font-size: var(--hhb-text-xs);
  color: var(--hhb-color-text-secondary);
}

.report-actions {
  display: flex;
  gap: var(--hhb-space-2);
}

.status-badge {
  font-size: var(--hhb-text-xs);
  font-weight: var(--hhb-font-medium);
  padding: var(--hhb-space-1) var(--hhb-space-2);
  border-radius: var(--hhb-radius-full);
  background: var(--hhb-color-bg-sunken);
}
</style>
