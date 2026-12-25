// @vitest-environment jsdom
// Admin aligned with the site (FR-7, FR-12): shared header and theme menu, tag bar and filter
// panel, the shared EXIF summaries, and placeholder thumbnails for the local preview.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { Photo } from "@gallery/shared";
import { md5Bytes } from "@gallery/shared/node";
import { THEME_STORAGE_KEY, createI18n, exifSummary, shootingSummary } from "@gallery/ui";
import { makePhoto } from "../../test/fixtures.ts";
import { bundles, fakeApi, renderApp, thumbButton, thumbOf, tr } from "./helpers.tsx";

const thumbs = () => [...document.querySelectorAll<HTMLElement>('[data-testid="thumb"]')].map((el) => el.dataset.id ?? "");
const selected = () => [...document.querySelectorAll('[data-testid="thumb"][aria-selected="true"]')];
const id = (n: number) => md5Bytes(`shell-${n}`);

/** Tags a..j on 20 photos: "a" on every second, "b" on every third, the rest once each. */
function taggedPhotos(): Photo[] {
  const rare = ["c", "d", "e", "f", "g", "h", "i", "j"];
  return Array.from({ length: 20 }, (_, i) => {
    const tags = [...(i % 2 === 0 ? ["a"] : []), ...(i % 3 === 0 ? ["b"] : []), ...(i < rare.length ? [rare[i] as string] : [])];
    return makePhoto({ id: id(i), takenAt: `${2023 + (i % 2)}-03-${String(1 + i).padStart(2, "0")}T10:00:00`, tags: tags.sort(), hidden: i === 18 });
  });
}

describe("admin tag bar and filter panel", () => {
  it("AC-7.14: a tag bar of chips with counts and More; two tags show exactly the photos having both", async () => {
    const photos = taggedPhotos();
    const { user } = await renderApp({ api: fakeApi(photos), lang: "en" });
    await waitFor(() => expect(thumbs()).toHaveLength(20));
    const bar = screen.getByRole("toolbar", { name: tr("en", "admin.filter.tagBar") });
    // "All" is pressed; chips carry their counts (a: 10, b: 7); default featuredLimit 8 sends the rest to More.
    expect(within(bar).getByRole("button", { name: tr("en", "admin.filter.allTags") })).toHaveAttribute("aria-pressed", "true");
    const chipA = within(bar).getByRole("button", { name: /^a/ });
    const chipB = within(bar).getByRole("button", { name: /^b/ });
    expect(chipA).toHaveTextContent("a10");
    expect(chipB).toHaveTextContent("b7");
    const chips = within(bar).getAllByRole("button", { pressed: false });
    expect(chips).toHaveLength(8);
    const more = within(bar).getByRole("button", { name: tr("en", "admin.filter.more") });

    await user.click(chipA);
    await user.click(chipB);
    expect(chipA).toHaveAttribute("aria-pressed", "true");
    expect(chipB).toHaveAttribute("aria-pressed", "true");
    const both = photos.filter((p) => p.tags.includes("a") && p.tags.includes("b")).map((p) => p.id);
    await waitFor(() => expect(thumbs().sort()).toEqual([...both].sort()));

    // A tag from More joins the selection as a chip.
    await user.click(screen.getByRole("button", { name: tr("en", "admin.filter.allTags") }));
    await user.click(more);
    const items = await screen.findAllByRole("menuitemradio");
    const rare = items[0] as HTMLElement;
    const tag = rare.textContent.replace(/^✓?/, "").split(" ")[0] ?? "";
    await user.click(rare);
    expect(within(bar).getByRole("button", { name: new RegExp(`^${tag}`) })).toHaveAttribute("aria-pressed", "true");
    await waitFor(() => expect(thumbs()).toEqual(photos.filter((p) => p.tags.includes(tag)).map((p) => p.id)));
  });

  it("AC-7.14: there is no Filter button or panel; year, filing and hidden are chips, and changing filters clears the selection", async () => {
    const photos = taggedPhotos();
    const { user } = await renderApp({ api: fakeApi(photos), lang: "en" });
    await waitFor(() => expect(thumbs()).toHaveLength(20));
    expect(screen.queryByRole("button", { name: "Filter" })).toBeNull();
    expect(screen.queryByRole("dialog", { name: "Filter photos" })).toBeNull();
    for (const lang of ["zh-TW", "en"] as const) {
      const bundle = bundles[lang] as { admin: { filter: Record<string, string> } };
      expect(bundle.admin.filter).not.toHaveProperty("open");
      expect(bundle.admin.filter).not.toHaveProperty("title");
    }
    await user.click(thumbButton(id(0)));
    expect(selected()).toHaveLength(1);

    // Changing a tag clears the selection.
    await user.click(within(screen.getByRole("toolbar", { name: tr("en", "admin.filter.tagBar") })).getByRole("button", { name: /^a/ }));
    expect(selected()).toHaveLength(0);
    await user.click(screen.getByRole("button", { name: tr("en", "admin.filter.allTags") }));

    const row = screen.getByRole("toolbar", { name: tr("en", "admin.years.label") });
    await user.click(thumbButton(id(1)));
    expect(selected()).toHaveLength(1);
    await user.click(within(row).getByRole("button", { name: /^2023/ }));
    await waitFor(() => expect(thumbs().sort()).toEqual(photos.filter((p) => p.year === 2023).map((p) => p.id).sort()));
    expect(selected()).toHaveLength(0);
    await user.click(within(row).getByRole("button", { name: tr("en", "admin.filter.hidden") }));
    await waitFor(() => expect(thumbs()).toEqual([id(18)]));
    await user.click(within(row).getByRole("button", { name: tr("en", "admin.filter.hidden") }));
    await user.click(within(row).getByRole("button", { name: new RegExp(`^${tr("en", "admin.filing.unfiled")}`) }));
    await waitFor(() => expect(thumbs()).toEqual(photos.filter((p) => p.year === 2023 && p.tags.length === 0).map((p) => p.id)));
  });
});

