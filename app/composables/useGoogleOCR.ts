import { ref, readonly } from "vue";
import { useConvexClient } from "convex-vue";
import { api } from "~~/convex/_generated/api";
import { applyOcrToForm } from "~/utils/ocrParser";
import { dateFormat } from "~/composables/useDateFormat";
import { preprocessImageWebP } from "~/utils/imageUtils";

function detectTimezone(): string | undefined {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || undefined;
  } catch {
    return undefined;
  }
}

export const userTimezone = detectTimezone();

export interface LineItem {
  description: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  categoryHint: "groceries" | "utilities" | "housing" | "transport" | "dining" | "health" | "shopping" | "household" | "childcare" | "pet" | "entertainment" | "travel" | "personal care" | "education" | "business" | "insurance" | "savings" | "other";
  confidence: number;
  lowConfidence: boolean;
  isPersonal?: boolean;
}

export interface OcrResult {
  store?: string;
  storeNote?: string;
  date?: string;
  total?: string;
  currency?: string;
  taxTotal?: number;
  taxInclusive?: boolean;
  taxRate?: number;
  subtotal?: number;
  rawText?: string;
  storageId?: string;
  storageIds?: string[];
  confidence?: number;
  lowConfidence?: boolean;
  totalMismatch?: {
    receiptTotal: number;
    itemsTotal: number;
    difference: number;
  };
  suggestedCategory?: string;
  lineItems?: LineItem[];
  source?: "openrouter";
  partial?: boolean;
}

export interface OcrState {
  status: "idle" | "preprocessing" | "uploading" | "processing" | "done" | "error";
  progress: number;
  result?: OcrResult;
  error?: string;
}

export interface OcrOutcome {
  form: Record<string, unknown>;
  result?: OcrResult;
}

interface UploadResult {
  storageId: string;
}

interface Frame {
  base64: string;
  contentType: string;
}

const MAX_PHOTOS = 4;
const MAX_FRAMES = 8;
const MAX_IMAGE_WIDTH = 2000;
const UPLOAD_TIMEOUT_MS = 30000;
const AI_TIMEOUT_MS = 90000;

function withTimeout<T>(promise: Promise<T>, ms: number, message: string): Promise<T> {
  let timeout: ReturnType<typeof setTimeout>;
  return Promise.race([
    promise,
    new Promise<T>((_, reject) => {
      timeout = setTimeout(() => reject(new Error(message)), ms);
    }),
  ]).finally(() => clearTimeout(timeout));
}

async function fileToDataUrl(file: File | Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error("Failed to read file"));
    reader.readAsDataURL(file);
  });
}

function dataUrlToFrame(dataUrl: string, contentType: string): Frame {
  return { base64: dataUrl.replace(/^data:image\/\w+;base64,/, ""), contentType };
}

/**
 * Normalises and optionally tiles a receipt. Re-encoding strips metadata (EXIF)
 * and bounds memory/network use. Unsupported decoders fall back to the original.
 */
async function buildFramesForFile(file: File): Promise<Frame[]> {
  const fallback = [dataUrlToFrame(await fileToDataUrl(file), file.type || "image/jpeg")];
  try {
    if (typeof createImageBitmap !== "function" || typeof document === "undefined") return fallback;
    const bitmap = await createImageBitmap(file);
    if (!bitmap.width || !bitmap.height) {
      bitmap.close();
      return fallback;
    }

    const scale = Math.min(1, MAX_IMAGE_WIDTH / bitmap.width);
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const isTall = height / width >= 1.6;
    const tileHeight = isTall ? Math.round(width * 1.4) : height;
    const overlap = isTall ? Math.round(tileHeight * 0.15) : 0;
    const step = Math.max(1, tileHeight - overlap);
    const frames: Frame[] = [];
    const canvas = document.createElement("canvas");
    canvas.width = width;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      bitmap.close();
      return fallback;
    }

    for (let y = 0; y < height && frames.length < MAX_FRAMES; y += step) {
      const h = Math.min(tileHeight, height - y);
      const sourceY = Math.round(y / scale);
      const sourceH = Math.min(Math.round(h / scale), bitmap.height - sourceY);
      canvas.height = h;
      ctx.clearRect(0, 0, width, h);
      ctx.drawImage(bitmap, 0, sourceY, bitmap.width, sourceH, 0, 0, width, h);
      frames.push(dataUrlToFrame(canvas.toDataURL("image/jpeg", 0.85), "image/jpeg"));
      if (y + h >= height) break;
    }
    bitmap.close();
    return frames.length > 0 ? frames : fallback;
  } catch {
    return fallback;
  }
}

async function buildFrames(files: File[]): Promise<Frame[]> {
  const selected = files.slice(0, MAX_PHOTOS);
  const frames: Frame[] = [];
  // Decode sequentially to avoid a large mobile memory spike.
  for (const file of selected) {
    const next = await buildFramesForFile(file);
    for (const frame of next) {
      if (frames.length >= MAX_FRAMES) return frames;
      frames.push(frame);
    }
  }
  return frames;
}

