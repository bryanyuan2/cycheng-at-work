// The counter service of FR-16 (packages/counter). Requests carry no body and no custom header,
// so browsers send no preflight.

/** Address of the service without a trailing slash; empty when the site has no counter. */
export function counterUrl(): string {
  return (import.meta.env.VITE_COUNTER_URL ?? "").replace(/\/+$/, "");
}

const markKey = (id: string) => `gallery.seen.${id}`;

function isMarked(id: string): boolean {
  try {
    return window.localStorage.getItem(markKey(id)) !== null;
  } catch {
    return false;
  }
}

function mark(id: string): void {
  try {
    window.localStorage.setItem(markKey(id), "1");
  } catch {
    // Storage is off or full: this browser counts again on its next visit.
  }
}

function peopleOf(body: unknown): number | null {
  if (typeof body !== "object" || body === null || !("people" in body)) return null;
  const { people } = body;
  return typeof people === "number" && Number.isSafeInteger(people) && people >= 0 ? people : null;
}

async function request(id: string): Promise<number | null> {
  const counted = isMarked(id);
  try {
    const response = await fetch(`${counterUrl()}/${id}`, { method: counted ? "GET" : "POST" });
    if (response.status !== 200) return null;
    if (!counted) mark(id);
    return peopleOf(await response.json());
  } catch {
    return null;
  }
}

const pending = new Map<string, Promise<number | null>>();

/**
 * Counts this browser for the photo once, or only reads the count when it was counted before.
 * Null when the service gives no usable answer. A photo opened again while its request is still
 * on the way shares that request, so it is never counted twice.
 */
export function countView(id: string): Promise<number | null> {
  const running = pending.get(id);
  if (running) return running;
  const started = request(id).finally(() => {
    pending.delete(id);
  });
  pending.set(id, started);
  return started;
}
