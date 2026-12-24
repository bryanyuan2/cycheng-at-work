import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { photosDocumentFor, photosFileName, photoYearKey, stableStringify, yearFromPhotosFileName } from "@gallery/shared";
import type { GalleryIndex, Photo } from "@gallery/shared";
import { latestByMd5, md5Bytes, parseDocument, readLedgerFile, writeJsonFile } from "@gallery/shared/node";
import {
  addAlias,
  addTags,
  createEditorStore,
  deletePhotos,
  deleteTag,
  editorDataFrom,
  mergeTags,
  photoList,
  renameTag,
  setGeoOverride,
  setHidden,
  setLicense,
  setTakenAt,
  setTitle,
  toSaveRequest,
} from "../core/index.ts";
import type { EditorData, EditorStore } from "../core/index.ts";
import { listBackups, loadData, previewSave, saveData, SaveError } from "../core/node.ts";
import { changedIds, makePhoto, recordBlock, recordsOf, samplePhotos, snapshot, writeDataDir } from "./fixtures.ts";

let dir: string;
beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), "admin-save-"));
  await writeDataDir(dir, samplePhotos());
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

async function openStore(): Promise<EditorStore> {
  const loaded = await loadData(dir);
  const store = createEditorStore();
  store.getState().load(editorDataFrom(loaded.photos, loaded.aliases), loaded.revision);
  return store;
}

async function save(store: EditorStore, keepBackups?: number) {
  const s = store.getState();
  const sent = s.data as EditorData;
  const result = await saveData(dir, toSaveRequest(sent, s.revision), { keepBackups });
  s.markSaved(result.data.revision, sent);
  return result;
}

/** 30 ids spread over every year file. */
function pick30(store: EditorStore): string[] {
  return photoList(store.getState().data as EditorData)
    .map((p) => p.id)
    .filter((_, i) => i % 3 === 1)
    .slice(0, 30);
}

const parseIndex = (files: Map<string, string>) => JSON.parse(files.get("index.json") as string) as GalleryIndex;

/** Every record not in `ids` keeps its exact bytes in its year file. */
function expectOtherRecordsByteIdentical(before: Map<string, string>, after: Map<string, string>, ids: readonly string[]) {
  const afterText = [...after].filter(([n]) => yearFromPhotosFileName(n) !== undefined).map(([, t]) => t).join("\n");
  for (const [id, p] of recordsOf(before)) {
    if (!ids.includes(id)) expect(afterText.includes(recordBlock(p)), id).toBe(true);
  }
  // Year files that contain none of the ids are byte-identical.
  for (const [name, text] of before) {
    if (yearFromPhotosFileName(name) === undefined) continue;
    const touched = (JSON.parse(text) as Photo[]).some((p) => ids.includes(p.id));
    if (!touched) expect(after.get(name), name).toBe(text);
  }
}

describe("batch saves", () => {
  it("AC-7.3: adding a tag to 30 photos changes exactly those 30 records and only derived counts in index.json", async () => {
    const store = await openStore();
    const ids = pick30(store);
    expect(ids).toHaveLength(30);
    const before = snapshot(dir);

    store.getState().apply(addTags(ids, ["Night Market"]));
    await save(store);
    const after = snapshot(dir);

    const records = recordsOf(after);
    for (const id of ids) expect(records.get(id)?.tags).toContain("night market");
    expect(changedIds(before, after)).toEqual([...ids].sort());
    expectOtherRecordsByteIdentical(before, after, ids);

    const bi = parseIndex(before);
    const ai = parseIndex(after);
    const { tags: bt, ...bRest } = bi;
    const { tags: at, ...aRest } = ai;
    expect(aRest).toEqual(bRest);
    const visible = ids.filter((id) => !records.get(id)?.hidden).length;
    expect(at.find((t) => t.name === "night market")?.count).toBe(visible);
    expect(at.filter((t) => t.name !== "night market")).toEqual(bt);
    expect(after.get("aliases.json")).toBe(before.get("aliases.json"));
    expect(after.get("config.json")).toBe(before.get("config.json"));
    expect(after.get("ledger.jsonl")).toBe(before.get("ledger.jsonl"));
  });

  it("AC-14.4: setting 30 photos to cc0 changes exactly those records, leaves index.json counts consistent, and can be undone", async () => {
    const store = await openStore();
    const ids = pick30(store);
    const before = snapshot(dir);

    store.getState().apply(setLicense(ids, "cc0"));
    await save(store);
    const after = snapshot(dir);
    const records = recordsOf(after);
    for (const id of ids) expect(records.get(id)?.license).toBe("cc0");
    expect(changedIds(before, after)).toEqual([...ids].sort());
    expectOtherRecordsByteIdentical(before, after, ids);
    // License is not counted in the index, so no derived count changes either.
    expect(after.get("index.json")).toBe(before.get("index.json"));

    store.getState().undo();
    await save(store);
    expect(snapshot(dir)).toEqual(before);
  });

  it("AC-14.3: changing one photo to `by` saves that photo only; every other record is unchanged", async () => {
    const store = await openStore();
    const id = photoList(store.getState().data as EditorData)[7]?.id as string;
    const before = snapshot(dir);
    store.getState().apply(setLicense([id], "by"));
    await save(store);
    const after = snapshot(dir);
    expect(recordsOf(after).get(id)?.license).toBe("by");
    expect(changedIds(before, after)).toEqual([id]);
    expectOtherRecordsByteIdentical(before, after, [id]);
  });
});

