// Scroll position of each wall history entry, saved right before a photo opens, so going back
// lands where the visitor was (AC-8.7). Keyed by the router location key. The number of photos
// shown ("Load more", AC-8.72) is kept with it, so the wall is as long as before when it scrolls.
const positions = new Map<string, number>();
const shownCounts = new Map<string, number>();

export const scrollMemory = {
  save(key: string, y: number, shown?: number): void {
    positions.set(key, y);
    if (shown !== undefined) shownCounts.set(key, shown);
  },
  /** How many photos the wall showed when the entry was left; dropped together with the position by `take`. */
  peekShown(key: string): number | undefined {
    return shownCounts.get(key);
  },
  take(key: string): number | undefined {
    const y = positions.get(key);
    positions.delete(key);
    shownCounts.delete(key);
    return y;
  },
  peek(key: string): number | undefined {
    return positions.get(key);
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
