import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { downloadKey, type Photo } from "@gallery/shared";
import { LanguageProvider } from "@gallery/ui";
import { DownloadSlot } from "../../src/features/download/DownloadSlot.tsx";
import { makePhoto, photoId } from "../fixtures.ts";
import { installIntersectionObserver, renderSite } from "../render.tsx";

const CDN = "https://cdn.example.test";
const siteSrc = resolve(dirname(fileURLToPath(import.meta.url)), "../../src");

let fetchSpy: ReturnType<typeof vi.fn>;
beforeEach(() => {
  fetchSpy = vi.fn(() => Promise.reject(new Error("no network in tests")));
  vi.stubGlobal("fetch", fetchSpy);
});
afterEach(() => vi.unstubAllGlobals());

async function renderSlot(photo: Photo, lang: "zh-TW" | "en" = "zh-TW") {
  window.localStorage.setItem("gallery.lang", lang);
  const result = render(
    <LanguageProvider>
      <div data-testid="slot">
        <DownloadSlot photo={photo} />
      </div>
    </LanguageProvider>,
  );
  await screen.findByTestId("slot");
  return result;
}

/** Every URL-bearing attribute in the document. */
function documentUrls(): string[] {
  const urls: string[] = [];
  for (const el of document.querySelectorAll("*")) {
    for (const attr of ["src", "href", "srcset", "poster", "data-src"]) {
      const value = el.getAttribute(attr);
      if (value) urls.push(...(attr === "srcset" ? value.split(",").map((s) => s.trim().split(/\s+/)[0] ?? "") : [value]));
    }
  }
  return urls;
}

function fetchedUrls(): string[] {
  return fetchSpy.mock.calls.map((args: unknown[]) => String(args[0]));
}

const downloadable = (overrides: Partial<Photo> = {}) =>
  makePhoto({ id: photoId("dl"), downloadable: true, original: { name: "台北 夜景.JPG", ext: "jpg", mime: "image/jpeg", bytes: 7_200_000, key: `originals/2024/05/${photoId("dl")}.jpg` }, ...overrides });

