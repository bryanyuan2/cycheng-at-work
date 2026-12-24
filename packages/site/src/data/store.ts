import type { GalleryIndex, Photo, YearKey } from "@gallery/shared";
import type { DataSource } from "./source.ts";

export interface GallerySnapshot {
  indexStatus: "loading" | "ready" | "error";
  index: GalleryIndex | undefined;
  /** Loaded photos per year file ("unknown" for photos-unknown.json). */
  years: ReadonlyMap<YearKey, readonly Photo[]>;
  loading: ReadonlySet<YearKey>;
  failed: ReadonlySet<YearKey>;
}

/**
 * Holds index.json and every year loaded so far. It lives above the routes, so going
 * from the wall to a photo and back never refetches or loses the loaded years.
 */
export class GalleryStore {
  private snapshot: GallerySnapshot = {
    indexStatus: "loading",
    index: undefined,
    years: new Map(),
    loading: new Set(),
    failed: new Set(),
  };
  private readonly listeners = new Set<() => void>();
  private indexPromise: Promise<void> | undefined;
  private readonly source: DataSource;

  constructor(source: DataSource) {
    this.source = source;
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSnapshot = (): GallerySnapshot => this.snapshot;

  private update(patch: Partial<GallerySnapshot>): void {
    this.snapshot = { ...this.snapshot, ...patch };
    for (const l of this.listeners) l();
  }

  /** Loads index.json once; a failed load can be retried. */
  loadIndex(): Promise<void> {
    if (this.indexPromise && this.snapshot.indexStatus !== "error") return this.indexPromise;
    if (this.snapshot.indexStatus === "error") this.update({ indexStatus: "loading" });
    this.indexPromise = this.source.loadIndex().then(
      (index) => {
        this.update({ index, indexStatus: "ready" });
      },
      (error: unknown) => {
        console.error("could not load index.json", error);
        this.update({ indexStatus: "error" });
      },
    );
    return this.indexPromise;
  }

  /** Loads the given years in parallel, one request per year; loaded or loading years are skipped. */
  async ensureYears(years: readonly YearKey[]): Promise<void> {
    const todo = years.filter((y) => !this.snapshot.years.has(y) && !this.snapshot.loading.has(y));
    if (todo.length === 0) return;
    const loading = new Set(this.snapshot.loading);
    const failed = new Set(this.snapshot.failed);
    for (const y of todo) {
      loading.add(y);
      failed.delete(y);
    }
    this.update({ loading, failed });
    await Promise.all(todo.map((y) => this.loadOne(y)));
  }

  private async loadOne(year: YearKey): Promise<void> {
    try {
      const photos = await this.source.loadYear(year);
      const years = new Map(this.snapshot.years);
      years.set(year, photos);
      const loading = new Set(this.snapshot.loading);
      loading.delete(year);
      this.update({ years, loading });
    } catch (error) {
      console.error(`could not load the photos of ${String(year)}`, error);
      const loading = new Set(this.snapshot.loading);
      loading.delete(year);
      const failed = new Set(this.snapshot.failed);
      failed.add(year);
      this.update({ loading, failed });
    }
  }
}
