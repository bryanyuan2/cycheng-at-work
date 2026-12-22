import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  COMMON_TAGS_FILE,
  SchemaValidationError,
  commonTagsDocument,
  commonTagsSchema,
  type CommonTags,
  type ValidationIssue,
} from "@gallery/shared";
import { parseDocument, readJsonFile, serializeDocument, writeJsonFile } from "@gallery/shared/node";

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "shared-common-tags-"));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

function issuesOf(value: unknown): ValidationIssue[] {
  try {
    serializeDocument(value, commonTagsDocument, COMMON_TAGS_FILE);
  } catch (e) {
    if (e instanceof SchemaValidationError) return [...e.issues];
    throw e;
  }
  return [];
}

describe("common tags schema", () => {
  it("AC-5.5: accepts an array of normalized tags without duplicates", () => {
    expect(commonTagsSchema.safeParse(["yahoo office", "台北", "cat"]).success).toBe(true);
    expect(commonTagsSchema.safeParse([]).success).toBe(true);
    const tags: CommonTags = commonTagsSchema.parse(["a", "b"]);
    expect(tags).toEqual(["a", "b"]);
    expect(COMMON_TAGS_FILE).toBe("common-tags.json");
  });

  it("AC-5.5: rejects a non-array with an error naming the expected type", () => {
    for (const value of [{ cat: true }, "cat", null, 3]) {
      const issues = issuesOf(value);
      expect(issues).toHaveLength(1);
      expect(issues[0]?.path).toBe("(root)");
      expect(issues[0]?.code).toBe("invalid_type");
      expect(issues[0]?.message).toMatch(/array/);
    }
  });

  it("AC-5.5: rejects an empty string, naming its position", () => {
    const issues = issuesOf(["cat", ""]);
    expect(issues).toHaveLength(1);
    expect(issues[0]?.path).toBe("[1]");
    expect(issues[0]?.message).toMatch(/non-empty normalized tag/);
  });

  it("AC-5.5: rejects a tag that is not normalized, naming the tag", () => {
    for (const bad of ["Yahoo office", " cat", "two  spaces"]) {
      const issues = issuesOf(["cat", bad]);
      expect(issues).toHaveLength(1);
      expect(issues[0]?.path).toBe("[1]");
      expect(issues[0]?.message).toContain(JSON.stringify(bad));
      expect(issues[0]?.message).toMatch(/normalized tag/);
    }
  });

  it("AC-5.5: rejects a duplicate, naming the duplicated tag", () => {
    const issues = issuesOf(["cat", "dog", "cat"]);
    expect(issues).toHaveLength(1);
    expect(issues[0]?.path).toBe("[2]");
    expect(issues[0]?.message).toMatch(/duplicate/);
    expect(issues[0]?.message).toContain('"cat"');
  });

  it("AC-5.5: parse errors from a file name the file", () => {
    expect(() => parseDocument('["Yahoo office"]', commonTagsDocument, "data/common-tags.json")).toThrow(
      /data\/common-tags\.json[\s\S]*Yahoo office/,
    );
  });
});

describe("common tags document", () => {
  it("AC-5.5: writes the tags sorted, so any input order gives the same bytes", () => {
    const orders: CommonTags[] = [
      ["yahoo office", "cat", "台北", "2024", "bird"],
      ["台北", "bird", "2024", "yahoo office", "cat"],
      ["cat", "2024", "bird", "台北", "yahoo office"],
    ];
    const outputs = orders.map((o) => serializeDocument(o, commonTagsDocument));
    expect(new Set(outputs).size).toBe(1);
    const sorted = JSON.parse(outputs[0] as string) as string[];
    expect(sorted).toEqual(["2024", "bird", "cat", "yahoo office", "台北"]);
    expect(outputs[0]?.endsWith("\n")).toBe(true);
  });

  it("AC-5.5: does not mutate the caller's array", () => {
    const input = ["b", "a"];
    serializeDocument(input, commonTagsDocument);
    expect(input).toEqual(["b", "a"]);
  });

  it("AC-5.5: parse then serialize of a stored file is byte-identical", async () => {
    const path = join(dir, COMMON_TAGS_FILE);
    await writeJsonFile(path, ["dog", "cat", "台北", "yahoo office"], commonTagsDocument);
    const stored = readFileSync(path, "utf8");
    const parsed = await readJsonFile(path, commonTagsDocument);
    expect(serializeDocument(parsed, commonTagsDocument)).toBe(stored);
    await writeJsonFile(path, parsed, commonTagsDocument);
    expect(readFileSync(path, "utf8")).toBe(stored);

    const empty = join(dir, "empty.json");
    writeFileSync(empty, serializeDocument([], commonTagsDocument));
    expect(serializeDocument(await readJsonFile(empty, commonTagsDocument), commonTagsDocument)).toBe(
      readFileSync(empty, "utf8"),
    );
  });

  it("AC-5.5: refuses to write invalid tags", async () => {
    const path = join(dir, COMMON_TAGS_FILE);
    await expect(writeJsonFile(path, ["Yahoo office"], commonTagsDocument)).rejects.toBeInstanceOf(SchemaValidationError);
  });
});
