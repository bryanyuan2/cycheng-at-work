import i18next, { type i18n, type Resource } from "i18next";
import { initReactI18next } from "react-i18next";
import { writeStorage } from "../lib/storage.ts";
import { DEFAULT_LANGUAGE, STORAGE_KEY, URL_PARAM, type Language } from "./languages.ts";

export type Bundle = Record<string, unknown>;

/** Locale files are loaded on demand so the first load only carries what it needs. */
const loaders: Record<Language, () => Promise<{ default: Bundle }>> = {
  "zh-TW": () => import("../../../../locales/zh-TW.json"),
  en: () => import("../../../../locales/en.json"),
};

export interface CreateI18nOptions {
  lang: Language;
  /** Replaces the locale files; used by tests that remove a translation. */
  resources?: Partial<Record<Language, Bundle>>;
  /** Test hook: replaces the on-demand loading of locale files. */
  loader?: (lang: Language) => Promise<Bundle>;
  /** Locale key of the browser tab title; defaults to `app.name`. */
  titleKey?: string;
}

export const DEFAULT_TITLE_KEY = "app.name";

/**
 * The title key chosen per instance; applyLanguage reads it so every switch keeps it.
 * The i18n object that React hands to components is a copy of the created one (it shares
 * its own properties but not a WeakMap entry), so the key is kept as a property of the instance.
 */
const TITLE_KEY_PROP = "galleryTitleKey";
type WithTitleKey = i18n & { [TITLE_KEY_PROP]?: string };
const titleKeys = {
  set(instance: i18n, key: string): void {
    (instance as WithTitleKey)[TITLE_KEY_PROP] = key;
  },
  get(instance: i18n): string | undefined {
    return (instance as WithTitleKey)[TITLE_KEY_PROP];
  },
};

async function load(lang: Language, options: Pick<CreateI18nOptions, "resources" | "loader">): Promise<Bundle> {
  const given = options.resources?.[lang];
  if (given) return given;
  return options.loader ? options.loader(lang) : (await loaders[lang]()).default;
}

/**
 * Creates an i18next instance. Traditional Chinese is always loaded because it
 * is the fallback for any missing translation; English loads only when needed.
 * If the English file cannot be loaded (a stale chunk after a redeploy), the page
 * starts in Traditional Chinese instead of failing.
 */
export async function createI18n(options: CreateI18nOptions): Promise<i18n> {
  const instance = i18next.createInstance();
  const initial: Resource = {
    [DEFAULT_LANGUAGE]: { translation: await load(DEFAULT_LANGUAGE, options) },
  };
  let lang = options.lang;
  if (lang !== DEFAULT_LANGUAGE) {
    try {
      initial[lang] = { translation: await load(lang, options) };
    } catch {
      lang = DEFAULT_LANGUAGE;
    }
  }
  await instance.use(initReactI18next).init({
    lng: lang,
    fallbackLng: DEFAULT_LANGUAGE,
    resources: initial,
    interpolation: { escapeValue: false },
    returnEmptyString: false,
  });
  titleKeys.set(instance, options.titleKey ?? DEFAULT_TITLE_KEY);
  applyLanguage(instance, lang);
  return instance;
}

/** Keeps `<html lang>` and the page title in step with the language. */
export function applyLanguage(instance: i18n, lang: Language): void {
  document.documentElement.lang = lang;
  document.title = instance.t(titleKeys.get(instance) ?? DEFAULT_TITLE_KEY);
}

export interface SwitchOptions {
  resources?: CreateI18nOptions["resources"];
  loader?: CreateI18nOptions["loader"];
  /** Set false to leave the URL and storage alone. */
  persist?: boolean;
}

/** The latest switch requested per instance; an older switch that finishes later is dropped. */
const latestSwitch = new WeakMap<i18n, number>();

/**
 * Switches language without a reload; remembers it and syncs `?lang=`.
 * Resolves false, leaving the language as it was, when the locale file cannot be loaded
 * or a newer switch was requested while it loaded.
 */
export async function switchLanguage(instance: i18n, lang: Language, options: SwitchOptions = {}): Promise<boolean> {
  const ticket = (latestSwitch.get(instance) ?? 0) + 1;
  latestSwitch.set(instance, ticket);
  if (!instance.hasResourceBundle(lang, "translation")) {
    let bundle: Bundle;
    try {
      bundle = await load(lang, options);
    } catch {
      return false;
    }
    if (!instance.hasResourceBundle(lang, "translation")) instance.addResourceBundle(lang, "translation", bundle);
  }
  if (latestSwitch.get(instance) !== ticket) return false;
  await instance.changeLanguage(lang);
  if (latestSwitch.get(instance) !== ticket) return false;
  applyLanguage(instance, lang);
  if (options.persist ?? true) {
    writeStorage(STORAGE_KEY, lang);
    const url = new URL(window.location.href);
    url.searchParams.set(URL_PARAM, lang);
    window.history.replaceState(window.history.state, "", url);
  }
  return true;
}
