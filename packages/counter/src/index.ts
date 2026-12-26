import type { CachedRequestInit, Env } from "./cloudflare.ts";

interface Count {
  people: number;
}

const PHOTO_ID = /^[0-9a-f]{32}$/;
/** Seconds Cloudflare keeps index.json, so a burst of first visits reads it once. */
const INDEX_CACHE_SECONDS = 60;

/** Whether the published site lists the photo; null when index.json cannot be read. */
async function isPublished(id: string, indexUrl: string): Promise<boolean | null> {
  try {
    const init: CachedRequestInit = { cf: { cacheTtl: INDEX_CACHE_SECONDS } };
    const response = await fetch(indexUrl, init);
    if (!response.ok) return null;
    // Only the keys of photoYears matter here. Validating thousands of entries with the
    // shared schema would use up the CPU time of the free plan.
    const { photoYears } = (await response.json()) as { photoYears?: unknown };
    if (typeof photoYears !== "object" || photoYears === null) return null;
    return Object.hasOwn(photoYears, id);
  } catch {
    return null;
  }
}

async function handle(request: Request, env: Env): Promise<Response> {
  if (request.headers.get("Origin") !== env.SITE_ORIGIN) return new Response(null, { status: 403 });

  const headers = {
    "Access-Control-Allow-Origin": env.SITE_ORIGIN,
    "Cache-Control": "no-store",
    Vary: "Origin",
  };
  const refuse = (status: number) => new Response(null, { status, headers });
  const answer = (people: number) => Response.json({ people }, { headers });

  if (request.method !== "GET" && request.method !== "POST") return refuse(405);
  const id = new URL(request.url).pathname.slice(1);
  if (!PHOTO_ID.test(id)) return refuse(400);

  if (request.method === "GET") {
    const row = await env.DB.prepare("SELECT people FROM photo WHERE id = ?").bind(id).first<Count>();
    return answer(row?.people ?? 0);
  }

  // The address is only the key of Cloudflare's short-lived rate counter; it is never stored.
  const { success } = await env.LIMIT.limit({ key: request.headers.get("CF-Connecting-IP") ?? "unknown" });
  if (!success) return refuse(429);

  const counted = await env.DB.prepare("UPDATE photo SET people = people + 1 WHERE id = ? RETURNING people")
    .bind(id)
    .first<Count>();
  if (counted) return answer(counted.people);

  const published = await isPublished(id, env.INDEX_URL);
  if (published === null) return refuse(503);
  if (!published) return refuse(404);

  // Another first visit may have created the record meanwhile, so this adds to it if so.
  const created = await env.DB.prepare(
    "INSERT INTO photo (id, people) VALUES (?, 1) ON CONFLICT (id) DO UPDATE SET people = people + 1 RETURNING people",
  )
    .bind(id)
    .first<Count>();
  return created ? answer(created.people) : refuse(503);
}

export default { fetch: handle };
