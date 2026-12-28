import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";
import { scrollMemory } from "../src/layout/scroll-memory.ts";

// Radix menus and dialogs use pointer capture and scrollIntoView, which jsdom lacks.
if (typeof Element !== "undefined") {
  const proto = Element.prototype as unknown as Record<string, unknown>;
  proto.hasPointerCapture ??= () => false;
  proto.setPointerCapture ??= () => undefined;
  proto.releasePointerCapture ??= () => undefined;
  proto.scrollIntoView ??= () => undefined;
}

// jsdom does not implement scrolling; tests that check it replace this with a spy.
if (typeof window !== "undefined") window.scrollTo = () => undefined;

afterEach(() => {
  if (typeof window === "undefined") return; // node-environment test files (build.test.ts)
  cleanup();
  scrollMemory.clear();
  window.localStorage.clear();
  document.documentElement.className = "";
  document.documentElement.lang = "";
});
