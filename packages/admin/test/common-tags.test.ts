// Common tags (FR-7, W4.2): the core edits, loading data/common-tags.json and saving it.

import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { COMMON_TAGS_FILE, commonTagsDocument, SchemaValidationError, stableStringify } from "@gallery/shared";
import { md5Bytes, writeJsonFile } from "@gallery/shared/node";
import {
  addAlias,
  addCommonTag,
  commonTagCounts,
  countWithTag,
  createEditorStore,
  deleteTag,
  EditError,
  editorDataFrom,
  mergeTags,
  photoList,
  removeAlias,
  removeCommonTag,
  renameTag,
  toggleBatchTag,
  toSaveRequest,
} from "../core/index.ts";
import type { EditorData, EditorStore } from "../core/index.ts";
import { listBackups, loadData, parseSaveRequest, previewSave, saveData } from "../core/node.ts";
import { changedIds, deepFreeze, makePhoto, recordsOf, SAMPLE_ALIASES, samplePhotos, snapshot, writeDataDir } from "./fixtures.ts";

const BACKUP_DIR = ".backup";

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "admin-common-"));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

async function openStore(): Promise<EditorStore> {
  const loaded = await loadData(dir);
  const store = createEditorStore();
  store.getState().load(editorDataFrom(loaded.photos, loaded.aliases, loaded.commonTags), loaded.revision);
  return store;
}

async function save(store: EditorStore) {
  const s = store.getState();
  const sent = s.data as EditorData;
  const result = await saveData(dir, toSaveRequest(sent, s.revision));
  s.markSaved(result.data.revision, sent);
  return result;
}

const readCommon = () => readFileSync(join(dir, COMMON_TAGS_FILE), "utf8");
const expectedText = (tags: string[]) => stableStringify([...tags].sort());

function data(commonTags: string[] = []): EditorData {
  const photos = [
    makePhoto({ id: md5Bytes("c-1"), tags: ["cat", "sea"] }),
    makePhoto({ id: md5Bytes("c-2"), tags: ["sea"], hidden: true }),
    makePhoto({ id: md5Bytes("c-3"), tags: ["dog"] }),
    makePhoto({ id: md5Bytes("c-4"), tags: ["cat"] }),
  ];
  return deepFreeze(editorDataFrom(photos, SAMPLE_ALIASES, commonTags));
}

describe("common tag edits", () => {
  it("AC-7.17: adding takes an existing tag, a tag no photo uses and an upper-case alias (as its canonical tag), normalized and sorted; each add is one undo step", () => {
    const store = createEditorStore();
    store.getState().load(data(), "rev");
    expect(store.getState().apply(addCommonTag("Sea"))).toBe(true);
    expect(store.getState().apply(addCommonTag("  Night   Market "))).toBe(true);
    expect(store.getState().apply(addCommonTag("TRIP"))).toBe(true);
    expect(store.getState().data?.commonTags).toEqual(["night market", "sea", "travel"]);
    // Already listed (also through its alias): no change, no history step.
    expect(store.getState().apply(addCommonTag("trip"))).toBe(false);
    expect(store.getState().apply(addCommonTag("SEA"))).toBe(false);
    expect(store.getState().past).toHaveLength(3);
    expect(() => store.getState().apply(addCommonTag("   "))).toThrow(EditError);

    store.getState().undo();
    expect(store.getState().data?.commonTags).toEqual(["night market", "sea"]);
    store.getState().redo();
    expect(store.getState().data?.commonTags).toEqual(["night market", "sea", "travel"]);

    // Removing keeps the photos' tags and is undoable.
    expect(store.getState().apply(removeCommonTag("sea"))).toBe(true);
    expect(store.getState().data?.commonTags).toEqual(["night market", "travel"]);
    expect(Object.values(store.getState().data?.photos ?? {}).filter((p) => p.tags.includes("sea"))).toHaveLength(2);
    store.getState().undo();
    expect(store.getState().data?.commonTags).toEqual(["night market", "sea", "travel"]);
  });

  it("AC-7.17: rename and merge in tag management update the common tags, delete removes the tag, and a new alias that is a common tag becomes its canonical tag", () => {
    const start = data(["cat", "dog", "sea", "unused"]);
    const renamed = renameTag("cat", "Kitten")(start);
    expect(renamed.commonTags).toEqual(["dog", "kitten", "sea", "unused"]);
    expect(Object.values(renamed.photos).some((p) => p.tags.includes("cat"))).toBe(false);

    // Merging into a tag that is already common leaves it once.
    const merged = mergeTags(["dog", "unused"], "sea")(start);
    expect(merged.commonTags).toEqual(["cat", "sea"]);

    const deleted = deleteTag("dog")(start);
    expect(deleted.commonTags).toEqual(["cat", "sea", "unused"]);
    // A common tag no photo uses can be deleted too.
    expect(deleteTag("unused")(start).commonTags).toEqual(["cat", "dog", "sea"]);

    const aliased = addAlias("unused", "sea")(start);
    expect(aliased.commonTags).toEqual(["cat", "dog", "sea"]);
    expect(aliased.aliases["sea"]).toEqual(["unused"]);

    // Edits that do not touch the list keep it (and the state) as is.
    expect(removeAlias("nothing")(start)).toBe(start);
    expect(renameTag("ghost", "other")(start).commonTags).toBe(start.commonTags);
  });

  it("AC-7.16: common tag counts include hidden photos, most photos first, ties by name, 0-photo tags last", () => {
    const counted = commonTagCounts(data(["zebra", "dog", "sea", "cat"]));
    expect(counted).toEqual([
      { tag: "cat", count: 2 },
      { tag: "sea", count: 2 },
      { tag: "dog", count: 1 },
      { tag: "zebra", count: 0 },
    ]);
    expect(commonTagCounts(data())).toEqual([]);
  });
});

