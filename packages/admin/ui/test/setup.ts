// Shared setup of the admin Vitest project. W2 tests run in node; UI tests opt into jsdom per file,
// so everything DOM-related here is guarded.
import "@testing-library/jest-dom/vitest";
import { afterEach } from "vitest";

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

  const realRect = Element.prototype.getBoundingClientRect;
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
        this.callback([entry as unknown as ResizeObserverEntry], this as unknown as ResizeObserver);
      });
    }
    unobserve(): void {}
    disconnect(): void {
      this.live = false;
    }
  }
  globalThis.ResizeObserver ??= FakeResizeObserver as unknown as typeof ResizeObserver;
  // Libraries look it up on the element's own window, which may differ from globalThis.
  const view = document.defaultView as (Window & { ResizeObserver?: typeof ResizeObserver }) | null;
  if (view && !view.ResizeObserver) view.ResizeObserver = globalThis.ResizeObserver;
  Element.prototype.scrollIntoView ??= function scrollIntoView() {};
  Element.prototype.hasPointerCapture ??= () => false;
  Element.prototype.releasePointerCapture ??= () => undefined;
  window.matchMedia ??= ((query: string) =>
    ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      addListener: () => undefined,
      removeListener: () => undefined,
      dispatchEvent: () => false,
    }) as MediaQueryList) as typeof window.matchMedia;

  afterEach(() => {
    cleanup();
    window.localStorage.clear();
    window.history.replaceState(null, "", "/");
    size.width = 1024;
    size.height = 768;
  });
}
