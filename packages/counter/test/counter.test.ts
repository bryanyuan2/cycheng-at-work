import { readFileSync } from "node:fs";
import type { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Env } from "../src/cloudflare.ts";
import worker from "../src/index.ts";
import { asD1, openDatabase } from "./d1.ts";

// The deployed values, so a mistake in wrangler.jsonc fails here (the file has no comments).
const config = JSON.parse(readFileSync(new URL("../wrangler.jsonc", import.meta.url), "utf8")) as {
  vars: { SITE_ORIGIN: string; INDEX_URL: string };
  d1_databases: { binding: string }[];
  ratelimits: { name: string }[];
};

const LISTED = "a".repeat(32);
const UNLISTED = "b".repeat(32);

let db: DatabaseSync;
let env: Env;
let photoYears: Record<string, number>;
let allowed: boolean;
const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  db = openDatabase();
  allowed = true;
  photoYears = { [LISTED]: 2026 };
  env = { ...config.vars, DB: asD1(db), LIMIT: { limit: () => Promise.resolve({ success: allowed }) } };
  fetchMock.mockReset();
  fetchMock.mockImplementation(() => Promise.resolve(Response.json({ photoYears })));
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  db.close();
});

function send(method: string, id: string, headers: Record<string, string> = {}): Promise<Response> {
  return worker.fetch(
    new Request(`https://counter.example/${id}`, { method, headers: { Origin: env.SITE_ORIGIN, ...headers } }),
    env,
  );
}
const seed = (id: string, people: number) => db.prepare("INSERT INTO photo VALUES (?, ?)").run(id, people);
const rows = () => db.prepare("SELECT id, people FROM photo ORDER BY id").all().map((row) => ({ ...row }));

describe("counting", () => {
  it("AC-16.1: a POST adds one and answers the new count", async () => {
    seed(LISTED, 41);
    const response = await send("POST", LISTED);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ people: 42 });
    expect(response.headers.get("Access-Control-Allow-Origin")).toBe(env.SITE_ORIGIN);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(rows()).toEqual([{ id: LISTED, people: 42 }]);
  });

  it.each([
    ["with a record", 5],
    ["without a record", 0],
  ])("AC-16.1: 20 requests sent together for a photo %s add exactly 20", async (_name, before) => {
    if (before > 0) seed(LISTED, before);
    const responses = await Promise.all(Array.from({ length: 20 }, () => send("POST", LISTED)));
    const counts = await Promise.all(responses.map(async (r) => ((await r.json()) as { people: number }).people));
    expect(counts.sort((a, b) => a - b)).toEqual(Array.from({ length: 20 }, (_, i) => before + i + 1));
    expect(rows()).toEqual([{ id: LISTED, people: before + 20 }]);
  });

  it("AC-16.4: a GET answers the count, 0 without a record, and writes nothing", async () => {
    seed(LISTED, 7);
    expect(await (await send("GET", LISTED)).json()).toEqual({ people: 7 });
    const missing = await send("GET", UNLISTED);
    expect(missing.status).toBe(200);
    expect(await missing.json()).toEqual({ people: 0 });
    expect(rows()).toEqual([{ id: LISTED, people: 7 }]);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("automatic setup", () => {
  it("AC-16.2: the first count of a published photo creates its record", async () => {
    const response = await send("POST", LISTED);
    expect(await response.json()).toEqual({ people: 1 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[0]).toBe(config.vars.INDEX_URL);

    expect(await (await send("POST", LISTED)).json()).toEqual({ people: 2 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("AC-16.2: a photo that is not published gets 404 until index.json lists it", async () => {
    expect((await send("POST", UNLISTED)).status).toBe(404);
    expect(rows()).toEqual([]);
    photoYears[UNLISTED] = 2026;
    expect(await (await send("POST", UNLISTED)).json()).toEqual({ people: 1 });
  });

  it.each<[string, () => Promise<Response>]>([
    ["cannot be reached", () => Promise.reject(new TypeError("network"))],
    ["answers an error", () => Promise.resolve(new Response("", { status: 500 }))],
    ["is not JSON", () => Promise.resolve(new Response("<!doctype html>"))],
    ["has no photoYears", () => Promise.resolve(Response.json({}))],
  ])("AC-16.2: answers 503 and creates nothing when index.json %s", async (_name, reply) => {
    fetchMock.mockImplementation(reply);
    expect((await send("POST", LISTED)).status).toBe(503);
    expect(rows()).toEqual([]);
  });
});

describe("refusals", () => {
  beforeEach(() => {
    seed(LISTED, 3);
  });
  afterEach(() => {
    expect(rows()).toEqual([{ id: LISTED, people: 3 }]);
  });

  it("AC-16.3: refuses a missing or foreign Origin with 403", async () => {
    for (const method of ["GET", "POST"]) {
      expect((await send(method, LISTED, { Origin: "https://example.com" })).status).toBe(403);
      const bare = new Request(`https://counter.example/${LISTED}`, { method });
      expect((await worker.fetch(bare, env)).status).toBe(403);
    }
  });

  it("AC-16.3: refuses anything but a photo id with 400", async () => {
    for (const id of ["", "abc", "A".repeat(32), "g".repeat(32), "a".repeat(33), `${LISTED}/`]) {
      expect((await send("GET", id)).status).toBe(400);
      expect((await send("POST", id)).status).toBe(400);
    }
  });

  it("AC-16.3: refuses other methods with 405", async () => {
    for (const method of ["PUT", "DELETE", "PATCH", "OPTIONS", "HEAD"]) {
      expect((await send(method, LISTED)).status).toBe(405);
    }
  });

  it("AC-16.3: refuses a POST over the rate limit with 429, and still answers a GET", async () => {
    allowed = false;
    expect((await send("POST", LISTED)).status).toBe(429);
    expect((await send("GET", LISTED)).status).toBe(200);
  });

  it("AC-16.3: wrangler.jsonc binds the names the Worker uses", () => {
    expect(config.d1_databases.map((d) => d.binding)).toEqual(["DB"]);
    expect(config.ratelimits.map((r) => r.name)).toEqual(["LIMIT"]);
  });
});

it("AC-16.5: stores only the photo id and the count", async () => {
  const personal = { "CF-Connecting-IP": "203.0.113.7", "User-Agent": "TestBrowser/1.0", Cookie: "visitor=xyz" };
  await send("POST", LISTED, personal);
  await send("POST", LISTED, personal);
  const tables = db.prepare("SELECT name FROM sqlite_schema WHERE type = 'table'").all();
  expect(tables.map((t) => t.name)).toEqual(["photo"]);
  const columns = db.prepare("SELECT name FROM pragma_table_info('photo')").all();
  expect(columns.map((c) => c.name)).toEqual(["id", "people"]);
  expect(rows()).toEqual([{ id: LISTED, people: 2 }]);
});
