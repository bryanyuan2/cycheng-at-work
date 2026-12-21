import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const script = fileURLToPath(new URL("../scripts/locale-key.mjs", import.meta.url));
let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "locale-merge-"));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

function merge(base: object, ours: object, theirs: object) {
  const [b, o, t] = ["base", "ours", "theirs"].map((n) => join(dir, `${n}.json`)) as [string, string, string];
  writeFileSync(b, JSON.stringify(base));
  writeFileSync(o, JSON.stringify(ours));
  writeFileSync(t, JSON.stringify(theirs));
  const r = spawnSync(process.execPath, [script, "merge", b, o, t], { encoding: "utf8" });
  return { status: r.status, stderr: r.stderr, result: JSON.parse(readFileSync(o, "utf8")) as unknown };
}

describe("locale-key merge driver", () => {
  it("keeps keys added on both sides, including nested ones", () => {
    const r = merge({ a: { x: "1" } }, { a: { x: "1", y: "2" } }, { a: { x: "1", z: "3" }, b: "4" });
    expect(r.status).toBe(0);
    expect(r.result).toEqual({ a: { x: "1", y: "2", z: "3" }, b: "4" });
  });

  it("takes a change made on one side only", () => {
    const r = merge({ a: "1", b: "1" }, { a: "2", b: "1" }, { a: "1", b: "3" });
    expect(r.status).toBe(0);
    expect(r.result).toEqual({ a: "2", b: "3" });
  });

  it("fails on a key changed differently on both sides", () => {
    const r = merge({ a: "1" }, { a: "2" }, { a: "3" });
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("a");
  });
});
