// The header aurora's drawing engine (AC-12.11): two purple streamlines over a soft glow,
// drawn with d3 on two canvases. HeaderAurora.tsx loads this module with a dynamic import, so d3
// stays out of the first bundle; it is the only ui file that imports d3.
import { interpolateRgb } from "d3-interpolate";
import { curveBasis, line } from "d3-shape";
import { timer, type Timer } from "d3-timer";

export type AuroraLevel = "high" | "medium" | "low" | "static";

interface LevelSpec {
  /** Frames per second; 0 draws one still frame. */
  fps: number;
  /** Resolution of the glow layer relative to CSS pixels: small and stretched, which blurs it for free. */
  glowScale: number;
  /** Highest device pixel ratio the line layer follows, so lines stay crisp but cost stays bounded. */
  dprCap: number;
}

export const LEVELS: Readonly<Record<AuroraLevel, LevelSpec>> = {
  high: { fps: 30, glowScale: 0.4, dprCap: 2 },
  medium: { fps: 24, glowScale: 0.33, dprCap: 1.5 },
  low: { fps: 15, glowScale: 0.25, dprCap: 1 },
  static: { fps: 0, glowScale: 0.4, dprCap: 2 },
};
const ORDER: readonly AuroraLevel[] = ["high", "medium", "low", "static"];

/** A frame costing more than this many milliseconds counts as heavy. */
export const HEAVY_FRAME_MS = 8;
/** Frames arriving later than this many times their interval count as late. */
export const LATE_FACTOR = 1.5;
/** Heavy or late frames must last this long before the quality steps down. */
export const STEP_DOWN_AFTER_MS = 1500;

/** Weak machines (4 cores or less, or 4 GB of memory or less) start at medium, others at high. */
export function initialLevel(nav: { hardwareConcurrency?: number; deviceMemory?: number }): AuroraLevel {
  const cores = nav.hardwareConcurrency ?? 8;
  const memory = nav.deviceMemory ?? 8;
  return cores <= 4 || memory <= 4 ? "medium" : "high";
}

/** The next level down; static stays static. */
export function lowerLevel(level: AuroraLevel): AuroraLevel {
  return ORDER[Math.min(ORDER.indexOf(level) + 1, ORDER.length - 1)] ?? "static";
}

/**
 * Tracks frame cost and spacing and says when to step down: after heavy or late frames have lasted
 * STEP_DOWN_AFTER_MS. It never steps up, so the quality does not swing back and forth.
 */
export class Governor {
  private drawEma = 0;
  private gapEma = 0;
  private lastFrame = 0;
  private badSince = 0;

  /** Records one frame drawn at `now` that took `drawMs`; returns true when the level should drop. */
  frame(now: number, drawMs: number, fps: number): boolean {
    if (this.lastFrame) this.gapEma = this.gapEma ? this.gapEma * 0.9 + (now - this.lastFrame) * 0.1 : now - this.lastFrame;
    this.lastFrame = now;
    this.drawEma = this.drawEma ? this.drawEma * 0.9 + drawMs * 0.1 : drawMs;
    const late = this.gapEma > (1000 / fps) * LATE_FACTOR;
    const heavy = this.drawEma > HEAVY_FRAME_MS;
    if (!late && !heavy) {
      this.badSince = 0;
      return false;
    }
    if (!this.badSince) {
      this.badSince = now;
      return false;
    }
    if (now - this.badSince < STEP_DOWN_AFTER_MS) return false;
    this.reset();
    return true;
  }

  /** Forgets the history, for example after a pause, so the gap does not count as a late frame. */
  reset(): void {
    this.drawEma = 0;
    this.gapEma = 0;
    this.lastFrame = 0;
    this.badSince = 0;
  }
}

/** The theme's aurora tokens from tokens.css (AC-12.11 c). */
export interface AuroraPalette {
  /** Glow colours: one gradient per ribbon. */
  ribbons: readonly (readonly [string, string])[];
  /** The one colour of every streamline. */
  line: string;
  blend: GlobalCompositeOperation;
  lineAlpha: number;
  glowAlpha: number;
}

const BLENDS: readonly string[] = ["screen", "lighter", "source-over", "multiply", "soft-light", "overlay"];