export function useGoogleOCR() {
  const client = useConvexClient();
  const config = useRuntimeConfig();
  const bypass = import.meta.dev && !!config.public.authBypass && config.public.authBypass !== "false";
  const state = ref<OcrState>({ status: "idle", progress: 0 });
  let latestRunId = 0;
  let pendingFrames: Frame[] = [];

  function isOffline() {
    return typeof navigator !== "undefined" && navigator.onLine === false;
  }

  async function uploadFrames(frames: Frame[], runId: number, files: File[]): Promise<string[]> {
    const storageIds: string[] = [];
    for (const frame of frames) {
      if (runId !== latestRunId) return storageIds;
        const uploaded = (await withTimeout(
          client.action(api.functions.uploadReceipt.uploadReceipt, {
            image: frame.base64,
            contentType: frame.contentType,
            bypass,
          }),
          UPLOAD_TIMEOUT_MS,
          "Receipt upload timed out. Check your connection and try again.",
        )) as UploadResult;
      storageIds.push(uploaded.storageId);
      if (runId === latestRunId) {
        state.value = {
          status: "uploading",
          progress: 30 + Math.round((storageIds.length / (frames.length + files.length)) * 15),
          result: state.value.result,
        };
      }
    }
    for (const file of files) {
      if (runId !== latestRunId) return storageIds;
      try {
        const compressed = await preprocessImageWebP(file);
        const uploaded = (await withTimeout(
          client.action(api.functions.uploadReceipt.uploadReceipt, {
            image: compressed.base64,
            contentType: compressed.contentType,
            bypass,
          }),
          UPLOAD_TIMEOUT_MS,
          "Receipt upload timed out. Check your connection and try again.",
        )) as UploadResult;
        storageIds.push(uploaded.storageId);
      } catch {
        // Compressed upload is non-critical — OCR frames are already stored
      }
    }
    return storageIds;
  }

  async function processReceipt(
    input: File | File[],
    form: Record<string, unknown>,
    categoryNames?: string[],
  ): Promise<OcrOutcome> {
    const files = (Array.isArray(input) ? input : [input]).filter(Boolean);
    if (files.length === 0) return { form };
    const runId = ++latestRunId;
    state.value = { status: "preprocessing", progress: 10 };

    try {
      const frames = await buildFrames(files);
      if (runId !== latestRunId) return { form };
      pendingFrames = frames;
      let storageIds: string[] = [];

      try {
        state.value = { status: "uploading", progress: 30 };
        storageIds = await uploadFrames(frames, runId, files);
      } catch (uploadError) {
        state.value = { status: "error", progress: 0, error: (uploadError as Error)?.message || "Receipt upload failed", result: state.value.result };
        return { form };
      }

      if (runId !== latestRunId) return { form };
      state.value = {
        status: "processing",
        progress: 50,
        result: { storageId: storageIds[0], storageIds },
      };
      let ocrResult: OcrResult;
      try {
        ocrResult = await withTimeout(
          client.action(api.functions.ocrOpenRouter.processReceipt, {
            images: frames.map((f) => ({ image: f.base64, contentType: f.contentType })),
            bypass,
            userDateFormat: dateFormat.value,
            userTimezone,
            ...(categoryNames?.length ? { categoryNames } : {}),
          }),
          AI_TIMEOUT_MS,
          "AI analysis timed out",
        );
      } catch (aiError) {
        state.value = { status: "error", progress: 0, error: (aiError as Error)?.message || "AI OCR unavailable — enter details manually or retry", result: state.value.result };
        return { form };
      }

      ocrResult.storageIds = storageIds;
      ocrResult.storageId = storageIds[0];
      return finish(ocrResult);
    } catch (e: unknown) {
      if (runId === latestRunId) {
        state.value = {
          status: "error",
          progress: 0,
          error: (e as Error)?.message || "OCR processing failed",
          result: state.value.result, // preserve successfully uploaded attachments
        };
      }
      throw e;
    }

    function finish(result: OcrResult): OcrOutcome {
      if (runId !== latestRunId) return { form };
      state.value = { status: "done", progress: 100, result };
      return {
        form: applyOcrToForm(
          { store: result.store, date: result.date, total: result.total, raw: result.rawText ?? "" },
          form,
        ),
        result,
      };
    }
  }

  /** Uploads frames captured during on-device OCR once connectivity is available. */
  async function uploadPending(): Promise<{ storageId?: string; storageIds: string[] }> {
    const existing = state.value.result?.storageIds;
    if (existing?.length) return { storageId: existing[0], storageIds: existing };
    if (!pendingFrames.length || isOffline()) return { storageIds: [] };
    const runId = ++latestRunId;
    const ids = await uploadFrames(pendingFrames, runId, receiptFiles.value);
    if (state.value.result) {
      state.value.result = { ...state.value.result, storageId: ids[0], storageIds: ids };
    }
    return { storageId: ids[0], storageIds: ids };
  }

  function reset() {
    latestRunId++;
    pendingFrames = [];
    state.value = { status: "idle", progress: 0 };
  }

  return {
    state: readonly(state),
    processReceipt,
    uploadPending,
    reset,
  };
}
