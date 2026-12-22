import type { License } from "@gallery/shared";
import type { Language } from "@gallery/ui";
import type { SiteConfig } from "../data/source.ts";
import { licenseUrl } from "./license.ts";

export interface JsonLdInput {
  name: string;
  contentUrl: string;
  pageUrl: string;
  license: License;
  lang: Language;
  config: SiteConfig;
}

/** schema.org ImageObject for the single photo page; `license` and `creator` match the license area. */
export function imageObjectJsonLd({ name, contentUrl, pageUrl, license, lang, config }: JsonLdInput): Record<string, unknown> {
  const out: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "ImageObject",
    name,
    contentUrl,
    url: pageUrl,
  };
  const url = licenseUrl(license, lang);
  if (url) out.license = url;
  const creatorName = config.creatorName?.trim();
  if (creatorName) {
    out.creator = { "@type": "Person", name: creatorName, ...(config.creatorUrl ? { url: config.creatorUrl } : {}) };
    out.creditText = creatorName;
  }
  return out;
}

/** JSON for a <script> element: "<" is escaped so the content can never close the element. */
export function scriptSafeJson(value: unknown): string {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}
