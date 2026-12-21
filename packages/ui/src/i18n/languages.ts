export const LANGUAGES = ["zh-TW", "en"] as const;
export type Language = (typeof LANGUAGES)[number];
export const DEFAULT_LANGUAGE: Language = "zh-TW";
export const STORAGE_KEY = "gallery.lang";
export const URL_PARAM = "lang";

export function isLanguage(value: unknown): value is Language {
  return typeof value === "string" && (LANGUAGES as readonly string[]).includes(value);
}

export interface DetectInput {
  /** `location.search`, for example `?lang=en`. */
  search?: string;
  /** The remembered choice, if any. */
  stored?: string | null;
  /** `navigator.language`. */
  browser?: string;
}

/** Precedence: URL parameter, remembered choice, browser language, default zh-TW. */
export function detectLanguage({ search = "", stored, browser = "" }: DetectInput): Language {
  const fromUrl = new URLSearchParams(search).get(URL_PARAM);
  if (isLanguage(fromUrl)) return fromUrl;
  if (isLanguage(stored)) return stored;
  return browser.toLowerCase().startsWith("en") ? "en" : DEFAULT_LANGUAGE;
}
