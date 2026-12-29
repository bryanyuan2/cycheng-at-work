import { useTranslation } from "@gallery/ui";
import type { Photo } from "@gallery/shared";
import { livePhotoUrl } from "../site-link.ts";

export interface PanelPreviewProps {
  photo: Photo;
  src: string;
  /** Whether the saved photo is public: a hidden photo has no page on the site. */
  onSite: boolean;
  onError: (id: string) => void;
}

/** The single edit panel's preview; for a public photo it links to its page on the published site (AC-7.31). */
export function PanelPreview({ photo, src, onSite, onError }: PanelPreviewProps) {
  const { t } = useTranslation();
  const image = (
    <img
      src={src}
      alt=""
      data-panel-preview=""
      width={photo.sizes.thumb.width}
      height={photo.sizes.thumb.height}
      className="h-auto max-h-64 w-full rounded-md bg-muted object-contain"
      onError={() => {
        onError(photo.id);
      }}
    />
  );
  if (!onSite) return <div className="mb-3">{image}</div>;
  return (
    <a
      href={livePhotoUrl(photo.id)}
      target="_blank"
      rel="noopener noreferrer"
      className="mb-3 block rounded-md text-sm text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
    >
      {image}
      <span className="mt-2 block underline underline-offset-2">{t("admin.panel.viewOnSite")}</span>
    </a>
  );
}
