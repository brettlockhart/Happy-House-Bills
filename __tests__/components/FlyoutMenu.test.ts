/**
 * @vitest-env happy-dom
 */
import { h } from "vue";
import { describe, it, expect } from "vitest";
import { mount, flushPromises } from "@vue/test-utils";
import FlyoutMenu from "../../app/components/FlyoutMenu.vue";

function mountMenu(extraProps: Record<string, unknown> = {}) {
  return mount(FlyoutMenu, {
    props: { open: false, role: "menu", ...extraProps },
    slots: {
      trigger: () => h("button", { class: "trigger" }, "Open"),
      default: () => [
        h("button", { role: "menuitem", class: "item" }, "One"),
        h("button", { role: "menuitem", class: "item" }, "Two"),
      ],
    },
  });
}

describe("FlyoutMenu.vue", () => {
  it("emits update:open true when the trigger is clicked", async () => {
    const wrapper = mountMenu();
    (wrapper.find(".trigger").element as HTMLElement).click();
    await flushPromises();
    expect(wrapper.emitted("update:open")?.[0]).toEqual([true]);
  });

  it("emits update:open false when the trigger is clicked while open", async () => {
    const wrapper = mountMenu({ open: true });
    await flushPromises();
    (wrapper.find(".trigger").element as HTMLElement).click();
    await flushPromises();
    expect(wrapper.emitted("update:open")?.at(-1)).toEqual([false]);
  });

  it("renders the panel with its role and menu items when open", async () => {
    const wrapper = mountMenu({ open: true });
    await flushPromises();
    const panel = wrapper.find(".hhb-flyout");
    expect(panel.exists()).toBe(true);
    expect(panel.attributes("role")).toBe("menu");
    expect(panel.findAll('[role="menuitem"]').length).toBe(2);
  });

  it("emits update:open false when a menu item is clicked", async () => {
    const wrapper = mountMenu({ open: true });
    await flushPromises();
    (wrapper.find('[role="menuitem"]').element as HTMLElement).click();
    await flushPromises();
    expect(wrapper.emitted("update:open")?.at(-1)).toEqual([false]);
  });

  it("does not close dialog panels when content is clicked", async () => {
    const dialog = mount(FlyoutMenu, {
      props: { open: true, role: "dialog" },
      slots: {
        trigger: () => h("button", { class: "dialog-trigger" }, "Open"),
        default: () => h("button", { class: "dialog-content" }, "Content"),
      },
    });
    await flushPromises();
    (dialog.find(".dialog-content").element as HTMLElement).click();
    await flushPromises();
    expect(dialog.emitted("update:open")).toBeUndefined();
  });
});
