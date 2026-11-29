import { describe, it, expect, vi, beforeEach } from "vitest";

const mockClient = vi.hoisted(() => ({
  action: vi.fn(),
}));

const mockApplyOcrToForm = vi.hoisted(() => vi.fn());
const mockParseOcrText = vi.hoisted(() => vi.fn());

vi.mock("convex-vue", () => ({
  useConvexClient: () => mockClient,
}));

vi.mock("~~/convex/_generated/api", () => ({
  api: {
    functions: {
      uploadReceipt: { uploadReceipt: { _name: "uploadReceipt" } },
      ocrOpenRouter: { processReceipt: { _name: "processReceipt" } },
    },
  },
}));

vi.mock("~/utils/ocrParser", () => ({
  applyOcrToForm: mockApplyOcrToForm,
  parseOcrText: mockParseOcrText,
}));

vi.mock("~/composables/useDateFormat", () => ({
  dateFormat: { value: "dd/mm/yyyy" },
  formatDatePreference: vi.fn(() => "25/12/2025"),
  isValidReceiptDate: vi.fn(() => ({ valid: true })),
}));

const useRuntimeConfig = vi.fn(() => ({ public: { authBypass: "true" } }));
(globalThis as Record<string, unknown>).useRuntimeConfig = useRuntimeConfig;

const { useGoogleOCR } = await import("../../app/composables/useGoogleOCR");

function makeFile(name = "receipt.jpg", type = "image/jpeg") {
  return new File(["fake receipt image"], name, { type });
}

function givenOcrResult(result: unknown) {
  // First call to client.action is uploadReceipt, second is ocr.processReceipt
  mockClient.action
    .mockResolvedValueOnce({ storageId: "st_1", uploadBy: "user_1", orgId: "org_1", width: 800, height: 600, size: 100, uploadAt: Date.now() })
    .mockResolvedValue(result);
}

function givenOcrRejection(error: Error) {
  mockClient.action
    .mockResolvedValueOnce({ storageId: "st_1", uploadBy: "user_1", orgId: "org_1", width: 800, height: 600, size: 100, uploadAt: Date.now() })
    .mockRejectedValue(error);
}

beforeEach(() => {
  vi.resetAllMocks();
  mockApplyOcrToForm.mockImplementation((ocrResult: Record<string, unknown>, form: Record<string, unknown>) => ({
    ...form,
    store: ocrResult.store,
    date: ocrResult.date,
    total: ocrResult.total !== undefined ? parseFloat(String(ocrResult.total)) : form.total,
  }));
  mockParseOcrText.mockImplementation((text: string) => ({
    store: text.split("\n")[0] || undefined,
    date: undefined,
    total: undefined,
    raw: text,
  }));
});

describe("useGoogleOCR — success path", () => {
  it("processes a receipt through Document AI and returns OCR-populated form", async () => {
    const ocrResult = { store: "Target", date: "2024-12-25", total: "45.99", confidence: 0.9, rawText: "Target\nTotal $45.99" };
    givenOcrResult(ocrResult);
    mockApplyOcrToForm.mockReturnValue({ store: "Target", amount: 45.99, date: "2024-12-25", category: "other" });

    const { state, processReceipt } = useGoogleOCR();
    const form: Record<string, unknown> = { amount: 0, date: "", store: "", category: "other" };
    const file = makeFile();

    const returned = await processReceipt(file, form);

    expect(state.value.status).toBe("done");
    expect(state.value.progress).toBe(100);
    expect(state.value.result?.store).toBe("Target");
    expect(state.value.result?.date).toBe("2024-12-25");
    expect(state.value.result?.total).toBe("45.99");
    expect(state.value.result?.confidence).toBe(0.9);
    expect(returned.form.store).toBe("Target");
    expect(returned.form.amount).toBe(45.99);

    // uploadReceipt called first, then ocr.processReceipt, both with base64 image
    const calls = mockClient.action.mock.calls;
    expect(calls[0][0]).toBe((await import("~~/convex/_generated/api")).api.functions.uploadReceipt.uploadReceipt);
    expect(calls[0][1].contentType).toBe("image/jpeg");
    expect(calls[1][0]).toBe((await import("~~/convex/_generated/api")).api.functions.ocrOpenRouter.processReceipt);
    expect(calls[1][1].images[0].contentType).toBe("image/jpeg");
  });

  it("exposes line items from OCR result", async () => {
    const lineItems = [
      {
        description: "Milk",
        quantity: 2,
        unitPrice: 6,
        totalPrice: 12,
        categoryHint: "groceries",
        confidence: 0.9,
        lowConfidence: false,
      },
    ];
    givenOcrResult({ store: "Target", date: "2024-12-25", total: "45.99", confidence: 0.9, rawText: "Target\nTotal $45.99", lineItems });
    mockApplyOcrToForm.mockReturnValue({});

    const { state, processReceipt } = useGoogleOCR();
    await processReceipt(makeFile(), {});

    expect(state.value.status).toBe("done");
    expect(state.value.result?.lineItems).toEqual(lineItems);
  });

  it("advances progress to 100 on success", async () => {
    givenOcrResult({ store: "X", date: "2024-01-01", total: "1.00", confidence: 0.8, rawText: "x" });
    mockApplyOcrToForm.mockReturnValue({});

    const { state, processReceipt } = useGoogleOCR();
    await processReceipt(makeFile(), {});

    expect(state.value.status).toBe("done");
    expect(state.value.progress).toBe(100);
    expect(state.value.error).toBeUndefined();
  });
});

   describe("useGoogleOCR — Document AI failure (no Tesseract fallback)", () => {
  it("errors when Document AI fails without falling back to Tesseract", async () => {
    const docAiError = new Error("Document AI unavailable");
    givenOcrRejection(docAiError);

    const { state, processReceipt } = useGoogleOCR();
    const returned = await processReceipt(makeFile(), {});

    expect(state.value.status).toBe("error");
    expect(state.value.progress).toBe(0);
    expect(state.value.error).toBe("Document AI unavailable");
    expect(state.value.result?.storageIds).toEqual(["st_1"]);
    expect(returned.form).toEqual({});
  });

  it("sets error state when only Document AI OCR fails (no Tesseract fallback)", async () => {
    const docAiError = new Error("Document AI unavailable");
    givenOcrRejection(docAiError);

    const { state, processReceipt } = useGoogleOCR();
    await processReceipt(makeFile(), {});

    expect(state.value.status).toBe("error");
    expect(state.value.progress).toBe(0);
    expect(state.value.error).toBe("Document AI unavailable");
    expect(state.value.result?.storageIds).toEqual(["st_1"]);
  });
});

