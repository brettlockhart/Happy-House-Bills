/**
 * @vitest-env happy-dom
 */
import { ref } from "vue";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { mount } from "@vue/test-utils";

import AddExpenseModal from "../../app/components/AddExpenseModal.vue";

const mockProcessReceipt = vi.hoisted(() => vi.fn());
const mockUploadPending = vi.hoisted(() => vi.fn().mockResolvedValue({ storageIds: [] }));
const mockResetOcr = vi.hoisted(() => vi.fn());
const mockOcrState = ref({ status: "idle", progress: 0, result: undefined, error: undefined });

vi.mock("~/composables/useGoogleOCR", () => ({
  useGoogleOCR: () => ({
    state: mockOcrState,
    processReceipt: mockProcessReceipt,
    uploadPending: mockUploadPending,
    reset: mockResetOcr,
  }),
}));

vi.mock("~/composables/useAdvancedFeatures", () => ({
  useCategories: () => ({
    data: ref([]),
    isLoading: { value: false },
    createCategory: vi.fn(),
    updateCategory: vi.fn(),
    deleteCategory: vi.fn(),
  }),
}));

vi.mock("~/utils/formatting", () => ({
  formatCurrency: (amount: number) => `$${amount.toFixed(2)}`,
}));

vi.mock("~/composables/useDateFormat", () => ({
  isValidReceiptDate: vi.fn(() => ({ valid: true })),
  isAmbiguousDate: vi.fn(() => false),
  formatDatePreference: vi.fn(() => "25 Dec 2025"),
  dateFormat: { value: "dd mmm yyyy" },
}));

vi.mock("convex-vue", () => ({
  useConvexClient: () => ({ mutation: vi.fn() }),
  useConvexMutation: () => ({
    mutate: vi.fn().mockResolvedValue({ id: "new_expense" }),
    isPending: { value: false },
    error: { value: null },
  }),
  useConvexQuery: () => ({
    data: { value: undefined },
    isPending: { value: false },
    error: { value: null },
  }),
}));

vi.mock("~/components/CategoryPicker.vue", () => ({
  default: {
    name: "CategoryPicker",
    props: ["modelValue"],
    emits: ["update:modelValue", "select", "close"],
    template: "<div />",
  },
}));

vi.mock("~~/convex/_generated/api", () => ({
  api: {
    expenses: {
      create: { _name: "create" },
    },
  },
  BalanceResult: {} as never,
  Expense: {} as never,
}));

vi.mock("~~/convex/_generated/dataModel", () => ({
  Doc: {} as never,
  Id: {} as never,
}));

