// Regression tests for the post-merge review of the w2-ui-locales task.
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { act, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import zh from "../../../locales/zh-TW.json";
import en from "../../../locales/en.json";
import {
  Checkbox,
  LanguageProvider,
  STORAGE_KEY,
  ThemeProvider,
  ThumbnailCard,
  Toast,
  ToastProvider,
  createI18n,
  switchLanguage,
  useLanguage,
  useTheme,
  type Language,
} from "../src/index.ts";

type Bundle = Record<string, unknown>;

/** A loader whose English file never arrives (a stale chunk after a redeploy). */
const enMissing = (lang: Language): Promise<Bundle> =>
  lang === "en" ? Promise.reject(new Error("404 en.json")) : Promise.resolve(zh as Bundle);

function deferred<T>() {
  let resolveFn: (value: T) => void = () => undefined;
  const promise = new Promise<T>((r) => {
    resolveFn = r;
  });
  return { promise, resolve: resolveFn };
}

function LangProbe() {
  const { lang, setLanguage } = useLanguage();
  return (
    <button
      type="button"
      data-testid="lang"
      onClick={() => {
        void setLanguage(lang === "en" ? "zh-TW" : "en");
      }}
    >
      {lang}
    </button>
  );
}

afterEach(() => {
  window.history.replaceState(null, "", "/");
});

describe("components", () => {
  it("AC-12.3: each toast positions its close button on itself", async () => {
    render(
      <LanguageProvider resources={{ "zh-TW": zh, en }}>
        <ToastProvider>
          <Toast open onOpenChange={() => undefined} title="A" />
          <Toast open onOpenChange={() => undefined} title="B" />
        </ToastProvider>
      </LanguageProvider>,
    );
    const closes = await screen.findAllByRole("button", { name: new RegExp(`^(${zh.common.close}|${en.common.close})$`) });
    expect(closes).toHaveLength(2);
    for (const close of closes) {
      expect(close).toHaveClass("absolute");
      expect(close.closest("li")).toHaveClass("relative");
    }
  });

  it("AC-12.3: a thumbnail overlay control is not nested in the card and does not open the photo", () => {
    const open = vi.fn();
    const select = vi.fn();
    render(
      <ThumbnailCard
        src="/t.webp"
        alt="photo"
        width={4}
        height={3}
        onClick={open}
        overlay={<Checkbox checked={false} onCheckedChange={select} label="select" />}
      />,
    );
    const card = screen.getByRole("button", { name: "photo" });
    const checkbox = screen.getByRole("checkbox");
    expect(card.contains(checkbox)).toBe(false);
    act(() => {
      checkbox.click();
    });
    expect(select).toHaveBeenCalledWith(true);
    expect(open).not.toHaveBeenCalled();
    act(() => {
      card.click();
    });
    expect(open).toHaveBeenCalledTimes(1);
  });
});

describe("language loading failures", () => {
  it("AC-13.2: when the English file cannot be loaded, the page starts in Traditional Chinese instead of staying blank", async () => {
    window.history.replaceState(null, "", "/?lang=en");
    render(
      <LanguageProvider loader={enMissing}>
        <LangProbe />
      </LanguageProvider>,
    );
    expect(await screen.findByTestId("lang")).toHaveTextContent("zh-TW");
  });

  it("AC-13.2: a switch whose file cannot be loaded keeps the current language and does not reject", async () => {
    const instance = await createI18n({ lang: "zh-TW", loader: enMissing });
    await expect(switchLanguage(instance, "en", { loader: enMissing })).resolves.toBe(false);
    expect(instance.language).toBe("zh-TW");
    expect(window.localStorage.getItem(STORAGE_KEY)).toBeNull();
  });

  it("AC-13.3: of two quick switches the last one wins, even when the first file arrives later", async () => {
    const enFile = deferred<Bundle>();
    const loader = (lang: Language): Promise<Bundle> => (lang === "en" ? enFile.promise : Promise.resolve(zh as Bundle));
    const instance = await createI18n({ lang: "zh-TW", loader });

    const toEnglish = switchLanguage(instance, "en", { loader });
    await expect(switchLanguage(instance, "zh-TW", { loader })).resolves.toBe(true);
    enFile.resolve(en);
    await expect(toEnglish).resolves.toBe(false);

    expect(instance.language).toBe("zh-TW");
    expect(document.documentElement.lang).toBe("zh-TW");
    expect(window.localStorage.getItem(STORAGE_KEY)).toBe("zh-TW");
    expect(window.location.search).toBe("?lang=zh-TW");
  });
});

describe("blocked storage", () => {
  it("AC-13.2: with site data blocked, the theme and language providers still render and switch", async () => {
    const original = Object.getOwnPropertyDescriptor(window, "localStorage");
    Object.defineProperty(window, "localStorage", {
      configurable: true,
      get() {
        throw new DOMException("The operation is insecure.", "SecurityError");
      },
    });
    vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener: () => undefined, removeEventListener: () => undefined }));
    function ThemeProbe() {
      const { theme, setTheme } = useTheme();
      return (
        <button
          type="button"
          data-testid="theme"
          onClick={() => {
            setTheme("dark");
          }}
        >
          {theme}
        </button>
      );
    }
    try {
      render(
        <ThemeProvider>
          <LanguageProvider resources={{ "zh-TW": zh, en }}>
            <ThemeProbe />
            <LangProbe />
          </LanguageProvider>
        </ThemeProvider>,
      );
      const lang = await screen.findByTestId("lang");
      const next = lang.textContent === "en" ? "zh-TW" : "en";
      act(() => {
        screen.getByTestId("theme").click();
      });
      expect(screen.getByTestId("theme")).toHaveTextContent("dark");
      act(() => {
        lang.click();
      });
      await waitFor(() => {
        expect(screen.getByTestId("lang")).toHaveTextContent(next);
      });
    } finally {
      if (original) Object.defineProperty(window, "localStorage", original);
      vi.unstubAllGlobals();
    }
  });
});

describe("package setup", () => {
  const root = resolve(import.meta.dirname, "..");

  it("react, react-dom and i18next are peer dependencies, so apps never load a second copy", () => {
    const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as {
      dependencies: Record<string, string>;
      peerDependencies?: Record<string, string>;
    };
    for (const name of ["react", "react-dom", "i18next", "react-i18next"]) {
      expect(pkg.dependencies[name], name).toBeUndefined();
      expect(pkg.peerDependencies?.[name], name).toBeDefined();
    }
  });

  it("the shared stylesheet tells Tailwind to scan the ui sources", () => {
    const cssPath = join(root, "src/styles/tokens.css");
    const sources = [...readFileSync(cssPath, "utf8").matchAll(/@source\s+"([^"]+)"/g)].map((m) => resolve(join(cssPath, ".."), m[1] ?? ""));
    expect(sources).toContain(join(root, "src"));
  });
});
