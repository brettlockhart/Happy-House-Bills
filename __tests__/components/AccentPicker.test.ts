
import { describe, it, expect } from "vitest";
import { mount } from "@vue/test-utils";
import AccentPicker from "../../app/components/AccentPicker.vue";

describe("AccentPicker", () => {
  it("shows ten presets with Watermelon first and selected by default", () => {
    const wrapper = mount(AccentPicker, { props: { modelValue: null } });
    const presets = wrapper.findAll(".accent-picker__preset");
    expect(presets).toHaveLength(10);
    expect(presets[0]!.text()).toContain("Watermelon");
    expect(presets[0]!.attributes("aria-pressed")).toBe("true");
    expect(wrapper.find(".accent-picker__inherit").exists()).toBe(false);
  });

  it("selects a preset and emits its hex colour", async () => {
    const wrapper = mount(AccentPicker, { props: { modelValue: null } });
    const preset = wrapper.find('button[aria-label="Ocean"]');
    preset.element.dispatchEvent(new Event("click", { bubbles: true, cancelable: true }));
    expect(wrapper.emitted("update:modelValue")?.[0]).toEqual(["#2563EB"]);
  });

  it("clears the accent when choosing the inherit option for personal accents", async () => {
    const wrapper = mount(AccentPicker, {
      props: { modelValue: "#15803D", inheritLabel: "Use group accent" },
    });
    const inherit = wrapper.find(".accent-picker__inherit");
    expect(inherit.text()).toContain("Use group accent");
    inherit.element.dispatchEvent(new Event("click", { bubbles: true, cancelable: true }));
    expect(wrapper.emitted("update:modelValue")?.[0]).toEqual([null]);
  });

  it("applies a custom colour, shows an editable swatch named by hex and saves edits", async () => {
    const wrapper = mount(AccentPicker, { props: { modelValue: null } });
    const hex = wrapper.find(".accent-picker__hex");
    (hex.element as HTMLInputElement).value = "#123456";
    hex.element.dispatchEvent(new Event("input", { bubbles: true }));
    await wrapper.vm.$nextTick();
    const apply = wrapper.findAll("button").find((button) => button.text().trim() === "Apply")!;
    apply.element.dispatchEvent(new Event("click", { bubbles: true, cancelable: true }));
    await wrapper.vm.$nextTick();
    expect(wrapper.emitted("update")?.at(-1)?.[0]).toEqual({
      color: "#123456",
      name: "#123456",
      customColor: "#123456",
      customName: "#123456",
    });

    await wrapper.setProps({ modelValue: "#123456", accentName: "#123456" });
    const swatch = wrapper.find(".accent-picker__custom-swatch");
    expect(swatch.exists()).toBe(true);
    expect(swatch.text()).toContain("#123456");
    await wrapper.setProps({ accentName: "Client work" });
    expect(swatch.text()).toContain("Client work");
    expect(swatch.text()).not.toContain("#123456");
    swatch.element.dispatchEvent(new Event("click", { bubbles: true, cancelable: true }));
    await wrapper.vm.$nextTick();
    const nameInput = wrapper.find(".accent-picker__name-input");
    (nameInput.element as HTMLInputElement).value = "Client work";
    nameInput.element.dispatchEvent(new Event("input", { bubbles: true }));
    await wrapper.vm.$nextTick();
    const save = wrapper.findAll("button").find((button) => button.text().trim() === "Save")!;
    save.element.dispatchEvent(new Event("click", { bubbles: true, cancelable: true }));
    await wrapper.vm.$nextTick();
    expect(wrapper.emitted("update")?.at(-1)?.[0]).toEqual({
      color: "#123456",
      name: "Client work",
      customColor: "#123456",
      customName: "Client work",
    });
  });

  it("keeps the saved custom swatch visible and clickable while a preset is selected", async () => {
    const wrapper = mount(AccentPicker, {
      props: {
        modelValue: "#2563EB",
        customAccentColor: "#123456",
        customAccentName: "Client work",
      },
    });
    const swatch = wrapper.find(".accent-picker__custom-swatch");
    expect(swatch.exists()).toBe(true);
    expect(swatch.text()).toContain("Client work");
    swatch.element.dispatchEvent(new Event("click", { bubbles: true, cancelable: true }));
    await wrapper.vm.$nextTick();
    expect(wrapper.emitted("update")?.at(-1)?.[0]).toEqual({
      color: "#123456",
      name: "Client work",
      customColor: "#123456",
      customName: "Client work",
    });

    const ocean = wrapper.find('button[aria-label="Ocean"]');
    ocean.element.dispatchEvent(new Event("click", { bubbles: true, cancelable: true }));
    await wrapper.vm.$nextTick();
    expect(wrapper.emitted("update")?.at(-1)?.[0]).toMatchObject({
      color: "#2563EB",
      name: null,
      customColor: "#123456",
      customName: "Client work",
    });
  });

  it("reveals four square shade suggestions from an icon with refresh, dismiss and confirm controls", async () => {
    const wrapper = mount(AccentPicker, { props: { modelValue: "#FFFF00" } });
    expect(wrapper.find(".accent-picker__offer").exists()).toBe(false);
    const trigger = wrapper.find(".accent-picker__custom-swatch-row .accent-picker__offer-trigger");
    expect(trigger.exists()).toBe(true);
    expect(trigger.text()).toBe("!");
    trigger.element.dispatchEvent(new Event("click", { bubbles: true, cancelable: true }));
    await wrapper.vm.$nextTick();
    const suggestions = wrapper.findAll(".accent-picker__suggestion-swatch");
    expect(suggestions.length).toBe(4);
    expect(wrapper.find(".accent-picker__offer").exists()).toBe(true);
    expect(wrapper.text()).toContain("For easier reading");

    const firstBefore = suggestions.map((item) => item.attributes("title"));
    const refresh = wrapper.find('button[aria-label="Show different shade suggestions"]');
    refresh.element.dispatchEvent(new Event("click", { bubbles: true, cancelable: true }));
    await wrapper.vm.$nextTick();
    const firstAfter = wrapper.findAll(".accent-picker__suggestion-swatch").map((item) => item.attributes("title"));
    expect(firstAfter).not.toEqual(firstBefore);

    const suggestion = wrapper.findAll(".accent-picker__suggestion-swatch")[0]!;
    suggestion.element.dispatchEvent(new Event("click", { bubbles: true, cancelable: true }));
    await wrapper.vm.$nextTick();
    expect(wrapper.emitted("update")).toBeUndefined();
    const selected = wrapper.find(".accent-picker__suggestion-selected");
    expect(selected.exists()).toBe(true);
    const hex = suggestion.attributes("title");
    expect(selected.text()).toContain(hex);
    selected.find("button").element.dispatchEvent(new Event("click", { bubbles: true, cancelable: true }));
    await wrapper.vm.$nextTick();
    expect(wrapper.emitted("update")?.at(-1)?.[0]).toMatchObject({ color: hex });

    const dismiss = wrapper.find('button[aria-label="Keep my colour and dismiss suggestions"]');
    dismiss.element.dispatchEvent(new Event("click", { bubbles: true, cancelable: true }));
    await wrapper.vm.$nextTick();
    expect(wrapper.find(".accent-picker__offer").exists()).toBe(false);
    expect(wrapper.find(".accent-picker__offer-trigger").exists()).toBe(false);
  });

  it("marks an invalid custom hex and disables Apply", async () => {
    const wrapper = mount(AccentPicker, { props: { modelValue: null } });
    const input = wrapper.find(".accent-picker__hex");
    (input.element as HTMLInputElement).value = "nope";
    input.element.dispatchEvent(new Event("input"));
    await wrapper.vm.$nextTick();
    expect(wrapper.text()).toContain("6-digit hex colour");
    const apply = wrapper.findAll("button").find((button) => button.text().trim() === "Apply");
    expect((apply?.element as HTMLButtonElement).disabled).toBe(true);
  });
});