describe("AddExpenseModal.vue", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mockOcrState.value = { status: "idle", progress: 0, result: undefined, error: undefined };
  });

  it("renders nothing when isOpen is false", () => {
    const wrapper = mount(AddExpenseModal, {
      props: { isOpen: false, currentUserId: "user_1" },
    });
    expect(wrapper.find(".hhb-modal-overlay").exists()).toBe(false);
  });

  it("renders when isOpen is true", () => {
    const wrapper = mount(AddExpenseModal, {
      props: { isOpen: true, currentUserId: "user_1" },
    });
    expect(wrapper.find(".hhb-modal-overlay").exists()).toBe(true);
    expect(wrapper.find("h2").text()).toBe("Add Expense");
  });

  it("shows 'Edit Expense' heading when expense prop is provided", () => {
    const wrapper = mount(AddExpenseModal, {
      props: {
        isOpen: true,
        currentUserId: "user_1",
        expense: { _id: "1", amount: 50, date: "2024-01-01", category: "groceries", paidBy: "user_1", status: "pending", enteredBy: "user_1" },
      },
    });
    expect(wrapper.find("h2").text()).toBe("Edit Expense");
  });

  it("emits close when Cancel button clicked", async () => {
    const wrapper = mount(AddExpenseModal, {
      props: { isOpen: true, currentUserId: "user_1" },
    });
    const cancelButton = wrapper.findAll('button[type="button"]').find((b) => b.text() === "Cancel");
    await cancelButton!.element.click();
    expect(wrapper.emitted("close")).toBeTruthy();
    wrapper.unmount();
  });

  it("emits submit with form data and paidBy from currentUserId", async () => {
    const wrapper = mount(AddExpenseModal, {
      props: { isOpen: true, currentUserId: "user_1" },
    });
    const amountInput = wrapper.find('input[type="number"]').element as HTMLInputElement;
    amountInput.value = "100";
    amountInput.dispatchEvent(new Event("input", { bubbles: true }));
    const notesInput = wrapper.find("textarea").element as HTMLTextAreaElement;
    notesInput.value = "Test notes";
    notesInput.dispatchEvent(new Event("input", { bubbles: true }));
    await wrapper.find("form").element.dispatchEvent(new Event("submit", { cancelable: true }));
    expect(wrapper.emitted("submit")).toBeTruthy();
    const submitPayload = wrapper.emitted("submit")![0][0] as Record<string, unknown>;
    expect(submitPayload.amount).toBe(100);
    expect(submitPayload.notes).toBe("Test notes");
    expect(submitPayload.category).toBe("other");
    expect(submitPayload.paidBy).toBe("user_1");
  });

  describe("OCR flow and progress states", () => {
    it("hides OCR status block when status is idle", () => {
      const wrapper = mount(AddExpenseModal, {
        props: { isOpen: true, currentUserId: "user_1" },
      });
      expect(wrapper.find(".ocr-status").exists()).toBe(false);
    });

    it("shows OCR status block with progress text and bar when processing", async () => {
      mockOcrState.value = { status: "processing", progress: 50, result: undefined, error: undefined };
      const wrapper = mount(AddExpenseModal, {
        props: { isOpen: true, currentUserId: "user_1" },
      });
      await wrapper.vm.$nextTick();

      expect(wrapper.find(".ocr-status").exists()).toBe(true);
      expect(wrapper.find(".ocr-progress span").text()).toBe("Running OCR...");
      const progress = wrapper.find("progress");
      expect(progress.exists()).toBe(true);
      expect(progress.element.value).toBe(50);
      expect(progress.element.max).toBe(100);
    });

    it("shows 'OCR complete. Review fields' when status is done", async () => {
      mockOcrState.value = { status: "done", progress: 100, result: { store: "Target" }, error: undefined };
      const wrapper = mount(AddExpenseModal, {
        props: { isOpen: true, currentUserId: "user_1" },
      });
      await wrapper.vm.$nextTick();

      expect(wrapper.find(".ocr-progress span").text()).toBe("OCR complete. Review fields");
    });

    it("shows 'OCR failed' and the error message when status is error", async () => {
      mockOcrState.value = { status: "error", progress: 0, result: undefined, error: "Document AI unavailable" };
      const wrapper = mount(AddExpenseModal, {
        props: { isOpen: true, currentUserId: "user_1" },
      });
      await wrapper.vm.$nextTick();

      expect(wrapper.find(".ocr-progress span").text()).toBe("OCR failed");
      expect(wrapper.find(".ocr-error").text()).toBe("Document AI unavailable");
    });

    it("maps all OCR statuses to the correct status text", async () => {
      const cases: Array<{ status: string; expected: string }> = [
        { status: "preprocessing", expected: "Preprocessing image..." },
        { status: "uploading", expected: "Uploading receipt..." },
        { status: "processing", expected: "Running OCR..." },
        { status: "done", expected: "OCR complete. Review fields" },
        { status: "error", expected: "OCR failed" },
      ];

      for (const { status, expected } of cases) {
        mockOcrState.value = { status: status as "preprocessing" | "uploading" | "processing" | "done" | "error", progress: 0, result: undefined, error: undefined };
        const wrapper = mount(AddExpenseModal, {
          props: { isOpen: true, currentUserId: "user_1" },
        });
        await wrapper.vm.$nextTick();
        expect(wrapper.find(".ocr-progress span").text()).toBe(expected);
        wrapper.unmount();
      }
    });

    it("keeps submit button enabled even while OCR is processing", async () => {
      // OCR is an aid, not a gate: users must always be able to submit manually.
      for (const status of ["processing", "uploading"] as const) {
        mockOcrState.value = { status, progress: 50, result: undefined, error: undefined };
        const wrapper = mount(AddExpenseModal, {
          props: { isOpen: true, currentUserId: "user_1" },
        });
        await wrapper.vm.$nextTick();
        expect(wrapper.find('button[type="submit"]').element.disabled).toBe(false);
        wrapper.unmount();
      }

      mockOcrState.value = { status: "done", progress: 100, result: undefined, error: undefined };
      const wrapper = mount(AddExpenseModal, {
        props: { isOpen: true, currentUserId: "user_1" },
      });
      await wrapper.vm.$nextTick();
      expect(wrapper.find('button[type="submit"]').element.disabled).toBe(false);
    });

    it("disables submit and shows Saving while the parent saves", async () => {
      const wrapper = mount(AddExpenseModal, {
        props: { isOpen: true, currentUserId: "user_1", isSaving: true },
      });
      await wrapper.vm.$nextTick();
      expect(wrapper.find('button[type="submit"]').element.disabled).toBe(true);
      expect(wrapper.find('button[type="submit"]').text()).toBe("Saving…");
    });

    it("does not overwrite user-edited fields when OCR completes", async () => {
      let resolveOcr: ((value: unknown) => void) | undefined;
      mockProcessReceipt.mockReturnValue(new Promise((resolve) => { resolveOcr = resolve; }));
      const wrapper = mount(AddExpenseModal, {
        props: { isOpen: true, currentUserId: "user_1" },
      });
      await wrapper.vm.$nextTick();

      wrapper.findComponent({ name: "ReceiptUploader" }).vm.$emit("change", [new File(["receipt"], "receipt.jpg", { type: "image/jpeg" })]);
      await wrapper.vm.$nextTick();
      const amountInput = wrapper.find('input[type="number"]');
      (amountInput.element as HTMLInputElement).value = "99";
      amountInput.element.dispatchEvent(new Event("input", { bubbles: true }));
      const storeInput = wrapper.find("#exp-store");
      (storeInput.element as HTMLInputElement).value = "Manual Store";
      storeInput.element.dispatchEvent(new Event("input", { bubbles: true }));

      resolveOcr!({ result: { total: "45.99", store: "AI Store", date: "2024-01-01", source: "openrouter", lineItems: [] } });
      await wrapper.vm.$nextTick();
      await Promise.resolve();

      expect((wrapper.find('input[type="number"]').element as HTMLInputElement).value).toBe("99");
      expect((wrapper.find("#exp-store").element as HTMLInputElement).value).toBe("Manual Store");
      expect((wrapper.find('input[type="date"]').element as HTMLInputElement).value).toBe("2024-01-01");
    });
  });

  describe("progressive disclosure", () => {
    const editExpense = {
      id: "exp_1",
      amount: 50,
      date: "2024-01-01",
      category: "groceries",
      notes: "Test note",
      store: "Walmart",
      share: 50,
      isPersonal: false,
    };

    it("collapses Details by default for a new expense", () => {
      const wrapper = mount(AddExpenseModal, {
        props: { isOpen: true, currentUserId: "user_1" },
      });
      expect(wrapper.find(".hhb-details--open").exists()).toBe(false);
      expect(wrapper.find(".hhb-details__toggle").attributes("aria-expanded")).toBe("false");
    });

    it("opens Details by default when editing an existing expense", () => {
      const wrapper = mount(AddExpenseModal, {
        props: { isOpen: true, currentUserId: "user_1", expense: editExpense },
      });
      expect(wrapper.find(".hhb-details--open").exists()).toBe(true);
      expect(wrapper.find(".hhb-details__toggle").attributes("aria-expanded")).toBe("true");
    });

    it("toggles Details open then closed on click, flipping aria-expanded and aria-hidden", async () => {
      const wrapper = mount(AddExpenseModal, {
        props: { isOpen: true, currentUserId: "user_1" },
      });
      const toggle = wrapper.find(".hhb-details__toggle");
      expect(toggle.attributes("aria-expanded")).toBe("false");
      expect(wrapper.find("#hhb-details-panel").attributes("aria-hidden")).toBe("true");

      await toggle.element.click();
      expect(wrapper.find(".hhb-details--open").exists()).toBe(true);
      expect(toggle.attributes("aria-expanded")).toBe("true");
      expect(wrapper.find("#hhb-details-panel").attributes("aria-hidden")).toBe("false");

      await toggle.element.click();
      expect(wrapper.find(".hhb-details--open").exists()).toBe(false);
      expect(toggle.attributes("aria-expanded")).toBe("false");
      expect(wrapper.find("#hhb-details-panel").attributes("aria-hidden")).toBe("true");
    });

    it("links toggle aria-controls to the panel id", () => {
      const wrapper = mount(AddExpenseModal, {
        props: { isOpen: true, currentUserId: "user_1" },
      });
      expect(wrapper.find(".hhb-details__toggle").attributes("aria-controls")).toBe("hhb-details-panel");
      expect(wrapper.find("#hhb-details-panel").exists()).toBe(true);
    });

    it("auto-expands Details when a scan completes with line items", async () => {
      let resolveOcr: ((value: unknown) => void) | undefined;
      mockProcessReceipt.mockReturnValue(new Promise((resolve) => { resolveOcr = resolve; }));
      const wrapper = mount(AddExpenseModal, {
        props: { isOpen: true, currentUserId: "user_1" },
      });
      await wrapper.vm.$nextTick();

      wrapper.findComponent({ name: "ReceiptUploader" }).vm.$emit("change", [new File(["receipt"], "receipt.jpg", { type: "image/jpeg" })]);
      await wrapper.vm.$nextTick();

      resolveOcr!({
        result: {
          total: "12.50",
          source: "openrouter",
          lineItems: [{ description: "Milk", totalPrice: 12.50, quantity: 1, unitPrice: 12.50, categoryHint: "groceries", confidence: 0.9, lowConfidence: false }],
        },
      });
      await wrapper.vm.$nextTick();
      await Promise.resolve();
      await wrapper.vm.$nextTick();

      // Watch fires on ocrState status change — simulate the state machine reaching "done".
      mockOcrState.value = { status: "done", progress: 100, result: undefined, error: undefined };
      await wrapper.vm.$nextTick();
      await Promise.resolve();
      await wrapper.vm.$nextTick();

      expect(wrapper.find(".hhb-details--open").exists()).toBe(true);
      expect(wrapper.find(".hhb-details__toggle").attributes("aria-expanded")).toBe("true");
    });

    it("does not auto-expand after an explicit user close mid-scan", async () => {
      let resolveOcr: ((value: unknown) => void) | undefined;
      mockProcessReceipt.mockReturnValue(new Promise((resolve) => { resolveOcr = resolve; }));
      const wrapper = mount(AddExpenseModal, {
        props: { isOpen: true, currentUserId: "user_1" },
      });
      await wrapper.vm.$nextTick();

      // User opens then closes Details (sets userToggledDetails guard).
      const toggle = wrapper.find(".hhb-details__toggle");
      await toggle.element.click();
      expect(wrapper.find(".hhb-details--open").exists()).toBe(true);
      await toggle.element.click();
      expect(wrapper.find(".hhb-details--open").exists()).toBe(false);

      // Scan completes with line items.
      wrapper.findComponent({ name: "ReceiptUploader" }).vm.$emit("change", [new File(["receipt"], "receipt.jpg", { type: "image/jpeg" })]);
      await wrapper.vm.$nextTick();
      resolveOcr!({
        result: {
          total: "12.50",
          source: "openrouter",
          lineItems: [{ description: "Milk", totalPrice: 12.50, quantity: 1, unitPrice: 12.50, categoryHint: "groceries", confidence: 0.9, lowConfidence: false }],
        },
      });
      await wrapper.vm.$nextTick();
      await Promise.resolve();
      await wrapper.vm.$nextTick();
      mockOcrState.value = { status: "done", progress: 100, result: undefined, error: undefined };
      await wrapper.vm.$nextTick();
      await Promise.resolve();
      await wrapper.vm.$nextTick();

      // Must stay collapsed — userToggledDetails prevents the auto-expand override.
      expect(wrapper.find(".hhb-details--open").exists()).toBe(false);
      expect(wrapper.find(".hhb-details__toggle").attributes("aria-expanded")).toBe("false");
    });

    it("collapses Details on reopen for a new expense (resetForm guard)", async () => {
      // The resetForm guard (`if (!props.expense) detailsOpen = false`) is
      // exercised via the expense watcher, which shares the same reset logic
      // and doesn't require toggling the root v-if (a happy-dom limitation).
      const wrapper = mount(AddExpenseModal, {
        props: { isOpen: true, currentUserId: "user_1" },
      });
      // User opens Details.
      await wrapper.find(".hhb-details__toggle").element.click();
      expect(wrapper.find(".hhb-details--open").exists()).toBe(true);

      // Switching to edit mode opens Details (expense watcher).
      await wrapper.setProps({ expense: editExpense });
      await wrapper.vm.$nextTick();
      expect(wrapper.find(".hhb-details--open").exists()).toBe(true);

      // Switching back to new mode collapses Details (expense watcher else-branch).
      await wrapper.setProps({ expense: undefined });
      await wrapper.vm.$nextTick();
      expect(wrapper.find(".hhb-details--open").exists()).toBe(false);
      expect(wrapper.find(".hhb-details__toggle").attributes("aria-expanded")).toBe("false");
    });

    it("keeps Details open on reopen when editing (resetForm guard)", async () => {
      // Edit mode: the expense watcher sets detailsOpen=true and the
      // resetForm guard (`if (!props.expense)`) prevents collapse.
      const wrapper = mount(AddExpenseModal, {
        props: { isOpen: true, currentUserId: "user_1", expense: editExpense },
      });
      expect(wrapper.find(".hhb-details--open").exists()).toBe(true);

      // Re-trigger the expense watcher with a different expense — should stay open.
      await wrapper.setProps({ expense: { ...editExpense, id: "exp_2", amount: 75 } });
      await wrapper.vm.$nextTick();
      expect(wrapper.find(".hhb-details--open").exists()).toBe(true);
      expect(wrapper.find(".hhb-details__toggle").attributes("aria-expanded")).toBe("true");
    });

    it("resets userToggledDetails guard when expense changes, re-enabling auto-expand", async () => {
      let resolveOcr: ((value: unknown) => void) | undefined;
      mockProcessReceipt.mockReturnValue(new Promise((resolve) => { resolveOcr = resolve; }));
      const wrapper = mount(AddExpenseModal, {
        props: { isOpen: true, currentUserId: "user_1" },
      });
      await wrapper.vm.$nextTick();

      // User toggles Details (sets userToggledDetails guard).
      const toggle = wrapper.find(".hhb-details__toggle");
      await toggle.element.click();
      await toggle.element.click();
      expect(wrapper.find(".hhb-details--open").exists()).toBe(false);

      // Scan completes with line items — must stay collapsed (guard active).
      wrapper.findComponent({ name: "ReceiptUploader" }).vm.$emit("change", [new File(["r"], "r.jpg", { type: "image/jpeg" })]);
      await wrapper.vm.$nextTick();
      resolveOcr!({
        result: {
          total: "12.50", source: "openrouter",
          lineItems: [{ description: "Milk", totalPrice: 12.50, quantity: 1, unitPrice: 12.50, categoryHint: "groceries", confidence: 0.9, lowConfidence: false }],
        },
      });
      await wrapper.vm.$nextTick();
      await Promise.resolve();
      await wrapper.vm.$nextTick();
      mockOcrState.value = { status: "done", progress: 100, result: undefined, error: undefined };
      await wrapper.vm.$nextTick();
      await Promise.resolve();
      await wrapper.vm.$nextTick();
      expect(wrapper.find(".hhb-details--open").exists()).toBe(false);

      // Transition edit → new resets userToggledDetails to false.
      await wrapper.setProps({ expense: editExpense });
      await wrapper.vm.$nextTick();
      await wrapper.setProps({ expense: undefined });
      await wrapper.vm.$nextTick();
      expect(wrapper.find(".hhb-details--open").exists()).toBe(false);

      // A new scan should now auto-expand (guard was reset).
      let resolveOcr2: ((value: unknown) => void) | undefined;
      mockProcessReceipt.mockReturnValue(new Promise((resolve) => { resolveOcr2 = resolve; }));
      wrapper.findComponent({ name: "ReceiptUploader" }).vm.$emit("change", [new File(["r2"], "r2.jpg", { type: "image/jpeg" })]);
      await wrapper.vm.$nextTick();
      resolveOcr2!({
        result: {
          total: "8.00", source: "openrouter",
          lineItems: [{ description: "Bread", totalPrice: 8.00, quantity: 1, unitPrice: 8.00, categoryHint: "groceries", confidence: 0.9, lowConfidence: false }],
        },
      });
      await wrapper.vm.$nextTick();
      await Promise.resolve();
      await wrapper.vm.$nextTick();
      mockOcrState.value = { status: "done", progress: 100, result: undefined, error: undefined };
      await wrapper.vm.$nextTick();
      await Promise.resolve();
      await wrapper.vm.$nextTick();
      expect(wrapper.find(".hhb-details--open").exists()).toBe(true);
    });

    it("collapses Details when switching from edit to new (expense prop cleared)", async () => {
      const wrapper = mount(AddExpenseModal, {
        props: { isOpen: true, currentUserId: "user_1", expense: editExpense },
      });
      expect(wrapper.find(".hhb-details--open").exists()).toBe(true);

      await wrapper.setProps({ expense: undefined });
      await wrapper.vm.$nextTick();

      expect(wrapper.find(".hhb-details--open").exists()).toBe(false);
      expect(wrapper.find(".hhb-details__toggle").attributes("aria-expanded")).toBe("false");
    });

    it("shows the hint and no badge when nothing is auto-filled", () => {
      const wrapper = mount(AddExpenseModal, {
        props: { isOpen: true, currentUserId: "user_1" },
      });
      expect(wrapper.find(".hhb-details__badge").exists()).toBe(false);
      expect(wrapper.find(".hhb-details__hint").exists()).toBe(true);
    });

    it("shows badge with count 1 when only store is auto-filled", async () => {
      let resolveOcr: ((value: unknown) => void) | undefined;
      mockProcessReceipt.mockReturnValue(new Promise((resolve) => { resolveOcr = resolve; }));
      const wrapper = mount(AddExpenseModal, {
        props: { isOpen: true, currentUserId: "user_1" },
      });
      await wrapper.vm.$nextTick();
      wrapper.findComponent({ name: "ReceiptUploader" }).vm.$emit("change", [new File(["r"], "r.jpg", { type: "image/jpeg" })]);
      await wrapper.vm.$nextTick();
      resolveOcr!({ result: { store: "Target", source: "openrouter", lineItems: [] } });
      await wrapper.vm.$nextTick();
      await Promise.resolve();
      await wrapper.vm.$nextTick();

      expect(wrapper.find(".hhb-details__badge").text()).toBe("1 auto-filled");
      expect(wrapper.find(".hhb-details__hint").exists()).toBe(false);
    });

    it("shows badge with count 3 when store, line items, and tax are auto-filled", async () => {
      let resolveOcr: ((value: unknown) => void) | undefined;
      mockProcessReceipt.mockReturnValue(new Promise((resolve) => { resolveOcr = resolve; }));
      const wrapper = mount(AddExpenseModal, {
        props: { isOpen: true, currentUserId: "user_1" },
      });
      await wrapper.vm.$nextTick();
      wrapper.findComponent({ name: "ReceiptUploader" }).vm.$emit("change", [new File(["r"], "r.jpg", { type: "image/jpeg" })]);
      await wrapper.vm.$nextTick();
      resolveOcr!({
        result: {
          store: "Target",
          taxTotal: 2.50,
          source: "openrouter",
          lineItems: [{ description: "Milk", totalPrice: 10, quantity: 1, unitPrice: 10, categoryHint: "groceries", confidence: 0.9, lowConfidence: false }],
        },
      });
      await wrapper.vm.$nextTick();
      await Promise.resolve();
      await wrapper.vm.$nextTick();

      expect(wrapper.find(".hhb-details__badge").text()).toBe("3 auto-filled");
    });

    it("forces count 0 (hint) in edit mode even if fields have values", () => {
      const wrapper = mount(AddExpenseModal, {
        props: { isOpen: true, currentUserId: "user_1", expense: editExpense },
      });
      expect(wrapper.find(".hhb-details__badge").exists()).toBe(false);
      expect(wrapper.find(".hhb-details__hint").exists()).toBe(true);
    });
  });
});
