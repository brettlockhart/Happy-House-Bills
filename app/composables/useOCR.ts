import { ref, readonly } from "vue";
import { preprocessImage } from "~/utils/imageUtils";
import { useConvexClient } from "convex-vue";
import { api } from "~~/convex/_generated/api";

export interface OcrState {
  status: "idle" | "preprocessing" | "uploading" | "processing" | "done" | "error";
  progress: number;
  result?: {
    store?: string;
    date?: string;
    total?: string;
    storageId?: string;
    previewUrl?: string;
  };
  error?: string;
}

export interface UploadResult {
  storageId: string;
  uploadBy: string;
  orgId: string;
  width: number;
  height: number;
  size: number;
  uploadAt: number;
}

export function useOCR() {
  const client = useConvexClient();
  const config = useRuntimeConfig();
  const bypass = import.meta.dev && !!config.public.authBypass && config.public.authBypass !== "false";
  const state = ref<OcrState>({
    status: "idle",
    progress: 0,
  });

  async function processReceipt(
    file: File,
    form: Record<string, unknown>,
  ): Promise<Record<string, unknown>> {
    state.value = { status: "preprocessing", progress: 20 };

    try {
      const base64 = await preprocessImage(file);

      state.value = { status: "uploading", progress: 40 };

      const uploadResult = (await client.action(api.functions.uploadReceipt.uploadReceipt, {
        image: base64,
        contentType: "image/jpeg",
        bypass,
      })) as UploadResult;

      const previewUrl = uploadResult.storageId
        ? `${process.env.NUXT_PUBLIC_CONVEX_URL || ""}${uploadResult.storageId}`
        : undefined;

      state.value.result = {
        storageId: uploadResult.storageId,
        previewUrl,
      };

      state.value = { status: "processing", progress: 60, result: state.value.result };

      state.value = { status: "done", progress: 100, result: state.value.result };
      return form;
    } catch (e: unknown) {
      state.value = {
        status: "error",
        progress: 0,
        error: (e as Error)?.message || "OCR processing failed",
      };
      throw e;
    }
  }

  function reset() {
    state.value = { status: "idle", progress: 0 };
  }

  return {
    state: readonly(state),
    processReceipt,
    reset,
  };
}
