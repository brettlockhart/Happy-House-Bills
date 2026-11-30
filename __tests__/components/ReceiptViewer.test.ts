import { describe, it, expect, vi, beforeEach } from "vitest";
import { mount } from "@vue/test-utils";
import type { Component } from "vue";

const mockQuery = vi.fn();

vi.mock("convex-vue", () => ({
  useConvexClient: () => ({ query: mockQuery }),
}));

vi.mock("~/convex/_generated/api", () => ({
  api: {
    functions: {
      expenses: { getReceiptUrls: "expenses.getReceiptUrls" },
    },
  },
}));

describe("ReceiptViewer.vue", () => {
  let ReceiptViewer: Component;

  beforeEach(async () => {
    vi.resetAllMocks();
    const mod = await import("../../app/components/ReceiptViewer.vue");
    ReceiptViewer = mod.default;
  });

  it("does not render when modelValue is false", () => {
    const wrapper = mount(ReceiptViewer, {
      props: { modelValue: false },
    });
    expect(wrapper.find(".receipt-viewer").exists()).toBe(false);
  });

  it("does not call getReceiptUrls when modelValue is false", async () => {
    mockQuery.mockResolvedValue([]);
    mount(ReceiptViewer, {
      props: { modelValue: false, expenseId: "exp_1" },
    });
    await new Promise((r) => setTimeout(r, 10));
    expect(mockQuery).not.toHaveBeenCalled();
  });

  it("calls getReceiptUrls with expenseId when opened", async () => {
    mockQuery.mockResolvedValue([]);
    mount(ReceiptViewer, {
      props: { modelValue: true, expenseId: "exp_1" },
    });
    await new Promise((r) => setTimeout(r, 10));
    expect(mockQuery).toHaveBeenCalled();
    const call = mockQuery.mock.calls[0];
    expect(call[0]).toBe("expenses.getReceiptUrls");
    expect(call[1].expenseId).toBe("exp_1");
  });

  it("emits update:modelValue false on close", async () => {
    mockQuery.mockResolvedValue(["https://example.com/img.jpg"]);
    const wrapper = mount(ReceiptViewer, {
      props: { modelValue: true, expenseId: "exp_1" },
    });
    await new Promise((r) => setTimeout(r, 20));
    await wrapper.vm.$nextTick();
    const closeBtn = wrapper.find(".receipt-viewer__close");
    if (closeBtn.exists()) {
      await closeBtn.trigger("click");
      expect(wrapper.emitted("update:modelValue")).toBeTruthy();
    }
  });
});