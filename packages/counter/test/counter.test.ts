import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildTemplate } from "../scripts/build.mjs";
import { handler, type UrlRequest, type UrlResponse } from "../src/index.ts";
import * as dynamodb from "./dynamodb.ts";

// The deployed values, so a mistake in template.json fails here.
interface Template {
  Resources: {
    Table: { Properties: { KeySchema: unknown; AttributeDefinitions: unknown } };
    Function: { Properties: { Handler: string; Environment: { Variables: Record<string, unknown> } } };
  };
}
const template = JSON.parse(readFileSync(new URL("../template.json", import.meta.url), "utf8")) as Template;
const { SITE_ORIGIN, INDEX_URL } = template.Resources.Function.Properties.Environment.Variables as {
  SITE_ORIGIN: string;
  INDEX_URL: string;
};

const LISTED = "a".repeat(32);
const UNLISTED = "b".repeat(32);

let photoYears: Record<string, number>;
const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  dynamodb.items.clear();
  dynamodb.failure.error = null;
  photoYears = { [LISTED]: 2026 };
  vi.stubEnv("TABLE_NAME", "gallery-counter");
  vi.stubEnv("SITE_ORIGIN", SITE_ORIGIN);
  vi.stubEnv("INDEX_URL", INDEX_URL);
  fetchMock.mockReset();
  fetchMock.mockImplementation(() => Promise.resolve(Response.json({ photoYears })));
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  // The next test starts in a new minute, with the rate limit unused.
  vi.setSystemTime(Date.now() + 60_000);
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

let addresses = 0;
function request(method: string, id: string, headers: UrlRequest["headers"], sourceIp: string): UrlRequest {
  return { rawPath: `/${id}`, headers, requestContext: { http: { method, sourceIp } } };
}
function send(method: string, id: string, headers: UrlRequest["headers"] = {}, sourceIp = `192.0.2.${addresses++ % 250}`) {
  return handler(request(method, id, { origin: SITE_ORIGIN, ...headers }, sourceIp));
}
const peopleOf = (response: UrlResponse) => (JSON.parse(response.body ?? "null") as { people: number }).people;
const seed = (id: string, people: number) => dynamodb.items.set(id, { id: { S: id }, people: { N: String(people) } });
const rows = () => [...dynamodb.items.values()].map((item) => ({ id: item.id?.S, people: Number(item.people?.N) }));