describe("useGoogleOCR — reset", () => {
  it("returns state to idle with progress 0", async () => {
    givenOcrResult({ store: "X", date: "2024-01-01", total: "1.00", confidence: 0.8, rawText: "x" });
    mockApplyOcrToForm.mockReturnValue({});

    const { state, reset, processReceipt } = useGoogleOCR();
    await processReceipt(makeFile(), {});
    expect(state.value.status).toBe("done");

    reset();
    expect(state.value.status).toBe("idle");
    expect(state.value.progress).toBe(0);
  });
});

describe("useGoogleOCR — reliability", () => {
  it("preserves uploaded attachment IDs when AI OCR fails (no Tesseract fallback)", async () => {
    givenOcrRejection(new Error("rate limited"));
    const { state, processReceipt } = useGoogleOCR();
    await processReceipt(makeFile(), {});
    expect(state.value.status).toBe("error");
    expect(state.value.progress).toBe(0);
    expect(state.value.error).toBe("rate limited");
    expect(state.value.result?.storageIds).toEqual(["st_1"]);
  });

  it("ignores a stale OCR run that finishes after a newer run", async () => {
    let resolveFirst: ((value: unknown) => void) | undefined;
    const first = new Promise((resolve) => { resolveFirst = resolve; });
    let ocrCalls = 0;
    mockClient.action.mockImplementation((fn) => {
      if (fn._name === "uploadReceipt") return Promise.resolve({ storageId: "st_1" });
      ocrCalls++;
      if (ocrCalls === 1) return first;
      return Promise.resolve({ store: "NEW", total: "20", confidence: 90 });
    });

    const { state, processReceipt } = useGoogleOCR();
    const runA = processReceipt(makeFile("a.jpg"), {});
    await vi.waitFor(() => expect(ocrCalls).toBe(1));
    await processReceipt(makeFile("b.jpg"), {});
    resolveFirst!({ store: "OLD", total: "10", confidence: 90 });
    await runA;
    expect(state.value.result?.store).toBe("NEW");
    expect(state.value.result?.total).toBe("20");
  });

  it("processes every photo online via OpenRouter when offline fallback is removed", async () => {
    const ocrResult = { store: "STORE A", date: "2024-01-01", total: "3.00", confidence: 83, rawText: "STORE A\nTotal $3.00", lineItems: [], source: "openrouter" };
    givenOcrResult(ocrResult);

    const { state, processReceipt } = useGoogleOCR();
    const outcome = await processReceipt([makeFile("a.jpg"), makeFile("b.jpg")], {});
    expect(state.value.status).toBe("done");
    expect(outcome.result?.source).toBe("openrouter");
    expect(outcome.result?.store).toBe("STORE A");
    expect(state.value.result?.confidence).toBe(83);
  });
});