/** Reads the `--aurora-*` custom properties; missing ones leave the aurora invisible rather than wrong. */
export function readPalette(style: Pick<CSSStyleDeclaration, "getPropertyValue">): AuroraPalette {
  const v = (name: string) => style.getPropertyValue(name).trim();
  const num = (name: string) => {
    const n = Number.parseFloat(v(name));
    return Number.isFinite(n) ? n : 0;
  };
  const blend = v("--aurora-blend");
  return {
    ribbons: [1, 2].map((i) => [v(`--aurora-${String(i)}-from`), v(`--aurora-${String(i)}-to`)] as const),
    line: v("--aurora-line"),
    blend: (BLENDS.includes(blend) ? blend : "source-over") as GlobalCompositeOperation,
    lineAlpha: num("--aurora-line-alpha"),
    glowAlpha: num("--aurora-glow-alpha"),
  };
}

/**
 * The two ribbons, each one streamline over its glow (owner decision of 2026-12-25: two lines):
 * height (0 top, 1 bottom), wave count, amplitude, speed, phase.
 */
const RIBBONS = [
  { base: 0.36, waves: 1.3, amp: 0.2, speed: 0.11, phase: 0 },
  { base: 0.56, waves: 0.9, amp: 0.16, speed: 0.08, phase: 2.1 },
] as const;
type Ribbon = (typeof RIBBONS)[number];
/** Glow strokes as [width relative to the header height, relative alpha]; the widest fills the header. */
const GLOW_LAYERS = [
  [0.35, 1],
  [0.8, 0.6],
  [1.4, 0.4],
  [2.2, 0.28],
] as const;
const GLOW_SAMPLES = 14;
const LINE_SAMPLES = 28;
const LINE_WIDTH = 1;

export interface AuroraOptions {
  palette: AuroraPalette;
  level: AuroraLevel;
  /** Called whenever the level changes, so the container can show it (`data-quality`). */
  onLevel?: (level: AuroraLevel) => void;
  devicePixelRatio?: number;
  now?: () => number;
}

export interface Aurora {
  /** Applies new theme tokens and redraws. */
  setPalette(palette: AuroraPalette): void;
  /** Sets the canvas size in CSS pixels and redraws. */
  resize(width: number, height: number): void;
  /** Starts or stops the animation (the page's visibility, the header on screen). */
  setActive(active: boolean): void;
  /** True while a timer is running. */
  running(): boolean;
  level(): AuroraLevel;
  destroy(): void;
}

const range = (n: number) => Array.from({ length: n }, (_, i) => i / (n - 1));

/**
 * Creates the engine on the two layers. Returns null without a 2D context on either canvas, so
 * the header simply stays as it is (AC-12.11 f).
 */
