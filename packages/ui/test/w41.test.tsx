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

  it("AC-12.9: regression: a chip with an icon keeps its size when selected, so its row never grows", () => {
    render(
      <>
        <TagChip label="a" count={3} selected icon={<CheckIcon />} />
        <TagChip label="b" count={4} icon={<CheckIcon />} />
      </>,
    );
    const on = screen.getByRole("button", { name: /^a\s*3$/ });
    const off = screen.getByRole("button", { name: /^b\s*4$/ });
    // The unselected chip pads the room the check icon (size-4) and its gap (gap-1) take: 12px + 10px a side.
    expect(on.className.split(/\s+/)).toContain("px-3");
    expect(off.className.split(/\s+/)).toContain("px-[1.375rem]");
    // Label and count each reserve their bold width, so font-semibold does not widen the chip.
    for (const chip of [on, off]) {
      const ghosts = chip.querySelectorAll<HTMLElement>('[data-bold-width]');
      expect([...ghosts].map((g) => g.dataset.boldWidth)).toEqual(chip === on ? ["a", "3"] : ["b", "4"]);
      for (const g of ghosts) {
        expect(g).toHaveAttribute("aria-hidden", "true");
        expect(g.className.split(/\s+/)).toEqual(expect.arrayContaining(["invisible", "h-0", "font-semibold"]));
      }
    }
    expect(on.textContent).toBe("a3");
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
    const options = { resources, persist: false, titleKey: "custom.title" };
    await switchLanguage(i, "zh-TW", options);
    expect(document.title).toBe("自訂標題");
    await switchLanguage(i, "en", options);
    expect(document.title).toBe("Custom title");
  });

  it("AC-12.10: the instance components receive is not the object createI18n returned, so the title key is not stored on it", async () => {
    let seen: unknown;
    function Probe() {
      seen = useTranslation().i18n;
      return null;
    }
    const created = await createI18n({ lang: "en", resources });
    const { I18nextProvider } = await import("react-i18next");
    render(
      <I18nextProvider i18n={created}>
        <Probe />
      </I18nextProvider>,
    );
    expect(seen).not.toBe(created);
    expect(Object.keys(seen as object)).not.toContain("galleryTitleKey");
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
