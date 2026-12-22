import { act, cleanup, screen, waitFor, within } from "@testing-library/react";
import { join } from "node:path";
import { readFileSync, readdirSync } from "node:fs";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import en from "../../../../locales/en.json";
import zh from "../../../../locales/zh-TW.json";
import { makePhoto, photoId } from "../fixtures.ts";
import { installIntersectionObserver, renderSite } from "../render.tsx";

const A = photoId("a");
const B = photoId("b");
const HIDDEN = photoId("hidden");
const photos = [
  makePhoto({ id: A, takenAt: "2024-08-01T09:00:00+08:00" }),
  makePhoto({ id: B, takenAt: "2024-02-01T09:00:00+08:00" }),
  makePhoto({ id: HIDDEN, takenAt: "2024-03-01T09:00:00+08:00", hidden: true }),
];

const giscusScripts = () => [...document.querySelectorAll<HTMLScriptElement>("script[src*=giscus]")];

beforeEach(() => {
  vi.stubEnv("VITE_GISCUS_REPO", "owner/repo");
  vi.stubEnv("VITE_GISCUS_REPO_ID", "R_fake");
  vi.stubEnv("VITE_GISCUS_CATEGORY", "General");
  vi.stubEnv("VITE_GISCUS_CATEGORY_ID", "DIC_fake");
});
afterEach(() => {
  vi.unstubAllEnvs();
});

async function openPhoto(id: string, options: Parameters<typeof renderSite>[1] = {}) {
  const io = installIntersectionObserver();
  const r = await renderSite(photos, { url: `/photo/${id}`, ...options });
  await screen.findByRole("heading", { name: (options.lang === "en" ? en : zh).photo.comments.title });
  return { io, ...r };
}

async function scriptFor(id: string, options: Parameters<typeof renderSite>[1] = {}) {
  const { io } = await openPhoto(id, options);
  act(() => {
    io.trigger();
  });
  await waitFor(() => {
    expect(giscusScripts()).toHaveLength(1);
  });
  const [script] = giscusScripts();
  if (!script) throw new Error("no Giscus script");
  return script;
}

describe("Giscus configuration", () => {
  it("AC-11.2: specific mapping with the photo id as term; same photo same term, different photos different terms", async () => {
    const first = await scriptFor(A);
    expect(first.getAttribute("data-mapping")).toBe("specific");
    expect(first.getAttribute("data-term")).toBe(A);
    cleanup();
    // A direct link and a wall navigation (router state) are the same route and give the same term.
    const again = await scriptFor(A);
    expect(again.getAttribute("data-term")).toBe(first.getAttribute("data-term"));
  });

  it("AC-11.2: two different photos yield different terms", async () => {
    const a = await scriptFor(A);
    const termA = a.getAttribute("data-term");
    cleanup();
    const b = await scriptFor(B);
    expect(b.getAttribute("data-term")).toBe(B);
    expect(b.getAttribute("data-term")).not.toBe(termA);
  });

  it("AC-11.3: strict mapping on a plain script; the site makes no GitHub API call", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const script = await scriptFor(A);
    expect(script.getAttribute("src")).toBe("https://giscus.app/client.js");
    expect(script.getAttribute("data-strict")).toBe("1");
    expect(script.getAttribute("data-repo")).toBe("owner/repo");
    expect(fetchSpy.mock.calls.map((c) => (typeof c[0] === "string" ? c[0] : "")).filter((u) => u.includes("github.com"))).toEqual([]);
    fetchSpy.mockRestore();
  });

  it("AC-11.4: reactions on, sign-in hint from the locale files, no authentication code of its own", async () => {
    const script = await scriptFor(A);
    expect(script.getAttribute("data-reactions-enabled")).toBe("1");
    expect(screen.getByText(zh.photo.comments.loginHint)).toBeInTheDocument();
    const dir = join(import.meta.dirname, "../../src/features/comments");
    for (const name of readdirSync(dir)) {
      expect(readFileSync(join(dir, name), "utf8")).not.toMatch(/oauth|access_token|api\.github\.com|localStorage/i);
    }
  });

  it("AC-11.4: the hint is shown in English too, without a key leaking", async () => {
    const io = installIntersectionObserver();
    await renderSite(photos, { url: `/photo/${A}`, lang: "en" });
    await screen.findByRole("heading", { name: en.photo.comments.title });
    act(() => {
      io.trigger();
    });
    expect(screen.getByText(en.photo.comments.loginHint)).toBeInTheDocument();
  });
});

