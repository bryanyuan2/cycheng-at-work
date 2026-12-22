// Client of the local admin API. Every request carries the per-start token.

import type { Aliases, Config, Photo } from "@gallery/shared";
import type { SavePreview, SaveRequest } from "../core/index.ts";

/** Same as server/security.ts TOKEN_HEADER (that module is Node-only). */
export const TOKEN_HEADER = "x-admin-token";

export interface LoadedData {
  revision: string;
  photos: Photo[];
  aliases: Aliases;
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
  async function call<T>(path: string, body?: unknown): Promise<T> {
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
      const e = (json ?? {}) as { error?: unknown; message?: unknown };
      throw new ApiError(res.status, typeof e.error === "string" ? e.error : "error", typeof e.message === "string" ? e.message : text);
    }
    return json as T;
  }
  return {
    load: () => call<LoadedData>("/data"),
    preview: (req) => call<SavePreview>("/preview", req),
    save: (req) => call<SaveResult>("/save", req),
  };
}
