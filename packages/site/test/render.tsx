import { act, render, screen, within } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";
import { MemoryRouter, useLocation } from "react-router";
import { buildIndex, photoYearKey, type ConfigInput, type Photo, type YearKey } from "@gallery/shared";
import { SiteApp } from "../src/App.tsx";
import type { DataSource, SiteConfig } from "../src/data/source.ts";

export interface FakeSource extends DataSource {
  /** Every request in order: "index.json", "photos-YYYY.json" or "photos-unknown.json". */
  calls: string[];
}

/** In-memory data source with the same content the build publishes (hidden photos removed). */
export function fakeSource(photos: readonly Photo[], config: ConfigInput = {}, options: { failYears?: YearKey[] } = {}): FakeSource {
  const visible = photos.filter((p) => !p.hidden);
  const calls: string[] = [];
  return {
    calls,
    loadIndex() {
      calls.push("index.json");
      return Promise.resolve(buildIndex(visible, config));
    },
    loadYear(year) {
      calls.push(`photos-${year}.json`);
      if (options.failYears?.includes(year)) return Promise.reject(new Error("boom"));
      return Promise.resolve(visible.filter((p) => photoYearKey(p) === year));
    },
  };
}

/** Shows the router location so tests can assert on it. */
export function LocationProbe() {
  const loc = useLocation();
  return <output data-testid="location">{`${loc.pathname}${loc.search}`}</output>;
}

export interface RenderSiteOptions {
  url?: string;
  basename?: string;
  config?: SiteConfig;
  lang?: "zh-TW" | "en";
  source?: DataSource;
}

export async function renderSite(photos: readonly Photo[], options: RenderSiteOptions = {}) {
  window.localStorage.setItem("gallery.lang", options.lang ?? "zh-TW");
  const source = options.source ?? fakeSource(photos);
  const url = options.url ?? "/";
  const basename = options.basename;
  const ui = (
    <MemoryRouter initialEntries={[basename && basename !== "/" ? `${basename}${url}` : url]} {...(basename ? { basename } : {})}>
      <SiteApp source={source} config={options.config ?? {}} />
      <LocationProbe />
    </MemoryRouter>
  );
  const result = render(ui);
  await screen.findByRole("banner");
  await act(async () => {
    await Promise.resolve();
  });
  return { ...result, source, ui };
}

export function location(): string {
  return screen.getByTestId("location").textContent;
}

/** Controllable IntersectionObserver: `trigger()` reports every observed element as visible. */
export function installIntersectionObserver() {
  const observers = new Set<{ cb: IntersectionObserverCallback; els: Set<Element> }>();
  class FakeIO {
    private readonly entry: { cb: IntersectionObserverCallback; els: Set<Element> };
    constructor(cb: IntersectionObserverCallback) {
      this.entry = { cb, els: new Set() };
      observers.add(this.entry);
    }
    observe(el: Element) {
      this.entry.els.add(el);
    }
    unobserve(el: Element) {
      this.entry.els.delete(el);
    }
    disconnect() {
      observers.delete(this.entry);
    }
    takeRecords() {
      return [];
    }
  }
  Object.defineProperty(window, "IntersectionObserver", { value: FakeIO, configurable: true, writable: true });
  return {
    trigger() {
      for (const o of [...observers]) {
        const entries = [...o.els].map((target) => ({ target, isIntersecting: true }) as unknown as IntersectionObserverEntry);
        if (entries.length) o.cb(entries, {} as IntersectionObserver);
      }
    },
    count: () => observers.size,
  };
}

/** Photo ids currently on the wall, in DOM order. */
export function wallIds(): string[] {
  return [...document.querySelectorAll<HTMLElement>("[data-photo-id]")].map((el) => el.dataset.photoId ?? "");
}

/** The year toolbar's menu button (AC-8.52); its text is the shown year and its count. */
export function yearButton(): HTMLElement {
  return within(screen.getByTestId("year-bar")).getAllByRole("button")[0] as HTMLElement;
}

/** Opens the year menu and chooses the item whose text starts with `year` ("2024", "所有年份"). */
export async function chooseYear(user: UserEvent, year: string) {
  await user.click(yearButton());
  await user.click(await screen.findByRole("menuitemradio", { name: new RegExp(`^(✓)?${year} \\(`) }));
}
