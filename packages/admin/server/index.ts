// Local API of the admin tool. Binds to 127.0.0.1 only and checks Host, Origin and a per-start token.
// Entry point for W3's start script: `const server = createServer({ dataDir }); const url = await server.listen();`
// The start script hands `server.token` to the tool's own page (for example in the served HTML);
// the page sends it in the `x-admin-token` header on every /api request.

import Fastify from "fastify";
import type { FastifyError, FastifyInstance } from "fastify";
import { SchemaValidationError } from "@gallery/shared";
import { loadData, parseSaveRequest, previewSave, saveData } from "../core/node.ts";
import { SaveError } from "../core/errors.ts";
import { API_PREFIX, generateToken, guardHook, HOST, tokenHook } from "./security.ts";
import type { GuardConfig } from "./security.ts";

export { HOST, TOKEN_HEADER, API_PREFIX } from "./security.ts";

export interface CreateServerOptions {
  /** The data/ directory (photos-YYYY.json, index.json, aliases.json, config.json, ledger.jsonl). */
  dataDir: string;
  /** Port to listen on; 0 (default) picks a free one. The host is always 127.0.0.1. */
  port?: number;
  /** Fixed token, for tests only; by default a new random token is generated on each start. */
  token?: string;
  /** Extra page origins allowed to call the API, for example the UI's Vite dev server (`http://127.0.0.1:5173`). */
  allowedOrigins?: readonly string[];
  /** Backups kept per data file in data/.backup/. */
  keepBackups?: number;
  /** Clock for ledger timestamps and backup names (tests). */
  now?: () => Date;
  logger?: boolean;
}

export interface AdminServer {
  /** The Fastify instance; W3 may register the UI routes on it before `listen()`. */
  app: FastifyInstance;
  /** Token for this start; only the tool's own page may receive it. */
  token: string;
  /** Starts listening on 127.0.0.1 and returns the base URL, for example `http://127.0.0.1:41234`. */
  listen: () => Promise<string>;
  close: () => Promise<void>;
}

/** Request body limit: the save request carries every photo record (about 1 KB each). */
const BODY_LIMIT = 64 * 1024 * 1024;

export function createServer(options: CreateServerOptions): AdminServer {
  const token = options.token ?? generateToken();
  const app = Fastify({ logger: options.logger ?? false, bodyLimit: BODY_LIMIT });
  const now = options.now ?? (() => new Date());

  const guard: GuardConfig = {
    token,
    port: () => {
      const address = app.server.address();
      return address !== null && typeof address === "object" ? address.port : undefined;
    },
    extraOrigins: options.allowedOrigins ?? [],
  };

  app.addHook("onRequest", guardHook(guard));

  app.setErrorHandler((error: FastifyError, _req, reply) => {
    if (error instanceof SchemaValidationError) return reply.code(400).send({ error: "invalid-request", message: error.message });
    if (error instanceof SaveError) return reply.code(error.code === "conflict" ? 409 : 400).send({ error: error.code, message: error.message });
    const status = typeof error.statusCode === "number" && error.statusCode >= 400 ? error.statusCode : 500;
    return reply.code(status).send({ error: status >= 500 ? "internal" : "bad-request", message: error.message });
  });

  // Saves run one at a time.
  let saving: Promise<unknown> = Promise.resolve();
  const serialized = <T>(fn: () => Promise<T>): Promise<T> => {
    const run = saving.then(fn, fn);
    saving = run.catch(() => undefined);
    return run;
  };

  void app.register(
    (api, _opts, done) => {
      api.addHook("onRequest", tokenHook(guard));
      api.get("/data", () => loadData(options.dataDir));
      api.post("/preview", (req) => previewSave(options.dataDir, parseSaveRequest(req.body), now()));
      api.post("/save", (req) =>
        serialized(() => saveData(options.dataDir, parseSaveRequest(req.body), { keepBackups: options.keepBackups, now: now() })),
      );
      done();
    },
    { prefix: API_PREFIX },
  );

  return {
    app,
    token,
    listen: async () => {
      await app.listen({ host: HOST, port: options.port ?? 0 });
      const port = guard.port();
      return `http://${HOST}:${port ?? 0}`;
    },
    close: () => app.close(),
  };
}
