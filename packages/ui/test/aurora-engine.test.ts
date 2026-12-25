import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { fakeContext, type FakeContext } from "./fake-canvas.ts";

// d3-timer reads performance.now and requestAnimationFrame when it first loads, so the fake timers
// (which also fake those two) go in before the engine is imported.
let engine: typeof import("../src/shell/aurora-engine.ts");

const PALETTE = {
  ribbons: [
    ["#7c3aed", "#5b21b6"],
    ["#a855f7", "#6d28d9"],
  ] as const,
  line: "#6000d3",
  blend: "screen" as GlobalCompositeOperation,
  lineAlpha: 0.3,
  glowAlpha: 0.1,
};

function layers() {
  const glow = document.createElement("canvas");
  const lines = document.createElement("canvas");
  const g = fakeContext(glow);
  const l = fakeContext(lines);
  glow.getContext = (() => g.ctx) as never;
  lines.getContext = (() => l.ctx) as never;
  return { glow, lines, g, l };
}

const frames = (f: FakeContext) => f.calls["clearRect"] ?? 0;

describe("header aurora engine (AC-12.11)", () => {
  beforeAll(async () => {
    vi.useFakeTimers({
      toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "performance", "requestAnimationFrame", "cancelAnimationFrame", "Date"],
    });
    engine = await import("../src/shell/aurora-engine.ts");
  });

  const made: { destroy(): void }[] = [];
  afterEach(() => {
    for (const a of made.splice(0)) a.destroy();
  });

  it("AC-12.11: weak machines start at medium, others at high", () => {
    expect(engine.initialLevel({ hardwareConcurrency: 4, deviceMemory: 16 })).toBe("medium");
    expect(engine.initialLevel({ hardwareConcurrency: 16, deviceMemory: 4 })).toBe("medium");
    expect(engine.initialLevel({ hardwareConcurrency: 8, deviceMemory: 8 })).toBe("high");
    expect(engine.initialLevel({})).toBe("high");
  });

  it("AC-12.11: draws at most 30 frames per second at high", () => {
    const { glow, lines, l } = layers();
    const a = engine.createAurora(glow, lines, { palette: PALETTE, level: "high" });
    if (!a) throw new Error("no aurora");
    made.push(a);
    a.resize(800, 80);
    const before = frames(l);
    vi.advanceTimersByTime(2000);
    const drawn = frames(l) - before;
    expect(drawn).toBeGreaterThan(40);
    expect(drawn).toBeLessThanOrEqual(61);
    expect(a.level()).toBe("high");
  });

  it("AC-12.11: steps down one level at a time after 1.5 s of heavy frames, and never back up", () => {
    const { glow, lines } = layers();
    let cost = 12; // each frame "takes" 12 ms
    let reads = 0;
    const now = () => performance.now() + (reads++ % 2 === 1 ? cost : 0);
    const seen: string[] = [];
    const a = engine.createAurora(glow, lines, { palette: PALETTE, level: "high", now, onLevel: (lv) => seen.push(lv) });
    if (!a) throw new Error("no aurora");
    made.push(a);
    vi.advanceTimersByTime(1200);
    expect(a.level()).toBe("high");
    vi.advanceTimersByTime(1000);
    expect(a.level()).toBe("medium");
    cost = 0;
    vi.advanceTimersByTime(10000);
    expect(a.level()).toBe("medium");
    expect(seen).toEqual(["high", "medium"]);
  });

  it("AC-12.11: late frames for 1.5 s also step the level down; on time frames never do", () => {
    const late = new engine.Governor();
    let stepped = false;
    for (let t = 0; t <= 2000 && !stepped; t += 60) stepped = late.frame(t, 1, 30); // 60 ms gaps at 30 fps
    expect(stepped).toBe(true);
    const fine = new engine.Governor();
    for (let t = 0; t <= 10000; t += 34) expect(fine.frame(t, 1, 30)).toBe(false);
    expect(engine.lowerLevel("high")).toBe("medium");
    expect(engine.lowerLevel("medium")).toBe("low");
    expect(engine.lowerLevel("low")).toBe("static");
    expect(engine.lowerLevel("static")).toBe("static");
  });

  it("AC-12.11: the static level draws one still frame and starts no timer", () => {
    const { glow, lines, l } = layers();
    const a = engine.createAurora(glow, lines, { palette: PALETTE, level: "static" });
    if (!a) throw new Error("no aurora");
    made.push(a);
    expect(a.running()).toBe(false);
    expect(l.calls["stroke"] ?? 0).toBeGreaterThan(0);
    const before = frames(l);
    vi.advanceTimersByTime(2000);
    expect(frames(l)).toBe(before);
  });

  it("AC-12.11: the timer stops while inactive, starts again when active, and stops on destroy", () => {
    const { glow, lines, l } = layers();
    const a = engine.createAurora(glow, lines, { palette: PALETTE, level: "medium" });
    if (!a) throw new Error("no aurora");
    expect(a.running()).toBe(true);
    a.setActive(false);
    expect(a.running()).toBe(false);
    const paused = frames(l);
    vi.advanceTimersByTime(1000);
    expect(frames(l)).toBe(paused);
    a.setActive(true);
    vi.advanceTimersByTime(1000);
    expect(frames(l)).toBeGreaterThan(paused);
    a.destroy();
    expect(a.running()).toBe(false);
    const stopped = frames(l);
    vi.advanceTimersByTime(1000);
    expect(frames(l)).toBe(stopped);
  });

  it("AC-12.11: without a 2D context it returns nothing and throws nothing", () => {
    const glow = document.createElement("canvas");
    const lines = document.createElement("canvas");
    glow.getContext = (() => null) as never;
    lines.getContext = (() => {
      throw new Error("no canvas");
    }) as never;
    expect(engine.createAurora(glow, lines, { palette: PALETTE, level: "high" })).toBeNull();
  });

  it("AC-12.11: reads the aurora tokens, falling back to a plain blend for an unknown one", () => {
    const values: Record<string, string> = {
      "--aurora-1-from": " #111111",
      "--aurora-1-to": "#222222",
      "--aurora-2-from": "#333333",
      "--aurora-2-to": "#444444",
      "--aurora-line": "#6000d3",
      "--aurora-blend": " screen ",
      "--aurora-line-alpha": "0.32",
      "--aurora-glow-alpha": "0.1",
    };
    const style = { getPropertyValue: (n: string) => values[n] ?? "" };
    expect(engine.readPalette(style)).toEqual({
      ribbons: [
        ["#111111", "#222222"],
        ["#333333", "#444444"],
      ],
      line: "#6000d3",
      blend: "screen",
      lineAlpha: 0.32,
      glowAlpha: 0.1,
    });
    values["--aurora-blend"] = "url(x)";
    expect(engine.readPalette(style).blend).toBe("source-over");
  });
});
