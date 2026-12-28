// Scroll position of each history entry of the wall and the statistics page, recorded as the page
// scrolls, so going back lands where the visitor was however the page was left (AC-8.7, AC-8.86).
// Keyed by the router location key. The number of photos the wall shows ("Load more", AC-8.72) is
// kept with it, so the wall is as long as before when it scrolls.
const positions = new Map<string, number>();
const shownCounts = new Map<string, number>();

export const scrollMemory = {
  save(key: string, y: number): void {
    positions.set(key, y);
  },
  saveShown(key: string, shown: number): void {
    shownCounts.set(key, shown);
  },
  /** How many photos the wall showed when the entry was left; undefined before "Load more" was pressed. */
  peekShown(key: string): number | undefined {
    return shownCounts.get(key);
  },
  peek(key: string): number | undefined {
    return positions.get(key);
  },
  /** Forgets every entry, as a page load does (for tests, which share this module). */
  clear(): void {
    positions.clear();
    shownCounts.clear();
  },
};

/** History state passed to the photo page when it is opened from the wall. */
export interface PhotoLocationState {
  fromWall: true;
  /** The wall's query string, so previous and next follow the same filters and order. */
  search: string;
}

export function isPhotoLocationState(v: unknown): v is PhotoLocationState {
  return typeof v === "object" && v !== null && (v as { fromWall?: unknown }).fromWall === true && typeof (v as { search?: unknown }).search === "string";
}
