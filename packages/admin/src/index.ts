// `npm run admin`: starts the local API on 127.0.0.1, serves the built UI same-origin with the
// per-start token injected, serves cached thumbnails and opens the browser.

import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import fastifyStatic from "@fastify/static";
import { configDocument, configSchema, isMd5 } from "@gallery/shared";
import type { Config } from "@gallery/shared";
import { parseDocument } from "@gallery/shared/node";
import { createServer } from "../server/index.ts";
import type { AdminServer } from "../server/index.ts";

const packageDir = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const repoRoot = resolve(packageDir, "../..");

export interface StartOptions {
  /** data/ directory. */
  dataDir: string;
  /** .cache directory; thumbnails are read from <cacheDir>/thumbs/<id>.webp. */
  cacheDir: string;
  /** Vite build output of the UI (index.html and assets/). */
  distDir?: string;
  port?: number;
  /** Fixed token, for tests only. */
  token?: string;
  logger?: boolean;
}

export interface StartedAdmin {
  server: AdminServer;
  url: string;
}

/** What the page learns about data/config.json: only facts, never the values themselves. */
export interface UiConfig {
  creatorNameSet: boolean;
}

export function uiConfigFrom(config: Config): UiConfig {
  return { creatorNameSet: (config.creatorName ?? "").trim() !== "" };
}

async function readConfig(dataDir: string): Promise<Config> {
  const path = join(dataDir, "config.json");
  try {
    return parseDocument(await readFile(path, "utf8"), configDocument, path);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return configSchema.parse({});
    throw err;
  }
}

const escapeAttr = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
/** JSON safe inside a <script> element. */
const scriptJson = (value: unknown) => JSON.stringify(value).replace(/</g, "\\u003c");

/** Adds the token meta tag and the UI config to the built index.html. */
export function injectPage(html: string, token: string, config: UiConfig): string {
  const tags =
    `<meta name="admin-token" content="${escapeAttr(token)}" />` +
    `<script id="admin-config" type="application/json">${scriptJson(config)}</script>`;
  return html.includes("</head>") ? html.replace("</head>", `${tags}</head>`) : `${tags}${html}`;
}

const THUMB_FILE = /^([0-9a-f]{32})\.webp$/;

/** Registers the UI page, its assets and the thumbnail route on the server (before listen). */
export function registerUi(server: AdminServer, options: { dataDir: string; cacheDir: string; distDir: string }): void {
  const { app, token } = server;
  const indexPath = join(options.distDir, "index.html");

  const sendPage = async () => {
    const html = await readFile(indexPath, "utf8");
    return injectPage(html, token, uiConfigFrom(await readConfig(options.dataDir)));
  };
  for (const path of ["/", "/index.html"]) {
    app.get(path, async (_req, reply) => {
      const page = await sendPage();
      return reply.header("content-type", "text/html; charset=utf-8").header("cache-control", "no-store").send(page);
    });
  }

  const assets = join(options.distDir, "assets");
  if (existsSync(assets)) void app.register(fastifyStatic, { root: assets, prefix: "/assets/", index: false });

  // Outside /api: Host and Origin are checked by the global guard, no token needed (the same images are public on the CDN).
  app.get<{ Params: { file: string } }>("/thumbs/:file", async (req, reply) => {
    const match = THUMB_FILE.exec(req.params.file);
    const id = match?.[1];
    if (id === undefined || !isMd5(id)) return reply.code(400).send({ error: "bad-request" });
    try {
      const bytes = await readFile(join(options.cacheDir, "thumbs", `${id}.webp`));
      return await reply.header("content-type", "image/webp").header("cache-control", "no-cache").send(bytes);
    } catch {
      return reply.code(404).send({ error: "not-found" });
    }
  });
}