describe("download slot", () => {
  it("AC-8.24: a downloadable photo shows the button with format and size, linking to the CDN download copy with the download attribute", async () => {
    for (const lang of ["zh-TW", "en"] as const) {
      const photo = downloadable();
      const { unmount } = await renderSlot(photo, lang);
      const link = await screen.findByRole("link");
      expect(link).toHaveAttribute("href", `${CDN}/${downloadKey(photo.original.key)}`);
      expect(link).toHaveAttribute("href", `${CDN}/downloads/2024/05/${photo.id}.jpg`);
      expect(link).toHaveAttribute("download");
      expect(link).toHaveTextContent(lang === "en" ? "Download original" : "下載原始檔");
      expect(link).toHaveTextContent("JPG");
      expect(link).toHaveTextContent("7.2 MB");
      expect(link.textContent).not.toMatch(/download\.|\{\{/);
      unmount();
    }
  });

  it("AC-8.24: the button is filled with the calendar green, its details in the same text color", async () => {
    await renderSlot(downloadable());
    const link = await screen.findByRole("link");
    expect(link).toHaveClass("bg-calendar-toggle", "text-calendar-toggle-foreground");
    expect(link).not.toHaveClass("bg-background");
    expect(link.querySelector(".text-muted-foreground")).toBeNull();
  });

  it("AC-8.24: size is original.bytes in MB with one decimal and the format follows original.ext", async () => {
    const photo = downloadable({ original: { name: "a.heic", ext: "heic", mime: "image/heic", bytes: 12_345_678, key: `originals/2024/05/${photoId("dl")}.heic` } });
    await renderSlot(photo, "en");
    const link = await screen.findByRole("link");
    expect(link).toHaveTextContent("HEIC");
    expect(link).toHaveTextContent("12.3 MB");
  });

  it("AC-8.24: a photo that is not downloadable shows no button", async () => {
    await renderSlot(downloadable({ downloadable: false }));
    expect(within(screen.getByTestId("slot")).queryByRole("link")).toBeNull();
    expect(screen.getByTestId("slot")).toBeEmptyDOMElement();
  });

  it("AC-8.28: a photo with hidden: true given directly to the slot renders no button", async () => {
    await renderSlot(downloadable({ hidden: true }));
    expect(screen.getByTestId("slot")).toBeEmptyDOMElement();
  });
});

describe("no page loads an original", () => {
  const list = () => [
    downloadable(),
    makePhoto({ id: photoId("plain"), takenAt: "2024-04-01T09:00:00+08:00" }),
    makePhoto({ id: photoId("dl2"), takenAt: "2024-03-01T09:00:00+08:00", downloadable: true }),
  ];

  it("AC-8.23: the wall, the photo page and the slot use only thumb/medium/large URLs plus one downloads/ link on the photo page", async () => {
    // Thumbnail wall: no downloads/ link at all.
    const io = installIntersectionObserver();
    const wall = await renderSite(list(), { url: "/" });
    io.trigger();
    await screen.findAllByRole("img");
    const wallCdn = documentUrls().filter((u) => u.startsWith(CDN));
    expect(wallCdn.length).toBeGreaterThan(0);
    for (const url of wallCdn) expect(url).toMatch(new RegExp(`^${CDN}/(thumb|medium|large)/[0-9a-f]{32}\\.webp$`));
    expect(documentUrls().filter((u) => u.includes("originals/") || u.includes("downloads/"))).toEqual([]);
    wall.unmount();

    // Single photo page of a downloadable photo: exactly one downloads/ link.
    installIntersectionObserver();
    const photo = downloadable();
    await renderSite(list(), { url: `/photo/${photo.id}` });
    await screen.findByTestId("photo-details");
    const pageUrls = documentUrls();
    expect(pageUrls.filter((u) => u.includes("originals/"))).toEqual([]);
    const pageCdn = pageUrls.filter((u) => u.startsWith(CDN));
    for (const url of pageCdn) expect(url).toMatch(new RegExp(`^${CDN}/((thumb|medium|large)/[0-9a-f]{32}\\.webp|downloads/)`));
    expect(pageCdn.filter((u) => u.includes("/downloads/"))).toEqual([`${CDN}/${downloadKey(photo.original.key)}`]);

    // Nothing was fetched from the CDN, and no request ever names an original.
    expect(fetchedUrls().filter((u) => u.startsWith(CDN) || u.includes("originals/"))).toEqual([]);
  });

  it("AC-8.23: a photo page of a non-downloadable photo has no downloads/ link", async () => {
    installIntersectionObserver();
    await renderSite(list(), { url: `/photo/${photoId("plain")}` });
    await screen.findByTestId("photo-details");
    expect(documentUrls().filter((u) => u.includes("downloads/") || u.includes("originals/"))).toEqual([]);
    expect(screen.queryByRole("link", { name: /下載原始檔/ })).toBeNull();
  });

  it("AC-8.24: the photo page shows the button in both languages without breaking the details", async () => {
    for (const lang of ["zh-TW", "en"] as const) {
      installIntersectionObserver();
      const photo = downloadable();
      const r = await renderSite(list(), { url: `/photo/${photo.id}`, lang });
      const link = await screen.findByRole("link", { name: lang === "en" ? /Download original/ : /下載原始檔/ });
      expect(link).toHaveTextContent("JPG");
      expect(link).toHaveTextContent("7.2 MB");
      r.unmount();
    }
  });

  it("AC-8.24: regression: the photo page puts the download button above the photo, right of the share button, at the same height", async () => {
    installIntersectionObserver();
    const photo = downloadable();
    await renderSite(list(), { url: `/photo/${photo.id}` });
    const link = await screen.findByRole("link", { name: /下載原始檔/ });
    const share = screen.getByRole("button", { name: /^(分享|複製連結)$/ });
    expect(within(screen.getByTestId("photo-details")).queryByRole("link", { name: /下載原始檔/ })).toBeNull();
    expect(link.parentElement).toBe(share.parentElement);
    expect(share.compareDocumentPosition(link) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(link.compareDocumentPosition(screen.getByRole("img", { name: /.+/ })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // Same height as the share button: the default h-10 size, never grown by wrapped text.
    expect(link).toHaveClass("h-10", "whitespace-nowrap");
    expect(link).not.toHaveClass("h-auto");
  });

  it("AC-6.7: the site never fetches CDN URLs (no CORS needed in v1)", () => {
    const files = (dir: string): string[] =>
      readdirSync(dir).flatMap((name) => {
        const p = join(dir, name);
        return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(name) ? [p] : [];
      });
    const offenders = files(siteSrc)
      .filter((f) => /\bfetch\s*\(|XMLHttpRequest|new\s+Request\s*\(/.test(readFileSync(f, "utf8")))
      .filter((f) => /cdnBaseUrl|VITE_CDN_BASE_URL|imageUrl|downloadUrl/.test(readFileSync(f, "utf8")))
      .map((f) => relative(siteSrc, f));
    expect(offenders).toEqual([]);
  });
});
