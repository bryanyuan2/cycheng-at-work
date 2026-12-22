// Scroll position of each wall history entry, saved right before a photo opens, so going back
// lands where the visitor was (AC-8.7). Keyed by the router location key.
const positions = new Map<string, number>();

export const scrollMemory = {
  save(key: string, y: number): void {
    positions.set(key, y);
  },
  take(key: string): number | undefined {
    const y = positions.get(key);
    positions.delete(key);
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
