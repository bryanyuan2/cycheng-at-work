import type { License } from "@gallery/shared";
import { useLanguage, useTranslation } from "@gallery/ui";
import type { SiteConfig } from "../data/source.ts";
import { licenseShortName, licenseUrl } from "./license.ts";

/** License area of the single photo page: short name (linked to the deed), full name and author. */
export function LicenseInfo({ license, config }: { license: License; config: SiteConfig }) {
  const { t } = useTranslation();
  const { lang } = useLanguage();
  const short = licenseShortName(license);
  const url = licenseUrl(license, lang);
  const creator = config.creatorName?.trim();
  return (
    <section aria-label={t("photo.license.label")} className="flex flex-col gap-1 text-sm">
      <h2 className="font-medium">{t("photo.license.label")}</h2>
      {short && url ? (
        <>
          <a href={url} rel="license" className="font-medium text-primary underline underline-offset-2" target="_blank">
            {short}
          </a>
          <span>{t(`photo.license.${license}`)}</span>
        </>
      ) : (
        <span>{t("photo.license.allRightsReserved")}</span>
      )}
      {creator ? (
        config.creatorUrl ? (
          <a href={config.creatorUrl} className="underline underline-offset-2" rel="author" target="_blank">
            {t("photo.license.creator", { name: creator })}
          </a>
        ) : (
          <span>{t("photo.license.creator", { name: creator })}</span>
        )
      ) : null}
    </section>
  );
}
