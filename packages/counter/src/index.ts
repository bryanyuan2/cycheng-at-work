// The Lambda function behind the counter's address (FR-16). `scripts/deploy.mjs` sends this one
// file, so it imports nothing but what the Lambda runtime brings.
import { DynamoDB } from "@aws-sdk/client-dynamodb";

/** The parts of a function URL request the service reads; header names are in lower case. */
export interface UrlRequest {
  rawPath: string;
  headers: Record<string, string | undefined>;
  requestContext: { http: { method: string; sourceIp: string } };
}

export interface UrlResponse {
  statusCode: number;
  headers?: Record<string, string>;
  body?: string;
}

const PHOTO_ID = /^[0-9a-f]{32}$/;
const INDEX_TIMEOUT_MS = 5_000;
/** Counts one address may send in a minute; loose, because many visitors can share an address. */
const LIMIT_PER_MINUTE = 300;
const MINUTE_MS = 60_000;

const db = new DynamoDB({});

// Addresses stay in the memory of the running copy, for a minute at most, and are never stored.
// Lambda can run several copies at once, each with its own numbers, so the limit is approximate.
const sent = new Map<string, number>();
let minute = 0;

function overLimit(address: string): boolean {
  const now = Math.floor(Date.now() / MINUTE_MS);
  if (now !== minute) {
    sent.clear();
    minute = now;
  }
  const count = (sent.get(address) ?? 0) + 1;
  sent.set(address, count);
  return count > LIMIT_PER_MINUTE;
}

function setting(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
}

/** Whether the published site lists the photo; null when index.json cannot be read. */
async function isPublished(id: string): Promise<boolean | null> {
  try {
    const response = await fetch(setting("INDEX_URL"), { signal: AbortSignal.timeout(INDEX_TIMEOUT_MS) });
    if (!response.ok) return null;
    // Only the keys of photoYears matter here, so the shared schema is not brought along.
    const { photoYears } = (await response.json()) as { photoYears?: unknown };
    if (typeof photoYears !== "object" || photoYears === null) return null;
    return Object.hasOwn(photoYears, id);
  } catch {
    return null;
  }
}

async function read(id: string): Promise<number> {
  const { Item } = await db.getItem({ TableName: setting("TABLE_NAME"), Key: { id: { S: id } } });
  return Number(Item?.people?.N ?? 0);
}

/** Adds one in a single write, so counts sent together lose nothing. Null when `existing` finds no record. */
async function add(id: string, existing: boolean): Promise<number | null> {
  try {
    const { Attributes } = await db.updateItem({
      TableName: setting("TABLE_NAME"),
      Key: { id: { S: id } },
      UpdateExpression: "ADD people :one",
      ...(existing && { ConditionExpression: "attribute_exists(id)" }),
      ExpressionAttributeValues: { ":one": { N: "1" } },
      ReturnValues: "UPDATED_NEW",
    });
    return Number(Attributes?.people?.N);
  } catch (error) {
    if (existing && error instanceof Error && error.name === "ConditionalCheckFailedException") return null;
    throw error;
  }
}

export async function handler(request: UrlRequest): Promise<UrlResponse> {
  const origin = setting("SITE_ORIGIN");
  if (request.headers.origin !== origin) return { statusCode: 403 };

  const headers = { "Access-Control-Allow-Origin": origin, "Cache-Control": "no-store", Vary: "Origin" };
  const refuse = (statusCode: number): UrlResponse => ({ statusCode, headers });
  const answer = (people: number): UrlResponse => ({
    statusCode: 200,
    headers: { ...headers, "Content-Type": "application/json" },
    body: JSON.stringify({ people }),
  });

  const { method, sourceIp } = request.requestContext.http;
  if (method !== "GET" && method !== "POST") return refuse(405);
  const id = request.rawPath.slice(1);
  if (!PHOTO_ID.test(id)) return refuse(400);

  try {
    if (method === "GET") return answer(await read(id));

    if (overLimit(sourceIp)) return refuse(429);
    const counted = await add(id, true);
    if (counted !== null) return answer(counted);

    const published = await isPublished(id);
    if (published === null) return refuse(503);
    if (!published) return refuse(404);
    // Another first visit may have created the record meanwhile; this adds to it if so.
    const created = await add(id, false);
    return created === null ? refuse(503) : answer(created);
  } catch (error) {
    // The database refused or did not answer. The error names no visitor.
    console.error(error);
    return refuse(503);
  }
}
