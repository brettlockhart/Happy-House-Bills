import { hearthGridAutoScrollDelta } from "~/utils/hearthgrid";

export interface DragAutoScroller {
  update(pointerY: number): void;
  stop(): void;
}

export interface DragAutoScrollerOptions {
  onScroll?: () => void;
}

export function createDragAutoScroller(
  options: DragAutoScrollerOptions = {},
): DragAutoScroller {
  let pointerY: number | null = null;
  let frameId: number | null = null;

  function schedule() {
    if (frameId !== null) return;
    if (typeof requestAnimationFrame !== "function" || typeof window === "undefined") return;
    frameId = requestAnimationFrame(tick);
  }

  function tick() {
    frameId = null;
    if (pointerY === null || typeof window === "undefined") return;
    const viewportHeight =
      window.innerHeight || document.documentElement?.clientHeight || 0;
    const delta = hearthGridAutoScrollDelta(pointerY, viewportHeight);
    if (delta === 0) {
      pointerY = null;
      return;
    }
    if (typeof window.scrollBy !== "function") {
      pointerY = null;
      return;
    }
    window.scrollBy(0, delta);
    options.onScroll?.();
    if (pointerY !== null) schedule();
  }

  function update(nextPointerY: number) {
    pointerY = nextPointerY;
    schedule();
  }

  function stop() {
    pointerY = null;
    if (frameId !== null && typeof cancelAnimationFrame === "function") {
      cancelAnimationFrame(frameId);
    }
    frameId = null;
  }

  return { update, stop };
}
