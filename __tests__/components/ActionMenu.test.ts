/**
 * @vitest-env happy-dom
 */
import { describe, it, expect, vi } from "vitest";
import { mount, flushPromises } from "@vue/test-utils";
import ActionMenu from "../../app/components/ActionMenu.vue";

describe("ActionMenu.vue", () => {
  it("renders trigger button with aria-label", () => {
    const wrapper = mount(ActionMenu, {
      props: { items: [], label: "More actions for alice@example.com" },
    });
    expect(wrapper.find(".action-menu__trigger").attributes("aria-label")).toBe(
      "More actions for alice@example.com",
    );
  });

  it("does not render menu items when closed", () => {
    const wrapper = mount(ActionMenu, {
      props: { items: [{ label: "Delete", action: vi.fn() }] },
    });
    expect(wrapper.find(".action-menu__list").exists()).toBe(false);
  });

  it("opens menu on trigger click", async () => {
    const wrapper = mount(ActionMenu, {
      props: { items: [{ label: "Delete", action: vi.fn() }] },
    });
    (wrapper.find(".action-menu__trigger").element as HTMLElement).click();
    await flushPromises();
    expect(wrapper.find(".action-menu__list").exists()).toBe(true);
    expect(wrapper.findAll(".action-menu__item").length).toBe(1);
  });

  it("triggers item action on click and closes", async () => {
    const action = vi.fn();
    const wrapper = mount(ActionMenu, {
      props: { items: [{ label: "Delete", action }] },
    });
    (wrapper.find(".action-menu__trigger").element as HTMLElement).click();
    await flushPromises();
    (wrapper.find(".action-menu__item").element as HTMLElement).click();
    await flushPromises();
    expect(action).toHaveBeenCalledOnce();
    expect(wrapper.find(".action-menu__list").exists()).toBe(false);
  });

  it("renders aria-label on item buttons", async () => {
    const wrapper = mount(ActionMenu, {
      props: {
        items: [{ label: "Delete", action: vi.fn(), ariaLabel: "Delete user alice@example.com" }],
      },
    });
    (wrapper.find(".action-menu__trigger").element as HTMLElement).click();
    await flushPromises();
    expect(wrapper.find(".action-menu__item").attributes("aria-label")).toBe(
      "Delete user alice@example.com",
    );
  });

  it("applies danger variant class", async () => {
    const wrapper = mount(ActionMenu, {
      props: { items: [{ label: "Delete", action: vi.fn(), variant: "danger" }] },
    });
    (wrapper.find(".action-menu__trigger").element as HTMLElement).click();
    await flushPromises();
    expect(wrapper.find(".action-menu__item--danger").exists()).toBe(true);
  });

  it("disables items when disabled flag is set", async () => {
    const action = vi.fn();
    const wrapper = mount(ActionMenu, {
      props: { items: [{ label: "Delete", action, disabled: true }] },
    });
    (wrapper.find(".action-menu__trigger").element as HTMLElement).click();
    await flushPromises();
    expect(wrapper.find(".action-menu__item--disabled").exists()).toBe(true);
    expect(wrapper.find(".action-menu__item").attributes("disabled")).toBeDefined();
  });

  it("does not trigger action on disabled item", async () => {
    const action = vi.fn();
    const wrapper = mount(ActionMenu, {
      props: { items: [{ label: "Delete", action, disabled: true }] },
    });
    (wrapper.find(".action-menu__trigger").element as HTMLElement).click();
    await flushPromises();
    (wrapper.find(".action-menu__item").element as HTMLElement).click();
    await flushPromises();
    expect(action).not.toHaveBeenCalled();
  });
});
