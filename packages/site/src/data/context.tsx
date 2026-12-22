import { createContext, useContext, useEffect, useSyncExternalStore, type ReactNode } from "react";
import type { GalleryStore, GallerySnapshot } from "./store.ts";
import type { SiteConfig } from "./source.ts";

interface GalleryContextValue {
  store: GalleryStore;
  config: SiteConfig;
}

const GalleryContext = createContext<GalleryContextValue | null>(null);

export function GalleryProvider({ store, config, children }: GalleryContextValue & { children: ReactNode }) {
  useEffect(() => {
    void store.loadIndex();
  }, [store]);
  return <GalleryContext.Provider value={{ store, config }}>{children}</GalleryContext.Provider>;
}

function useGalleryContext(): GalleryContextValue {
  const ctx = useContext(GalleryContext);
  if (!ctx) throw new Error("useGallery must be used inside GalleryProvider");
  return ctx;
}

export function useGallery(): { store: GalleryStore; snapshot: GallerySnapshot } {
  const { store } = useGalleryContext();
  const snapshot = useSyncExternalStore(store.subscribe, store.getSnapshot);
  return { store, snapshot };
}

export function useSiteConfig(): SiteConfig {
  return useGalleryContext().config;
}
