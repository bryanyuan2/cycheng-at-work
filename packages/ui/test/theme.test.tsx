import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { TagChip, ThemeProvider, useTheme } from "../src/index.ts";

type Listener = () => void;

function mockSystem(dark: boolean) {
  const listeners = new Set<Listener>();
  const mq = {
    matches: dark,
    addEventListener: (_: string, l: Listener) => listeners.add(l),
    removeEventListener: (_: string, l: Listener) => listeners.delete(l),
  };
  vi.stubGlobal("matchMedia", (): typeof mq => mq);
  return (next: boolean) => {
    mq.matches = next;
    listeners.forEach((l) => {
      l();
    });
  };
}

function Probe() {
  const { theme, resolvedTheme, setTheme } = useTheme();
  return (
    <button
      type="button"
      onClick={() => {
        setTheme("dark");
      }}
    >
      {theme}:{resolvedTheme}
    </button>
  );
}

const css = readFileSync(join(import.meta.dirname, "../src/styles/tokens.css"), "utf8");

function tokens(selector: string): Record<string, string> {
  const block = new RegExp(`${selector}\\s*\\{([^}]*)\\}`).exec(css)?.[1] ?? "";
  const out: Record<string, string> = {};
  for (const m of block.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})/gi)) out[m[1] ?? ""] = m[2] ?? "";
  return out;
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i): number => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

const PAIRS: [string, string][] = [
  ["foreground", "background"],
  ["card-foreground", "card"],
  ["muted-foreground", "background"],
  ["muted-foreground", "muted"],
  ["primary-foreground", "primary-fill"],
  ["destructive-foreground", "destructive"],
  ["calendar-toggle-foreground", "calendar-toggle"],
  ["primary", "background"],
  ["foreground", "muted"],
];

describe("themes", () => {
  it("AC-12.3: light, dark and EVA text and background pairs meet WCAG AA (4.5:1)", () => {
    for (const [name, selector] of [["light", ":root"], ["dark", "\\.dark"], ["eva", "\\.eva"]] as const) {
      const t = tokens(selector);
      for (const [fg, bg] of PAIRS) {
        const ratio = contrast(t[fg] ?? "", t[bg] ?? "");
        expect(ratio, `${name}: ${fg} on ${bg}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it("AC-12.3: the dark theme's green and blue fills carry white text", () => {
    const dark = tokens("\\.dark");
    expect(dark["primary-fill"]).toBe("#2563eb");
    expect(dark["primary-foreground"]).toBe("#ffffff");
    expect(dark["calendar-toggle"]).toBe("#238636");
    expect(dark["calendar-toggle-foreground"]).toBe("#ffffff");
    render(<TagChip label="Taipei" count={3} selected />);
    const chip = screen.getByRole("button", { name: /Taipei/ });
    expect(chip).toHaveClass("bg-primary-fill", "text-primary-foreground");
    // The count is as white as the label, not dimmed.
    expect(chip.querySelector(".opacity-80")).toBeNull();
  });

  it("AC-12.3: follows the system by default, toggles the dark class and exposes the resolved theme", () => {
    const setSystem = mockSystem(true);
    render(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>,
    );
    expect(screen.getByRole("button")).toHaveTextContent("system:dark");
    expect(document.documentElement).toHaveClass("dark");
    act(() => {
      setSystem(false);
    });
    expect(screen.getByRole("button")).toHaveTextContent("system:light");
    expect(document.documentElement).not.toHaveClass("dark");
    act(() => {
      screen.getByRole("button").click();
    });
    expect(screen.getByRole("button")).toHaveTextContent("dark:dark");
    expect(document.documentElement).toHaveClass("dark");
    vi.unstubAllGlobals();
  });

  it("AC-12.7: the EVA theme keeps the dark base, adds the eva class, is remembered and defines the map tokens", () => {
    mockSystem(false);
    function EvaProbe() {
      const { theme, resolvedTheme, setTheme } = useTheme();
      return (
        <button
          type="button"
          onClick={() => {
            setTheme("eva");
          }}
        >
          {theme}:{resolvedTheme}
        </button>
      );
    }
    const { unmount } = render(
      <ThemeProvider>
        <EvaProbe />
      </ThemeProvider>,
    );
    expect(document.documentElement).not.toHaveClass("eva");
    act(() => {
      screen.getByRole("button").click();
    });
    expect(screen.getByRole("button")).toHaveTextContent("eva:dark");
    expect(document.documentElement).toHaveClass("dark");
    expect(document.documentElement).toHaveClass("eva");
    unmount();
    render(
      <ThemeProvider>
        <EvaProbe />
      </ThemeProvider>,
    );
    expect(screen.getByRole("button")).toHaveTextContent("eva:dark");
    const t = tokens("\\.eva");
    for (const name of ["map-base", "map-marker", "map-marker-stroke", "map-accent", "map-frame"]) expect(t[name], name).toMatch(/^#/);
    expect(contrast(t["border"] ?? "", t["background"] ?? "")).toBeGreaterThanOrEqual(3);
    // Photo calendar (W4.8): five levels, each brighter than the one before and than the page.
    const levels = [0, 1, 2, 3, 4].map((l) => t[`calendar-level-${String(l)}`] ?? "");
    for (const hex of levels) expect(hex).toMatch(/^#/);
    for (const [i, hex] of levels.entries()) {
      const below = i === 0 ? (t["background"] ?? "") : (levels[i - 1] ?? "");
      expect(luminance(hex), `level ${String(i)}`).toBeGreaterThan(luminance(below));
    }
    localStorage.clear();
    vi.unstubAllGlobals();
  });
});
