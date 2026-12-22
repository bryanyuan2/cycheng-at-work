import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { I18nextProvider, useTranslation } from "react-i18next";
import type { i18n } from "i18next";
import { readStorage } from "../lib/storage.ts";
import { detectLanguage, isLanguage, DEFAULT_LANGUAGE, STORAGE_KEY, type Language } from "./languages.ts";
import { createI18n, switchLanguage, type CreateI18nOptions } from "./setup.ts";

type Sources = Pick<CreateI18nOptions, "resources" | "loader">;
const SourcesContext = createContext<Sources>({});

export interface LanguageProviderProps {
  children: ReactNode;
  /** Test hook: replaces the locale files. */
  resources?: CreateI18nOptions["resources"];
  /** Test hook: replaces the on-demand loading of locale files. */
  loader?: CreateI18nOptions["loader"];
  /** Locale key of the browser tab title; defaults to `app.name`. */
  titleKey?: string;
  /** Rendered while the first locale file loads. */
  fallback?: ReactNode;
}

/** Detects the language, loads its locale file and provides i18next to the tree. */
export function LanguageProvider({ children, resources, loader, titleKey, fallback = null }: LanguageProviderProps) {
  const [instance, setInstance] = useState<i18n | null>(null);
  const sources = useMemo<Sources>(() => ({ resources, loader }), [resources, loader]);
  useEffect(() => {
    let cancelled = false;
    const lang = detectLanguage({
      search: window.location.search,
      stored: readStorage(STORAGE_KEY),
      browser: window.navigator.language,
    });
    createI18n({ lang, ...sources, ...(titleKey ? { titleKey } : {}) }).then(
      (i) => {
        if (!cancelled) setInstance(i);
      },
      (error: unknown) => {
        // Even Traditional Chinese failed to load: nothing can be shown but the fallback.
        console.error("could not load the locale files", error);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [sources, titleKey]);
  if (!instance) return fallback;
  return (
    <SourcesContext.Provider value={sources}>
      <I18nextProvider i18n={instance}>{children}</I18nextProvider>
    </SourcesContext.Provider>
  );
}

/** The current language and a function that switches it without a reload. */
/** `setLanguage` resolves false when the language could not be switched; it never rejects. */
export function useLanguage(): { lang: Language; setLanguage: (lang: Language) => Promise<boolean> } {
  const { i18n: instance } = useTranslation();
  const sources = useContext(SourcesContext);
  const lang = isLanguage(instance.resolvedLanguage) ? instance.resolvedLanguage : DEFAULT_LANGUAGE;
  const setLanguage = useCallback((next: Language) => switchLanguage(instance, next, sources), [instance, sources]);
  return { lang, setLanguage };
}
