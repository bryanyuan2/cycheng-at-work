import { useEffect, useRef } from "react";
import type { Aurora } from "./aurora-engine.ts";

function prefersReducedMotion(): boolean {
  return typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * The purple aurora behind the shared header, in both apps (AC-12.11). Two canvases sit behind the
 * header content: a soft glow layer and a streamline layer (styles in tokens.css, `.header-aurora`).
 * The d3 engine loads with a dynamic import after the header renders; it pauses while the page is
 * hidden or the header is off screen, and draws one still frame under prefers-reduced-motion.
 */
export function HeaderAurora() {
  const ref = useRef<HTMLDivElement>(null);
  const glowRef = useRef<HTMLCanvasElement>(null);
  const linesRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const box = ref.current;
    const glow = glowRef.current;
    const lines = linesRef.current;
    if (!box || !glow || !lines) return;
    let aurora: Aurora | null = null;
    let disposed = false;
    const cleanups: (() => void)[] = [];

    void import("./aurora-engine.ts").then(({ createAurora, initialLevel, readPalette }) => {
      if (disposed) return;
      const root = document.documentElement;
      aurora = createAurora(glow, lines, {
        palette: readPalette(getComputedStyle(root)),
        level: prefersReducedMotion() ? "static" : initialLevel(navigator),
        devicePixelRatio: window.devicePixelRatio,
        onLevel: (level) => {
          box.dataset["quality"] = level;
        },
      });
      const engine = aurora;
      if (!engine) return;

      const resize = () => {
        const r = box.getBoundingClientRect();
        engine.resize(r.width, r.height);
      };
      resize();
      if (typeof ResizeObserver !== "undefined") {
        const ro = new ResizeObserver(resize);
        ro.observe(box);
        cleanups.push(() => {
          ro.disconnect();
        });
      }

      // Pause while the page is hidden or the header has scrolled away (it is pinned only on the wall).
      let onScreen = true;
      const update = () => {
        engine.setActive(onScreen && document.visibilityState !== "hidden");
      };
      document.addEventListener("visibilitychange", update);
      cleanups.push(() => {
        document.removeEventListener("visibilitychange", update);
      });
      if (typeof IntersectionObserver !== "undefined") {
        const io = new IntersectionObserver(([entry]) => {
          onScreen = entry?.isIntersecting ?? true;
          update();
        });
        io.observe(box);
        cleanups.push(() => {
          io.disconnect();
        });
      }
      update();

      // A theme switch changes the class of <html>; the tokens are read again then.
      const mo = new MutationObserver(() => {
        engine.setPalette(readPalette(getComputedStyle(root)));
      });
      mo.observe(root, { attributes: true, attributeFilter: ["class"] });
      cleanups.push(() => {
        mo.disconnect();
      });
    });

    return () => {
      disposed = true;
      for (const c of cleanups) c();
      aurora?.destroy();
    };
  }, []);

  return (
    <div ref={ref} aria-hidden="true" data-testid="header-aurora" className="header-aurora pointer-events-none absolute inset-0 -z-10">
      <canvas ref={glowRef} data-layer="glow" className="absolute inset-0 h-full w-full" />
      <canvas ref={linesRef} data-layer="lines" className="absolute inset-0 h-full w-full" />
    </div>
  );
}