describe("backups", () => {
  it("AC-7.7: each save backs up the files it changes and keeps only the latest N backups per file", async () => {
    const store = await openStore();
    const id = photoList(store.getState().data as EditorData).find((p) => p.year === 2023)?.id as string;
    let lastBefore = "";
    for (let i = 0; i < 6; i++) {
      lastBefore = readFileSync(join(dir, "photos-2023.json"), "utf8");
      store.getState().apply(setTitle([id], `title ${i}`));
      await save(store, 3);
    }
    const backupDir = join(dir, ".backup");
    const backups = await listBackups(backupDir, "photos-2023.json");
    expect(backups).toHaveLength(3);
    expect(readFileSync(join(backupDir, backups.at(-1) as string), "utf8")).toBe(lastBefore);
    // Files that never changed are never backed up.
    expect(await listBackups(backupDir, "photos-2022.json")).toHaveLength(0);
    expect(await listBackups(backupDir, "index.json")).toHaveLength(0);
  });
});

describe("delete", () => {
  it("AC-7.9: a deleted photo is marked ignored in the ledger and is gone from the gallery JSON", async () => {
    const store = await openStore();
    const list = photoList(store.getState().data as EditorData);
    const raw = list.find((p) => p.companion) as Photo;
    const plain = list.find((p) => !p.companion && !p.hidden) as Photo;
    store.getState().apply(deletePhotos([plain.id, raw.id]));
    const before = snapshot(dir);
    await save(store);
    const after = snapshot(dir);

    const latest = latestByMd5((await readLedgerFile(join(dir, "ledger.jsonl"))).entries);
    expect(latest.get(plain.id)?.status).toBe("ignored");
    expect(latest.get(raw.id)?.status).toBe("ignored");
    expect(latest.get(raw.companion?.md5 as string)?.status).toBe("ignored");
    expect(latest.get(plain.id)?.file).toBe(plain.original.name);
    // The ledger only grew; earlier lines are untouched.
    expect(after.get("ledger.jsonl")?.startsWith(before.get("ledger.jsonl") as string)).toBe(true);

    for (const [name, text] of after) {
      if (name.endsWith(".json")) {
        expect(text.includes(plain.id), name).toBe(false);
        expect(text.includes(raw.id), name).toBe(false);
      }
    }
    expect(changedIds(before, after)).toEqual([plain.id, raw.id].sort());
    expect(Object.keys(parseIndex(after).photoYears)).not.toContain(plain.id);
  });
});

