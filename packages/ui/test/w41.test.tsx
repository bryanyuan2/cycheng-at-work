import { render, screen, waitFor } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { useTranslation } from "react-i18next";
import {
  ArrowLeftIcon,
  CheckIcon,
  LanguageProvider,
  TagChip,
  useLanguage,
} from "../src/index.ts";
import { createI18n, switchLanguage } from "../src/i18n/setup.ts";

const resources = {
  "zh-TW": { app: { name: "應用" }, custom: { title: "自訂標題" } },
  en: { app: { name: "App" }, custom: { title: "Custom title" } },
};

describe("tag chip height", () => {
  it("AC-12.9: selected and unselected chips share height classes, no underline, icon constrained", () => {
    render(
      <>
        <TagChip label="a" selected icon={<CheckIcon />} />
        <TagChip label="b" icon={<CheckIcon />} />
      </>,
    );
    const on = screen.getByRole("button", { name: "a" });
    const off = screen.getByRole("button", { name: "b" });
    for (const chip of [on, off]) {
      const classes = chip.className.split(/\s+/);
      expect(classes).toContain("h-8");
      expect(classes).toContain("leading-5");
      expect(classes).toContain("[&_svg]:size-4");
      expect(classes).toContain("[&_svg]:shrink-0");
      expect(classes).not.toContain("underline");
      expect(classes).not.toContain("py-1");
    }
    expect(on.querySelector("svg")).not.toBeNull();
    expect(off.querySelector("svg")).toBeNull();
    expect(on).toHaveAttribute("aria-pressed", "true");
  });
});

describe("document title key", () => {
  it("AC-12.10: with no key the title stays app.name and follows a switch", async () => {
    const i = await createI18n({ lang: "zh-TW", resources });
    expect(document.title).toBe("應用");
    await switchLanguage(i, "en", { resources, persist: false });
    expect(document.title).toBe("App");
  });

  it("AC-12.10: with a given key the title is that key's text at start and after every switch", async () => {
    const i = await createI18n({ lang: "en", resources, titleKey: "custom.title" });
    expect(document.title).toBe("Custom title");
    await switchLanguage(i, "zh-TW", { resources, persist: false });
    expect(document.title).toBe("自訂標題");
    await switchLanguage(i, "en", { resources, persist: false });
    expect(document.title).toBe("Custom title");
  });

  it("AC-12.10: LanguageProvider passes the title key through", async () => {
    function Probe() {
      const { t } = useTranslation();
      const { setLanguage } = useLanguage();
      return (
        <button type="button" onClick={() => void setLanguage("en")}>
          {t("custom.title")}
        </button>
      );
    }
    window.history.replaceState(null, "", "/?lang=zh-TW");
    render(
      <LanguageProvider resources={resources} titleKey="custom.title">
        <Probe />
      </LanguageProvider>,
    );
    await screen.findByRole("button", { name: "自訂標題" });
    expect(document.title).toBe("自訂標題");
    screen.getByRole("button").click();
    await waitFor(() => {
      expect(document.title).toBe("Custom title");
    });
  });
});

describe("icons and map tokens", () => {
  it("AC-12.10: exports a left arrow icon", () => {
    const { container } = render(<ArrowLeftIcon />);
    expect(container.querySelector("svg path")).not.toBeNull();
  });

  it("AC-12.10: the dark theme block defines the map color tokens", () => {
    const css = readFileSync(resolve(import.meta.dirname, "../src/styles/tokens.css"), "utf8");
    const dark = /\.dark\s*\{([^}]*)\}/.exec(css)?.[1] ?? "";
    for (const token of ["--map-base", "--map-marker", "--map-marker-stroke", "--map-accent", "--map-frame"]) {
      expect(dark).toMatch(new RegExp(`${token}:\\s*#[0-9a-f]{6}`, "i"));
    }
  });
});
