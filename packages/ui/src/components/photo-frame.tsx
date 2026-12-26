import { useCallback, useLayoutEffect, useRef, useState, type ReactNode } from "react";

export interface PhotoFrameProps {
  src: string;
  alt: string;
  width: number;
  height: number;
  /** Small image shown blurred until the main image has loaded. Without it the frame is a plain image. */
  placeholderSrc?: string;
  /** One line of controls above the photo and its details: back, position, share, download. */
  controls?: ReactNode;
  /** Button over the left side of the photo, vertically centered. */
  previous?: ReactNode;
  /** Button over the right side of the photo, vertically centered. */
  next?: ReactNode;
  /** Block under the photo, as wide as the photo's column. */
  below?: ReactNode;
  /** Metadata column or block next to the photo. */
  details?: ReactNode;
}

interface ProgressiveProps {
  src: string;
  alt: string;
  width: number;
  height: number;
  placeholderSrc: string;
}

/** A box sized by the main image only; the blurred placeholder and the main image share its pixels. */
function ProgressiveImage({ src, alt, width, height, placeholderSrc }: ProgressiveProps) {
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  const [errorSrc, setErrorSrc] = useState<string | null>(null);
  const srcRef = useRef(src);
  useLayoutEffect(() => {
    srcRef.current = src;
  }, [src]);
  // A late load or decode of an earlier source is ignored, so it never overwrites the current one's state.
  const reveal = (img: HTMLImageElement, forSrc: string) => {
    const done = () => {
      if (srcRef.current === forSrc) setLoadedSrc(forSrc);
    };
    if (typeof img.decode === "function") {
      img.decode().then(done, done);
    } else {
      done();
    }
  };

  // Cached case: onLoad never fires for an image that finished before mount. The image is keyed by
  // its source, so this ref callback runs again for every new source.
  const setRef = useCallback(
    (img: HTMLImageElement | null) => {
      if (img && img.complete && img.naturalWidth > 0) setLoadedSrc(src);
    },
    [src],
  );

  const loaded = loadedSrc === src;
  const failed = !loaded && errorSrc === src;
  const state = loaded ? "loaded" : failed ? "error" : "loading";
  return (
    <div
      data-testid="photo-box"
      data-state={state}
      className="relative max-h-[80vh] lg:max-h-[70vh] w-full overflow-hidden rounded-md"
      style={{ aspectRatio: `${width} / ${height}` }}
    >
      {loaded ? null : (
        <img
          src={placeholderSrc}
          alt=""
          aria-hidden="true"
          className={`absolute inset-0 h-full w-full object-contain${failed ? "" : " blur-xl scale-105"}`}
        />
      )}
      <img
        key={src}
        ref={setRef}
        src={src}
        alt={alt}
        width={width}
        height={height}
        onLoad={(e) => reveal(e.currentTarget, src)}
        onError={() => setErrorSrc(src)}
        className={`absolute inset-0 h-full w-full object-contain transition-opacity duration-300 motion-reduce:transition-none ${loaded ? "opacity-100" : "opacity-0"}`}
      />
    </div>
  );
}

/** The single photo page frame: controls on top, the photo at its own ratio with its side buttons, details below or beside. */
export function PhotoFrame({ src, alt, width, height, placeholderSrc, controls, previous, next, below, details }: PhotoFrameProps) {
  return (
    <article className="mx-auto flex w-full max-w-screen-2xl flex-col gap-3 px-4 py-3 max-sm:gap-0 max-sm:pt-0">
      {controls ? <div className="flex items-center gap-2 max-sm:h-14 max-sm:shrink-0">{controls}</div> : null}
      <div className="flex flex-col gap-4 lg:flex-row lg:gap-8">
        <div className="flex min-w-0 flex-1 flex-col gap-3">
          <div className="relative">
            {placeholderSrc ? (
              <ProgressiveImage src={src} alt={alt} width={width} height={height} placeholderSrc={placeholderSrc} />
            ) : (
              <img
                src={src}
                alt={alt}
                width={width}
                height={height}
                className="h-auto max-h-[80vh] lg:max-h-[70vh] w-full rounded-md object-contain"
                style={{ aspectRatio: `${width} / ${height}` }}
              />
            )}
            {previous ? <div className="absolute top-1/2 left-2 -translate-y-1/2 sm:left-4">{previous}</div> : null}
            {next ? <div className="absolute top-1/2 right-2 -translate-y-1/2 sm:right-4">{next}</div> : null}
          </div>
          {below}
        </div>
        {details ? <aside className="w-full shrink-0 lg:w-80 xl:w-90">{details}</aside> : null}
      </div>
    </article>
  );
}
