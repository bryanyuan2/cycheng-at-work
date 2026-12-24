import { act, render } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

// d3-timer reads performance.now and requestAnimationFrame when it first loads, so the fake
// timers (which also fake those two) go in before the camera module is imported.
let PixelCamera: typeof import("../src/layout/PixelCamera.tsx").default;

const backgroundCount = () =>
  document.querySelectorAll('[data-testid="pixel-camera"] rect.fill-background')
    .length;

function stubMotion(reduce: boolean) {
  vi.stubGlobal("matchMedia", (q: string) => ({
    matches: reduce && q.includes("reduce"),
  }));
}

describe("pixel camera timers (AC-8.62)", () => {
  beforeAll(async () => {
    vi.useFakeTimers({
      toFake: [
        "setTimeout",
        "clearTimeout",
        "setInterval",
        "clearInterval",
        "performance",
        "requestAnimationFrame",
        "cancelAnimationFrame",
        "Date",
      ],
    });
    ({ default: PixelCamera } = await import("../src/layout/PixelCamera.tsx"));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("AC-8.62: every 2600 ms the 4 flash pixels turn fill-background for 160 ms, then back", () => {
    stubMotion(false);
    const { unmount } = render(<PixelCamera />);
    const base = backgroundCount();
    expect(base).toBe(5);
    act(() => {
      vi.advanceTimersByTime(2700);
    });
    expect(backgroundCount()).toBe(base + 4);
    act(() => {
      vi.advanceTimersByTime(200);
    });
    expect(backgroundCount()).toBe(base);
    act(() => {
      vi.advanceTimersByTime(2400);
    });
    expect(backgroundCount()).toBe(base + 4);
    unmount();
  });

  it("AC-8.62: unmounting stops the interval, clears the pending timeout and removes the SVG element", () => {
    stubMotion(false);
    const { unmount, getByTestId } = render(<PixelCamera />);
    act(() => {
      vi.advanceTimersByTime(2650); // inside the 160 ms flash: the timeout is pending
    });
    const container = getByTestId("pixel-camera");
    expect(backgroundCount()).toBe(9);
    unmount();
    expect(container.querySelector("svg")).toBeNull();
    act(() => {
      vi.advanceTimersByTime(10_000);
    });
    expect(vi.getTimerCount()).toBe(0);
    expect(container.querySelector("svg")).toBeNull();
  });

  it("AC-8.62: under prefers-reduced-motion: reduce no interval is started and the camera still draws", () => {
    stubMotion(true);
    const { unmount } = render(<PixelCamera />);
    expect(document.querySelectorAll("rect")).toHaveLength(170);
    expect(vi.getTimerCount()).toBe(0);
    act(() => {
      vi.advanceTimersByTime(10_000);
    });
    expect(backgroundCount()).toBe(5);
    unmount();
    expect(document.querySelector("svg")).toBeNull();
  });
});
