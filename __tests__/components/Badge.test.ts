/**
 * @vitest-env happy-dom
 */
import { describe, it, expect } from "vitest";
import { mount } from "@vue/test-utils";
import Badge from "../../app/components/Badge.vue";

describe("Badge.vue", () => {
  it("renders label from prop", () => {
    const wrapper = mount(Badge, { props: { label: "Active", variant: "ok" } });
    expect(wrapper.text()).toContain("Active");
  });

  it("renders slot content when no label", () => {
    const wrapper = mount(Badge, {
      props: { variant: "ok" },
      slots: { default: "Custom" },
    });
    expect(wrapper.text()).toContain("Custom");
  });

  it("applies success variant class for ok", () => {
    const wrapper = mount(Badge, { props: { label: "Yes", variant: "ok" } });
    expect(wrapper.classes()).toContain("hhb-badge--success");
  });

  it("applies warning variant class for warn", () => {
    const wrapper = mount(Badge, { props: { label: "Warning", variant: "warn" } });
    expect(wrapper.classes()).toContain("hhb-badge--warning");
  });

  it("applies muted variant class by default", () => {
    const wrapper = mount(Badge, { props: { label: "Off" } });
    expect(wrapper.classes()).toContain("hhb-badge--default");
  });

  it("applies info variant class", () => {
    const wrapper = mount(Badge, { props: { label: "Info", variant: "info" } });
    expect(wrapper.classes()).toContain("hhb-badge--info");
  });

  it("applies primary variant class", () => {
    const wrapper = mount(Badge, { props: { label: "Pro", variant: "primary" } });
    expect(wrapper.classes()).toContain("hhb-badge--primary");
  });
});
