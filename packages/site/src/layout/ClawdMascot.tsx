import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";

/**
 * The Claude Code mascot in pixels, one row per string. Each key is a body part, so the parts
 * can move on their own: `b` body, `e` eyes, `l`/`r` left and right arm, `p`/`q` the two leg pairs.
 */
const CLAWD = [
  "...bbbbbbbbb...",
  "...bbebbbebb...",
  ".lllbebbbebrrr.",
  "...bbbbbbbbb...",
  "...bbbbbbbbb...",
  "....p.p.q.q....",
  "....p.p.q.q....",
];
const SVG_NS = "http://www.w3.org/2000/svg";
const PART: Record<string, string> = {
  b: "clawd-body",
  e: "clawd-eye",
  l: "clawd-arm-l",
  r: "clawd-arm-r",
  p: "clawd-leg-a",
  q: "clawd-leg-b",
};

/**
 * The red Claude Code mascot, next to the tagline under the app name. The hop, blink, wave and
 * leg tapping are CSS keyframes in styles.css, which stay still under prefers-reduced-motion.
 */
export function ClawdMascot() {
  const { t } = useTranslation();
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // Built with DOM calls, not JSX: an illustration, not an icon (AC-12.8), and without d3,
    // which only the lazily loaded PixelCamera may pull in (AC-8.62).
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("viewBox", "0 0 15 7");
    svg.setAttribute("shape-rendering", "crispEdges");
    svg.setAttribute("overflow", "visible");
    svg.setAttribute("class", "block h-auto w-full");
    for (const [ch, cls] of Object.entries(PART)) {
      const g = document.createElementNS(SVG_NS, "g");
      g.setAttribute("class", cls);
      CLAWD.forEach((row, y) => {
        Array.from(row).forEach((c, x) => {
          if (c !== ch) return;
          const rect = document.createElementNS(SVG_NS, "rect");
          rect.setAttribute("x", String(x));
          rect.setAttribute("y", String(y));
          rect.setAttribute("width", "1.02");
          rect.setAttribute("height", "1.02");
          g.appendChild(rect);
        });
      });
      svg.appendChild(g);
    }
    el.appendChild(svg);
    return () => {
      svg.remove();
    };
  }, []);

  return <div ref={ref} aria-hidden="true" title={t("app.mascot")} data-testid="clawd-mascot" className="clawd w-8 shrink-0 sm:w-9" />;
}

export default ClawdMascot;
