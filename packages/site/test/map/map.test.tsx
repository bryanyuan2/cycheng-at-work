import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { circleMarker, map as leafletMap } from "leaflet";
import { beforeEach, describe, expect, it, vi } from "vitest";
import en from "../../../../locales/en.json";
import zh from "../../../../locales/zh-TW.json";
import { MAP_CLASS, MARKER_CLASS } from "../../src/features/map/map-config.ts";
import { makePhoto, photoId } from "../fixtures.ts";
import { installIntersectionObserver, renderSite } from "../render.tsx";

const markers: [number, number][] = [];
const setView = vi.fn();

vi.mock("leaflet", () => {
  const layer = () => ({ addTo: vi.fn().mockReturnThis() });
  return {
    map: vi.fn(() => {
      const m = { setView: (...args: unknown[]) => { setView(...args); return m; }, remove: vi.fn(), addLayer: vi.fn() };
      return m;
    }),
    tileLayer: vi.fn(layer),
    circleMarker: vi.fn((latlng: [number, number]) => {
      markers.push(latlng);
      return layer();
    }),
  };
});

beforeEach(() => {
  markers.length = 0;
  setView.mockClear();
  vi.mocked(leafletMap).mockClear();
  vi.mocked(circleMarker).mockClear();
});

async function open(photo: ReturnType<typeof makePhoto>, url = `/photo/${photo.id}`, lang: "zh-TW" | "en" = "zh-TW") {
  installIntersectionObserver();
  return renderSite([photo], { url, lang });
}

describe("location map on the photo page", () => {
  it("AC-8.30: one marker at geoOverride when both are set, centered at zoom 13", async () => {
    await open(makePhoto({ id: photoId("a"), geo: { lat: 1, lng: 2 }, geoOverride: { lat: 35.68, lng: 139.69 } }));
    await screen.findByTestId("map");
    expect(markers).toEqual([[35.68, 139.69]]);
    expect(setView).toHaveBeenCalledWith([35.68, 139.69], 13);
    expect(vi.mocked(leafletMap).mock.calls[0]?.[1]).toMatchObject({ scrollWheelZoom: false });
  });

  it("AC-8.30: geo is used when there is no override", async () => {
    await open(makePhoto({ id: photoId("a"), geo: { lat: 25.033, lng: 121.565 } }));
    await screen.findByTestId("map");
    expect(markers).toEqual([[25.033, 121.565]]);
  });

  it("AC-8.30: a photo without a location shows no map", async () => {
    await open(makePhoto({ id: photoId("a") }));
    await screen.findByRole("heading", { level: 1 });
    expect(screen.queryByTestId("map")).toBeNull();
    expect(markers).toHaveLength(0);
  });

  it("AC-8.30: the map is created once across a re-render (language switch)", async () => {
    const user = userEvent.setup();
    await open(makePhoto({ id: photoId("a"), geo: { lat: 25.033, lng: 121.565 } }));
    await screen.findByTestId("map");
    await user.click(within(screen.getByRole("banner")).getByRole("button", { name: zh.language.label }));
    await user.click(await screen.findByRole("menuitemradio", { name: "English" }));
    await screen.findByRole("heading", { name: "Location" });
    expect(leafletMap).toHaveBeenCalledTimes(1);
  });

  it("AC-8.30: there is no separate map page and no header map link", async () => {
    await open(makePhoto({ id: photoId("a"), geo: { lat: 1, lng: 2 } }), "/map", "en");
    expect(await screen.findByRole("heading", { name: en.site.notFound.title })).toBeInTheDocument();
    expect(screen.queryByTestId("map")).toBeNull();
    // The only header links are the app name, the statistics link (AC-17.9) and the owner's contact links (AC-8.40, 2026-12-25).
    const links = within(screen.getByRole("banner")).getAllByRole("link");
    expect(links.filter((a) => a.closest("[data-testid='contact-links']") === null)).toHaveLength(2);
    expect(links.map((a) => a.getAttribute("href"))).not.toContain("/map");
  });
});

const mapCss = readFileSync(resolve(import.meta.dirname, "../../src/features/map/map.css"), "utf8");
const tokensCss = readFileSync(resolve(import.meta.dirname, "../../../ui/src/styles/tokens.css"), "utf8");

/** Rules of a stylesheet as [selector, declarations], comments removed. */
function rules(css: string): [string, Record<string, string>][] {
  const plain = css.replace(/\/\*[\s\S]*?\*\//g, "");
  return [...plain.matchAll(/([^{}]+)\{([^}]*)\}/g)].map((m) => {
    const decls: Record<string, string> = {};
    for (const d of (m[2] ?? "").split(";")) {
      const at = d.indexOf(":");
      if (at > 0) decls[d.slice(0, at).trim()] = d.slice(at + 1).trim();
    }
    return [(m[1] ?? "").trim(), decls];
  });
}

function rule(selector: string): Record<string, string> {
  const found = rules(mapCss).find(([s]) => s === selector);
  if (!found) throw new Error(`no rule ${selector} in map.css`);
  return found[1];
}

/** Hex value of a token in the dark block of tokens.css, through `var(--name)`. */
function darkToken(value: string | undefined): string {
  const name = /^var\(--([\w-]+)\)$/.exec(value ?? "")?.[1];
  const dark = /\.dark\s*\{([^}]*)\}/.exec(tokensCss)?.[1] ?? "";
  const hex = new RegExp(`--${name ?? "?"}:\\s*(#[0-9a-f]{6})`, "i").exec(dark)?.[1];
  if (!hex) throw new Error(`${value ?? ""} is not a dark theme token`);
  return hex;
}

