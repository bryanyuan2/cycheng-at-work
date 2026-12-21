import { describe, it, expect } from "vitest";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
// @ts-expect-error plain ESM script without types
import { compareLocales } from "./check-keys.mjs";

const here = import.meta.dirname;

describe("locale key check", () => {
  it("AC-13.4: passes for the real locale files", () => {
    const r = spawnSync("node", [join(here, "check-keys.mjs")], { encoding: "utf8" });
    expect(r.status).toBe(0);
  });

  it("AC-13.4: ignores plural suffixes when comparing", () => {
    const zh = { a: { n_other: "x" } };
    const en = { a: { n_one: "x", n_other: "y" } };
    expect(compareLocales(zh, en)).toEqual([]);
  });

  it("AC-13.4: fails on a missing or extra key", () => {
    expect(compareLocales({ a: "1", b: "2" }, { a: "1" })).toContain("missing in en: b");
    expect(compareLocales({ a: "1" }, { a: "1", c: "3" })).toContain("missing in zh-TW: c");
  });

  it("AC-13.4: fails when en lacks _one or zh-TW lacks _other", () => {
    expect(compareLocales({ n_other: "x" }, { n_other: "y" }).length).toBeGreaterThan(0);
    expect(compareLocales({ n_one: "x" }, { n_one: "y", n_other: "z" }).length).toBeGreaterThan(0);
  });

  it("AC-13.4: fails when one file treats a key as plural and the other does not", () => {
    expect(compareLocales({ n_other: "x" }, { n: "y" })).toEqual(
      expect.arrayContaining(["en plural needs both _one and _other: n", "en mixes plural and plain key: n"]),
    );
    expect(compareLocales({ n: "x" }, { n_one: "a", n_other: "y" })).toEqual(
      expect.arrayContaining(["zh-TW plural missing _other: n", "zh-TW mixes plural and plain key: n"]),
    );
  });

  it("AC-13.4: CLI exits non-zero on deliberately inconsistent files", () => {
    const dir = mkdtempSync(join(tmpdir(), "locales-"));
    writeFileSync(join(dir, "zh-TW.json"), JSON.stringify({ a: "1", b: "2" }));
    writeFileSync(join(dir, "en.json"), JSON.stringify({ a: "1" }));
    const r = spawnSync("node", [join(here, "check-keys.mjs"), dir], { encoding: "utf8" });
    expect(r.status).not.toBe(0);
  });
});
