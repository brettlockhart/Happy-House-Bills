import { useConvexQuery, useConvexMutation, useConvexClient } from "convex-vue";
import { api } from "~~/convex/_generated/api";

export function useStorage() {
  const bypass = import.meta.dev;
  const client = useConvexClient();
  const activeOrgId = ref<string | null>(
    typeof localStorage !== "undefined" ? localStorage.getItem("tallyduo-active-household") : null,
  );

  if (typeof window !== "undefined") {
    window.addEventListener("storage", (e: StorageEvent) => {
      if (e.key === "tallyduo-active-household") {
        activeOrgId.value = e.newValue;
      }
    });
  }

  const storageUsage = useConvexQuery(
    api.functions.orgs.getStorageUsage,
    () => ({ orgId: activeOrgId.value ?? "", bypass }),
  );

  const deleteReceiptMutation = useConvexMutation(api.functions.orgs.deleteReceiptFromStorage);

  async function downloadReceipt(url: string, filename: string) {
    const response = await fetch(url);
    const blob = await response.blob();
    const ext = blob.type.split("/")[1] ?? "jpg";
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename.includes(".") ? filename : `${filename}.${ext}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(a.href);
  }

  async function downloadAllReceipts() {
    if (!activeOrgId.value) return [];
    const urls = await client.query(api.functions.expenses.downloadAllReceiptUrls, {
      orgId: activeOrgId.value,
      bypass,
    });
    return urls as string[];
  }

  async function deleteReceiptImage(expenseId: string) {
    if (!activeOrgId.value) throw new Error("No active household");
    return deleteReceiptMutation.mutate({ orgId: activeOrgId.value, expenseId: expenseId as never, bypass });
  }

  return {
    usage: storageUsage,
    downloadReceipt,
    downloadAllReceipts,
    deleteReceiptImage,
    activeOrgId,
  };
}