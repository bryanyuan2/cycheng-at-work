// Types for the plain ESM script check-keys.mjs, used by its tests.
export function flatten(obj: Record<string, unknown>, prefix?: string): string[];
export function compareLocales(zh: Record<string, unknown>, en: Record<string, unknown>): string[];
export function checkDir(dir: string): string[];
