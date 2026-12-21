import { request as httpRequest } from "node:http";
import { connect, Socket } from "node:net";
import { mkdtempSync, rmSync } from "node:fs";
import { networkInterfaces, tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Photo } from "@gallery/shared";
import { addTags, editorDataFrom, setLicense, toSaveRequest } from "../core/index.ts";
import type { LoadedData } from "../core/node.ts";
import { createServer, HOST, TOKEN_HEADER } from "../server/index.ts";
import type { AdminServer } from "../server/index.ts";
import { recordsOf, samplePhotos, snapshot, writeDataDir } from "./fixtures.ts";

let dir: string;
let server: AdminServer | undefined;
beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), "admin-server-"));
  await writeDataDir(dir, samplePhotos(40));
});
afterEach(async () => {
  vi.restoreAllMocks();
  await server?.close();
  server = undefined;
  rmSync(dir, { recursive: true, force: true });
});

interface Res {
  status: number;
  headers: Record<string, string | string[] | undefined>;
  body: string;
}

/** Plain node:http client, so tests can set Host and Origin freely and never use fetch. */
function call(url: string, opts: { method?: string; headers?: Record<string, string>; body?: unknown } = {}): Promise<Res> {
  return new Promise((resolve, reject) => {
    const payload = opts.body === undefined ? undefined : JSON.stringify(opts.body);
    const req = httpRequest(
      url,
      {
        method: opts.method ?? "GET",
        headers: { ...(payload ? { "content-type": "application/json" } : {}), ...opts.headers },
      },
      (res) => {
        let body = "";
        res.setEncoding("utf8");
        res.on("data", (c: string) => (body += c));
        res.on("end", () => resolve({ status: res.statusCode ?? 0, headers: res.headers, body }));
      },
    );
    req.on("error", reject);
    req.end(payload);
  });
}

async function start(options: { allowedOrigins?: string[] } = {}): Promise<{ s: AdminServer; url: string }> {
  server = createServer({ dataDir: dir, ...options });
  const url = await server.listen();
  return { s: server, url };
}

const auth = (s: AdminServer) => ({ [TOKEN_HEADER]: s.token });

describe("binding", () => {
  it("AC-7.1: the server binds to 127.0.0.1 only and refuses connections on other interfaces", async () => {
    const { s, url } = await start();
    const address = s.app.server.address();
    expect(address).toMatchObject({ address: "127.0.0.1", family: "IPv4" });
    expect(url).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);
    const port = (address as { port: number }).port;

    const external = Object.values(networkInterfaces())
      .flat()
      .filter((i) => i !== undefined && !i.internal && i.family === "IPv4")
      .map((i) => i?.address as string);
    for (const ip of external) {
      const outcome = await new Promise<string>((resolve) => {
        const sock = connect({ host: ip, port });
        sock.setTimeout(2000, () => {
          sock.destroy();
          resolve("timeout");
        });
        sock.on("connect", () => {
          sock.destroy();
          resolve("connected");
        });
        sock.on("error", (err: NodeJS.ErrnoException) => resolve(err.code ?? "error"));
      });
      expect(outcome, ip).not.toBe("connected");
    }
    // Loopback works.
    expect((await call(`${url}/api/data`, { headers: auth(s) })).status).toBe(200);
  });
});

