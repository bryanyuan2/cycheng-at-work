import { useMemo } from "react";
import { Route, Routes } from "react-router";
import { LanguageProvider, ThemeProvider, ToastProvider } from "@gallery/ui";
import { GalleryProvider } from "./data/context.tsx";
import type { DataSource, SiteConfig } from "./data/source.ts";
import { GalleryStore } from "./data/store.ts";
import { GalleryPage } from "./gallery/GalleryPage.tsx";
import { StatsPage } from "./gallery/StatsPage.tsx";
import { Layout } from "./layout/Layout.tsx";
import { NotFound } from "./layout/NotFound.tsx";
import { STATS_PATH } from "./layout/main-pages.ts";
import { PhotoPage } from "./photo/PhotoPage.tsx";

/** Single photo route; the URL holds only the photo id, never the year. */
const PHOTO_ROUTE = "photo/:id";

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<GalleryPage />} />
        <Route path={STATS_PATH} element={<StatsPage />} />
        <Route path={PHOTO_ROUTE} element={<PhotoPage />} />
        <Route path="*" element={<NotFound variant="page" />} />
      </Route>
    </Routes>
  );
}

export interface SiteAppProps {
  source: DataSource;
  config: SiteConfig;
  /** Test hook: replaces the locale files. */
  resources?: Parameters<typeof LanguageProvider>[0]["resources"];
}

/** The whole site below the router (BrowserRouter in main.tsx, MemoryRouter in tests). */
export function SiteApp({ source, config, resources }: SiteAppProps) {
  const store = useMemo(() => new GalleryStore(source), [source]);
  return (
    <ThemeProvider>
      <LanguageProvider resources={resources}>
        <ToastProvider>
          <GalleryProvider store={store} config={config}>
            <AppRoutes />
          </GalleryProvider>
        </ToastProvider>
      </LanguageProvider>
    </ThemeProvider>
  );
}
