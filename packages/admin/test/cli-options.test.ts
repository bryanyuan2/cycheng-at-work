import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { CliUsageError, parseCliOptions } from "../src/index.ts";

describe("admin start options", () => {
  it("resolves --data-dir, --cache-dir and --dist-dir against the working directory", () => {
    const cwd = resolve("/tmp/admin-cli");
    const options = parseCliOptions(["--data-dir", "d", "--cache-dir", "c", "--dist-dir", "x", "--no-open"], cwd);
    expect(options).toEqual({ dataDir: join(cwd, "d"), cacheDir: join(cwd, "c"), distDir: join(cwd, "x"), open: false });
  });

  it("throws a CliUsageError when a directory option has no value", () => {
    expect(() => parseCliOptions(["--data-dir"])).toThrow(CliUsageError);
    expect(() => parseCliOptions(["--cache-dir", "--no-open"])).toThrow(/--cache-dir needs a directory/);
  });

  it("reads --port as a fixed port and rejects a bad value", () => {
    expect(parseCliOptions(["--port", "4080"]).port).toBe(4080);
    expect(parseCliOptions([]).port).toBeUndefined();
    expect(() => parseCliOptions(["--port"])).toThrow(/--port needs a number/);
    expect(() => parseCliOptions(["--port", "abc"])).toThrow(CliUsageError);
    expect(() => parseCliOptions(["--port", "70000"])).toThrow(CliUsageError);
  });
});
