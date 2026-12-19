import { describe, it, expect } from "vitest";
import { computeFlyoutPosition } from "../../app/utils/flyoutPosition";

const base = {
  panelWidth: 260,
  panelHeight: 200,
  viewportWidth: 1200,
  viewportHeight: 800,
  offset: 8,
  margin: 8,
  headerBottom: 56,
};

describe("computeFlyoutPosition", () => {
  it("places a sidebar flyout to the right of the sidebar, top-aligned with the trigger", () => {
    const pos = computeFlyoutPosition({
      ...base,
      placement: "right-start",
      anchor: { left: 20, top: 80, right: 250, bottom: 124, width: 230, height: 44 },
      sidebarRight: 275,
    });
    expect(pos).toEqual({ top: 80, left: 283, maxHeight: 560 });
  });

  it("aligns a bottom-end flyout below the header and right-aligned to the trigger", () => {
    const pos = computeFlyoutPosition({
      ...base,
      panelWidth: 320,
      placement: "bottom-end",
      anchor: { left: 900, top: 6, right: 1180, bottom: 50, width: 280, height: 44 },
    });
    expect(pos.top).toBe(64);
    expect(pos.left).toBe(860);
  });

  it("falls back below the trigger and clamps when there is no room to the right", () => {
    const pos = computeFlyoutPosition({
      ...base,
      viewportWidth: 375,
      viewportHeight: 700,
      placement: "right-start",
      anchor: { left: 12, top: 80, right: 220, bottom: 124, width: 208, height: 44 },
      sidebarRight: 240,
    });
    expect(pos.top).toBe(132);
    expect(pos.left).toBe(12);
    expect(pos.maxHeight).toBe(490);
  });

  it("flips above the trigger when there is not enough space below", () => {
    const pos = computeFlyoutPosition({
      ...base,
      panelWidth: 200,
      placement: "bottom-end",
      anchor: { left: 200, top: 600, right: 400, bottom: 640, width: 200, height: 40 },
    });
    expect(pos.top).toBe(432);
    expect(pos.left).toBe(200);
    expect(pos.maxHeight).toBe(360);
  });

  it("clamps a wide bottom-end flyout within the viewport", () => {
    const pos = computeFlyoutPosition({
      ...base,
      viewportWidth: 400,
      panelWidth: 320,
      placement: "bottom-end",
      anchor: { left: 20, top: 20, right: 100, bottom: 64, width: 80, height: 44 },
      headerBottom: 0,
    });
    expect(pos.left).toBe(8);
  });
});
