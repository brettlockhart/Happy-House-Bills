/**
 * @vitest-env happy-dom
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { mount, flushPromises } from "@vue/test-utils";
import Modal from "../../app/components/Modal.vue";

const teleportsStub = { stubs: { Teleport: { template: '<div><slot /></div>' } } };

function mountModal(slots: Record<string, string> = {}) {
  return mount(Modal, {
    props: { isOpen: true, title: "Test" },
    slots: {
      default: '<button class="btn-a">A</button><button class="btn-b">B</button>',
      ...slots,
    },
    global: teleportsStub,
  });
}

interface ModalVM {
  handleKeydown: (e: KeyboardEvent) => void;
  handleBackdrop: () => void;
  trapFocus: (e: KeyboardEvent) => void;
  getFocusables: () => HTMLElement[];
}

function getVM(wrapper: ReturnType<typeof mount>) {
  return wrapper.vm as unknown as ModalVM;
}

function mockActiveElement(element: HTMLElement | null) {
  Object.defineProperty(document, "activeElement", {
    configurable: true,
    get: () => element,
  });
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("Modal.vue", () => {
  it("does not render when isOpen is false", () => {
    const wrapper = mount(Modal, {
      props: { isOpen: false, title: "Test" },
      global: teleportsStub,
    });
    expect(wrapper.find(".hhb-modal").exists()).toBe(false);
  });

  it("renders when isOpen is true", () => {
    const wrapper = mount(Modal, {
      props: { isOpen: true, title: "Test" },
      global: teleportsStub,
    });
    expect(wrapper.find(".hhb-modal").exists()).toBe(true);
  });

  it("renders title in header", () => {
    const wrapper = mount(Modal, {
      props: { isOpen: true, title: "My Dialog" },
      global: teleportsStub,
    });
    expect(wrapper.find(".hhb-modal-title").text()).toBe("My Dialog");
  });

  it("uses ariaLabel prop for aria-label attribute", () => {
    const wrapper = mount(Modal, {
      props: { isOpen: true, title: "Edit", ariaLabel: "Edit subscription status" },
      global: teleportsStub,
    });
    expect(wrapper.find(".hhb-modal").attributes("aria-label")).toBe("Edit subscription status");
  });

  it("falls back to title for aria-label", () => {
    const wrapper = mount(Modal, {
      props: { isOpen: true, title: "Edit Subscription" },
      global: teleportsStub,
    });
    expect(wrapper.find(".hhb-modal").attributes("aria-label")).toBe("Edit Subscription");
  });

  it("emits close when close button clicked", async () => {
    const wrapper = mount(Modal, {
      props: { isOpen: true, title: "Test" },
      global: teleportsStub,
    });
    (wrapper.find(".hhb-modal__close").element as HTMLElement).click();
    expect(wrapper.emitted("close")).toBeTruthy();
  });

  it("renders default slot content", () => {
    const wrapper = mount(Modal, {
      props: { isOpen: true, title: "Test" },
      slots: { default: "<p>Body content</p>" },
      global: teleportsStub,
    });
    expect(wrapper.find(".hhb-modal__body").text()).toContain("Body content");
  });

  it("renders footer slot content", () => {
    const wrapper = mount(Modal, {
      props: { isOpen: true, title: "Test" },
      slots: { footer: '<button class="custom-action">Save</button>' },
      global: teleportsStub,
    });
    expect(wrapper.find(".hhb-modal__footer .custom-action").exists()).toBe(true);
  });

  it("has role=dialog and aria-modal=true", () => {
    const wrapper = mount(Modal, {
      props: { isOpen: true, title: "Test" },
      global: teleportsStub,
    });
    expect(wrapper.find(".hhb-modal").attributes("role")).toBe("dialog");
    expect(wrapper.find(".hhb-modal").attributes("aria-modal")).toBe("true");
  });

  it("applies maxWidth style", () => {
    const wrapper = mount(Modal, {
      props: { isOpen: true, title: "Test", maxWidth: "40rem" },
      global: teleportsStub,
    });
    expect(wrapper.find(".hhb-modal").attributes("style")).toContain("40rem");
  });

  it("has tabindex=-1 on panel for focus fallback", () => {
    const wrapper = mount(Modal, {
      props: { isOpen: true, title: "Test" },
      slots: { default: "<p>No focusable</p>" },
      global: teleportsStub,
    });
    expect(wrapper.find(".hhb-modal").attributes("tabindex")).toBe("-1");
  });
});

describe("Modal.vue — close interactions", () => {
  it("emits close when Escape key is pressed via handleKeydown", async () => {
    const wrapper = mountModal();
    await flushPromises();
    getVM(wrapper).handleKeydown(new KeyboardEvent("keydown", { key: "Escape" }));
    expect(wrapper.emitted("close")).toBeTruthy();
  });

  it("does not emit close for non-Escape key via handleKeydown", async () => {
    const wrapper = mountModal();
    await flushPromises();
    getVM(wrapper).handleKeydown(new KeyboardEvent("keydown", { key: "ArrowDown" }));
    expect(wrapper.emitted("close")).toBeFalsy();
  });

  it("emits close when backdrop is clicked", async () => {
    const wrapper = mountModal();
    await flushPromises();
    (wrapper.find(".hhb-modal-overlay").element as HTMLElement).click();
    expect(wrapper.emitted("close")).toBeTruthy();
  });

  it("does not emit close on backdrop when closeOnBackdrop is false", async () => {
    const wrapper = mount(Modal, {
      props: { isOpen: true, title: "Test", closeOnBackdrop: false },
      slots: { default: "<p>Content</p>" },
      global: teleportsStub,
    });
    await flushPromises();
    (wrapper.find(".hhb-modal-overlay").element as HTMLElement).click();
    expect(wrapper.emitted("close")).toBeFalsy();
  });

  it("handleBackdrop emits close by default", async () => {
    const wrapper = mountModal();
    await flushPromises();
    getVM(wrapper).handleBackdrop();
    expect(wrapper.emitted("close")).toBeTruthy();
  });

  it("handleBackdrop does not emit close when closeOnBackdrop is false", async () => {
    const wrapper = mount(Modal, {
      props: { isOpen: true, title: "Test", closeOnBackdrop: false },
      slots: { default: "<p>Content</p>" },
      global: teleportsStub,
    });
    await flushPromises();
    getVM(wrapper).handleBackdrop();
    expect(wrapper.emitted("close")).toBeFalsy();
  });
});

describe("Modal.vue — focus trap", () => {
  it("wraps focus from last to first on Tab when last element is active", async () => {
    const wrapper = mountModal();
    await flushPromises();
    const vm = getVM(wrapper);
    const focusables = vm.getFocusables();
    expect(focusables.length).toBe(3);
    const firstBtn = focusables[0];
    const lastBtn = focusables[2];
    mockActiveElement(lastBtn);
    const focusSpy = vi.spyOn(firstBtn, "focus");
    vm.handleKeydown(new KeyboardEvent("keydown", { key: "Tab" }));
    expect(focusSpy).toHaveBeenCalled();
  });

  it("wraps focus from first to last on Shift+Tab when first element is active", async () => {
    const wrapper = mountModal();
    await flushPromises();
    const vm = getVM(wrapper);
    const focusables = vm.getFocusables();
    const firstBtn = focusables[0];
    const lastBtn = focusables[2];
    mockActiveElement(firstBtn);
    const focusSpy = vi.spyOn(lastBtn, "focus");
    vm.handleKeydown(new KeyboardEvent("keydown", { key: "Tab", shiftKey: true }));
    expect(focusSpy).toHaveBeenCalled();
  });

  it("does not wrap focus when Tab on a middle element", async () => {
    const wrapper = mount(Modal, {
      props: { isOpen: true, title: "Test" },
      slots: { default: '<button class="btn-a">A</button><button class="btn-b">B</button><button class="btn-c">C</button>' },
      global: teleportsStub,
    });
    await flushPromises();
    const middleBtn = wrapper.find(".btn-b").element as HTMLElement;
    const firstBtn = wrapper.find(".btn-a").element as HTMLElement;
    const lastBtn = wrapper.find(".btn-c").element as HTMLElement;
    mockActiveElement(middleBtn);
    const firstFocusSpy = vi.spyOn(firstBtn, "focus");
    const lastFocusSpy = vi.spyOn(lastBtn, "focus");
    getVM(wrapper).handleKeydown(new KeyboardEvent("keydown", { key: "Tab" }));
    expect(firstFocusSpy).not.toHaveBeenCalled();
    expect(lastFocusSpy).not.toHaveBeenCalled();
  });

  it("does not wrap on non-Tab keys", async () => {
    const wrapper = mountModal();
    await flushPromises();
    const firstBtn = wrapper.find(".btn-a").element as HTMLElement;
    const lastBtn = wrapper.find(".btn-b").element as HTMLElement;
    const firstFocusSpy = vi.spyOn(firstBtn, "focus");
    const lastFocusSpy = vi.spyOn(lastBtn, "focus");
    getVM(wrapper).handleKeydown(new KeyboardEvent("keydown", { key: "ArrowDown" }));
    expect(firstFocusSpy).not.toHaveBeenCalled();
    expect(lastFocusSpy).not.toHaveBeenCalled();
  });
});

describe("Modal.vue — scroll lock", () => {
  let mockBody: { style: { overflow: string } };
  let originalBody: unknown;

  beforeEach(() => {
    mockBody = { style: { overflow: "" } };
    originalBody = (document as unknown as { body?: unknown }).body;
    Object.defineProperty(document, "body", {
      configurable: true,
      writable: true,
      value: mockBody,
    });
  });

  afterEach(() => {
    Object.defineProperty(document, "body", {
      configurable: true,
      writable: true,
      value: originalBody,
    });
  });

  it("locks body scroll when opened", async () => {
    const wrapper = mount(Modal, {
      props: { isOpen: false, title: "Test" },
      slots: { default: "<p>Content</p>" },
      global: teleportsStub,
    });
    await flushPromises();
    expect(mockBody.style.overflow).toBe("");
    await wrapper.setProps({ isOpen: true });
    await flushPromises();
    expect(mockBody.style.overflow).toBe("hidden");
  });

  it("unlocks body scroll when closed", async () => {
    const wrapper = mount(Modal, {
      props: { isOpen: false, title: "Test" },
      slots: { default: "<p>Content</p>" },
      global: teleportsStub,
    });
    await wrapper.setProps({ isOpen: true });
    await flushPromises();
    expect(mockBody.style.overflow).toBe("hidden");
    await wrapper.setProps({ isOpen: false });
    await flushPromises();
    expect(mockBody.style.overflow).toBe("");
  });

  it("unlocks body scroll on unmount", async () => {
    const wrapper = mount(Modal, {
      props: { isOpen: false, title: "Test" },
      slots: { default: "<p>Content</p>" },
      global: teleportsStub,
    });
    await wrapper.setProps({ isOpen: true });
    await flushPromises();
    expect(mockBody.style.overflow).toBe("hidden");
    wrapper.unmount();
    await flushPromises();
    expect(mockBody.style.overflow).toBe("");
  });
});
