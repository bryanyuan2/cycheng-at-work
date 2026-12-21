import type { ReactNode } from "react";

export interface PhotoFrameProps {
  src: string;
  alt: string;
  width: number;
  height: number;
  /** Previous / next / close controls. */
  controls?: ReactNode;
  /** Metadata column or block next to the photo. */
  details?: ReactNode;
}

/** The single photo page frame: the photo at its own ratio, controls above, details below or beside. */
export function PhotoFrame({ src, alt, width, height, controls, details }: PhotoFrameProps) {
  return (
    <article className="mx-auto flex w-full max-w-6xl flex-col gap-4 p-4 lg:flex-row">
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        {controls ? <div className="flex items-center justify-between gap-2">{controls}</div> : null}
        <img
          src={src}
          alt={alt}
          width={width}
          height={height}
          className="h-auto max-h-[80vh] w-full rounded-md object-contain"
          style={{ aspectRatio: `${width} / ${height}` }}
        />
      </div>
      {details ? <aside className="w-full shrink-0 lg:w-80">{details}</aside> : null}
    </article>
  );
}
