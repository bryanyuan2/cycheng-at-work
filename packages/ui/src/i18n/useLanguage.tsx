import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { I18nextProvider, useTranslation } from "react-i18next";
import type { i18n } from "i18next";
import { detectLanguage, isLanguage, DEFAULT_LANGUAGE, STORAGE_KEY, type Language } from "./languages.ts";
import { createI18n, switchLanguage, type CreateI18nOptions } from "./setup.ts";

const ResourcesContext = createContext<CreateI18nOptions["resources"]>(undefined);

export interface LanguageProviderProps {
  children: ReactNode;
  /** Test hook: replaces the locale files. */
  resources?: CreateI18nOptions["resources"];
  /** Rendered while the first locale file loads. */
  fallback?: ReactNode;
}

/** Detects the language, loads its locale file and provides i18next to the tree. */
export function LanguageProvider({ children, resources, fallback = null }: LanguageProviderProps) {
  const [instance, setInstance] = useState<i18n | null>(null);
  useEffect(() => {
    let cancelled = false;
    const lang = detectLanguage({
      search: window.location.search,
      stored: window.localStorage.getItem(STORAGE_KEY),
      browser: window.navigator.language,
    });
    void createI18n({ lang, resources }).then((i) => {
      if (!cancelled) setInstance(i);
    });
    return () => {
      cancelled = true;
    };
  }, [resources]);
  if (!instance) return fallback;
  return (
    <ResourcesContext.Provider value={resources}>
      <I18nextProvider i18n={instance}>{children}</I18nextProvider>
    </ResourcesContext.Provider>
  );
}

/** The current language and a function that switches it without a reload. */
export function useLanguage(): { lang: Language; setLanguage: (lang: Language) => Promise<void> } {
  const { i18n: instance } = useTranslation();
  const resources = useContext(ResourcesContext);
  const lang = isLanguage(instance.resolvedLanguage) ? instance.resolvedLanguage : DEFAULT_LANGUAGE;
  const setLanguage = useCallback((next: Language) => switchLanguage(instance, next, { resources }), [instance, resources]);
  return { lang, setLanguage };
}
