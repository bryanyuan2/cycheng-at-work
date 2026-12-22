import type { License } from "@gallery/shared";
import type { Language } from "@gallery/ui";

// License short names are proper names and are never translated (FR-14).
const SHORT_NAMES: Record<Exclude<License, "arr">, string> = {
  by: "CC BY 4.0",
  "by-sa": "CC BY-SA 4.0",
  "by-nc": "CC BY-NC 4.0",
  "by-nc-sa": "CC BY-NC-SA 4.0",
  "by-nd": "CC BY-ND 4.0",
  "by-nc-nd": "CC BY-NC-ND 4.0",
  cc0: "CC0 1.0",
};

/** Short name such as "CC BY-NC-SA 4.0"; undefined for all rights reserved. */
export function licenseShortName(license: License): string | undefined {
  return license === "arr" ? undefined : SHORT_NAMES[license];
}

const DEED_LANG: Record<Language, string> = { "zh-TW": "zh-hant", en: "en" };

/** Creative Commons deed in the site language; cc0 goes to the public domain dedication; arr has none. */
export function licenseUrl(license: License, lang: Language): string | undefined {
  if (license === "arr") return undefined;
  const path = license === "cc0" ? "publicdomain/zero/1.0" : `licenses/${license}/4.0`;
  return `https://creativecommons.org/${path}/deed.${DEED_LANG[lang]}`;
}
