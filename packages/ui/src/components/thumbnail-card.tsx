import type { ReactNode } from "react";
import { cn } from "../lib/utils.ts";

export interface ThumbnailCardProps {
  /** Image URL; leave it out to keep the reserved space without requesting the image yet. */
  src?: string | undefined;
  /**
   * "lazy" (the default) lets the browser defer the request; "eager" is for callers that decide
   * themselves when to set `src` (the site's gallery, FR-8.1).
   */
  loading?: "lazy" | "eager";
  alt: string;
  width: number;
  height: number;
  title?: string;
  subtitle?: string;
  href?: string;
  onClick?: () => void;
  className?: string;
  /** Rendered over the card but outside its link or button, so it may hold controls. */
  overlay?: ReactNode;
}

/** Keeps the photo's aspect ratio (space is reserved from width and height) and loads lazily. */
export function ThumbnailCard({ src, loading = "lazy", alt, width, height, title, subtitle, href, onClick, className, overlay }: ThumbnailCardProps) {
  const body = (
    <>
      <img
        src={src}
        alt={alt}
        width={width}
        height={height}
        loading={loading}
        // Until the image is requested the alt text must not paint over the reserved space.
        className={cn("block h-auto w-full", src === undefined && "text-transparent")}
        style={{ aspectRatio: `${width} / ${height}` }}
      />
      {title || subtitle ? (
        <span className="absolute inset-x-0 bottom-0 bg-black/70 p-2 text-sm text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100 [@media(hover:none)]:opacity-100">
          {title ? <span className="block font-medium">{title}</span> : null}
          {subtitle ? <span className="block text-xs">{subtitle}</span> : null}
        </span>
      ) : null}
    </>
  );
  const cls =
    "group relative block w-full cursor-pointer overflow-hidden rounded-md bg-muted transition-shadow hover:ring-2 hover:ring-thumbnail-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2";
  // The overlay (for example a selection checkbox) is a sibling of the link or button, never
  // inside it: interactive content must not nest, and its clicks must not open the photo.
  return (
    <div className={cn("relative", className)}>
      {href ? (
        <a href={href} className={cls}>
          {body}
        </a>
      ) : (
        <button type="button" onClick={onClick} className={cn(cls, "p-0 text-left")}>
          {body}
        </button>
      )}
      {overlay}
    </div>
  );
}
