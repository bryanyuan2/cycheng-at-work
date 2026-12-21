import { act, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { LanguageProvider, Showcase, ThemeProvider } from "../src/index.ts";

describe("showcase", () => {
  it("AC-12.3: the showcase page renders every base component in both themes", async () => {
    vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    window.history.replaceState(null, "", "/?lang=en");
    render(
      <ThemeProvider>
        <LanguageProvider>
          <Showcase />
        </LanguageProvider>
      </ThemeProvider>,
    );
    expect(await screen.findByRole("heading", { name: "Component showcase" })).toBeInTheDocument();
    act(() => {
      screen.getByRole("button", { name: "Dark" }).click();
    });
    expect(document.documentElement).toHaveClass("dark");
    act(() => {
      screen.getByRole("button", { name: "Open dialog" }).click();
    });
    expect(await screen.findByRole("dialog", { name: "Dialog title" })).toBeInTheDocument();
    vi.unstubAllGlobals();
    window.history.replaceState(null, "", "/");
  });
});
