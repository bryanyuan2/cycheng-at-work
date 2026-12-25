import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

// Radix menus and dialogs use pointer capture and scrollIntoView, which jsdom lacks.
if (typeof Element !== "undefined") {
  const proto = Element.prototype as unknown as Record<string, unknown>;
  proto.hasPointerCapture ??= () => false;
  proto.setPointerCapture ??= () => undefined;
  proto.releasePointerCapture ??= () => undefined;
  proto.scrollIntoView ??= () => undefined;
}

// jsdom has no 2D canvas and logs "Not implemented" for getContext; the header aurora (AC-12.11)
// treats a null context as "no canvas" and draws nothing. Aurora tests install a fake context.
if (typeof HTMLCanvasElement !== "undefined") HTMLCanvasElement.prototype.getContext = (() => null) as never;

// jsdom does not implement scrolling; tests that check it replace this with a spy.
if (typeof window !== "undefined") window.scrollTo = () => undefined;

afterEach(() => {
  if (typeof window === "undefined") return; // node-environment test files (build.test.ts)
  cleanup();
  window.localStorage.clear();
  document.documentElement.className = "";
  document.documentElement.lang = "";
});