describe("common tags on disk", () => {
  it("AC-7.16: without data/common-tags.json the tool loads an empty list, and saving other edits does not create the file", async () => {
    await writeDataDir(dir, samplePhotos(20));
    const loaded = await loadData(dir);
    expect(loaded.commonTags).toEqual([]);
    const store = await openStore();
    const id = photoList(store.getState().data as EditorData)[0]?.id as string;
    store.getState().apply(toggleBatchTag([id], "fresh"));
    await save(store);
    expect(existsSync(join(dir, COMMON_TAGS_FILE))).toBe(false);
  });

  it("AC-7.17: adds and removes are listed in the preview and saved as the exact normalized, canonical, name-sorted list, atomically with a backup", async () => {
    await writeDataDir(dir, samplePhotos(40));
    await writeJsonFile(join(dir, COMMON_TAGS_FILE), ["sunset", "cat"], commonTagsDocument);
    const before = snapshot(dir);
    const store = await openStore();
    expect(store.getState().data?.commonTags).toEqual(["cat", "sunset"]);

    store.getState().apply(addCommonTag("Family"));
    store.getState().apply(addCommonTag("brand NEW"));
    store.getState().apply(addCommonTag("TRIP"));
    store.getState().apply(removeCommonTag("sunset"));

    const s = store.getState();
    const preview = await previewSave(dir, toSaveRequest(s.data as EditorData, s.revision));
    expect(preview.commonTags).toEqual([
      { tag: "brand new", action: "add" },
      { tag: "family", action: "add" },
      { tag: "sunset", action: "remove" },
      { tag: "travel", action: "add" },
    ]);
    // Only the common tags file changes: no photo record, no index count.
    expect(preview.files).toEqual([{ file: COMMON_TAGS_FILE, action: "update" }]);
    expect(preview.photos).toEqual([]);

    await save(store);
    const expected = ["brand new", "cat", "family", "travel"];
    expect(readCommon()).toBe(expectedText(expected));
    expect(JSON.parse(readCommon())).toEqual(expected);
    // The previous bytes went to data/.backup/ before the write; no temp file is left behind.
    const backups = await listBackups(join(dir, BACKUP_DIR), COMMON_TAGS_FILE);
    expect(backups).toHaveLength(1);
    expect(readFileSync(join(dir, BACKUP_DIR, backups[0] as string), "utf8")).toBe(before.get(COMMON_TAGS_FILE));
    const after = snapshot(dir);
    expect([...after.keys()]).toEqual([...before.keys()]);
    expect(changedIds(before, after)).toEqual([]);
    for (const [name, text] of before) if (name !== COMMON_TAGS_FILE) expect(after.get(name), name).toBe(text);

    // Saving the same list again writes nothing.
    const again = await save(store);
    expect(again.preview.files).toEqual([]);
  });

  it("AC-7.17: a new list creates the file; rename, merge and delete in tag management are saved to it", async () => {
    await writeDataDir(dir, samplePhotos(40));
    const store = await openStore();
    for (const tag of ["cat", "dog", "sunset", "sea"]) store.getState().apply(addCommonTag(tag));
    const first = await save(store);
    expect(first.preview.files).toContainEqual({ file: COMMON_TAGS_FILE, action: "create" });
    expect(readCommon()).toBe(expectedText(["cat", "dog", "sea", "sunset"]));

    store.getState().apply(renameTag("cat", "kitty"));
    store.getState().apply(mergeTags(["dog"], "sunset"));
    store.getState().apply(deleteTag("sea"));
    await save(store);
    expect(readCommon()).toBe(expectedText(["kitty", "sunset"]));
    const records = [...recordsOf(snapshot(dir)).values()];
    for (const old of ["cat", "dog", "sea"]) expect(records.some((p) => p.tags.includes(old)), old).toBe(false);
  });

  it("AC-7.17: the save request's common tags are validated with the shared schema, and an alias in it is saved as the canonical tag", async () => {
    await writeDataDir(dir, samplePhotos(10));
    const loaded = await loadData(dir);
    const body = { revision: loaded.revision, photos: loaded.photos, deleted: [], aliases: loaded.aliases };
    for (const commonTags of [undefined, "cat", ["Cat"], ["cat", "cat"], [""]]) {
      expect(() => parseSaveRequest({ ...body, commonTags }), JSON.stringify(commonTags)).toThrow(SchemaValidationError);
    }
    await saveData(dir, parseSaveRequest({ ...body, commonTags: ["trip", "cat"] }));
    expect(readCommon()).toBe(expectedText(["cat", "travel"]));
  });

  it("AC-7.17: an invalid data/common-tags.json is refused on load", async () => {
    await writeDataDir(dir, samplePhotos(5));
    writeFileSync(join(dir, COMMON_TAGS_FILE), `${JSON.stringify(["Not Normalized"])}\n`);
    await expect(loadData(dir)).rejects.toThrow(SchemaValidationError);
  });

  it("AC-7.18: on 30 photos of which 12 have the tag, a click adds it to all 30, the next removes it from all; each click is one step and only tags change", async () => {
    const photos = Array.from({ length: 30 }, (_, i) =>
      makePhoto({ id: md5Bytes(`c18-${i}`), takenAt: `2024-02-${String(1 + (i % 28)).padStart(2, "0")}T09:00:00`, tags: i < 12 ? ["cat"] : ["dog"] }),
    );
    await writeDataDir(dir, photos);
    await writeJsonFile(join(dir, COMMON_TAGS_FILE), ["cat"], commonTagsDocument);
    const before = snapshot(dir);
    const store = await openStore();
    const ids = photos.map((p) => p.id);
    const d = () => store.getState().data as EditorData;
    expect(countWithTag(d(), ids, "cat")).toBe(12);
    store.getState().apply(toggleBatchTag(ids, "cat"));
    expect(countWithTag(d(), ids, "cat")).toBe(30);
    store.getState().apply(toggleBatchTag(ids, "cat"));
    expect(countWithTag(d(), ids, "cat")).toBe(0);
    store.getState().undo();
    expect(countWithTag(d(), ids, "cat")).toBe(30);
    expect(store.getState().past).toHaveLength(1);

    await save(store);
    const after = recordsOf(snapshot(dir));
    for (const [id, p] of recordsOf(before)) {
      const q = after.get(id);
      expect(q?.tags).toEqual([...new Set([...p.tags, "cat"])].sort());
      expect({ ...q, tags: [] }).toEqual({ ...p, tags: [] });
    }
  });
});