describe("admin EXIF section", () => {
  const exif = { camera: "Fujifilm X-T5", lens: "XF35mmF1.4 R", focalLength: 35, focalLength35: 52, fNumber: 2.8, exposureTime: 0.004, iso: 400, exposureBias: -1.33 };

  for (const lang of ["zh-TW", "en"] as const) {
    it(`AC-7.13: the read-only EXIF section shows the site's EXIF and shooting summary lines (${lang})`, async () => {
      const photo = makePhoto({ id: id(100), exif });
      const { user } = await renderApp({ api: fakeApi([photo]), lang });
      await waitFor(() => expect(thumbs()).toHaveLength(1));
      await user.click(thumbButton(photo.id));
      const panel = within(screen.getByRole("complementary"));
      const t = (await createI18n({ lang, resources: bundles })).t;
      expect(panel.getByTestId("exif-summary").textContent).toBe(exifSummary({ takenAt: photo.takenAt, camera: exif.camera, lens: exif.lens }, lang));
      expect(panel.getByTestId("shooting-summary").textContent).toBe(shootingSummary(exif, t));
      expect(panel.getByTestId("shooting-summary").textContent).toBe(
        lang === "en" ? "35 mm (52 mm equiv.) · f/2.8 · 1/250 s · ISO 400 · -1.3 EV" : "35 mm（等效 52 mm） · f/2.8 · 1/250 s · ISO 400 · -1.3 EV",
      );
      // File name, size and GPS stay.
      expect(panel.getByText(photo.original.name)).toBeInTheDocument();
    });
  }

  it("AC-7.13: without shooting fields no shooting line is rendered", async () => {
    const photo = makePhoto({ id: id(101), exif: {} });
    const { user } = await renderApp({ api: fakeApi([photo]), lang: "en" });
    await waitFor(() => expect(thumbs()).toHaveLength(1));
    await user.click(thumbButton(photo.id));
    expect(screen.queryByTestId("shooting-summary")).toBeNull();
    expect(screen.getByTestId("exif-summary").textContent).toBe(exifSummary({ takenAt: photo.takenAt }, "en"));
  });

  it("AC-7.13: admin imports both summary functions from @gallery/ui and has no formatting code of its own", () => {
    const uiDir = resolve(import.meta.dirname, "..");
    const files = (dir: string): string[] =>
      readdirSync(dir).flatMap((name) => {
        const p = join(dir, name);
        if (statSync(p).isDirectory()) return name === "test" ? [] : files(p);
        return /\.tsx?$/.test(name) ? [p] : [];
      });
    const sources = files(uiDir);
    const edit = readFileSync(join(uiDir, "components/EditPanel.tsx"), "utf8");
    expect(edit).toMatch(/import \{[^}]*\bexifSummary\b[^}]*\} from "@gallery\/ui";/);
    expect(edit).toMatch(/import \{[^}]*\bshootingSummary\b[^}]*\} from "@gallery\/ui";/);
    const offenders = sources
      .filter((f) => /function\s+(exifSummary|shootingSummary)\b|\bEV\b|ISO \$\{|f\/\$\{|\$\{[^}]*\} mm\b|exposureTime|fNumber|focalLength|exposureBias/.test(readFileSync(f, "utf8")))
      .map((f) => relative(uiDir, f));
    expect(offenders).toEqual([]);
  });
});

