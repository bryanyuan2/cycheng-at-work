// The map's place while Leaflet loads. A file of its own: React.lazy keeps its result once loaded.
import { act, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LanguageProvider } from "@gallery/ui";
import en from "../../../../locales/en.json";
import zh from "../../../../locales/zh-TW.json";
import { MAP_BOX_CLASS } from "../../src/features/map/map-config.ts";
import { makePhoto, photoId } from "../fixtures.ts";

const chunk = vi.hoisted(() => ({ load: (): Promise<object> => Promise.resolve({}) }));
vi.mock("../../src/features/map/LocationMap.tsx", () => chunk.load());

beforeEach(() => {
  vi.resetModules();
});

async function renderSlot() {
  const { MapSlot } = await import("../../src/features/map/MapSlot.tsx");
  const { LanguageProvider: Provider } = await import("@gallery/ui");
  render(
    <Provider resources={{ "zh-TW": zh, en } satisfies Parameters<typeof LanguageProvider>[0]["resources"]}>
      <MapSlot photo={makePhoto({ id: photoId("a"), geo: { lat: 1, lng: 2 } })} />
    </Provider>,
  );
}

describe("location map while its chunk loads", () => {
  it("AC-8.76: a hidden box of the map's size holds its place until the map has loaded", async () => {
    let arrive: (m: object) => void = () => undefined;
    chunk.load = () => new Promise((r) => { arrive = r; });
    await renderSlot();
    const box = await screen.findByTestId("map-placeholder");
    expect(box).toHaveAttribute("aria-hidden", "true");
    expect(box).toHaveClass(...MAP_BOX_CLASS.split(" "));
    await act(async () => {
      arrive({ LocationMap: () => <div data-testid="map" /> });
      await Promise.resolve();
    });
    expect(await screen.findByTestId("map")).toBeInTheDocument();
    expect(screen.queryByTestId("map-placeholder")).toBeNull();
  });

  it("AC-8.76: when the chunk cannot be loaded the empty box stays and the page does not break", async () => {
    chunk.load = () => Promise.reject(new Error("gone after a redeploy"));
    await renderSlot();
    expect(await screen.findByTestId("map-placeholder")).toBeInTheDocument();
    await act(async () => {
      await new Promise((r) => setTimeout(r, 50));
    });
    expect(screen.getByTestId("map-placeholder")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2 })).toBeInTheDocument();
  });
});
