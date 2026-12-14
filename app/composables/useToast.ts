import { ref } from "vue";

export interface Toast {
  id: string;
  message: string;
  variant: "success" | "error" | "info";
}

const toasts = ref<Toast[]>([]);

export function useToast() {
  function notify(message: string, variant: Toast["variant"] = "success", timeout = 3000) {
    const id = crypto.randomUUID();
    toasts.value.push({ id, message, variant });
    if (timeout > 0) {
      setTimeout(() => dismiss(id), timeout);
    }
    return id;
  }

  function dismiss(id: string) {
    const index = toasts.value.findIndex((t) => t.id === id);
    if (index >= 0) toasts.value.splice(index, 1);
  }

  function clear() {
    toasts.value = [];
  }

  return { toasts, notify, dismiss, clear };
}
