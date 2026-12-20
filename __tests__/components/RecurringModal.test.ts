/**
 * @vitest-env happy-dom
 */
import { describe, it, expect, vi } from "vitest";
import { mount, type VueWrapper } from "@vue/test-utils";
import RecurringModal from "../../app/components/RecurringModal.vue";

vi.mock("~/composables/useAdvancedFeatures", async () => {
  const { ref } = await import("vue");
  return {
    useCategories: () => ({
      data: ref([{ _id: "cat-1", name: "Bills", color: "#4F46E5", deletedAt: undefined }]),
    }),
  };
});

vi.mock("~/composables/useModalFocus", () => ({
  useModalFocus: () => ({ handleKeydown: vi.fn() }),
}));

function setValue(wrapper: VueWrapper, selector: string, value: string, eventName = "input") {
  const el = wrapper.find(selector).element as HTMLInputElement | HTMLSelectElement;
  el.value = value;
  el.dispatchEvent(new Event(eventName, { bubbles: true }));
}

describe("RecurringModal.vue", () => {
  it("emits a trimmed recurring payload on submit", async () => {
    const wrapper = mount(RecurringModal, {
      props: { isOpen: true },
    });
    setValue(wrapper, "#recurring-name", "  Rent  ");
    setValue(wrapper, "#recurring-amount", "1200");
    setValue(wrapper, "#recurring-next-due", "2026-01-15");
    setValue(wrapper, "#recurring-store", " Landlord ");
    wrapper.find("form").element.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    await Promise.resolve();

    const emitted = wrapper.emitted("save");
    expect(emitted).toBeTruthy();
    expect(emitted?.[0]?.[0]).toMatchObject({
      name: "Rent",
      amount: 1200,
      category: "Bills",
      frequency: "monthly",
      nextDue: "2026-01-15",
      store: "Landlord",
    });
  });

  it("does not emit when the name is only whitespace", async () => {
    const wrapper = mount(RecurringModal, {
      props: { isOpen: true },
    });
    setValue(wrapper, "#recurring-name", "   ");
    setValue(wrapper, "#recurring-amount", "1200");
    wrapper.find("form").element.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    await Promise.resolve();
    expect(wrapper.emitted("save")).toBeUndefined();
  });
});
