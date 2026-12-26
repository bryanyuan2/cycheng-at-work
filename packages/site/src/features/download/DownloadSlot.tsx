import type { ReactNode } from "react";
import { downloadKey, type Photo } from "@gallery/shared";
import { Button, DownloadIcon, useLanguage, useTranslation, type Language } from "@gallery/ui";
import { cdnBaseUrl } from "../../env.ts";
import { TOOL_BUTTON_CLASS } from "../../photo/toolbar.ts";

export interface DownloadSlotProps {
  photo: Photo;
}

/** Button format label: the original's extension upper-cased, e.g. "JPG" (FR-8.2). */
export function downloadFormat(photo: Pick<Photo, "original">): string {
  return photo.original.ext.toUpperCase();
}

/** File size in megabytes (10^6 bytes) with one decimal, through Intl.NumberFormat, e.g. "7.2 MB". */
export function downloadSize(bytes: number, lang: Language): string {
  return new Intl.NumberFormat(lang, {
    style: "unit",
    unit: "megabyte",
    unitDisplay: "short",
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(bytes / 1_000_000);
}

/** Public URL of the download copy: CDN base + "/" + downloadKey(original.key). Never the original. */
export function downloadUrl(photo: Pick<Photo, "original">): string {
  return `${cdnBaseUrl()}/${downloadKey(photo.original.key)}`;
}

/**
 * The "Download original" button of the single photo page (FR-8.2): only for downloadable photos
 * that are not hidden. The link points at the public download copy, which the server sends as an
 * attachment; the `download` attribute asks same-origin browsers to save instead of preview.
 */
export const DownloadSlot: (props: DownloadSlotProps) => ReactNode = ({ photo }) => {
  const { t } = useTranslation();
  const { lang } = useLanguage();
  if (!photo.downloadable || photo.hidden) return null;
  const details = t("download.details", { format: downloadFormat(photo), size: downloadSize(photo.original.bytes, lang) });
  return (
    <Button asChild variant="outline" className={TOOL_BUTTON_CLASS}>
      <a href={downloadUrl(photo)} download={photo.original.name}>
        <DownloadIcon />
        <span className="max-sm:sr-only">{t("download.button")}</span>
        <span className="text-muted-foreground max-md:sr-only">{details}</span>
      </a>
    </Button>
  );
};