describe("request guard", () => {
  it("AC-7.12: requests without the token, with a wrong token, a foreign Origin or a foreign Host are refused", async () => {
    const { s, url } = await start({ allowedOrigins: ["http://127.0.0.1:5173"] });
    const before = snapshot(dir);
    const own = new URL(url).origin;

    expect((await call(`${url}/api/data`)).status).toBe(401);
    expect((await call(`${url}/api/data`, { headers: { [TOKEN_HEADER]: "guess" } })).status).toBe(401);
    expect((await call(`${url}/api/data`, { headers: { Origin: "http://evil.example" } })).status).toBe(403);
    // Even with the token, another page's Origin is refused.
    const foreign = await call(`${url}/api/data`, { headers: { ...auth(s), Origin: "http://evil.example" } });
    expect(foreign.status).toBe(403);
    expect(foreign.headers["access-control-allow-origin"]).toBeUndefined();
    // DNS rebinding: a foreign host name resolving to 127.0.0.1.
    const port = new URL(url).port;
    expect((await call(`${url}/api/data`, { headers: { ...auth(s), Host: `evil.example:${port}` } })).status).toBe(403);
    // A foreign page cannot pass the CORS preflight.
    const preflight = await call(`${url}/api/save`, {
      method: "OPTIONS",
      headers: { Origin: "http://evil.example", "Access-Control-Request-Method": "POST", "Access-Control-Request-Headers": TOKEN_HEADER },
    });
    expect(preflight.status).toBe(403);
    expect(preflight.headers["access-control-allow-origin"]).toBeUndefined();
    // A save without the token writes nothing.
    const loaded = JSON.parse((await call(`${url}/api/data`, { headers: auth(s) })).body) as LoadedData;
    const body = toSaveRequest(setLicense([loaded.photos[0]?.id as string], "cc0")(editorDataFrom(loaded.photos, loaded.aliases)), loaded.revision);
    expect((await call(`${url}/api/save`, { method: "POST", body, headers: { Origin: "http://evil.example" } })).status).toBe(403);
    expect((await call(`${url}/api/save`, { method: "POST", body })).status).toBe(401);
    expect(snapshot(dir)).toEqual(before);

    // The tool's own page (and the configured dev server) are allowed.
    expect((await call(`${url}/api/data`, { headers: { ...auth(s), Origin: own } })).status).toBe(200);
    const devPreflight = await call(`${url}/api/save`, {
      method: "OPTIONS",
      headers: { Origin: "http://127.0.0.1:5173", "Access-Control-Request-Method": "POST", "Access-Control-Request-Headers": TOKEN_HEADER },
    });
    expect(devPreflight.status).toBe(204);
    expect(devPreflight.headers["access-control-allow-origin"]).toBe("http://127.0.0.1:5173");
    expect((await call(`${url}/api/save`, { method: "POST", body, headers: { ...auth(s), Origin: own } })).status).toBe(200);
  });

  it("AC-7.12: every start generates a different random token", () => {
    const a = createServer({ dataDir: dir });
    const b = createServer({ dataDir: dir });
    expect(a.token).not.toBe(b.token);
    expect(a.token.length).toBeGreaterThanOrEqual(32);
    void a.close();
    void b.close();
  });
});

describe("offline", () => {
  it("AC-7.8: with no network the tool starts, loads, previews and saves; nothing connects beyond loopback", async () => {
    const outbound: string[] = [];
    vi.stubGlobal("fetch", () => Promise.reject(new Error("network disabled")));
    // eslint-disable-next-line @typescript-eslint/unbound-method -- re-applied with the socket as `this` below
    const realConnect = Socket.prototype.connect;
    const connectSpy = vi.spyOn(Socket.prototype, "connect").mockImplementation(function (this: Socket, ...args: unknown[]) {
      const first = args[0];
      const host = typeof first === "object" && first !== null ? (first as { host?: string }).host : typeof args[1] === "string" ? args[1] : undefined;
      if (host !== undefined && host !== HOST && host !== "localhost") {
        outbound.push(host);
        throw new Error("network disabled");
      }
      return (realConnect as (...a: unknown[]) => Socket).apply(this, args);
    });

    const { s, url } = await start();
    const loaded = JSON.parse((await call(`${url}/api/data`, { headers: auth(s) })).body) as LoadedData;
    expect(loaded.photos).toHaveLength(40);
    const ids = loaded.photos.slice(0, 10).map((p) => p.id);
    const edited = addTags(ids, ["offline"])(editorDataFrom(loaded.photos, loaded.aliases));
    const body = toSaveRequest(edited, loaded.revision);

    const preview = await call(`${url}/api/preview`, { method: "POST", body, headers: auth(s) });
    expect(preview.status).toBe(200);
    expect((JSON.parse(preview.body) as { photos: unknown[] }).photos).toHaveLength(10);
    const saved = await call(`${url}/api/save`, { method: "POST", body, headers: auth(s) });
    expect(saved.status).toBe(200);
    const records = recordsOf(snapshot(dir));
    for (const id of ids) expect((records.get(id) as Photo).tags).toContain("offline");
    // A second save with the old revision is a conflict, not a silent overwrite.
    expect((await call(`${url}/api/save`, { method: "POST", body, headers: auth(s) })).status).toBe(409);
    expect(connectSpy).toHaveBeenCalled(); // the interception is live: loopback calls went through it
    expect(outbound).toEqual([]);
  });
});
