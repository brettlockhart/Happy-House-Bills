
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
