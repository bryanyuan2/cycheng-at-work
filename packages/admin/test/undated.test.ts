import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildIndex, indexDocument, photosDocumentFor, UNKNOWN_YEAR, type Photo } from "@gallery/shared";
import { md5Bytes, parseDocument, serializeDocument } from "@gallery/shared/node";
import { clearTakenAt, createEditorStore, editorDataFrom, setTakenAt, toSaveRequest } from "../core/index.ts";
import type { EditorData, EditorStore } from "../core/index.ts";
import { loadData, saveData } from "../core/node.ts";
import { makePhoto, recordsOf, snapshot, writeDataDir } from "./fixtures.ts";
import { yearCountsOf } from "../ui/filters.ts";

let dir: string;

const photo = (n: number, takenAt: string, extra: Partial<Photo> = {}): Photo =>
  makePhoto({ id: md5Bytes(`undated-${String(n)}`), takenAt, ...extra, original: { ...makePhoto().original, key: `originals/2026/11/${md5Bytes(`undated-${String(n)}`)}.jpg` } });

const undatedA = photo(1, "2026-11-02T09:00:00", { dateSource: "file" });
const undatedB = photo(2, "2026-11-03T09:00:00", { dateSource: "file", hidden: true });
const dated2024 = photo(3, "2024-03-01T10:00:00");
const dated2020 = photo(4, "2020-01-05T10:00:00", { dateSource: "manual" });

beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), "admin-undated-"));
  await writeDataDir(dir, [undatedA, undatedB, dated2024, dated2020], {}, {});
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

const indexText = (photos: Photo[]) => serializeDocument(buildIndex(photos, {}), indexDocument);

function expectOthersUnchanged(before: Map<string, string>, after: Map<string, string>, id: string): void {
  const a = recordsOf(before);
  const b = recordsOf(after);
  expect([...b.keys()].sort()).toEqual([...a.keys()].sort());
  for (const [other, rec] of a) if (other !== id) expect(b.get(other), other).toEqual(rec);
}

describe("admin: undated photos (photos-unknown.json)", () => {
  it("AC-7.22: loads photos-unknown.json with the year files and counts its photos as Unknown year", async () => {
    expect(existsSync(join(dir, "photos-unknown.json"))).toBe(true);
    const loaded = await loadData(dir);
    expect(loaded.photos.map((p) => p.id).sort()).toEqual([undatedA, undatedB, dated2024, dated2020].map((p) => p.id).sort());
    expect(yearCountsOf(loaded.photos)).toEqual({
      years: [
        { year: 2024, count: 1 },
        { year: 2020, count: 1 },
      ],
      unknown: 2,
    });
  });

  it("AC-7.22: dating an undated photo moves it to its year file (created), sets manual and year, and rewrites index.json", async () => {
    const store = await openStore();
    store.getState().apply(setTakenAt([undatedA.id], "2019-07-08T09:10:11"));
    const before = snapshot(dir);
    await save(store);
    const after = snapshot(dir);

    const moved = parseDocument(after.get("photos-2019.json") as string, photosDocumentFor(2019));
    expect(moved).toHaveLength(1);
    expect(moved[0]).toEqual({ ...undatedA, takenAt: "2019-07-08T09:10:11", dateSource: "manual", year: 2019 });
    expect(moved[0]?.original.key).toBe(undatedA.original.key);
    const unknown = parseDocument(after.get("photos-unknown.json") as string, photosDocumentFor(UNKNOWN_YEAR));
    expect(unknown.map((p) => p.id)).toEqual([undatedB.id]);
    expectOthersUnchanged(before, after, undatedA.id);

    const records = [...recordsOf(after).values()];
    expect(after.get("index.json")).toBe(indexText(records));
    const counts = yearCountsOf(records);
    expect(counts.unknown).toBe(1);
    expect(counts.years).toContainEqual({ year: 2019, count: 1 });
  });

  it("AC-7.22: photos-unknown.json is deleted when its last photo is dated", async () => {
    const store = await openStore();
    store.getState().apply(setTakenAt([undatedA.id], "2024-07-08T09:10:11"));
    store.getState().apply(setTakenAt([undatedB.id], "2024-07-09T09:10:11"));
    await save(store);
    expect(existsSync(join(dir, "photos-unknown.json"))).toBe(false);
    const year2024 = parseDocument(readFileSync(join(dir, "photos-2024.json"), "utf8"), photosDocumentFor(2024));
    expect(year2024.map((p) => p.id).sort()).toEqual([undatedA.id, undatedB.id, dated2024.id].sort());
    const index = parseDocument(readFileSync(join(dir, "index.json"), "utf8"), indexDocument);
    expect(index.undatedCount).toBe(0);
  });

  it("AC-7.22: undo before saving restores the undated record", async () => {
    const store = await openStore();
    const loaded = store.getState().data as EditorData;
    store.getState().apply(setTakenAt([undatedA.id], "2019-07-08T09:10:11"));
    store.getState().undo();
    expect(store.getState().data).toBe(loaded);
    expect(store.getState().data?.photos[undatedA.id]).toEqual(undatedA);
  });

  it("AC-7.23: clearing the date of a dated photo sends it to photos-unknown.json as file, keeping takenAt as stored", async () => {
    const store = await openStore();
    store.getState().apply(clearTakenAt([dated2020.id]));
    const before = snapshot(dir);
    await save(store);
    const after = snapshot(dir);
    // photos-2020.json held only this photo: it is deleted.
    expect(after.has("photos-2020.json")).toBe(false);
    const unknown = parseDocument(after.get("photos-unknown.json") as string, photosDocumentFor(UNKNOWN_YEAR));
    const cleared = unknown.find((p) => p.id === dated2020.id);
    const expected: Partial<Photo> = { ...dated2020, dateSource: "file" };
    delete expected.year;
    expect(cleared).toEqual(expected);
    expectOthersUnchanged(before, after, dated2020.id);
    const records = [...recordsOf(after).values()];
    expect(after.get("index.json")).toBe(indexText(records));
    expect(yearCountsOf(records).unknown).toBe(3);
  });

  it("AC-7.23: dating then clearing an undated photo in one session restores its file time", async () => {
    const store = await openStore();
    store.getState().apply(setTakenAt([undatedA.id], "2019-07-08T09:10:11"));
    await save(store);
    // clearTakenAt restores whatever file time its caller passes. The admin UI passes one only
    // while the save that dated the photo has not happened (from its saved baseline); after that
    // save it passes none and takenAt is kept as stored.
    store.getState().apply(clearTakenAt([undatedA.id], { [undatedA.id]: undatedA.takenAt }));
    await save(store);
    const unknown = parseDocument(readFileSync(join(dir, "photos-unknown.json"), "utf8"), photosDocumentFor(UNKNOWN_YEAR));
    expect(unknown.find((p) => p.id === undatedA.id)).toEqual(undatedA);
    expect(existsSync(join(dir, "photos-2019.json"))).toBe(false);
  });

  it("AC-7.23: clearing the date of an undated photo changes nothing", async () => {
    const store = await openStore();
    expect(store.getState().apply(clearTakenAt([undatedA.id], { [undatedA.id]: "2001-01-01T00:00:00" }))).toBe(false);
    expect(store.getState().isDirty()).toBe(false);
  });
});
