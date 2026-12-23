// @vitest-environment jsdom
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { Photo } from "@gallery/shared";
import { md5Bytes } from "@gallery/shared/node";
import { makePhoto } from "../../test/fixtures.ts";
import { fakeApi, renderApp, thumbButton, thumbOf, tr } from "./helpers.tsx";

function manyPhotos(n: number): Photo[] {
  const out: Photo[] = [];
  for (let i = 0; i < n; i++) {
    const day = String(1 + (i % 28)).padStart(2, "0");
    const month = String(1 + (Math.floor(i / 28) % 12)).padStart(2, "0");
    const year = 2000 + Math.floor(i / (28 * 12));
    out.push(makePhoto({ id: md5Bytes(`wall-${i}`), takenAt: `${year}-${month}-${day}T12:00:00`, tags: i % 2 ? ["odd"] : [] }));
  }
  return out;
}

const thumbs = () => document.querySelectorAll('[data-testid="thumb"]');

function scrollWallTo(top: number) {
  const wall = screen.getByRole("grid");
  Object.defineProperty(wall, "scrollTop", { configurable: true, value: top });
  act(() => {
    wall.dispatchEvent(new Event("scroll"));
  });
}

describe("thumbnail wall", () => {
  it("AC-7.2 (automated part): with 5000 photos the DOM holds at most 200 thumbnails at the top, middle and end", async () => {
    const photos = manyPhotos(5000);
    await renderApp({ api: fakeApi(photos) });
    await waitFor(() => expect(thumbs().length).toBeGreaterThan(0));
    expect(thumbs().length).toBeLessThanOrEqual(200);
    const wall = screen.getByRole("grid");
    const rows = Number(wall.getAttribute("aria-rowcount"));
    expect(rows).toBe(Math.ceil(5000 / 6));
    const total = parseFloat((wall.firstElementChild as HTMLElement).style.height);

    scrollWallTo(total / 2);
    await waitFor(() => expect(document.querySelector('[role="row"][aria-rowindex="1"]')).toBeNull());
    expect(thumbs().length).toBeGreaterThan(0);
    expect(thumbs().length).toBeLessThanOrEqual(200);

    scrollWallTo(total - 768);
    await waitFor(() => expect(document.querySelector(`[role="row"][aria-rowindex="${rows}"]`)).not.toBeNull());
    expect(thumbs().length).toBeLessThanOrEqual(200);
    // The last photo in display order is rendered at the end.
    const last = [...photos].sort((a, b) => (a.takenAt < b.takenAt ? -1 : 1)).at(-1) as Photo;
    expect(thumbOf(last.id)).toBeInTheDocument();
  });

  it("wires click, Ctrl or Cmd, Shift, and select all to the selection rules", async () => {
    const photos = manyPhotos(30);
    const { user } = await renderApp({ api: fakeApi(photos), lang: "en" });
    await waitFor(() => expect(thumbs().length).toBe(30));
    const ids = [...thumbs()].map((el) => el.getAttribute("data-id") as string);
    const selected = () => [...document.querySelectorAll('[data-testid="thumb"][aria-selected="true"]')].map((el) => el.getAttribute("data-id"));

    await user.click(thumbButton(ids[2] as string));
    expect(selected()).toEqual([ids[2]]);
    await user.keyboard("{Control>}");
    await user.click(thumbButton(ids[4] as string));
    await user.keyboard("{/Control}");
    expect(selected()).toEqual([ids[2], ids[4]]);
    await user.keyboard("{Meta>}");
    await user.click(thumbButton(ids[2] as string));
    await user.keyboard("{/Meta}");
    expect(selected()).toEqual([ids[4]]);
    await user.keyboard("{Shift>}");
    await user.click(thumbButton(ids[7] as string));
    await user.keyboard("{/Shift}");
    // The last Ctrl or Cmd click (on ids[2]) set the anchor.
    expect(selected()).toEqual(ids.slice(2, 8));

    await user.click(screen.getByRole("button", { name: tr("en", "admin.selection.selectAllInFilter", { count: 30 }) }));
    expect(selected()).toHaveLength(30);
    expect(screen.getByText(tr("en", "admin.selection.count", { count: 30 }))).toBeInTheDocument();

  });

  it("regression: dragging across the wall no longer box-selects; Shift still selects a range", async () => {
    const photos = manyPhotos(30);
    const { user } = await renderApp({ api: fakeApi(photos), lang: "en" });
    await waitFor(() => expect(thumbs().length).toBe(30));
    const ids = [...thumbs()].map((el) => el.getAttribute("data-id") as string);
    const selected = () => [...document.querySelectorAll('[data-testid="thumb"][aria-selected="true"]')].map((el) => el.getAttribute("data-id"));

    await user.click(thumbButton(ids[1] as string));
    // Drag from inside the first cell to inside the second row's second cell (6 columns at 1024 px).
    const content = screen.getByRole("grid").firstElementChild as HTMLElement;
    fireEvent.mouseDown(content, { button: 0, clientX: 20, clientY: 20 });
    fireEvent.mouseMove(window, { clientX: 200, clientY: 200 });
    fireEvent.mouseUp(window, { clientX: 200, clientY: 200 });
    expect(selected()).toEqual([ids[1]]);
    expect(content.querySelector(".border-primary")).toBeNull();

    await user.keyboard("{Shift>}");
    await user.click(thumbButton(ids[8] as string));
    await user.keyboard("{/Shift}");
    expect(selected()).toEqual(ids.slice(1, 9));
  });

  it("loads thumbnails from the local cache and falls back to the CDN on error", async () => {
    const photos = manyPhotos(3);
    await renderApp({ api: fakeApi(photos), cdnBase: "https://cdn.test/" });
    await waitFor(() => expect(thumbs().length).toBe(3));
    const id = photos[0]?.id as string;
    const img = thumbOf(id).querySelector("img") as HTMLImageElement;
    expect(img.getAttribute("src")).toBe(`/thumbs/${id}.webp`);
    fireEvent.error(img);
    await waitFor(() => expect(thumbOf(id).querySelector("img")?.getAttribute("src")).toBe(`https://cdn.test/thumb/${id}.webp`));
  });

  it("filters by year, tag, no tags and hidden", async () => {
    const photos = manyPhotos(10);
    const { user } = await renderApp({ api: fakeApi(photos), lang: "en" });
    await waitFor(() => expect(thumbs().length).toBe(10));
    await user.click(screen.getByRole("button", { name: tr("en", "admin.filter.open") }));
    const panel = await screen.findByRole("dialog", { name: tr("en", "admin.filter.title") });
    await user.click(within(panel).getByRole("checkbox", { name: tr("en", "admin.filter.untagged") }));
    await waitFor(() => expect(thumbs().length).toBe(5));
    await user.click(within(panel).getByRole("checkbox", { name: tr("en", "admin.filter.hidden") }));
    expect(screen.getByText(tr("en", "admin.wall.empty"))).toBeInTheDocument();
    await user.click(within(panel).getByRole("button", { name: tr("en", "admin.filter.clear") }));
    await waitFor(() => expect(thumbs().length).toBe(10));
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await user.click(screen.getByRole("button", { name: /^odd/ }));
    await waitFor(() => expect(thumbs().length).toBe(5));
  });
});
