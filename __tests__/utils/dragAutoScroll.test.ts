import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createDragAutoScroller } from "../../app/utils/dragAutoScroll";

interface FakeWindow {
  innerHeight: number;
  scrollBy: ReturnType<typeof vi.fn> | undefined;
}

interface FakeDocument {
  documentElement: { clientHeight: number };
}

describe("createDragAutoScroller", () => {
  let fakeWindow: FakeWindow;
  let fakeDocument: FakeDocument;
  let frames: Map<number, FrameRequestCallback>;
  let nextFrameId: number;
  let requestFrame: ReturnType<typeof vi.fn>;
  let cancelFrame: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    frames = new Map();
    nextFrameId = 1;
    requestFrame = vi.fn((callback: FrameRequestCallback) => {
      const id = nextFrameId;
      nextFrameId += 1;
      frames.set(id, callback);
      return id;
    });
    cancelFrame = vi.fn((id: number) => {
      frames.delete(id);
    });
    fakeWindow = { innerHeight: 800, scrollBy: vi.fn() };
    fakeDocument = { documentElement: { clientHeight: 600 } };
    vi.stubGlobal("window", fakeWindow);
    vi.stubGlobal("document", fakeDocument);
    vi.stubGlobal("requestAnimationFrame", requestFrame);
    vi.stubGlobal("cancelAnimationFrame", cancelFrame);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  function runNextFrame() {
    const next = frames.entries().next();
    if (next.done) return;
    const [id, callback] = next.value;
    frames.delete(id);
    callback(16);
  }

  it("schedules a single frame for repeated updates and scrolls near the top edge", () => {
    const scroller = createDragAutoScroller();

    scroller.update(10);
    scroller.update(10);
    expect(requestFrame).toHaveBeenCalledTimes(1);

    runNextFrame();
    expect(fakeWindow.scrollBy).toHaveBeenCalledWith(0, -16);
    expect(requestFrame).toHaveBeenCalledTimes(2);
  });

  it("scrolls near the bottom edge and calls the onScroll preview callback", () => {
    const onScroll = vi.fn();
    const scroller = createDragAutoScroller({ onScroll });

    scroller.update(790);
    runNextFrame();

    expect(fakeWindow.scrollBy).toHaveBeenCalledWith(0, 16);
    expect(onScroll).toHaveBeenCalledTimes(1);
  });

  it("stops and does not scroll once the pointer returns to the centre", () => {
    const onScroll = vi.fn();
    const scroller = createDragAutoScroller({ onScroll });

    scroller.update(10);
    scroller.update(400);
    runNextFrame();

    expect(fakeWindow.scrollBy).not.toHaveBeenCalled();
    expect(onScroll).not.toHaveBeenCalled();
    expect(frames.size).toBe(0);
  });

  it("cancels a pending frame on stop and ignores late callbacks", () => {
    const onScroll = vi.fn();
    const scroller = createDragAutoScroller({ onScroll });

    scroller.update(10);
    const next = frames.entries().next();
    if (next.done) throw new Error("Expected a scheduled frame");
    const [scheduledId, callback] = next.value;
    scroller.stop();
    scroller.stop();

    expect(cancelFrame).toHaveBeenCalledWith(scheduledId);
    vi.stubGlobal("cancelAnimationFrame", undefined);
    expect(() => scroller.stop()).not.toThrow();
    callback(16);
    expect(fakeWindow.scrollBy).not.toHaveBeenCalled();
    expect(onScroll).not.toHaveBeenCalled();
    expect(frames.size).toBe(0);
  });

  it("stops a pending frame safely when cancelAnimationFrame is unavailable", () => {
    const onScroll = vi.fn();
    const scroller = createDragAutoScroller({ onScroll });
    vi.stubGlobal("cancelAnimationFrame", undefined);

    scroller.update(10);
    expect(frames.size).toBe(1);
    expect(() => scroller.stop()).not.toThrow();
    expect(frames.size).toBe(1);
    runNextFrame();

    expect(fakeWindow.scrollBy).not.toHaveBeenCalled();
    expect(onScroll).not.toHaveBeenCalled();
    expect(frames.size).toBe(0);
  });

  it("falls back to document element height when window height is unavailable", () => {
    fakeWindow.innerHeight = 0;
    fakeDocument.documentElement.clientHeight = 600;
    const scroller = createDragAutoScroller();

    scroller.update(590);
    runNextFrame();

    expect(fakeWindow.scrollBy).toHaveBeenCalledWith(0, 16);
  });

  it("handles missing scrollBy and missing requestAnimationFrame safely", () => {
    fakeWindow.scrollBy = undefined;
    const onScroll = vi.fn();
    const scroller = createDragAutoScroller({ onScroll });
    scroller.update(10);
    expect(() => runNextFrame()).not.toThrow();
    expect(onScroll).not.toHaveBeenCalled();
    expect(frames.size).toBe(0);
    scroller.stop();

    vi.stubGlobal("requestAnimationFrame", undefined);
    requestFrame.mockClear();
    const guarded = createDragAutoScroller();
    expect(() => guarded.update(10)).not.toThrow();
    expect(() => guarded.stop()).not.toThrow();
    expect(requestFrame).not.toHaveBeenCalled();
  });
});
