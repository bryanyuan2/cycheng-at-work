import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import en from "../../../locales/en.json";
import zh from "../../../locales/zh-TW.json";
import { AppHeader, LanguageProvider, ThemeProvider } from "../src/index.ts";
import { installFakeCanvas } from "./fake-canvas.ts";

const shell = join(import.meta.dirname, "../src/shell");
const tokens = readFileSync(join(import.meta.dirname, "../src/styles/tokens.css"), "utf8");
const TOKENS = ["--aurora-1-from", "--aurora-1-to", "--aurora-2-from", "--aurora-2-to", "--aurora-blend", "--aurora-line-alpha", "--aurora-glow-alpha"];

function stubMotion(reduce: boolean) {
  vi.stubGlobal("matchMedia", (q: string) => ({
    matches: reduce && q.includes("reduce"),
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
}

async function renderHeader() {
  window.localStorage.setItem("gallery.lang", "en");
  const utils = render(
    <ThemeProvider>
      <LanguageProvider resources={{ "zh-TW": zh, en }}>
        <AppHeader />
      </LanguageProvider>
    </ThemeProvider>,
  );
  await screen.findByRole("banner");
  return utils;
}

const aurora = () => screen.getByTestId("header-aurora");
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** The body of the first CSS block whose selector line is exactly `selector`. */
function block(selector: string): string {
  const start = tokens.indexOf(`\n${selector} {\n`);
  expect(start).toBeGreaterThanOrEqual(0);
  return tokens.slice(start, tokens.indexOf("\n}", start));
}

describe("header aurora (AC-12.11)", () => {
  let canvas: ReturnType<typeof installFakeCanvas> | undefined;
  afterEach(() => {
    canvas?.restore();
    canvas = undefined;
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    Object.defineProperty(document, "visibilityState", { configurable: true, value: "visible" });
  });

  it("AC-12.11: the header's first child is the hidden aurora container with a glow and a line canvas", async () => {
    stubMotion(false);
    await renderHeader();
    const banner = screen.getByRole("banner");
    expect(banner.className.split(" ")).toEqual(expect.arrayContaining(["relative", "isolate", "overflow-hidden"]));
    const box = aurora();
    expect(banner.firstElementChild).toBe(box);
    expect(box).toHaveAttribute("aria-hidden", "true");
    expect(box.className.split(" ")).toContain("pointer-events-none");
    expect([...box.querySelectorAll("canvas")].map((c) => c.dataset["layer"])).toEqual(["glow", "lines"]);
  });

  it("AC-12.11: only aurora-engine.ts imports d3, and HeaderAurora loads it with a dynamic import", () => {
    const files = ["AppHeader.tsx", "ClawdMascot.tsx", "HeaderAurora.tsx", "aurora-engine.ts", "icons.tsx"];
    const importers = files.filter((f) => /from\s+["']d3-/.test(readFileSync(join(shell, f), "utf8")));
    expect(importers).toEqual(["aurora-engine.ts"]);
    const component = readFileSync(join(shell, "HeaderAurora.tsx"), "utf8");
    expect(component).toMatch(/import\("\.\/aurora-engine\.ts"\)/);
    expect(component).not.toMatch(/^import (?!type ).*aurora-engine/m);
  });

  it("AC-12.11: the aurora tokens are defined for light, dark and EVA, and the aurora sources hold no colour literal", () => {
    for (const selector of [":root", ".dark", ".eva"]) {
      const body = block(selector);
      for (const name of TOKENS) expect(body, `${selector} ${name}`).toMatch(new RegExp(`\\n\\s*${name}:`));
    }
    expect(block(":root")).toMatch(/\n\s*--aurora-line: #6000d3;/i);
    const literal = /#[0-9a-fA-F]{3,8}\b|\b(rgba?|hsla?|oklch|oklab)\(/;
    for (const f of ["HeaderAurora.tsx", "aurora-engine.ts"]) expect(readFileSync(join(shell, f), "utf8")).not.toMatch(literal);
  });

  it("AC-12.11: under prefers-reduced-motion it draws one still frame and starts no timer", async () => {
    stubMotion(true);
    canvas = installFakeCanvas();
    await renderHeader();
    await waitFor(() => {
      expect(aurora().dataset["quality"]).toBe("static");
    });
    const lines = canvas.layer("lines");
    const drawn = lines?.calls["stroke"] ?? 0;
    expect(drawn).toBeGreaterThan(0);
    await sleep(150);
    expect(lines?.calls["stroke"]).toBe(drawn);
  });

  it("AC-12.11: it animates, pauses while the page is hidden, resumes when visible, and stops on unmount", async () => {
    stubMotion(false);
    canvas = installFakeCanvas();
    const { unmount } = await renderHeader();
    await waitFor(() => {
      expect(["high", "medium"]).toContain(aurora().dataset["quality"]);
    });
    const frames = () => canvas?.layer("lines")?.calls["clearRect"] ?? 0;
    const start = frames();
    await waitFor(() => {
      expect(frames()).toBeGreaterThan(start + 1);
    });
    act(() => {
      Object.defineProperty(document, "visibilityState", { configurable: true, value: "hidden" });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    const paused = frames();
    await sleep(150);
    expect(frames()).toBe(paused);
    act(() => {
      Object.defineProperty(document, "visibilityState", { configurable: true, value: "visible" });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await waitFor(() => {
      expect(frames()).toBeGreaterThan(paused);
    });
    unmount();
    const stopped = frames();
    await sleep(150);
    expect(frames()).toBe(stopped);
  });

  it("AC-12.11: a theme switch re-reads the tokens from the class of <html>", async () => {
    stubMotion(true);
    canvas = installFakeCanvas();
    const real = window.getComputedStyle.bind(window);
    vi.spyOn(window, "getComputedStyle").mockImplementation((el, pseudo) => {
      if (el !== document.documentElement) return real(el, pseudo);
      const color = document.documentElement.classList.contains("dark") ? "#ffffff" : "#000000";
      return { getPropertyValue: (n: string) => (n === "--aurora-blend" ? "screen" : n.endsWith("alpha") ? "0.5" : color) } as CSSStyleDeclaration;
    });
    await renderHeader();
    await waitFor(() => {
      expect(aurora().dataset["quality"]).toBe("static");
    });
    const glow = canvas.layer("glow");
    expect(glow?.colors.at(-1)).toBe("rgb(0, 0, 0)");
    act(() => {
      document.documentElement.classList.add("dark");
    });
    await waitFor(() => {
      expect(glow?.colors.at(-1)).toBe("rgb(255, 255, 255)");
    });
  });

  it("AC-12.11: the clear zone ends at the app name's last character, and the name and tagline column carries the text halo", async () => {
    stubMotion(true);
    // The column and the name's box span 1200 px; the name's text (a Range over it) ends at 230 px.
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(() => new DOMRect(0, 0, 1200, 64));
    const original = Object.getOwnPropertyDescriptor(Range.prototype, "getBoundingClientRect");
    Object.defineProperty(Range.prototype, "getBoundingClientRect", { configurable: true, value: () => new DOMRect(16, 0, 214, 28) });
    try {
      await renderHeader();
      const column = screen.getByTestId("app-subtitle").parentElement;
      expect(column?.className.split(" ")).toContain("header-text-halo");
      expect(aurora().style.getPropertyValue("--aurora-clear-w")).toBe("230px");
    } finally {
      if (original) Object.defineProperty(Range.prototype, "getBoundingClientRect", original);
      else delete (Range.prototype as Partial<Range>).getBoundingClientRect;
    }
  });

  it("AC-12.11: the mask keeps the aurora at --aurora-text-clear up to the column, lower in light, and the halo uses the page colour", () => {
    const value = (selector: string, name: string) => Number(new RegExp(`\\n\\s*${name}:\\s*([\\d.]+);`).exec(block(selector))?.[1]);
    for (const name of ["--aurora-text-clear", "--aurora-line-alpha"]) {
      for (const sel of [".dark", ".eva"]) expect(value(":root", name), `${name} ${sel}`).toBeLessThan(value(sel, name));
    }
    const mask = block(".header-aurora");
    expect(mask).toMatch(/rgb\(0 0 0 \/ var\(--aurora-text-clear\)\) var\(--aurora-clear-w, 260px\)/);
    expect(mask).toMatch(/#000 calc\(var\(--aurora-clear-w, 260px\) \+ 80px\)/);
    expect(block(".header-text-halo")).toMatch(/text-shadow:[^;]*var\(--background\)/);
  });

  it("AC-12.11: without a 2D canvas context it draws nothing and throws nothing", async () => {
    stubMotion(false);
    // The test setup's getContext returns null, as in a browser without canvas.
    await renderHeader();
    await sleep(50);
    expect(aurora().dataset["quality"]).toBeUndefined();
    expect(screen.getByRole("banner")).toHaveTextContent(en.app.name);
  });
});
