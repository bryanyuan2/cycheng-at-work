import { act, fireEvent, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makePhoto, photoId } from "./fixtures.ts";
import { installIntersectionObserver, renderSite } from "./render.tsx";

const SERVICE = "https://counter.example";
const ID = photoId("main");
const FIRST = photoId("first");
const NEXT = photoId("next");
const HIDDEN = photoId("hidden");
const PHOTOS = [
  makePhoto({ id: FIRST, takenAt: "2024-05-03T10:00:00" }),
  makePhoto({ id: ID, takenAt: "2024-05-02T10:00:00" }),
  makePhoto({ id: NEXT, takenAt: "2024-05-01T10:00:00" }),
  makePhoto({ id: HIDDEN, takenAt: "2024-04-01T10:00:00", hidden: true }),
];
const MARK = `gallery.seen.${ID}`;

const fetchMock = vi.fn<typeof fetch>();
let visibility: DocumentVisibilityState;

beforeEach(() => {
  vi.stubEnv("VITE_COUNTER_URL", SERVICE);
  visibility = "visible";
  vi.spyOn(document, "visibilityState", "get").mockImplementation(() => visibility);
  fetchMock.mockReset();
  fetchMock.mockImplementation(() => Promise.resolve(Response.json({ people: 1284 })));
  vi.stubGlobal("fetch", fetchMock);
  installIntersectionObserver();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** Lets promises settle and the given time pass. */
const pass = (ms: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
const mainImage = () => document.querySelector('[data-testid="photo-box"] img:not([aria-hidden])') as HTMLImageElement;
const requests = () => fetchMock.mock.calls.map(([url, init]) => `${init?.method ?? "GET"} ${url as string}`);
const line = () => screen.getByTestId("view-count");

/**
 * Renders the photo before ID on the real clock, then goes on to ID on the fake one, so ID's
 * second starts exactly here. The first photo's image never settles, so it sends nothing.
 */
async function open(options: Parameters<typeof renderSite>[1] = {}, settle: "load" | "error" | null = "load") {
  await renderSite(PHOTOS, { url: `/photo/${FIRST}`, ...options });
  await screen.findByTestId("photo-details");
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] });
  await goNext(settle);
}

async function goNext(settle: "load" | "error" | null = "load") {
  fireEvent.click(screen.getByRole("button", { name: /^(下一張|Next photo)$/ }));
  await pass(0);
  if (settle) fireEvent[settle](mainImage());
}

function setVisibility(value: DocumentVisibilityState) {
  visibility = value;
  act(() => {
    document.dispatchEvent(new Event("visibilitychange"));
  });
}

describe("counting", () => {
  it("AC-16.6: one POST after one second, and the mark only after its 200 answer", async () => {
    let answer: (r: Response) => void = () => undefined;
    fetchMock.mockImplementation(() => new Promise((resolve) => (answer = resolve)));
    await open();
    await pass(999);
    expect(requests()).toEqual([]);
    await pass(1);
    expect(requests()).toEqual([`POST ${SERVICE}/${ID}`]);
    expect(localStorage.getItem(MARK)).toBeNull();
    answer(Response.json({ people: 1284 }));
    await pass(5000);
    expect(localStorage.getItem(MARK)).not.toBeNull();
    expect(requests()).toHaveLength(1);
    expect(fetchMock.mock.calls[0]?.[1]).toEqual({ method: "POST" });
  });

  it("AC-16.6: a marked browser only reads the count", async () => {
    localStorage.setItem(MARK, "1");
    await open();
    await pass(5000);
    expect(requests()).toEqual([`GET ${SERVICE}/${ID}`]);
    expect(line()).toHaveTextContent("1,284 人看過");
  });

  it.each([404, 429, 503])("AC-16.6: a %i answer leaves the browser unmarked", async (status) => {
    fetchMock.mockImplementation(() => Promise.resolve(new Response(null, { status })));
    await open();
    await pass(1000);
    expect(requests()).toHaveLength(1);
    expect(localStorage.getItem(MARK)).toBeNull();
  });

  it("AC-16.6: a photo left within a second sends nothing", async () => {
    await open();
    await pass(900);
    await goNext();
    await pass(900);
    expect(requests()).toEqual([]);
    await pass(100);
    expect(requests()).toEqual([`POST ${SERVICE}/${NEXT}`]);
  });

  it("AC-16.6: time in a hidden tab does not count", async () => {
    await open();
    await pass(600);
    setVisibility("hidden");
    await pass(5000);
    expect(requests()).toEqual([]);
    setVisibility("visible");
    await pass(399);
    expect(requests()).toEqual([]);
    await pass(1);
    expect(requests()).toHaveLength(1);
  });

  it("AC-16.6: a late answer still marks its own photo and never shows on another", async () => {
    let answer: (r: Response) => void = () => undefined;
    fetchMock.mockImplementationOnce(() => new Promise((resolve) => (answer = resolve)));
    await open();
    await pass(1000);
    await goNext();
    answer(Response.json({ people: 77 }));
    await pass(0);
    expect(line()).toBeEmptyDOMElement();
    expect(localStorage.getItem(MARK)).not.toBeNull();
    await pass(1000);
    expect(line()).toHaveTextContent("1,284 人看過");
  });

  it("AC-16.6: coming back while the request is on the way does not count twice", async () => {
    let answer: (r: Response) => void = () => undefined;
    fetchMock.mockImplementationOnce(() => new Promise((resolve) => (answer = resolve)));
    await open();
    await pass(1000);
    await goNext(null);
    fireEvent.click(screen.getByRole("button", { name: "上一張" }));
    await pass(0);
    fireEvent.load(mainImage());
    await pass(1000);
    answer(Response.json({ people: 5 }));
    await pass(0);
    expect(requests()).toEqual([`POST ${SERVICE}/${ID}`]);
    expect(line()).toHaveTextContent("5 人看過");
  });

  it("AC-16.6: with localStorage unavailable the page works and still shows the count", async () => {
    await open({}, null);
    vi.spyOn(window, "localStorage", "get").mockImplementation(() => {
      throw new DOMException("denied", "SecurityError");
    });
    fireEvent.load(mainImage());
    await pass(1000);
    expect(requests()).toEqual([`POST ${SERVICE}/${ID}`]);
    expect(line()).toHaveTextContent("1,284 人看過");
  });
});

