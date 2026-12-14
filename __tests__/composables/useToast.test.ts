/**
 * @vitest-env happy-dom
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { useToast } from "../../app/composables/useToast";

vi.useFakeTimers();

describe("useToast", () => {
  beforeEach(() => {
    const { clear } = useToast();
    clear();
  });

  it("starts with empty toasts", () => {
    const { toasts } = useToast();
    expect(toasts.value).toHaveLength(0);
  });

  it("adds a toast with notify", () => {
    const { toasts, notify } = useToast();
    notify("Hello world", "success");
    expect(toasts.value).toHaveLength(1);
    expect(toasts.value[0].message).toBe("Hello world");
    expect(toasts.value[0].variant).toBe("success");
  });

  it("defaults to success variant", () => {
    const { toasts, notify } = useToast();
    notify("Default");
    expect(toasts.value[0].variant).toBe("success");
  });

  it("assigns unique id", () => {
    const { toasts, notify } = useToast();
    notify("First");
    notify("Second");
    expect(toasts.value[0].id).not.toBe(toasts.value[1].id);
  });

  it("removes toast with dismiss", () => {
    const { toasts, notify, dismiss } = useToast();
    notify("Hello");
    const id = toasts.value[0].id;
    dismiss(id);
    expect(toasts.value).toHaveLength(0);
  });

  it("auto-dismisses after timeout", () => {
    const { toasts, notify } = useToast();
    notify("Temporary", "info", 3000);
    expect(toasts.value).toHaveLength(1);
    vi.advanceTimersByTime(3000);
    expect(toasts.value).toHaveLength(0);
  });

  it("does not auto-dismiss when timeout is 0", () => {
    const { toasts, notify } = useToast();
    notify("Persistent", "error", 0);
    expect(toasts.value).toHaveLength(1);
    vi.advanceTimersByTime(10000);
    expect(toasts.value).toHaveLength(1);
  });

  it("clears all toasts with clear", () => {
    const { toasts, notify, clear } = useToast();
    notify("First");
    notify("Second");
    clear();
    expect(toasts.value).toHaveLength(0);
  });

  it("ignores dismiss for non-existent id", () => {
    const { toasts, dismiss } = useToast();
    dismiss("nonexistent");
    expect(toasts.value).toHaveLength(0);
  });
});
