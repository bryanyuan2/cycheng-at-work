import { act, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { LanguageProvider, ThemeProvider } from "@gallery/ui";
import { GalleryProvider } from "../src/data/context.tsx";
import { GalleryStore } from "../src/data/store.ts";
import { fakeSource } from "./render.tsx";

describe("pixel camera placeholder (AC-8.62)", () => {
  it("AC-8.62: a placeholder with the camera's size classes holds the place until the camera loads", async () => {
    // Hold the camera module back so React.lazy stays suspended.
    let finish: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      finish = resolve;
    });
    vi.doMock("../src/layout/PixelCamera.tsx", async () => {
      await gate;
      return {
        default: () => (
          <div
            data-testid="pixel-camera"
            className="aspect-[4/3] w-24 sm:w-28 motion-safe:animate-bounce"
          />
        ),
      };
    });
    const { NotFound } = await import("../src/layout/NotFound.tsx");
    window.localStorage.setItem("gallery.lang", "zh-TW");
    const store = new GalleryStore(fakeSource([]));
    render(
      <MemoryRouter>
        <ThemeProvider>
          <LanguageProvider>
            <GalleryProvider store={store} config={{}}>
              <NotFound variant="page" />
            </GalleryProvider>
          </LanguageProvider>
        </ThemeProvider>
      </MemoryRouter>,
    );
    const placeholder = await screen.findByTestId("pixel-camera-placeholder");
    expect(placeholder).toHaveClass("aspect-[4/3]", "w-24", "sm:w-28");
    expect(screen.queryByTestId("pixel-camera")).not.toBeInTheDocument();
    await act(async () => {
      finish();
      await gate;
    });
    expect(await screen.findByTestId("pixel-camera")).toBeInTheDocument();
    expect(
      screen.queryByTestId("pixel-camera-placeholder"),
    ).not.toBeInTheDocument();
  });
});