describe("Giscus loading", () => {
  it("AC-11.5: hidden photos and the not-found page do not load the Giscus script", async () => {
    for (const url of [`/photo/${HIDDEN}`, `/photo/${photoId("unknown")}`, "/nowhere"]) {
      const io = installIntersectionObserver();
      const r = await renderSite(photos, { url });
      await screen.findByRole("heading", { level: 1 });
      act(() => {
        io.trigger();
      });
      expect(screen.queryByRole("heading", { name: zh.photo.comments.title })).toBeNull();
      expect(giscusScripts()).toHaveLength(0);
      r.unmount();
    }
  });

  it("AC-11.7: the thumbnail wall adds no Giscus script", async () => {
    const io = installIntersectionObserver();
    await renderSite(photos, { url: "/" });
    act(() => {
      io.trigger();
    });
    expect(document.querySelector("script[src*=giscus]")).toBeNull();
  });

  it("AC-11.7: the script is added only after the slot comes near the viewport", async () => {
    const { io } = await openPhoto(A);
    expect(giscusScripts()).toHaveLength(0);
    act(() => {
      io.trigger();
    });
    await waitFor(() => {
      expect(giscusScripts()).toHaveLength(1);
    });
  });

  it("AC-11.7: without the repo settings no script is ever added", async () => {
    vi.stubEnv("VITE_GISCUS_REPO", "");
    const { io } = await openPhoto(A);
    act(() => {
      io.trigger();
    });
    expect(giscusScripts()).toHaveLength(0);
  });

  it("shows the load error alert in both languages when the Giscus script fails to load", async () => {
    for (const lang of ["zh-TW", "en"] as const) {
      const script = await scriptFor(A, { lang });
      expect(screen.queryByRole("alert")).toBeNull();
      act(() => {
        script.dispatchEvent(new Event("error"));
      });
      expect(await screen.findByRole("alert")).toHaveTextContent((lang === "en" ? en : zh).comments.loadError);
      cleanup();
    }
  });
});

describe("Giscus language and theme", () => {
  it("AC-11.6: data-lang is zh-TW", async () => {
    const script = await scriptFor(A);
    expect(script.getAttribute("data-lang")).toBe("zh-TW");
  });

  it("AC-13.8: after switching the site language to English the script keeps data-lang zh-TW", async () => {
    const user = userEvent.setup();
    const { io } = await openPhoto(A);
    await user.click(within(screen.getByRole("banner")).getByRole("button", { name: zh.language.label }));
    await user.click(await screen.findByRole("menuitemradio", { name: "English" }));
    await screen.findByRole("heading", { name: en.photo.comments.title });
    act(() => {
      io.trigger();
    });
    await waitFor(() => {
      expect(giscusScripts()).toHaveLength(1);
    });
    expect(document.documentElement.lang).toBe("en");
    expect(giscusScripts()[0]?.getAttribute("data-lang")).toBe("zh-TW");
  });

  it("AC-11.6: switching the theme posts setConfig with the matching theme to the iframe", async () => {
    window.localStorage.setItem("gallery.theme", "light");
    const user = userEvent.setup();
    const script = await scriptFor(A, { lang: "en" });
    expect(script.getAttribute("data-theme")).toBe("light");
    const frame = document.createElement("iframe");
    frame.className = "giscus-frame";
    script.parentElement?.append(frame);
    const post = vi.fn();
    Object.defineProperty(frame, "contentWindow", { value: { postMessage: post } });
    await user.click(within(screen.getByRole("banner")).getByRole("button", { name: en.theme.toggle }));
    await user.click(await screen.findByRole("menuitemradio", { name: en.theme.dark }));
    await waitFor(() => {
      expect(post).toHaveBeenCalledWith({ giscus: { setConfig: { theme: "dark" } } }, "https://giscus.app");
    });
  });
});
