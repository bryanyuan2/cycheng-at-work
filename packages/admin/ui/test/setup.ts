// Shared setup of the admin Vitest project. W2 tests run in node; UI tests opt into jsdom per file,
// so everything DOM-related here is guarded.
import "@testing-library/jest-dom/vitest";
import { afterEach } from "vitest";

// jsdom has no 2D canvas and logs "Not implemented" for getContext; the header aurora (AC-12.11)
// treats a null context as "no canvas" and draws nothing. Aurora tests install a fake context.
if (typeof HTMLCanvasElement !== "undefined") HTMLCanvasElement.prototype.getContext = (() => null) as never;

if (typeof window !== "undefined") {
  const { cleanup } = await import("@testing-library/react");

  // jsdom lays nothing out. The thumbnail wall's scroll container (marked data-virtual-scroll)
  // reports a desktop-sized box so the virtualizer has something to fill; tests may change it.
  const size = { width: 1024, height: 768 };
  (globalThis as { __wallSize?: typeof size }).__wallSize = size;
  const isWall = (el: HTMLElement) => el.hasAttribute("data-virtual-scroll");
  Object.defineProperty(HTMLElement.prototype, "offsetWidth", {
    configurable: true,
    get(this: HTMLElement) {
      return isWall(this) ? size.width : 0;
    },
  });
  Object.defineProperty(HTMLElement.prototype, "offsetHeight", {
    configurable: true,
    get(this: HTMLElement) {
      return isWall(this) ? size.height : 0;
    },
  });
  Object.defineProperty(Element.prototype, "clientWidth", {
    configurable: true,
    get(this: Element) {
      return this instanceof HTMLElement && isWall(this) ? size.width : 0;
    },
  });
  Object.defineProperty(Element.prototype, "clientHeight", {
    configurable: true,
    get(this: Element) {
      return this instanceof HTMLElement && isWall(this) ? size.height : 0;
    },
  });

  const realRect: (this: Element) => DOMRect = Reflect.get(Element.prototype, "getBoundingClientRect");
  Element.prototype.getBoundingClientRect = function getBoundingClientRect(this: Element) {
    if (this instanceof HTMLElement && isWall(this)) return new DOMRect(0, 0, size.width, size.height);
    return realRect.call(this);
  };

  // Radix popper and menus expect these browser APIs.
  // Like a browser, reports each observed element's size once after observe().
  class FakeResizeObserver {
    private live = true;
    constructor(private readonly callback: ResizeObserverCallback) {}
    observe(target: Element): void {
      queueMicrotask(() => {
        if (!this.live) return;
        const rect = target.getBoundingClientRect();
        const box = [{ inlineSize: rect.width, blockSize: rect.height }];
        const entry = { target, contentRect: rect, borderBoxSize: box, contentBoxSize: box, devicePixelContentBoxSize: box };
        this.callback([entry], this);
      });
    }
    unobserve(): void {}
    disconnect(): void {
      this.live = false;
    }
  }
  polyfill(globalThis, "ResizeObserver", FakeResizeObserver);
  // Libraries look it up on the element's own window, which may differ from globalThis.
  if (document.defaultView) polyfill(document.defaultView, "ResizeObserver", FakeResizeObserver);
  polyfill(Element.prototype, "scrollIntoView", () => undefined);
  polyfill(Element.prototype, "hasPointerCapture", () => false);
  polyfill(Element.prototype, "releasePointerCapture", () => undefined);
  polyfill(window, "matchMedia", (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    addListener: () => undefined,
    removeListener: () => undefined,
    dispatchEvent: () => false,
  }));

  afterEach(() => {
    cleanup();
    window.localStorage.clear();
    window.history.replaceState(null, "", "/");
    size.width = 1024;
    size.height = 768;
  });
}

/** Defines `key` on `target` only when the environment (jsdom) lacks it. */
function polyfill(target: object, key: string, value: unknown): void {
  if (Reflect.get(target, key) != null) return;
  Object.defineProperty(target, key, { configurable: true, writable: true, value });
}
