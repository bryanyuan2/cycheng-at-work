import i18next, { type i18n, type Resource } from "i18next";
import { initReactI18next } from "react-i18next";
import { DEFAULT_LANGUAGE, STORAGE_KEY, URL_PARAM, type Language } from "./languages.ts";

type Bundle = Record<string, unknown>;

/** Locale files are loaded on demand so the first load only carries what it needs. */
const loaders: Record<Language, () => Promise<{ default: Bundle }>> = {
  "zh-TW": () => import("../../../../locales/zh-TW.json"),
  en: () => import("../../../../locales/en.json"),
};

export interface CreateI18nOptions {
  lang: Language;
  /** Replaces the locale files; used by tests that remove a translation. */
  resources?: Partial<Record<Language, Bundle>>;
}

async function load(lang: Language, resources?: CreateI18nOptions["resources"]): Promise<Bundle> {
  return resources?.[lang] ?? (await loaders[lang]()).default;
}

/**
 * Creates an i18next instance. Traditional Chinese is always loaded because it
 * is the fallback for any missing translation; English loads only when needed.
 */
export async function createI18n({ lang, resources }: CreateI18nOptions): Promise<i18n> {
  const instance = i18next.createInstance();
  const initial: Resource = {
    [DEFAULT_LANGUAGE]: { translation: await load(DEFAULT_LANGUAGE, resources) },
  };
  if (lang !== DEFAULT_LANGUAGE) initial[lang] = { translation: await load(lang, resources) };
  await instance.use(initReactI18next).init({
    lng: lang,
    fallbackLng: DEFAULT_LANGUAGE,
    resources: initial,
    interpolation: { escapeValue: false },
    returnEmptyString: false,
  });
  applyLanguage(instance, lang);
  return instance;
}

/** Keeps `<html lang>` and the page title in step with the language. */
export function applyLanguage(instance: i18n, lang: Language): void {
  document.documentElement.lang = lang;
  document.title = instance.t("app.name");
}

export interface SwitchOptions {
  resources?: CreateI18nOptions["resources"];
  /** Set false to leave the URL and storage alone. */
  persist?: boolean;
}

/** Switches language without a reload; remembers it and syncs `?lang=`. */
export async function switchLanguage(instance: i18n, lang: Language, options: SwitchOptions = {}): Promise<void> {
  if (!instance.hasResourceBundle(lang, "translation")) {
    instance.addResourceBundle(lang, "translation", await load(lang, options.resources));
  }
  await instance.changeLanguage(lang);
  applyLanguage(instance, lang);
  if (options.persist ?? true) {
    window.localStorage.setItem(STORAGE_KEY, lang);
    const url = new URL(window.location.href);
    url.searchParams.set(URL_PARAM, lang);
    window.history.replaceState(window.history.state, "", url);
  }
}
