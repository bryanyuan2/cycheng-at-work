import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { editablePaths, isAllowed, section, testDirs } from "../scripts/editable-dirs.mjs";

const editable = [
  "- `packages/ui/src/` (header and menus; tests in packages/ui/test/)",
  "- `packages/cli/src/` (tests in `packages/cli/test/` and `e2e/cli/`)",
  "- `packages/a/` (tests in packages/a/test/, packages/b/test/. More prose)",
  "- `packages/admin/` (jsdom for UI tests, node for the W2 tests in test/)",
  "- `locales/` (additions only under the `admin.` prefix)",
].join("\n");

describe("editable directories parser", () => {
  it("picks up test directories from 'tests in' notes, with or without backticks", () => {
    expect(testDirs(editable)).toEqual(["packages/ui/test/", "packages/cli/test/", "e2e/cli/", "packages/a/test/", "packages/b/test/"]);
  });

  it("ignores relative or non-path words after 'tests in'", () => {
    expect(testDirs("- `x/` (the W2 tests in test/; UI tests in the browser)")).toEqual([]);
    expect(testDirs("- `packages/x/` tests in packages/y/test/ outside parentheses")).toEqual([]);
  });

  it("allows backticked paths and the noted test directories, and nothing else", () => {
    const allowed = editablePaths(editable);
    expect(isAllowed("packages/ui/src/header.tsx", allowed)).toBe(true);
    expect(isAllowed("packages/ui/test/header.test.tsx", allowed)).toBe(true);
    expect(isAllowed("e2e/cli/upload.spec.ts", allowed)).toBe(true);
    expect(isAllowed("packages/ui/package.json", allowed)).toBe(false);
    expect(isAllowed("test/x.test.ts", allowed)).toBe(false);
  });

  it("accepts the w3.1-ui test directories that wave-check flagged before", () => {
    const text = readFileSync(new URL("../docs/tasks/w3.1-ui.md", import.meta.url), "utf8");
    const allowed = editablePaths(section(text, "Editable directories"));
    expect(isAllowed("packages/ui/test/format-exif.test.ts", allowed)).toBe(true);
    expect(isAllowed("packages/site/test/app.test.tsx", allowed)).toBe(true);
    expect(isAllowed("packages/site/src/features/map/x.ts", allowed)).toBe(true);
    expect(isAllowed("packages/cli/src/index.ts", allowed)).toBe(false);
  });
});