describe("saves after a delete", () => {
  it("AC-7.9: after a save that deleted photos, the next save succeeds and undo cannot bring them back", async () => {
    const store = await openStore();
    const [first, second] = photoList(store.getState().data as EditorData);
    store.getState().apply(setTitle([first?.id as string], "before delete"));
    store.getState().apply(deletePhotos([second?.id as string]));
    await save(store);

    const state = store.getState();
    expect(state.data?.deleted).toEqual([]);
    expect(state.isDirty()).toBe(false);
    // Undo would restore a photo that is no longer on disk, a state that can never be saved.
    state.undo();
    expect(store.getState().data?.photos[second?.id as string]).toBeUndefined();

    store.getState().apply(setTitle([first?.id as string], "after delete"));
    await expect(save(store)).resolves.toBeDefined();
    expect(recordsOf(snapshot(dir)).get(first?.id as string)?.title).toBe("after delete");
    expect(recordsOf(snapshot(dir)).has(second?.id as string)).toBe(false);
  });

  it("AC-7.9: edits and deletes made while a save is in flight stay unsaved and can be saved next", async () => {
    const store = await openStore();
    const [a, b, c] = photoList(store.getState().data as EditorData);
    store.getState().apply(deletePhotos([a?.id as string]));
    const s = store.getState();
    const sent = s.data as EditorData;
    const pending = saveData(dir, toSaveRequest(sent, s.revision));
    // While the request is in flight:
    store.getState().apply(deletePhotos([b?.id as string]));
    store.getState().apply(setTitle([c?.id as string], "in flight"));
    const result = await pending;
    store.getState().markSaved(result.data.revision, sent);

    const state = store.getState();
    expect(state.isDirty()).toBe(true);
    expect(state.data?.deleted).toEqual([b?.id]);
    expect(state.data?.photos[c?.id as string]?.title).toBe("in flight");
    await save(store);
    const records = recordsOf(snapshot(dir));
    expect(records.has(b?.id as string)).toBe(false);
    expect(records.get(c?.id as string)?.title).toBe("in flight");
  });
});

describe("diff preview", () => {
  function git(args: string[]) {
    const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith("GIT_")));
    const r = spawnSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.invalid", "-c", "commit.gpgsign=false", ...args], { cwd: dir, env, encoding: "utf8" });
    expect(r.status, r.stderr).toBe(0);
    return r.stdout;
  }

  it("AC-7.10: the preview lists every changed field and file, matching the git diff of what is written", async () => {
    git(["init", "-q"]);
    git(["add", "-A"]);
    git(["commit", "-q", "-m", "base"]);

    const store = await openStore();
    const list = photoList(store.getState().data as EditorData);
    const [a, b, c, d, e] = list.filter((p) => p.year === 2024 && !p.hidden) as [Photo, Photo, Photo, Photo, Photo];
    const s = store.getState();
    s.apply(setTitle([a.id], "A new title"));
    s.apply(addTags([a.id, b.id], ["harbor"]));
    s.apply(setTakenAt([c.id], "2021-03-04T05:06:07+08:00")); // moves to a new year file
    s.apply(setGeoOverride([d.id], { lat: 24.1, lng: 120.6 }));
    s.apply(setHidden([e.id], true));
    s.apply(deletePhotos([list.find((p) => p.year === 2022)?.id as string]));
    s.apply(addAlias("journey", "travel"));

    const request = toSaveRequest(store.getState().data as EditorData, store.getState().revision);
    const before = snapshot(dir);
    const preview = await previewSave(dir, request);
    expect(snapshot(dir)).toEqual(before); // preview writes nothing
    await saveData(dir, request);
    const after = snapshot(dir);

    // Files: exactly what git sees as changed (backups excluded, as they are git-ignored in the repo).
    git(["add", "-A", "--", ".", ":!.backup"]);
    const gitFiles = git(["diff", "--cached", "--name-only"]).trim().split("\n").sort();
    expect(preview.files.map((f) => f.file).sort()).toEqual(gitFiles);
    expect(preview.files).toContainEqual({ file: "photos-2021.json", action: "create" });
    expect(preview.files).toContainEqual({ file: "ledger.jsonl", action: "append" });

    // Fields: for every record, the listed fields are exactly the fields that differ on disk, with their values.
    const br = recordsOf(before);
    const ar = recordsOf(after);
    const changed = changedIds(before, after);
    expect(preview.photos.map((p) => p.id).sort()).toEqual(changed);
    for (const change of preview.photos) {
      const old = br.get(change.id) as Photo;
      const now = ar.get(change.id);
      if (!now) {
        expect(change.kind).toBe("deleted");
        continue;
      }
      const differing = Object.keys({ ...old, ...now })
        .filter((k) => JSON.stringify(old[k as keyof Photo]) !== JSON.stringify(now[k as keyof Photo]))
        .sort();
      expect(change.fields.map((f) => f.field), change.id).toEqual(differing);
      for (const f of change.fields) {
        expect(stableStringify(f.after ?? null)).toBe(stableStringify(now[f.field as keyof Photo] ?? null));
        expect(stableStringify(f.before ?? null)).toBe(stableStringify(old[f.field as keyof Photo] ?? null));
      }
      expect(change.toYear).toBe(now.year);
    }
    expect(preview.photos.find((p) => p.id === c.id)).toMatchObject({ fromYear: 2024, toYear: 2021 });

    // index.json and aliases.json.
    const bi = parseIndex(before) as unknown as Record<string, unknown>;
    const ai = parseIndex(after) as unknown as Record<string, unknown>;
    const indexFields = Object.keys(ai).filter((k) => JSON.stringify(bi[k]) !== JSON.stringify(ai[k])).sort();
    expect(preview.index.map((f) => f.field)).toEqual(indexFields);
    expect(preview.aliases).toEqual([{ tag: "travel", before: ["trip"], after: ["journey", "trip"] }]);
    expect(preview.ledger.map((l) => l.status)).toEqual(["ignored"]);
  });

  it("AC-7.10: a save based on stale data is refused and writes nothing", async () => {
    const store = await openStore();
    store.getState().apply(setTitle([photoList(store.getState().data as EditorData)[0]?.id as string], "x"));
    const request = toSaveRequest(store.getState().data as EditorData, "stale");
    const before = snapshot(dir);
    await expect(saveData(dir, request)).rejects.toThrow(SaveError);
    expect(snapshot(dir)).toEqual(before);
    // A request that drops photos without deleting them is refused too.
    const partial = { ...toSaveRequest(store.getState().data as EditorData, store.getState().revision) };
    partial.photos = partial.photos.slice(1);
    await expect(saveData(dir, partial)).rejects.toThrow(SaveError);
    expect(snapshot(dir)).toEqual(before);
  });
});

