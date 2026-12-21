// Request guard for the local API: Host, Origin and a per-start token (FR-7, CLAUDE.md rule 7).

import { randomBytes, timingSafeEqual } from "node:crypto";
import type { FastifyReply, FastifyRequest } from "fastify";

/** The only address the server ever binds to. */
export const HOST = "127.0.0.1";
/** Header that carries the token on every API request. */
export const TOKEN_HEADER = "x-admin-token";
/** Prefix of the token-guarded API routes. Other routes (for example the UI page W3 serves) get Host and Origin checks only. */
export const API_PREFIX = "/api";

/** A new random token for each start. */
export function generateToken(): string {
  return randomBytes(32).toString("base64url");
}

export function tokensMatch(expected: string, given: unknown): boolean {
  if (typeof given !== "string") return false;
  const a = Buffer.from(expected);
  const b = Buffer.from(given);
  return a.length === b.length && timingSafeEqual(a, b);
}

export interface GuardConfig {
  token: string;
  /** Port the server is bound to; undefined before listen (then every request is refused). */
  port: () => number | undefined;
  /** Extra page origins allowed to call the API, for example the Vite dev server of the UI. */
  extraOrigins: readonly string[];
}

export function allowedHosts(port: number): string[] {
  return [`${HOST}:${port}`, `localhost:${port}`];
}

export function allowedOrigins(port: number, extra: readonly string[]): string[] {
  return [...allowedHosts(port).map((h) => `http://${h}`), ...extra];
}

type Refusal = { status: 401 | 403; error: "host" | "origin" | "token" };

type RequestLike = { method: string; headers: Record<string, string | string[] | undefined> };

/** Host and Origin check, applied to every request. */
export function checkRequest(config: GuardConfig, req: RequestLike): Refusal | undefined {
  const port = config.port();
  if (port === undefined) return { status: 403, error: "host" };
  // DNS rebinding: a foreign name pointing at 127.0.0.1 still carries its own Host header.
  const host = req.headers.host;
  if (typeof host !== "string" || !allowedHosts(port).includes(host.toLowerCase())) return { status: 403, error: "host" };
  // Browsers attach Origin to cross-origin requests; a foreign page is refused even if it somehow has the token.
  const origin = req.headers.origin;
  if (origin !== undefined && (typeof origin !== "string" || !allowedOrigins(port, config.extraOrigins).includes(origin))) {
    return { status: 403, error: "origin" };
  }
  return undefined;
}

/** Token check, applied to every API route. Preflights never carry custom headers, so they pass and get no data. */
export function checkToken(config: GuardConfig, req: RequestLike): Refusal | undefined {
  if (req.method === "OPTIONS") return undefined;
  return tokensMatch(config.token, req.headers[TOKEN_HEADER]) ? undefined : { status: 401, error: "token" };
}

/** onRequest hook for the API scope: refuses requests without the right token. */
export function tokenHook(config: GuardConfig) {
  return async (req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply | undefined> => {
    const refusal = checkToken(config, req);
    return refusal ? reply.code(refusal.status).send({ error: refusal.error }) : undefined;
  };
}

/** Global onRequest hook: refuses foreign Host or Origin and answers CORS for the allowed origins. */
export function guardHook(config: GuardConfig) {
  // Async hooks that answer early must return the reply (Fastify convention).
  return async (req: FastifyRequest, reply: FastifyReply): Promise<FastifyReply | undefined> => {
    const refusal = checkRequest(config, req);
    if (refusal) return reply.code(refusal.status).send({ error: refusal.error });
    const origin = req.headers.origin;
    if (typeof origin === "string") {
      void reply.header("access-control-allow-origin", origin).header("vary", "Origin");
      if (req.method === "OPTIONS") {
        return reply
          .code(204)
          .header("access-control-allow-methods", "GET, POST")
          .header("access-control-allow-headers", `content-type, ${TOKEN_HEADER}`)
          .header("access-control-max-age", "600")
          .send();
      }
    }
    return undefined;
  };
}
