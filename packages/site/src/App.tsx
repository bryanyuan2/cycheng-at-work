import { Suspense, lazy, useMemo } from "react";
import { Route, Routes } from "react-router";
import { LanguageProvider, ThemeProvider, ToastProvider } from "@gallery/ui";
import { GalleryProvider } from "./data/context.tsx";
import type { DataSource, SiteConfig } from "./data/source.ts";
import { GalleryStore } from "./data/store.ts";
import { GalleryPage } from "./gallery/GalleryPage.tsx";
import { Layout } from "./layout/Layout.tsx";
import { NotFound } from "./layout/NotFound.tsx";
import { LoadError, Loading } from "./layout/status.tsx";
import { PhotoPage } from "./photo/PhotoPage.tsx";

/** Trying again reloads the site: a chunk that is gone after a redeploy has a new name. */
function StatsPageMissing() {
  return (
    <LoadError
      onRetry={() => {
        window.location.reload();
      }}
    />
  );
}

/** In a chunk of its own: most visits never open it (AC-17.11). A chunk that cannot be loaded leaves the load error (AC-17.8). */
const StatsPage = lazy(() =>
  import("./stats/StatsPage.tsx").then(
    (m) => ({ default: m.StatsPage }),
    () => ({ default: StatsPageMissing }),
  ),
);

/** Single photo route; the URL holds only the photo id, never the year. */
const PHOTO_ROUTE = "photo/:id";
/** Statistics page (FR-17). */
const STATS_ROUTE = "stats";

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<GalleryPage />} />
        <Route path={PHOTO_ROUTE} element={<PhotoPage />} />
        <Route
          path={STATS_ROUTE}
          element={
            <Suspense fallback={<Loading />}>
              <StatsPage />
            </Suspense>
          }
        />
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
