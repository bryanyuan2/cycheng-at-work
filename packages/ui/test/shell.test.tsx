import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import en from "../../../locales/en.json";
import zh from "../../../locales/zh-TW.json";
import { AppHeader, LanguageProvider, THEME_STORAGE_KEY, ThemeProvider } from "../src/index.ts";

type Listener = () => void;

/** A controllable `prefers-color-scheme: dark` media query. */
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
    act(() => {
      listeners.forEach((l) => {
        l();
      });
    });
  };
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

const dark = () => document.documentElement.classList.contains("dark");

describe("app header", () => {
  it("AC-12.7: the theme menu offers system, light, dark and EVA, applies the choice at once and keeps it after a reload", async () => {
    mockSystem(false);
    const user = userEvent.setup();
    const first = await renderHeader();
    await user.click(screen.getByRole("button", { name: "Toggle theme" }));
    expect((await screen.findAllByRole("menuitemradio")).map((el) => el.textContent)).toEqual(["✓System", "Light", "Dark", "EVA Unit-01"]);
    await user.click(screen.getByRole("menuitemradio", { name: "Dark" }));
    expect(dark()).toBe(true);
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("dark");

    // A reload: a fresh tree reads the stored choice.
    first.unmount();
    document.documentElement.className = "";
    await renderHeader();
    expect(dark()).toBe(true);
    await user.click(screen.getByRole("button", { name: "Toggle theme" }));
    expect(screen.getByRole("menuitemradio", { name: /Dark/ })).toHaveAttribute("aria-checked", "true");
    await user.click(screen.getByRole("menuitemradio", { name: "Light" }));
    expect(dark()).toBe(false);
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("light");
  });

  it("AC-12.7: with system the theme follows prefers-color-scheme", async () => {
    const setSystem = mockSystem(true);
    const user = userEvent.setup();
    window.localStorage.setItem(THEME_STORAGE_KEY, "light");
    await renderHeader();
    expect(dark()).toBe(false);
    await user.click(screen.getByRole("button", { name: "Toggle theme" }));
    await user.click(screen.getByRole("menuitemradio", { name: "System" }));
    expect(dark()).toBe(true);
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBeNull();
    setSystem(false);
    expect(dark()).toBe(false);
    setSystem(true);
    expect(dark()).toBe(true);
  });

  it("AC-12.8: the header holds the app name, the language menu and the theme menu", async () => {
    mockSystem(false);
    await renderHeader();
    const banner = screen.getByRole("banner");
    expect(banner).toHaveTextContent(en.app.name);
    expect(screen.getByRole("button", { name: "Language" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Toggle theme" })).toBeInTheDocument();
  });

  it("the header shows the tagline with the decorative Claude Code mascot under the app name, whatever title the app passes", async () => {
    mockSystem(false);
    window.localStorage.setItem("gallery.lang", "en");
    render(
      <ThemeProvider>
        <LanguageProvider resources={{ "zh-TW": zh, en }}>
          <AppHeader title="Admin" />
        </LanguageProvider>
      </ThemeProvider>,
    );
    const subtitle = await screen.findByTestId("app-subtitle");
    expect(subtitle).toHaveTextContent(en.app.tagline);
    const mascot = screen.getByTestId("clawd-mascot");
    expect(subtitle).toContainElement(mascot);
    expect(mascot).toHaveAttribute("aria-hidden", "true");
    expect(mascot).toHaveAttribute("title", en.app.mascot);
    expect(mascot.querySelectorAll("svg rect").length).toBeGreaterThan(0);
  });
});

const packagesDir = resolve(import.meta.dirname, "../..");

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return name === "test" ? [] : sources(p);
    return /\.tsx?$/.test(name) ? [p] : [];
  });
}

describe("one app shell", () => {
  it("AC-12.8: no file under packages/site/src or packages/admin/ui defines its own header, language menu, theme menu or icons", () => {
    const offenders: string[] = [];
    // A chart draws its data as SVG; it is no icon (AC-17.7).
    const charts = [join("site", "src", "stats", "TrendChart.tsx")];
    for (const file of [...sources(join(packagesDir, "site/src")), ...sources(join(packagesDir, "admin/ui"))]) {
      const text = readFileSync(file, "utf8");
      const name = relative(packagesDir, file);
      if (/<header[\s>]/.test(text)) offenders.push(`${name}: raw <header>`);
      if (/<svg[\s>]/.test(text) && !charts.includes(name)) offenders.push(`${name}: inline <svg> icon`);
      if (/\bsetTheme\(|\bsetLanguage\(|\bLANGUAGES\b|\bTHEME_CHOICES\b/.test(text)) offenders.push(`${name}: builds a language or theme menu`);
      if (/(function|const|class)\s+\w*(LanguageMenu|ThemeMenu|Icon)\b/.test(text)) offenders.push(`${name}: defines a menu or an icon`);
      // The only header component an app may define is a thin wrapper around the shared one.
      if (/(function|const|class)\s+\w*Header\b/.test(text) && !/<AppHeader[\s>/]/.test(text)) offenders.push(`${name}: defines its own header`);
    }
    expect(offenders).toEqual([]);
  });

  it("AC-12.8: both apps render the shared AppHeader", () => {
    expect(readFileSync(join(packagesDir, "site/src/layout/Header.tsx"), "utf8")).toMatch(/<AppHeader[\s>/]/);
    expect(readFileSync(join(packagesDir, "admin/ui/App.tsx"), "utf8")).toMatch(/<AppHeader[\s>/]/);
  });
});
