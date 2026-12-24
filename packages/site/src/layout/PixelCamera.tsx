import { useEffect, useRef } from "react";
import { select } from "d3-selection";
import { interval } from "d3-timer";

/** Pixel camera with a cracked lens, one row per string. Keys map to theme-token fill classes. */
const CAMERA = [
  "....bbbb........",
  "...bmmmmb.......",
  "bbbbbbbbbbbbbbbb",
  "bffffffffffffaab",
  "bfffbbbbbbffaafb",
  "bffbllgllbbffffb",
  "bffbllllxlbffffb",
  "bffbllxlllbffffb",
  "bffblxlllgbffffb",
  "bfffbbbbbbfffffb",
  "bffffffffffffffb",
  "bbbbbbbbbbbbbbbb",
];
const FILL: Record<string, string> = {
  b: "fill-foreground",
  m: "fill-muted-foreground",
  f: "fill-muted",
  a: "fill-primary",
  l: "fill-primary",
  g: "fill-background",
  x: "fill-background",
};
const FLASH_ON = "fill-background";
const FLASH_MS = 160;
const FLASH_EVERY_MS = 2600;

function reducedMotion(): boolean {
  return typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * A small pixel camera drawn with d3: it bobs and its flash blinks now and then. Colors are
 * theme tokens only, so it follows light and dark; it stays still under prefers-reduced-motion.
 */
export function PixelCamera() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const px = CAMERA.flatMap((row, y) => Array.from(row).flatMap((ch, x) => (FILL[ch] ? [{ x, y, ch }] : [])));
    // d3 creates the SVG element itself: an illustration, not an icon (AC-12.8 bans inline icons).
    const cam = select(el)
      .append("svg")
      .attr("viewBox", "0 0 16 12")
      .attr("shape-rendering", "crispEdges")
      .attr("class", "block h-auto w-full");
    cam
      .selectAll("rect")
      .data(px)
      .join("rect")
      .attr("x", (d) => d.x)
      .attr("y", (d) => d.y)
      .attr("width", 1.02)
      .attr("height", 1.02)
      .attr("class", (d) => FILL[d.ch] ?? null);
    if (reducedMotion()) {
      return () => {
        cam.remove();
      };
    }
    const flash = cam.selectAll<SVGRectElement, { ch: string }>("rect").filter((d) => d.ch === "a");
    let off: number | undefined;
    const blink = interval(() => {
      flash.attr("class", FLASH_ON);
      off = window.setTimeout(() => flash.attr("class", FILL["a"] ?? null), FLASH_MS);
    }, FLASH_EVERY_MS);
    return () => {
      blink.stop();
      window.clearTimeout(off);
      cam.remove();
    };
  }, []);

  return (
    <div
      ref={ref}
      aria-hidden="true"
      data-testid="pixel-camera"
      className="aspect-[4/3] w-24 motion-safe:animate-bounce [animation-duration:1.6s] sm:w-28"
    />
  );
}

export default PixelCamera;
