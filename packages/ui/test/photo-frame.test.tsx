import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PhotoFrame } from "../src/index.ts";

const proto = HTMLImageElement.prototype as unknown as Record<string, unknown>;

function frame(src = "/large-a.webp", extra: Partial<{ placeholderSrc: string }> = {}) {
  return (
    <PhotoFrame
      src={src}
      alt="A photo"
      width={1600}
      height={1000}
      placeholderSrc={extra.placeholderSrc ?? "/thumb.webp"}
    />
  );
}

const box = () => screen.getByTestId("photo-box");
const large = () => screen.getByAltText("A photo");
const placeholder = () => box().querySelector<HTMLImageElement>('img[aria-hidden="true"]');

afterEach(() => {
  delete proto.decode;
  delete proto.complete;
  delete proto.naturalWidth;
  vi.restoreAllMocks();
});

describe("progressive photo frame", () => {
  it("AC-8.50: renders both images at once, blurred placeholder, hidden large image, no lazy loading", () => {
    render(frame());
    expect(box().dataset.state).toBe("loading");
    const p = placeholder();
    expect(p?.getAttribute("src")).toBe("/thumb.webp");
    expect(p?.getAttribute("alt")).toBe("");
    expect(p?.className).toMatch(/\bblur-/);
    expect(large().getAttribute("src")).toBe("/large-a.webp");
    expect(large().getAttribute("loading")).toBeNull();
    expect(large().getAttribute("width")).toBe("1600");
    expect(large().className).toContain("opacity-0");
    expect(screen.getAllByRole("img")).toHaveLength(1);
    expect(box().className).toContain("overflow-hidden");
  });

  it("AC-8.50: load without decode() reveals the image and removes the placeholder", () => {
    render(frame());
    fireEvent.load(large());
    expect(box().dataset.state).toBe("loaded");
    expect(large().className).toContain("opacity-100");
    expect(placeholder()).toBeNull();
  });

  it("AC-8.50: load waits for decode() when present, and a rejected decode() still reveals", async () => {
    proto.decode = () => Promise.resolve();
    const { unmount } = render(frame());
    fireEvent.load(large());
    expect(box().dataset.state).toBe("loading");
    await act(async () => {
      await Promise.resolve();
    });
    expect(box().dataset.state).toBe("loaded");
    unmount();

    proto.decode = () => Promise.reject(new Error("bad"));
    render(frame());
    fireEvent.load(large());
    await act(async () => {
      await Promise.resolve();
    });
    expect(box().dataset.state).toBe("loaded");
    expect(placeholder()).toBeNull();
  });

  it("AC-8.50: error keeps the placeholder without blur", () => {
    render(frame());
    fireEvent.error(large());
    expect(box().dataset.state).toBe("error");
    expect(placeholder()).not.toBeNull();
    expect(placeholder()?.className).not.toMatch(/blur-/);
  });

  it("AC-8.50: an already complete image is loaded after the first render", () => {
    Object.defineProperty(HTMLImageElement.prototype, "complete", { configurable: true, get: () => true });
    Object.defineProperty(HTMLImageElement.prototype, "naturalWidth", { configurable: true, get: () => 1600 });
    render(frame());
    expect(box().dataset.state).toBe("loaded");
    expect(placeholder()).toBeNull();
  });

  it("AC-8.50: changing the source resets to the placeholder and ignores a late load", async () => {
    proto.decode = () => Promise.resolve();
    const { rerender } = render(frame("/large-a.webp"));
    const first = large();
    fireEvent.load(first);
    await act(async () => {
      await Promise.resolve();
    });
    expect(box().dataset.state).toBe("loaded");
    rerender(frame("/large-b.webp"));
    expect(box().dataset.state).toBe("loading");
    expect(placeholder()).not.toBeNull();
    fireEvent.load(first);
    await act(async () => {
      await Promise.resolve();
    });
    expect(box().dataset.state).toBe("loading");
    fireEvent.load(large());
    await act(async () => {
      await Promise.resolve();
    });
    expect(box().dataset.state).toBe("loaded");
  });

  it("AC-8.50: without a placeholder the frame is a plain image", () => {
    render(<PhotoFrame src="/x.webp" alt="X" width={10} height={10} />);
    expect(screen.queryByTestId("photo-box")).toBeNull();
    expect(screen.getByAltText("X")).toBeTruthy();
  });
});
