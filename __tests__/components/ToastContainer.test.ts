/**
 * @vitest-env happy-dom
 */
import { describe, it, expect, beforeEach } from "vitest";
import { mount, flushPromises } from "@vue/test-utils";
import { useToast } from "../../app/composables/useToast";
import ToastContainer from "../../app/components/ToastContainer.vue";

describe("ToastContainer.vue", () => {
  beforeEach(() => {
    const { clear } = useToast();
    clear();
  });

  it("renders no toasts when empty", () => {
    const wrapper = mount(ToastContainer, {
      global: { stubs: { Teleport: { template: '<div><slot /></div>' } } },
    });
    expect(wrapper.findAll(".toast")).toHaveLength(0);
  });

  it("renders toast when added", async () => {
    const { notify } = useToast();
    notify("Hello", "success");
    const wrapper = mount(ToastContainer, {
      global: { stubs: { Teleport: { template: '<div><slot /></div>' } } },
    });
    expect(wrapper.findAll(".toast")).toHaveLength(1);
    expect(wrapper.find(".toast__message").text()).toBe("Hello");
  });

  it("applies success variant class", async () => {
    const { notify } = useToast();
    notify("Success", "success");
    const wrapper = mount(ToastContainer, {
      global: { stubs: { Teleport: { template: '<div><slot /></div>' } } },
    });
    expect(wrapper.find(".toast--success").exists()).toBe(true);
  });

  it("applies error variant class", async () => {
    const { notify } = useToast();
    notify("Error", "error");
    const wrapper = mount(ToastContainer, {
      global: { stubs: { Teleport: { template: '<div><slot /></div>' } } },
    });
    expect(wrapper.find(".toast--error").exists()).toBe(true);
  });

  it("applies info variant class", async () => {
    const { notify } = useToast();
    notify("Info", "info");
    const wrapper = mount(ToastContainer, {
      global: { stubs: { Teleport: { template: '<div><slot /></div>' } } },
    });
    expect(wrapper.find(".toast--info").exists()).toBe(true);
  });

  it("removes toast on dismiss button click", async () => {
    const { notify } = useToast();
    notify("Dismiss me", "info");
    const wrapper = mount(ToastContainer, {
      global: { stubs: { Teleport: { template: '<div><slot /></div>' } } },
    });
    expect(wrapper.findAll(".toast")).toHaveLength(1);
    (wrapper.find(".toast__close").element as HTMLElement).click();
    await flushPromises();
    expect(wrapper.findAll(".toast")).toHaveLength(0);
  });
});