export function createAurora(glowCanvas: HTMLCanvasElement, lineCanvas: HTMLCanvasElement, opts: AuroraOptions): Aurora | null {
  let gctx: CanvasRenderingContext2D | null = null;
  let lctx: CanvasRenderingContext2D | null = null;
  try {
    gctx = glowCanvas.getContext("2d");
    lctx = lineCanvas.getContext("2d");
  } catch {
    return null;
  }
  if (!gctx || !lctx) return null;
  const glow = gctx;
  const lines = lctx;
  const now = opts.now ?? (() => performance.now());
  const dpr = opts.devicePixelRatio ?? 1;
  let palette = opts.palette;
  let level = opts.level;
  let active = true;
  let width = 1;
  let height = 1;
  let lastT = 0;
  let lastDraw = -Infinity;
  let clock: Timer | null = null;
  const governor = new Governor();
  const glowXs = range(GLOW_SAMPLES);
  const lineXs = range(LINE_SAMPLES);
  const glowPath = line().curve(curveBasis).context(glow);
  const strandPath = line().curve(curveBasis).context(lines);

  // Both layers draw in CSS pixels; each canvas's transform maps them to its own resolution.
  function fit(canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D, scale: number) {
    const w = Math.max(1, Math.round(width * scale));
    const h = Math.max(1, Math.round(height * scale));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    ctx.setTransform(w / width, 0, 0, h / height, 0, 0);
  }

  function layout() {
    const spec = LEVELS[level];
    fit(glowCanvas, glow, spec.glowScale);
    fit(lineCanvas, lines, Math.min(dpr, spec.dprCap));
  }

  // Centre line of a ribbon: three sine octaves, a cheap stand-in for noise.
  function centre(rb: Ribbon, x: number, t: number) {
    const a = x * Math.PI * 2 * rb.waves + rb.phase;
    const v =
      0.62 * Math.sin(a + t * rb.speed * 6) +
      0.28 * Math.sin(a * 2.3 - t * rb.speed * 9 + rb.phase * 1.7) +
      0.1 * Math.sin(a * 5.1 + t * rb.speed * 13);
    return (rb.base + rb.amp * v) * height;
  }

  // A horizontal gradient whose stops drift with time, so the colour flows along the ribbon.
  function flow(ctx: CanvasRenderingContext2D, ri: number, t: number) {
    const [from, to] = palette.ribbons[ri] ?? ["", ""];
    const gradient = ctx.createLinearGradient(0, 0, width, 0);
    if (!from || !to) return gradient;
    const mix = interpolateRgb(from, to);
    for (let k = 0; k <= 4; k++) {
      const p = k / 4;
      gradient.addColorStop(p, mix(0.5 + 0.5 * Math.sin(p * 5 + t * 0.4 + ri * 2)));
    }
    return gradient;
  }

  function begin(ctx: CanvasRenderingContext2D) {
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = "source-over";
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.restore();
    ctx.globalCompositeOperation = palette.blend;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
  }

  function draw(t: number) {
    lastT = t;
    const breathe = 0.85 + 0.15 * Math.sin(t * 0.35);
    begin(glow);
    begin(lines);
    RIBBONS.forEach((rb, ri) => {
      // Glow: concentric strokes, each wider and fainter, the widest twice the header's height.
      glow.strokeStyle = flow(glow, ri, t);
      const path = glowXs.map((x): [number, number] => [x * width, centre(rb, x, t)]);
      for (const [w, a] of GLOW_LAYERS) {
        glow.globalAlpha = palette.glowAlpha * a * breathe;
        glow.lineWidth = w * height;
        glow.beginPath();
        glowPath(path);
        glow.stroke();
      }
      // Streamline: one thin unbroken stroke in the line colour along the ribbon's centre.
      lines.strokeStyle = palette.line;
      lines.lineWidth = LINE_WIDTH;
      lines.globalAlpha = palette.lineAlpha * breathe;
      lines.beginPath();
      strandPath(lineXs.map((x): [number, number] => [x * width, centre(rb, x, t)]));
      lines.stroke();
    });
    glow.globalAlpha = 1;
    lines.globalAlpha = 1;
  }

  function tick(elapsed: number) {
    const { fps } = LEVELS[level];
    // Frame cap: the aurora moves slowly, 15 to 30 frames per second are plenty.
    if (elapsed - lastDraw < 1000 / fps - 2) return;
    // Advance by whole intervals so the average never exceeds fps, even when frames come every 16 ms.
    lastDraw = Math.max(lastDraw + 1000 / fps, elapsed - 1000 / fps);
    const start = now();
    draw(elapsed / 1000);
    if (governor.frame(start, now() - start, fps)) setLevel(lowerLevel(level));
  }

  function sync() {
    const run = active && LEVELS[level].fps > 0;
    if (run && !clock) {
      governor.reset();
      lastDraw = -Infinity;
      const offset = lastT * 1000;
      clock = timer((elapsed) => {
        tick(elapsed + offset);
      });
    } else if (!run && clock) {
      clock.stop();
      clock = null;
    }
  }

  function setLevel(next: AuroraLevel) {
    level = next;
    layout();
    draw(lastT);
    opts.onLevel?.(level);
    sync();
  }

  layout();
  draw(0);
  opts.onLevel?.(level);
  sync();

  return {
    setPalette(next) {
      palette = next;
      draw(lastT);
    },
    resize(w, h) {
      width = Math.max(1, w);
      height = Math.max(1, h);
      layout();
      draw(lastT);
    },
    setActive(next) {
      active = next;
      sync();
    },
    running: () => clock !== null,
    level: () => level,
    destroy() {
      clock?.stop();
      clock = null;
    },
  };
}