function expandHex(hex: string): string {
  return hex.length === 4 ? hex.replace(/[0-9a-f]/gi, (c) => c + c) : hex;
}

function luminance(hex: string): number {
  const full = expandHex(hex);
  const [r, g, b] = [1, 3, 5].map((i): number => {
    const c = parseInt(full.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

describe("dark map style (W4.2)", () => {
  it("AC-8.43: the dark theme filters the tile pane and colors the marker and frame with the map tokens; the light theme is untouched", () => {
    const all = rules(mapCss);
    expect(all.length).toBeGreaterThan(0);
    // Every selector in the list is scoped to the dark class on <html> and the map container.
    for (const [selector] of all) {
      for (const part of selector.split(",")) expect(part.trim(), selector).toMatch(new RegExp(`^\\.dark \\.${MAP_CLASS}\\b`));
    }
    expect(rule(`.dark .${MAP_CLASS} .leaflet-tile-pane`).filter).toMatch(/invert\(/);
    expect(rule(`.dark .${MAP_CLASS} .leaflet-tile-pane`).filter).toMatch(/sepia\(|hue-rotate\(/);
    const marker = rule(`.dark .${MAP_CLASS} .${MARKER_CLASS}`);
    expect(marker.fill).toBe("var(--map-marker)");
    expect(marker.stroke).toBe("var(--map-marker-stroke)");
    const frame = rule(`.dark .${MAP_CLASS}`);
    expect(frame["border-color"]).toBe("var(--map-frame)");
    expect(frame.background).toBe("var(--map-base)");
    // Every color in the file comes from a token; no literal (AC-12.2).
    expect(mapCss).not.toMatch(/#[0-9a-f]{3,8}\b|\b(rgba?|hsla?|oklch|oklab)\(/i);
  });

  it("AC-8.43: the map container and marker carry the classes the dark style targets", async () => {
    await open(makePhoto({ id: photoId("a"), geo: { lat: 25.033, lng: 121.565 } }));
    expect(await screen.findByTestId("map")).toHaveClass(MAP_CLASS);
    expect(vi.mocked(circleMarker).mock.calls[0]?.[1]).toMatchObject({ className: MARKER_CLASS });
  });

  it("AC-8.43: switching the theme on an open photo page restyles the same map without a new instance", async () => {
    const user = userEvent.setup();
    await open(makePhoto({ id: photoId("a"), geo: { lat: 25.033, lng: 121.565 } }), undefined, "en");
    const container = await screen.findByTestId("map");
    expect(document.documentElement.classList.contains("dark")).toBe(false);
    for (const theme of ["Dark", "Light", "Dark"]) {
      await user.click(within(screen.getByRole("banner")).getByRole("button", { name: en.theme.toggle }));
      await user.click(await screen.findByRole("menuitemradio", { name: theme }));
      expect(document.documentElement.classList.contains("dark")).toBe(theme === "Dark");
      // The style follows the dark class: the same container stays mounted and keeps its class.
      expect(screen.getByTestId("map")).toBe(container);
      expect(container).toHaveClass(MAP_CLASS);
    }
    expect(leafletMap).toHaveBeenCalledTimes(1);
    expect(circleMarker).toHaveBeenCalledTimes(1);
    document.documentElement.classList.remove("dark");
  });

  it("AC-8.43: the attribution text and its link keep WCAG AA contrast in both themes", () => {
    // Dark: tokens on the opaque dark base set by map.css.
    const attribution = rule(`.dark .${MAP_CLASS} .leaflet-control-attribution`);
    const base = darkToken(attribution.background);
    expect(contrast(darkToken(attribution.color), base)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(darkToken(rule(`.dark .${MAP_CLASS} .leaflet-control-attribution a`).color), base)).toBeGreaterThanOrEqual(4.5);
    // Light: Leaflet's own colors (unchanged by map.css) on its white attribution background.
    const leaflet = readFileSync(createRequire(import.meta.url).resolve("leaflet/dist/leaflet.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    // The opaque hex value of `prop` in a rule whose selector list holds `selector` (a later rgba() fallback is ignored).
    const colorOf = (selector: string, prop: string) => {
      for (const m of leaflet.matchAll(/([^{}]+)\{([^}]*)\}/g)) {
        if (!(m[1] ?? "").split(",").map((x) => x.trim()).includes(selector)) continue;
        const hex = new RegExp(`(?:^|[;\\s])${prop}\\s*:\\s*(#[0-9a-f]{3,6})\\b`, "i").exec(m[2] ?? "")?.[1];
        if (hex) return hex;
      }
      return undefined;
    };
    const text = colorOf(".leaflet-control-attribution", "color");
    const link = colorOf(".leaflet-container a", "color");
    const background = colorOf(".leaflet-container .leaflet-control-attribution", "background");
    expect([text, link, background].every(Boolean)).toBe(true);
    expect(contrast(text ?? "", background ?? "")).toBeGreaterThanOrEqual(4.5);
    expect(contrast(link ?? "", background ?? "")).toBeGreaterThanOrEqual(4.5);
  });
});
