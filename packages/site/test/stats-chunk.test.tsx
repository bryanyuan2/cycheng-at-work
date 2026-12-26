// The statistics page's code cannot be loaded. A file of its own: React.lazy keeps its result once loaded.
import { screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import zh from "../../../locales/zh-TW.json";
import { renderSite } from "./render.tsx";

vi.mock("../src/stats/StatsPage.tsx", () => {
  throw new Error("404");
});

it("AC-17.8: when the page's code cannot be loaded, the load error shows under the header", async () => {
  await renderSite([], { url: "/stats" });
  expect(await screen.findByRole("alert")).toHaveTextContent(zh.site.loadFailed);
  expect(screen.getByRole("button", { name: zh.common.retry })).toBeInTheDocument();
  expect(screen.getByRole("banner")).toBeInTheDocument();
});