describe("the line under the title", () => {
  it.each([
    ["zh-TW", 1284, "1,284 人看過"],
    ["zh-TW", 1, "1 人看過"],
    ["en", 1284, "Seen by 1,284 people"],
    ["en", 1, "Seen by 1 person"],
  ] as const)("AC-16.7: %s, %i: %s", async (lang, people, text) => {
    fetchMock.mockImplementation(() => Promise.resolve(Response.json({ people })));
    await open({ lang });
    expect(screen.getByRole("heading", { level: 1 }).nextElementSibling).toBe(line());
    expect(line()).toBeEmptyDOMElement();
    await pass(1000);
    expect(line().textContent).toBe(text);
    expect(line().querySelector("svg")).toHaveAttribute("aria-hidden", "true");
  });

  it("AC-16.7: without VITE_COUNTER_URL there is no line and no request", async () => {
    vi.stubEnv("VITE_COUNTER_URL", "");
    await open();
    await pass(5000);
    expect(screen.queryByTestId("view-count")).toBeNull();
    expect(requests()).toEqual([]);
  });

  it.each<[string, () => Promise<Response>]>([
    ["a failed request", () => Promise.reject(new TypeError("network"))],
    ["an error answer", () => Promise.resolve(Response.json({ people: 3 }, { status: 503 }))],
    ["an answer that is not JSON", () => Promise.resolve(new Response("<!doctype html>"))],
    ["an answer without a count", () => Promise.resolve(Response.json({ people: "3" }))],
  ])("AC-16.7: %s leaves the line empty and the page as it was", async (_name, reply) => {
    fetchMock.mockImplementation(reply);
    await open();
    const before = document.body.innerHTML;
    await pass(5000);
    expect(requests()).toHaveLength(1);
    expect(line()).toBeEmptyDOMElement();
    expect(document.body.innerHTML).toBe(before);
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

describe("where and when it asks", () => {
  it.each(["load", "error"] as const)("AC-16.10: nothing is sent before the main image's %s event", async (event) => {
    await open({}, null);
    fireEvent.load(document.querySelector('[data-testid="photo-box"] img[aria-hidden]') as HTMLImageElement);
    await pass(10_000);
    expect(requests()).toEqual([]);
    fireEvent[event](mainImage());
    await pass(0);
    expect(requests()).toEqual([`POST ${SERVICE}/${ID}`]);
  });

  it.each([
    ["the wall", "/"],
    ["an unknown photo", `/photo/${photoId("nobody")}`],
    ["a hidden photo", `/photo/${HIDDEN}`],
  ])("AC-16.10: %s sends no request", async (_name, url) => {
    await renderSite(PHOTOS, { url });
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] });
    for (const img of document.querySelectorAll("img")) fireEvent.load(img);
    await pass(5000);
    expect(requests()).toEqual([]);
    expect(screen.queryByTestId("view-count")).toBeNull();
  });
});
