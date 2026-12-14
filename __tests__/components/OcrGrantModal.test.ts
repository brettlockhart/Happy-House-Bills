/**
 * @vitest-env happy-dom
 */
import { describe, it, expect } from "vitest";
import { mount, flushPromises } from "@vue/test-utils";
import OcrGrantModal from "../../app/components/OcrGrantModal.vue";

const stubs = {
  stubs: {
    Teleport: { template: '<div><slot /></div>' },
    Modal: {
      template: '<div v-if="isOpen" class="modal-stub" role="dialog"><slot /><slot name="footer" /></div>',
      props: ["isOpen", "title", "ariaLabel", "maxWidth", "closeOnBackdrop"],
    },
  },
};

function mountGrant(props: Partial<{ isOpen: boolean; email: string }> = {}) {
  return mount(OcrGrantModal, {
    props: { isOpen: true, email: "alice@example.com", ...props },
    global: stubs,
  });
}

function setAmount(wrapper: ReturnType<typeof mountGrant>, value: string) {
  const input = wrapper.find('input[aria-label="Additional scans to grant"]').element as HTMLInputElement;
  input.value = value;
  input.dispatchEvent(new Event("input"));
}

function setReason(wrapper: ReturnType<typeof mountGrant>, value: string) {
  const input = wrapper.find('input[aria-label="Reason for granting scans"]').element as HTMLInputElement;
  input.value = value;
  input.dispatchEvent(new Event("input"));
}

function clickGrant(wrapper: ReturnType<typeof mountGrant>) {
  (wrapper.find('button[aria-label="Grant additional scans"]').element as HTMLElement).click();
}

describe("OcrGrantModal.vue", () => {
  it("renders when isOpen is true", () => {
    const wrapper = mountGrant();
    expect(wrapper.find(".modal-stub").exists()).toBe(true);
  });

  it("does not render when isOpen is false", () => {
    const wrapper = mountGrant({ isOpen: false });
    expect(wrapper.find(".modal-stub").exists()).toBe(false);
  });

  it("displays the user email in the message", () => {
    const wrapper = mountGrant({ email: "bob@example.com" });
    expect(wrapper.find(".ocr-grant-modal__message").text()).toContain("bob@example.com");
  });

  it("renders amount input with aria-label", () => {
    const wrapper = mountGrant();
    const input = wrapper.find('input[aria-label="Additional scans to grant"]');
    expect(input.exists()).toBe(true);
    expect(input.attributes("type")).toBe("number");
  });

  it("renders reason input with aria-label", () => {
    const wrapper = mountGrant();
    const input = wrapper.find('input[aria-label="Reason for granting scans"]');
    expect(input.exists()).toBe(true);
    expect(input.attributes("type")).toBe("text");
  });

  it("renders Grant button with aria-label", () => {
    const wrapper = mountGrant();
    expect(wrapper.find('button[aria-label="Grant additional scans"]').exists()).toBe(true);
  });

  it("renders Cancel button", () => {
    const wrapper = mountGrant();
    expect(wrapper.find(".hhb-btn--secondary").text()).toContain("Cancel");
  });

  it("shows error when amount is null and Grant clicked", async () => {
    const wrapper = mountGrant();
    clickGrant(wrapper);
    await flushPromises();
    expect(wrapper.find(".ocr-grant-modal__error").text()).toContain("positive number");
  });

  it("shows error when amount is zero", async () => {
    const wrapper = mountGrant();
    setAmount(wrapper, "0");
    await flushPromises();
    clickGrant(wrapper);
    await flushPromises();
    expect(wrapper.find(".ocr-grant-modal__error").exists()).toBe(true);
  });

  it("shows error when amount is negative", async () => {
    const wrapper = mountGrant();
    setAmount(wrapper, "-5");
    await flushPromises();
    clickGrant(wrapper);
    await flushPromises();
    expect(wrapper.find(".ocr-grant-modal__error").exists()).toBe(true);
  });

  it("emits grant with floored amount and trimmed reason on valid submit", async () => {
    const wrapper = mountGrant();
    setAmount(wrapper, "100");
    setReason(wrapper, "  Customer support  ");
    await flushPromises();
    clickGrant(wrapper);
    await flushPromises();
    expect(wrapper.emitted("grant")).toBeTruthy();
    expect(wrapper.emitted("grant")![0]).toEqual([100, "Customer support"]);
  });

  it("floors non-integer amount values", async () => {
    const wrapper = mountGrant();
    setAmount(wrapper, "150.7");
    await flushPromises();
    clickGrant(wrapper);
    await flushPromises();
    expect(wrapper.emitted("grant")![0]).toEqual([150, ""]);
  });

  it("emits empty reason when reason is not provided", async () => {
    const wrapper = mountGrant();
    setAmount(wrapper, "50");
    await flushPromises();
    clickGrant(wrapper);
    await flushPromises();
    expect(wrapper.emitted("grant")![0]).toEqual([50, ""]);
  });

  it("does not emit grant when error is present", async () => {
    const wrapper = mountGrant();
    clickGrant(wrapper);
    await flushPromises();
    expect(wrapper.emitted("grant")).toBeFalsy();
    expect(wrapper.find(".ocr-grant-modal__error").exists()).toBe(true);
  });

  it("emits close when Cancel clicked", async () => {
    const wrapper = mountGrant();
    (wrapper.find(".hhb-btn--secondary").element as HTMLElement).click();
    await flushPromises();
    expect(wrapper.emitted("close")).toBeTruthy();
  });
});