describe("admin app shell", () => {
  it("AC-12.8: the admin renders the shared header; its outer element and container classes equal the site header snapshot", async () => {
    await renderApp({ api: fakeApi([]), lang: "en" });
    const snap = readFileSync(resolve(import.meta.dirname, "../../../ui/test/__snapshots__/header.site.html"), "utf8");
    // The container is the header's first div that starts with its class; the aurora layer of
    // AC-12.11 comes before it (feature change feat/header-aurora, 2026-12-25).
    const [, headerClass] = /^<header class="([^"]*)">/.exec(snap) ?? [];
    const [, containerClass] = /\n<div class="([^"]*)">/.exec(snap) ?? [];
    expect(headerClass).toBeTruthy();
    expect(containerClass).toContain("max-w-screen-2xl");
    const banner = screen.getByRole("banner");
    expect(banner.tagName).toBe("HEADER");
    expect(banner.className).toBe(headerClass);
    expect((banner.children[0] as HTMLElement).dataset["testid"]).toBe("header-aurora");
    expect((banner.children[1] as HTMLElement).className).toBe(containerClass);
    expect(banner).toHaveTextContent(tr("en", "admin.title"));
    expect(within(banner).getByRole("button", { name: tr("en", "language.label") })).toBeInTheDocument();
    expect(within(banner).getByRole("button", { name: tr("en", "theme.toggle") })).toBeInTheDocument();
    // Editing actions sit in the toolbar row under the header.
    const toolbar = screen.getByRole("toolbar", { name: tr("en", "admin.toolbar.label") });
    expect(banner.compareDocumentPosition(toolbar) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    for (const key of ["admin.history.undo", "admin.history.redo", "admin.tags.manage", "admin.save.save"]) {
      expect(within(toolbar).getByRole("button", { name: tr("en", key) })).toBeInTheDocument();
    }
  });

  it("AC-12.7: the admin theme menu applies dark at once, keeps it after a reload, and system follows prefers-color-scheme", async () => {
    const listeners = new Set<() => void>();
    const mq = { matches: false, addEventListener: (_: string, l: () => void) => listeners.add(l), removeEventListener: (_: string, l: () => void) => listeners.delete(l) };
    vi.stubGlobal("matchMedia", () => mq);
    try {
      const first = await renderApp({ api: fakeApi([]), lang: "en" });
      await first.user.click(screen.getByRole("button", { name: tr("en", "theme.toggle") }));
      await first.user.click(await screen.findByRole("menuitemradio", { name: tr("en", "theme.dark") }));
      expect(document.documentElement.classList.contains("dark")).toBe(true);
      expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("dark");
      first.unmount();
      document.documentElement.className = "";
      const second = await renderApp({ api: fakeApi([]), lang: "en" });
      expect(document.documentElement.classList.contains("dark")).toBe(true);
      await second.user.click(screen.getByRole("button", { name: tr("en", "theme.toggle") }));
      await second.user.click(await screen.findByRole("menuitemradio", { name: tr("en", "theme.system") }));
      expect(document.documentElement.classList.contains("dark")).toBe(false);
      mq.matches = true;
      listeners.forEach((l) => {
        l();
      });
      await waitFor(() => expect(document.documentElement.classList.contains("dark")).toBe(true));
    } finally {
      vi.unstubAllGlobals();
      document.documentElement.className = "";
    }
  });
});

describe("local preview thumbnails", () => {
  const HOST = ["placehold", "co"].join(".");

  it("AC-8.38: with the placeholder setting a missing local thumbnail falls back to a placeholder of its size instead of the CDN", async () => {
    const photo = makePhoto({ id: id(200), title: "Harbour" });
    await renderApp({ api: fakeApi([photo]), cdnBase: "https://cdn.test", placeholder: true });
    await waitFor(() => expect(thumbs()).toHaveLength(1));
    const img = thumbOf(photo.id).querySelector("img") as HTMLImageElement;
    expect(img.getAttribute("src")).toBe(`/thumbs/${photo.id}.webp`);
    fireEvent.error(img);
    await waitFor(() => expect(thumbOf(photo.id).querySelector("img")?.getAttribute("src")).toBe(`https://${HOST}/480x320?text=Harbour`));
  });

  it("AC-8.38: without the setting (the default) the fallback stays the CDN", async () => {
    const photo = makePhoto({ id: id(201) });
    await renderApp({ api: fakeApi([photo]), cdnBase: "https://cdn.test" });
    await waitFor(() => expect(thumbs()).toHaveLength(1));
    fireEvent.error(thumbOf(photo.id).querySelector("img") as HTMLImageElement);
    await waitFor(() => expect(thumbOf(photo.id).querySelector("img")?.getAttribute("src")).toBe(`https://cdn.test/thumb/${photo.id}.webp`));
  });
});