/** Creates the server with the UI routes and starts listening on 127.0.0.1. */
export async function startAdmin(options: StartOptions): Promise<StartedAdmin> {
  const server = createServer({
    dataDir: options.dataDir,
    ...(options.port !== undefined ? { port: options.port } : {}),
    ...(options.token !== undefined ? { token: options.token } : {}),
    ...(options.logger !== undefined ? { logger: options.logger } : {}),
  });
  registerUi(server, { dataDir: options.dataDir, cacheDir: options.cacheDir, distDir: options.distDir ?? join(packageDir, "dist") });
  const url = await server.listen();
  return { server, url };
}

/** Builds the UI with Vite on every start (under a second), so the page always matches the checked-out code. */
export async function buildUi(distDir = join(packageDir, "dist")): Promise<void> {
  const { build } = await import("vite");
  await build({ configFile: join(packageDir, "vite.config.ts"), logLevel: "warn", build: { outDir: distDir } });
}

/** The platform's opener for a URL. */
export function openerFor(platform: NodeJS.Platform, url: string): { command: string; args: string[] } {
  if (platform === "darwin") return { command: "open", args: [url] };
  if (platform === "win32") return { command: "cmd", args: ["/c", "start", '""', url] };
  return { command: "xdg-open", args: [url] };
}

function openBrowser(url: string): void {
  const { command, args } = openerFor(process.platform, url);
  try {
    const child = spawn(command, args, { detached: true, stdio: "ignore" });
    child.on("error", () => undefined);
    child.unref();
  } catch {
    // No opener available: the URL is printed anyway.
  }
}

/** A wrong command-line option of the admin start script. */
export class CliUsageError extends Error {
  override name = "CliUsageError";
}

export interface CliOptions {
  dataDir: string;
  cacheDir: string;
  /** Set only with --dist-dir: a UI build made elsewhere (the local preview), never rebuilt here. */
  distDir?: string;
  /** Set only with --port: a fixed port instead of a free one picked at start. */
  port?: number;
  open: boolean;
}

/**
 * Command-line options. Without any, the real repo's data/ and .cache/ are used, as always;
 * `--data-dir`, `--cache-dir` and `--dist-dir` (used by `npm run demo:admin`) point elsewhere;
 * `--port` listens on a fixed port.
 */
export function parseCliOptions(argv: readonly string[], cwd = process.cwd()): CliOptions {
  const value = (flag: string): string | undefined => {
    const at = argv.indexOf(flag);
    if (at < 0) return undefined;
    const v = argv[at + 1];
    if (v === undefined || v.startsWith("--")) throw new CliUsageError(`${flag} needs a directory`);
    return resolve(cwd, v);
  };
  const distDir = value("--dist-dir");
  const port = portOption(argv);
  return {
    dataDir: value("--data-dir") ?? join(repoRoot, "data"),
    cacheDir: value("--cache-dir") ?? join(repoRoot, ".cache"),
    ...(distDir !== undefined ? { distDir } : {}),
    ...(port !== undefined ? { port } : {}),
    open: !argv.includes("--no-open"),
  };
}

function portOption(argv: readonly string[]): number | undefined {
  const at = argv.indexOf("--port");
  if (at < 0) return undefined;
  const v = argv[at + 1];
  const port = Number(v);
  if (v === undefined || !/^\d+$/.test(v) || port < 1 || port > 65535) throw new CliUsageError("--port needs a number from 1 to 65535");
  return port;
}

async function main(argv: readonly string[]): Promise<void> {
  const options = parseCliOptions(argv);
  if (options.distDir === undefined) await buildUi();
  else if (!existsSync(join(options.distDir, "index.html"))) throw new Error(`no UI build in ${options.distDir}`);
  const { server, url } = await startAdmin({
    dataDir: options.dataDir,
    cacheDir: options.cacheDir,
    ...(options.distDir !== undefined ? { distDir: options.distDir } : {}),
    ...(options.port !== undefined ? { port: options.port } : {}),
  });
  console.log(`admin: ${url}`);
  if (options.open) openBrowser(url);
  const stop = () => {
    void server.close().then(() => process.exit(0));
  };
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main(process.argv.slice(2));
}