describe("concurrent writers", () => {
  it("AC-7.10: a data file changed by another writer while saving is refused and not overwritten", async () => {
    const store = await openStore();
    const target = photoList(store.getState().data as EditorData)[0] as Photo;
    store.getState().apply(setTitle([target.id], "edited"));
    const s = store.getState();
    const file = join(dir, photosFileName(photoYearKey(target)));
    const added = makePhoto({ id: md5Bytes("uploaded mid-save"), takenAt: target.takenAt });
    const upload = async () => {
      // Simulates `npm run upload` adding a record to the same year file mid-save.
      const records = parseDocument(readFileSync(file, "utf8"), photosDocumentFor(photoYearKey(target)));
      await writeJsonFile(file, [...records, added], photosDocumentFor(photoYearKey(target)));
    };
    await expect(saveData(dir, toSaveRequest(s.data as EditorData, s.revision), { afterPlan: upload })).rejects.toThrow(SaveError);
    expect(recordsOf(snapshot(dir)).has(added.id)).toBe(true);
    expect(recordsOf(snapshot(dir)).get(target.id)?.title).toBe(target.title);
  });
});

describe("tag management saves", () => {
  it("AC-7.11: alias input, rename, merge, delete and alias mapping each save canonical tags to disk", async () => {
    const store = await openStore();
    const s = store.getState;
    const ids = pick30(store);
    s().apply(addTags(ids.slice(0, 5), ["TRIP"]));
    s().apply(renameTag("sea", "ocean"));
    s().apply(mergeTags(["cat", "dog"], "pets"));
    s().apply(deleteTag("food"));
    s().apply(addAlias("vacation", "travel"));
    await save(store);

    const records = recordsOf(snapshot(dir));
    const tags = new Set([...records.values()].flatMap((p) => p.tags));
    for (const gone of ["trip", "sea", "cat", "dog", "food", "vacation"]) expect(tags.has(gone), gone).toBe(false);
    for (const present of ["travel", "ocean", "pets"]) expect(tags.has(present), present).toBe(true);
    for (const id of ids.slice(0, 5)) expect(records.get(id)?.tags).toContain("travel");
    expect(JSON.parse(readFileSync(join(dir, "aliases.json"), "utf8"))).toEqual({ travel: ["trip", "vacation"] });
    const indexTags = parseIndex(snapshot(dir)).tags.map((t) => t.name);
    expect(indexTags).not.toContain("sea");
    expect(indexTags).toContain("ocean");
  });

  it("AC-7.11: a raw alias tag in a save request is written as the canonical tag", async () => {
    const loaded = await loadData(dir);
    const target = loaded.photos[0] as Photo;
    const photos = loaded.photos.map((p) => (p.id === target.id ? { ...p, tags: [...p.tags, "trip"] } : p));
    await saveData(dir, { revision: loaded.revision, photos, deleted: [], aliases: loaded.aliases, commonTags: loaded.commonTags });
    const saved = recordsOf(snapshot(dir)).get(target.id);
    expect(saved?.tags).toContain("travel");
    expect(saved?.tags).not.toContain("trip");
  });
});
