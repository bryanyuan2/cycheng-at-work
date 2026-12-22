import { act, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { useTranslation } from "react-i18next";
import en from "../../../locales/en.json";
import zh from "../../../locales/zh-TW.json";
import { LanguageProvider, STORAGE_KEY, detectLanguage, formatDate, formatNumber, useLanguage } from "../src/index.ts";

function Probe() {
  const { t } = useTranslation();
  const { lang, setLanguage } = useLanguage();
  return (
    <div>
      <span data-testid="lang">{lang}</span>
      <button
        type="button"
        aria-label={t("language.label")}
        onClick={() => {
          void setLanguage(lang === "en" ? "zh-TW" : "en");
        }}
      >
        {t("common.save")}
      </button>
      <span data-testid="one">{t("gallery.result", { count: 1 })}</span>
      <span data-testid="two">{t("gallery.result", { count: 2 })}</span>
      <span data-testid="zero">{t("gallery.result", { count: 0 })}</span>
    </div>
  );
}

async function renderProbe(resources?: Parameters<typeof LanguageProvider>[0]["resources"]) {
  render(
    <LanguageProvider resources={resources}>
      <Probe />
    </LanguageProvider>,
  );
  await screen.findByTestId("lang");
}

function setBrowser(lang: string) {
  Object.defineProperty(window.navigator, "language", { value: lang, configurable: true });
}

describe("language detection", () => {
  it("AC-13.2: an English browser shows English and anything else shows Traditional Chinese", () => {
    expect(detectLanguage({ browser: "en-GB" })).toBe("en");
    expect(detectLanguage({ browser: "fr-FR" })).toBe("zh-TW");
    expect(detectLanguage({ browser: "ja" })).toBe("zh-TW");
    expect(detectLanguage({ browser: "" })).toBe("zh-TW");
  });

  it("AC-13.2: the remembered choice beats the browser and the URL parameter beats everything", () => {
    expect(detectLanguage({ stored: "zh-TW", browser: "en-US" })).toBe("zh-TW");
    expect(detectLanguage({ search: "?lang=en", stored: "zh-TW", browser: "zh-TW" })).toBe("en");
    expect(detectLanguage({ search: "?lang=xx", stored: "en", browser: "zh-TW" })).toBe("en");
  });

  it("AC-13.2: a switch is remembered and written to the URL, and a reopen keeps it", async () => {
    setBrowser("zh-TW");
    window.history.replaceState(null, "", "/");
    await renderProbe();
    expect(screen.getByTestId("lang")).toHaveTextContent("zh-TW");
    act(() => {
      screen.getByRole("button").click();
    });
    await waitFor(() => {
      expect(window.localStorage.getItem(STORAGE_KEY)).toBe("en");
    });
    expect(window.location.search).toBe("?lang=en");
    // Reopen: drop the URL parameter and render again.
    window.history.replaceState(null, "", "/");
    document.body.innerHTML = "";
    await renderProbe();
    expect(screen.getByTestId("lang")).toHaveTextContent("en");
  });

  it("AC-13.2: the lang parameter wins over a remembered choice", async () => {
    window.localStorage.setItem(STORAGE_KEY, "zh-TW");
    window.history.replaceState(null, "", "/?lang=en");
    await renderProbe();
    expect(screen.getByTestId("lang")).toHaveTextContent("en");
    window.history.replaceState(null, "", "/");
  });
});

describe("switching", () => {
  it("AC-13.3: text, html lang, title and aria-labels update at once without a reload", async () => {
    window.history.replaceState(null, "", "/?lang=zh-TW");
    await renderProbe();
    const button = screen.getByRole("button");
    expect(button).toHaveTextContent(zh.common.save);
    expect(button).toHaveAttribute("aria-label", zh.language.label);
    expect(document.documentElement.lang).toBe("zh-TW");
    expect(document.title).toBe(zh.app.name);
    act(() => {
      button.click();
    });
    await waitFor(() => {
      expect(button).toHaveTextContent(en.common.save);
    });
    expect(button).toHaveAttribute("aria-label", en.language.label);
    expect(document.documentElement.lang).toBe("en");
    expect(document.title).toBe(en.app.name);
    window.history.replaceState(null, "", "/");
  });
});

describe("fallback", () => {
  it("AC-13.5: a removed English translation shows the Traditional Chinese text, never the key", async () => {
    const restCommon: Record<string, string> = { ...en.common };
    delete restCommon.save;
    const resources = { "zh-TW": zh, en: { ...en, common: restCommon } };
    window.history.replaceState(null, "", "/?lang=en");
    await renderProbe(resources);
    const button = screen.getByRole("button");
    expect(button).toHaveTextContent(zh.common.save);
    expect(button).not.toHaveTextContent("common.save");
    expect(button).toHaveAttribute("aria-label", en.language.label);
    window.history.replaceState(null, "", "/");
  });
});

describe("formatters", () => {
  it("AC-13.6: dates and numbers follow the language", () => {
    expect(formatDate("2025-11-12T10:00:00", "zh-TW")).toBe("2025/11/12");
    expect(formatDate("2025-11-12T10:00:00", "en")).toBe("Nov 12, 2025");
    expect(formatNumber(1234567, "en")).toBe("1,234,567");
    expect(formatNumber(1234567, "zh-TW")).toBe("1,234,567");
  });

  it("AC-13.6: the wall-clock date is kept whatever the browser time zone", () => {
    expect(formatDate("2025-11-12T23:30:00-05:00", "en")).toBe("Nov 12, 2025");
    expect(formatDate("2025-11-12T00:10:00+09:00", "zh-TW")).toBe("2025/11/12");
    expect(formatDate("2025-11-12T23:30:00Z", "en")).toBe("Nov 12, 2025");
  });
});

describe("plurals", () => {
  it("AC-13.7: English handles 1 photo, 2 photos and 0 photos", async () => {
    window.history.replaceState(null, "", "/?lang=en");
    await renderProbe();
    expect(screen.getByTestId("one")).toHaveTextContent("1 photo");
    expect(screen.getByTestId("one")).not.toHaveTextContent("1 photos");
    expect(screen.getByTestId("two")).toHaveTextContent("2 photos");
    expect(screen.getByTestId("zero")).toHaveTextContent("0 photos");
    window.history.replaceState(null, "", "/");
  });
});

describe("editing locales only", () => {
  it("AC-13.12: changing a string in the locale resources changes the screen with no component change", async () => {
    window.history.replaceState(null, "", "/?lang=en");
    await renderProbe({ "zh-TW": zh, en: { ...en, common: { ...en.common, save: "Keep it" } } });
    expect(screen.getByRole("button")).toHaveTextContent("Keep it");
    window.history.replaceState(null, "", "/");
  });
});
