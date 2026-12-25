// A stand-in 2D canvas context for the header aurora tests (AC-12.11): it records how often each
// drawing method runs and the colours given to gradients, and accepts any property write.

export interface FakeContext {
  ctx: CanvasRenderingContext2D;
  /** Calls per method name. */
  calls: Record<string, number>;
  /** Every colour passed to a gradient's addColorStop, in order. */
  colors: string[];
}

export function fakeContext(canvas: HTMLCanvasElement): FakeContext {
  const calls: Record<string, number> = {};
  const colors: string[] = [];
  const state: Record<string | symbol, unknown> = { canvas };
  const gradient = {
    addColorStop: (_: number, color: string) => {
      colors.push(color);
    },
  };
  const ctx = new Proxy(state, {
    get(target, key) {
      if (key in target) return target[key];
      return () => {
        const name = String(key);
        calls[name] = (calls[name] ?? 0) + 1;
        return name === "createLinearGradient" ? gradient : undefined;
      };
    },
    set(target, key, value) {
      target[key] = value;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, calls, colors };
}

/** Gives every canvas a fake context; returns the contexts by layer and a function that undoes it. */
export function installFakeCanvas() {
  const byLayer = new Map<string, FakeContext>();
  const original = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, "getContext");
  HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement) {
    const layer = this.dataset["layer"] ?? "";
    let fake = byLayer.get(layer);
    if (!fake) {
      fake = fakeContext(this);
      byLayer.set(layer, fake);
    }
    return fake.ctx;
  } as never;
  return {
    layer: (name: string) => byLayer.get(name),
    restore: () => {
      if (original) Object.defineProperty(HTMLCanvasElement.prototype, "getContext", original);
    },
  };
}
