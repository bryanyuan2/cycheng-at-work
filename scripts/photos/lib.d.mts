// Types of the helpers of scripts/photos/lib.mjs that tests import.
export function readPhotos(dir?: string): Record<string, unknown>[];
export function yearKeyOf(photo: { year?: number }): number | "unknown";
export function countBy<T>(items: readonly T[], key: (item: T) => string | number): Record<string, number>;