describe("counting", () => {
  it("AC-16.1: a POST adds one and answers the new count", async () => {
    seed(LISTED, 41);
    const response = await send("POST", LISTED);
    expect(response.statusCode).toBe(200);
    expect(response.body).toBe('{"people":42}');
    expect(response.headers?.["Access-Control-Allow-Origin"]).toBe(SITE_ORIGIN);
    expect(response.headers?.["Cache-Control"]).toBe("no-store");
    expect(rows()).toEqual([{ id: LISTED, people: 42 }]);
  });

  it.each([
    ["with a record", 5],
    ["without a record", 0],
  ])("AC-16.1: 20 requests sent together for a photo %s add exactly 20", async (_name, before) => {
    if (before > 0) seed(LISTED, before);
    const responses = await Promise.all(Array.from({ length: 20 }, () => send("POST", LISTED)));
    const counts = responses.map(peopleOf);
    expect(counts.sort((a, b) => a - b)).toEqual(Array.from({ length: 20 }, (_, i) => before + i + 1));
    expect(rows()).toEqual([{ id: LISTED, people: before + 20 }]);
  });

  it("AC-16.4: a GET answers the count, 0 without a record, and writes nothing", async () => {
    seed(LISTED, 7);
    expect(peopleOf(await send("GET", LISTED))).toBe(7);
    const missing = await send("GET", UNLISTED);
    expect(missing.statusCode).toBe(200);
    expect(peopleOf(missing)).toBe(0);
    expect(rows()).toEqual([{ id: LISTED, people: 7 }]);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("automatic setup", () => {
  it("AC-16.2: the first count of a published photo creates its record", async () => {
    const response = await send("POST", LISTED);
    expect(peopleOf(response)).toBe(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[0]).toBe(INDEX_URL);

    expect(peopleOf(await send("POST", LISTED))).toBe(2);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("AC-16.2: a photo that is not published gets 404 until index.json lists it", async () => {
    expect((await send("POST", UNLISTED)).statusCode).toBe(404);
    expect(rows()).toEqual([]);
    photoYears[UNLISTED] = 2026;
    expect(peopleOf(await send("POST", UNLISTED))).toBe(1);
  });

  it.each<[string, () => Promise<Response>]>([
    ["cannot be reached", () => Promise.reject(new TypeError("network"))],
    ["answers an error", () => Promise.resolve(new Response("", { status: 500 }))],
    ["is not JSON", () => Promise.resolve(new Response("<!doctype html>"))],
    ["has no photoYears", () => Promise.resolve(Response.json({}))],
  ])("AC-16.2: answers 503 and creates nothing when index.json %s", async (_name, reply) => {
    fetchMock.mockImplementation(reply);
    expect((await send("POST", LISTED)).statusCode).toBe(503);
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
      expect((await send(method, LISTED, { origin: "https://example.com" })).statusCode).toBe(403);
      expect((await handler(request(method, LISTED, {}, "192.0.2.1"))).statusCode).toBe(403);
    }
  });

  it("AC-16.3: refuses anything but a photo id with 400", async () => {
    for (const id of ["", "abc", "A".repeat(32), "g".repeat(32), "a".repeat(33), `${LISTED}/`]) {
      expect((await send("GET", id)).statusCode).toBe(400);
      expect((await send("POST", id)).statusCode).toBe(400);
    }
  });

  it("AC-16.3: refuses other methods with 405", async () => {
    for (const method of ["PUT", "DELETE", "PATCH", "OPTIONS", "HEAD"]) {
      expect((await send(method, LISTED)).statusCode).toBe(405);
    }
  });

  it("AC-16.3: refuses the 301st POST of an address within a minute with 429, and still answers its GET", async () => {
    // An id that is not a published photo, so the POSTs before the limit change nothing either.
    const post = async (address: string) => (await send("POST", UNLISTED, {}, address)).statusCode;
    const statuses = await Promise.all(Array.from({ length: 301 }, () => post("203.0.113.7")));
    expect(statuses.filter((status) => status === 404)).toHaveLength(300);
    expect(statuses.filter((status) => status === 429)).toHaveLength(1);
    expect((await send("GET", LISTED, {}, "203.0.113.7")).statusCode).toBe(200);
    expect(await post("203.0.113.8")).toBe(404);

    vi.setSystemTime(Date.now() + 60_000);
    expect(await post("203.0.113.7")).toBe(404);
  });

  it("answers 503 when the database fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    dynamodb.failure.error = new Error("ThrottlingException");
    expect((await send("GET", LISTED)).statusCode).toBe(503);
    expect((await send("POST", LISTED)).statusCode).toBe(503);
  });
});

it("AC-16.5: stores only the photo id and the count", async () => {
  const personal = { "user-agent": "TestBrowser/1.0", cookie: "visitor=xyz", "x-forwarded-for": "203.0.113.7" };
  await send("POST", LISTED, personal, "203.0.113.7");
  await send("POST", LISTED, personal, "203.0.113.7");
  expect([...dynamodb.items]).toEqual([[LISTED, { id: { S: LISTED }, people: { N: "2" } }]]);
  const { KeySchema, AttributeDefinitions } = template.Resources.Table.Properties;
  expect(KeySchema).toEqual([{ AttributeName: "id", KeyType: "HASH" }]);
  expect(AttributeDefinitions).toEqual([{ AttributeName: "id", AttributeType: "S" }]);
});

it("the deployed template carries the function as CommonJS that answers a request", async () => {
  const built = buildTemplate() as {
    Resources: { Function: { Properties: { Handler: string; Code: { ZipFile: string } } } };
  };
  const { Handler, Code } = built.Resources.Function.Properties;
  expect(Handler).toBe("index.handler");
  const exports: { handler?: typeof handler } = {};
  const nodeRequire = createRequire(import.meta.url);
  const load = (name: string): unknown => (name === "@aws-sdk/client-dynamodb" ? dynamodb : nodeRequire(name));
  // eslint-disable-next-line @typescript-eslint/no-implied-eval -- runs the code the way Lambda loads index.js
  const run = new Function("exports", "require", Code.ZipFile) as (exports: object, load: object) => void;
  run(exports, load);
  seed(LISTED, 6);
  const response = await exports.handler?.(request("POST", LISTED, { origin: SITE_ORIGIN }, "192.0.2.1"));
  expect(response?.body).toBe('{"people":7}');
});
