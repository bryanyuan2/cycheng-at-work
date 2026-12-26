// Client of the local admin API. Every request carries the per-start token.

import { aliasesSchema, commonTagsSchema, configSchema, photoSchema } from "@gallery/shared";
import type { Aliases, CommonTags, Config, Photo } from "@gallery/shared";
import type { SavePreview, SaveRequest } from "../core/index.ts";

/** Same as server/security.ts TOKEN_HEADER (that module is Node-only). */
export const TOKEN_HEADER = "x-admin-token";

export interface LoadedData {
  revision: string;
  photos: Photo[];
  aliases: Aliases;
  /** data/common-tags.json; empty when the file does not exist. */
  commonTags: CommonTags;
  config: Config;
}

export interface SaveResult {
  preview: SavePreview;
  data: LoadedData;
}

/** A refused or failed request. `status` 0 means the request never got an answer. */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function invalid(what: string): ApiError {
  return new ApiError(200, "invalid-response", `Invalid response from the admin API: ${what}`);
}

/** Checks a LoadedData against the shared schemas (the source of truth for data formats). */
function parseLoaded(v: unknown, where = "data"): LoadedData {
  if (!isRecord(v) || typeof v["revision"] !== "string") throw invalid(`${where}.revision`);
  const photos = v["photos"];
  if (!Array.isArray(photos)) throw invalid(`${where}.photos`);
  const parsedPhotos: Photo[] = [];
  for (const [i, p] of photos.entries()) {
    const r = photoSchema.safeParse(p);
    if (!r.success) throw invalid(`${where}.photos[${String(i)}]: ${r.error.message}`);
    parsedPhotos.push(r.data);
  }
  const aliases = aliasesSchema.safeParse(v["aliases"]);
  if (!aliases.success) throw invalid(`${where}.aliases: ${aliases.error.message}`);
  const commonTags = commonTagsSchema.safeParse(v["commonTags"]);
  if (!commonTags.success) throw invalid(`${where}.commonTags: ${commonTags.error.message}`);
  const config = configSchema.safeParse(v["config"]);
  if (!config.success) throw invalid(`${where}.config: ${config.error.message}`);
  return { revision: v["revision"], photos: parsedPhotos, aliases: aliases.data, commonTags: commonTags.data, config: config.data };
}

const PREVIEW_FIELDS = ["files", "photos", "aliases", "commonTags", "index", "ledger"] as const;

/** SavePreview is an API envelope, not a data file: a structural check is enough. */
function parsePreview(v: unknown, where = "preview"): SavePreview {
  if (!isRecord(v)) throw invalid(where);
  for (const f of PREVIEW_FIELDS) if (!Array.isArray(v[f])) throw invalid(`${where}.${f}`);
  return v as unknown as SavePreview;
}

function parseSaveResult(v: unknown): SaveResult {
  if (!isRecord(v)) throw invalid("save result");
  return { preview: parsePreview(v["preview"], "preview"), data: parseLoaded(v["data"], "data") };
}

export interface AdminApi {
  load: () => Promise<LoadedData>;
  preview: (req: SaveRequest) => Promise<SavePreview>;
  save: (req: SaveRequest) => Promise<SaveResult>;
}

export interface ApiOptions {
  token: string;
  /** Origin of the API; "" for same-origin (the served UI). */
  baseUrl?: string;
  fetch?: typeof fetch;
}

export function createApi({ token, baseUrl = "", fetch: fetchImpl = (...args) => fetch(...args) }: ApiOptions): AdminApi {
  async function call<T>(path: string, parse: (v: unknown) => T, body?: unknown): Promise<T> {
    let res: Response;
    try {
      res = await fetchImpl(`${baseUrl}/api${path}`, {
        method: body === undefined ? "GET" : "POST",
        headers: { [TOKEN_HEADER]: token, ...(body === undefined ? {} : { "content-type": "application/json" }) },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
    } catch (err) {
      throw new ApiError(0, "network", err instanceof Error ? err.message : String(err));
    }
    const text = await res.text();
    let json: unknown;
    try {
      json = text === "" ? undefined : JSON.parse(text);
    } catch {
      json = undefined;
    }
    if (!res.ok) {
      const e = isRecord(json) ? json : {};
      const code = e["error"];
      const message = e["message"];
      throw new ApiError(res.status, typeof code === "string" ? code : "error", typeof message === "string" ? message : text);
    }
    return parse(json);
  }
  return {
    load: () => call("/data", (v) => parseLoaded(v)),
    preview: (req) => call("/preview", (v) => parsePreview(v), req),
    save: (req) => call("/save", parseSaveResult, req),
  };
}

/**
 * Requests the data now, while the page still loads its locale file, instead of after the first
 * render. The first `load()` gets that answer; later ones (retry, reload after a conflict) ask again.
 */
export function startLoad(api: AdminApi): AdminApi {
  let first: Promise<LoadedData> | undefined = api.load();
  first.catch(() => undefined); // a failure is reported by the load() that receives it
  return {
    ...api,
    load: () => {
      const started = first ?? api.load();
      first = undefined;
      return started;
    },
  };
}
