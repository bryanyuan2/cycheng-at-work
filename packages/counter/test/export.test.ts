import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { databaseId, exportCounts, fetchCounts, lastFullDay } from "../src/export.ts";

const [A, B, C] = ["a", "b", "c"].map((c) => c.repeat(32)) as [string, string, string];

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "stats-export-"));
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
  vi.unstubAllGlobals();
});

const read = (name: string): unknown => JSON.parse(readFileSync(join(dir, name), "utf8"));
const files = () => Object.fromEntries(readdirSync(dir).map((name) => [name, readFileSync(join(dir, name), "utf8")]));
const run = (day: string, people: Record<string, number>) => exportCounts(dir, day, () => Promise.resolve(people));

describe("the exported files", () => {
  it("AC-17.1: the day covered is the one before the current day in Taipei", () => {
    expect(lastFullDay(new Date("2026-12-31T16:17:00Z"))).toBe("2026-12-31"); // 00:17 on 1 January
    expect(lastFullDay(new Date("2026-12-31T15:59:00Z"))).toBe("2026-12-30"); // still 31 December
  });

  it("AC-17.1: the first export takes the earlier counts as 0, the next ones hold the gains, without photos that gained nothing", async () => {
    expect(await run("2026-12-30", { [A]: 5, [B]: 2 })).toBe(true);
    expect(read("counts.json")).toEqual({ through: "2026-12-30", people: { [A]: 5, [B]: 2 } });
    expect(read("daily-2026.json")).toEqual({ "2026-12-30": { [A]: 5, [B]: 2 } });

    await run("2026-12-31", { [A]: 8, [B]: 2, [C]: 1 });
    expect(read("counts.json")).toEqual({ through: "2026-12-31", people: { [A]: 8, [B]: 2, [C]: 1 } });
    expect(read("daily-2026.json")).toEqual({ "2026-12-30": { [A]: 5, [B]: 2 }, "2026-12-31": { [A]: 3, [C]: 1 } });
  });

  it("AC-17.1: a new year starts a new file and leaves the old one as it is", async () => {
    await run("2026-12-31", { [A]: 5 });
    const old = files()["daily-2026.json"];
    await run("2027-01-01", { [A]: 5 });
    expect(files()["daily-2026.json"]).toBe(old);
    expect(read("daily-2027.json")).toEqual({ "2027-01-01": {} });
  });

  it("AC-17.2: a day already covered changes no file and does not ask for the counts", async () => {
    await run("2027-01-02", { [A]: 5 });
    const before = files();
    const load = vi.fn(() => Promise.resolve({ [A]: 9 }));
    expect(await exportCounts(dir, "2027-01-02", load)).toBe(false);
    expect(await exportCounts(dir, "2027-01-01", load)).toBe(false);
    expect(load).not.toHaveBeenCalled();
    expect(files()).toEqual(before);
  });

  it("AC-17.2: a lower count is no gain and is taken over; a removed photo leaves the totals and keeps its past gains", async () => {
    await run("2027-01-01", { [A]: 50, [B]: 4 });
    await run("2027-01-02", { [A]: 10 });
    await run("2027-01-03", { [A]: 12 });
    expect(read("counts.json")).toEqual({ through: "2027-01-03", people: { [A]: 12 } });
    expect(read("daily-2027.json")).toEqual({ "2027-01-01": { [A]: 50, [B]: 4 }, "2027-01-02": {}, "2027-01-03": { [A]: 2 } });
  });

  it("AC-17.3: a database that lost more than half of its photos does not overwrite the backup", async () => {
    await run("2027-01-01", { [A]: 5, [B]: 4, [C]: 1 });
    const good = files();
    for (const people of [{}, { [A]: 1 }]) {
      await expect(run("2027-01-02", people)).rejects.toThrow("restore the counts first");
      expect(files()).toEqual(good);
    }
    expect(await run("2027-01-02", { [A]: 5, [B]: 4 })).toBe(true);
  });

  it("AC-17.3: an invalid file on the branch, or failing to get the counts, changes no file", async () => {
    await run("2027-01-01", { [A]: 5 });
    const good = files();
    await expect(exportCounts(dir, "2027-01-02", () => Promise.reject(new Error("down")))).rejects.toThrow("down");
    await expect(run("2027-01-02", { nope: 1 })).rejects.toThrow();
    expect(files()).toEqual(good);
    for (const name of ["counts.json", "daily-2027.json"]) {
      writeFileSync(join(dir, name), '{"x":1}\n');
      const broken = files();
      await expect(run("2027-01-02", { [A]: 6 }), name).rejects.toThrow(name);
      expect(files()).toEqual(broken);
      writeFileSync(join(dir, name), good[name] ?? "");
    }
  });
});

describe("reading the counts from Cloudflare", () => {
  const secrets = { accountId: "account-0123456789", token: "token-9876543210", databaseId: "db-1" };
  const answer = (body: unknown, status = 200) => {
    const mock = vi.fn<typeof fetch>(() => Promise.resolve(Response.json(body, { status })));
    vi.stubGlobal("fetch", mock);
    return mock;
  };
  const ok = (results: unknown) => ({ success: true, errors: [], result: [{ success: true, results }] });

  it("AC-17.1: asks the Worker's own database for every count", async () => {
    const mock = answer(ok([{ id: A, people: 3 }, { id: B, people: 0 }]));
    expect(await fetchCounts(secrets)).toEqual({ [A]: 3, [B]: 0 });
    const [url, init] = mock.mock.calls[0] ?? [];
    expect(url).toBe("https://api.cloudflare.com/client/v4/accounts/account-0123456789/d1/database/db-1/query");
    expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer token-9876543210");
    expect(databaseId()).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("AC-17.3: any other answer fails, and the message names neither the token nor the account", async () => {
    const leak = `${secrets.token} ${secrets.accountId}`;
    const cases: (() => void)[] = [
      () => answer({ success: false, errors: [{ message: leak }] }, 403),
      () => answer({ success: false, errors: [{ message: leak }], result: [] }),
      () => answer({ success: true, result: [{ success: false, error: leak }] }),
      () => answer(ok([{ id: leak, people: 1 }])),
      () => answer(ok([{ id: A, people: 1.5 }])),
      () => answer(ok([{ id: A }])),
      () => {
        vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new Error(leak))));
      },
      () => {
        vi.stubGlobal("fetch", vi.fn(() => Promise.resolve(new Response(`<p>${leak}</p>`))));
      },
    ];
    for (const [i, setUp] of cases.entries()) {
      setUp();
      const error: unknown = await fetchCounts(secrets).catch((e: unknown) => e);
      expect(error, `case ${String(i)}`).toBeInstanceOf(Error);
      expect(String(error)).not.toContain(secrets.token);
      expect(String(error)).not.toContain(secrets.accountId);
    }
  });
});
