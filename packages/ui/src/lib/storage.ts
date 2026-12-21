// localStorage access that never throws: browsers that block site data throw a SecurityError
// on any access, and the gallery must still render with its defaults.

function storage(): Storage | undefined {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}

export function readStorage(key: string): string | null {
  try {
    return storage()?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

/** Stores `value`, or removes the key when it is null. Failures are ignored. */
export function writeStorage(key: string, value: string | null): void {
  try {
    const s = storage();
    if (value === null) s?.removeItem(key);
    else s?.setItem(key, value);
  } catch {
    // Storage blocked or full: the choice is simply not remembered.
  }
}
