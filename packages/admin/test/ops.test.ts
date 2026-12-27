import { describe, expect, it } from "vitest";
import { stableStringify } from "@gallery/shared";
import {
  addAlias,
  addTags,
  batchTagCounts,
  countWithGps,
  createEditorStore,
  deletePhotos,
  deleteTag,
  EditError,
  editorDataFrom,
  mergeTags,
  photoList,
  removeAlias,
  removeTags,
  renameTag,
  replaceTags,
  setAliases,
  setDateTaken,
  setDescription,
  setDownloadable,
  setGeoOverride,
  setHidden,
  setLicense,
  setTakenAt,
  setTitle,
  toggleBatchTag,
} from "../core/index.ts";
import type { Edit, EditorData } from "../core/index.ts";
import { deepFreeze, SAMPLE_ALIASES, samplePhotos } from "./fixtures.ts";

function sample(): { data: EditorData; ids: string[] } {
  const data = deepFreeze(editorDataFrom(samplePhotos(), SAMPLE_ALIASES));
  const ids = photoList(data).map((p) => p.id);
  return { data, ids };
}

const allTags = (data: EditorData) => new Set(Object.values(data.photos).flatMap((p) => p.tags));

describe("batch tag panel", () => {
  it("AC-7.4: tag counts of a 30-photo selection are correct and clicking a tag adds it to or removes it from the whole batch", () => {
    const { data, ids } = sample();
    const selected = ids.filter((_, i) => i % 4 === 0).slice(0, 30);
    expect(selected).toHaveLength(30);

    const counts = batchTagCounts(data, selected);
    const expected = new Map<string, number>();
    for (const id of selected) for (const t of data.photos[id]?.tags ?? []) expected.set(t, (expected.get(t) ?? 0) + 1);
    expect(new Map(counts.map((c) => [c.tag, c.count]))).toEqual(expected);
    expect(counts.every((c) => c.total === 30)).toBe(true);
    // Most used first.
    expect(counts.map((c) => c.count)).toEqual([...counts.map((c) => c.count)].sort((a, b) => b - a));

    // A tag only some photos have: clicking adds it to all 30.
    const partial = counts.find((c) => c.count > 0 && c.count < 30);
    expect(partial).toBeDefined();
    const tag = (partial as { tag: string }).tag;
    const added = toggleBatchTag(selected, tag)(data);
    expect(batchTagCounts(added, selected).find((c) => c.tag === tag)?.count).toBe(30);
    // Clicking again removes it from all 30.
    const removed = toggleBatchTag(selected, tag)(added);
    expect(batchTagCounts(removed, selected).find((c) => c.tag === tag)).toBeUndefined();
    // Photos outside the selection are untouched.
    for (const id of ids.filter((x) => !selected.includes(x))) expect(removed.photos[id]).toBe(data.photos[id]);
  });
});

describe("undo and redo", () => {
  it("AC-7.5: every batch operation can be undone and redone, and undo restores exactly the previous data", () => {
    const { data, ids } = sample();
    const sel = ids.slice(10, 40);
    const placed = deepFreeze(setGeoOverride(sel, { lat: 1, lng: 2 })(data));
    const ops: [string, Edit, EditorData?][] = [
      ["add tags", addTags(sel, ["Night Market"])],
      ["remove tags", removeTags(sel, ["cat", "sea"])],
      ["replace tags", replaceTags(sel, ["street", "sunset"])],
      ["toggle tag", toggleBatchTag(sel, "family")],
      ["hide", setHidden(sel, true)],
      ["download on", setDownloadable(sel, true)],
      ["license", setLicense(sel, "cc0")],
      ["date taken", setTakenAt(sel, "2019-07-01T08:00:00+08:00")],
      ["batch date taken", setDateTaken(sel, "2019-07-01")],
      ["place", setGeoOverride(sel, { lat: 25.03312, lng: 121.56541 })],
      ["clear place", setGeoOverride(sel, null), placed],
      ["title", setTitle(sel, "Batch title")],
      ["description", setDescription(sel, "Batch description")],
      ["delete", deletePhotos(sel.slice(0, 3))],
      ["rename tag", renameTag("sea", "ocean")],
      ["merge tags", mergeTags(["cat", "dog"], "pets")],
      ["delete tag", deleteTag("food")],
      ["alias", addAlias("vacation", "travel")],
    ];
    for (const [name, op, base = data] of ops) {
      const store = createEditorStore();
      store.getState().load(base, "rev");
      const before = stableStringify(base);
      expect(store.getState().apply(op), name).toBe(true);
      const after = store.getState().data as EditorData;
      expect(stableStringify(after), name).not.toBe(before);
      expect(store.getState().isDirty(), name).toBe(true);

      store.getState().undo();
      expect(store.getState().data, name).toBe(base);
      expect(stableStringify(store.getState().data), name).toBe(before);
      expect(store.getState().isDirty(), name).toBe(false);

      store.getState().redo();
      expect(store.getState().data, name).toBe(after);
      expect(store.getState().past, name).toHaveLength(1);
      expect(store.getState().future, name).toHaveLength(0);
    }
  });

  it("AC-7.5: several steps undo in reverse order; a new edit clears the redo stack; no-op edits add no step", () => {
    const { data, ids } = sample();
    const store = createEditorStore();
    store.getState().load(data, "rev");
    const s = store.getState;
    s().apply(addTags(ids.slice(0, 30), ["one"]));
    const afterOne = s().data;
    s().apply(setLicense(ids.slice(0, 30), "by"));
    s().apply(setHidden(ids.slice(0, 5), true));
    expect(s().apply(setHidden(ids.slice(0, 5), true))).toBe(false);
    expect(s().past).toHaveLength(3);
    s().undo();
    s().undo();
    expect(s().data).toBe(afterOne);
    s().undo();
    expect(s().data).toBe(data);
    s().undo(); // nothing left
    expect(s().data).toBe(data);
    s().redo();
    expect(s().data).toBe(afterOne);
    s().apply(setTitle([ids[0] as string], "new"));
    expect(s().future).toHaveLength(0);
  });
});

describe("tag management", () => {
  it("AC-7.6: renaming a tag updates every photo and no old tag remains", () => {
    const { data } = sample();
    const before = Object.values(data.photos).filter((p) => p.tags.includes("sea")).map((p) => p.id);
    expect(before.length).toBeGreaterThan(0);
    const next = renameTag("sea", "Ocean")(data);
    expect(allTags(next).has("sea")).toBe(false);
    for (const id of before) expect(next.photos[id]?.tags).toContain("ocean");
    // Renaming a canonical tag carries its aliases along.
    const renamed = renameTag("travel", "journey")(data);
    expect(renamed.aliases).toEqual({ journey: ["trip"] });
    expect(allTags(renamed).has("travel")).toBe(false);
  });

  it("AC-7.6: merging tags updates every photo and no old tag remains", () => {
    const { data } = sample();
    const holders = Object.values(data.photos).filter((p) => p.tags.includes("cat") || p.tags.includes("dog")).map((p) => p.id);
    expect(holders.length).toBeGreaterThan(0);
    const next = mergeTags(["cat", "dog"], "pets")(data);
    expect(allTags(next).has("cat")).toBe(false);
    expect(allTags(next).has("dog")).toBe(false);
    for (const id of holders) expect(next.photos[id]?.tags).toContain("pets");
    // Merging into an existing tag leaves no duplicates.
    const intoExisting = mergeTags(["dog"], "cat")(data);
    for (const p of Object.values(intoExisting.photos)) expect(new Set(p.tags).size).toBe(p.tags.length);
    expect(allTags(intoExisting).has("dog")).toBe(false);
  });

  it("AC-7.11: entering an alias tag stores the canonical tag; delete and alias mapping work on every photo", () => {
    const { data, ids } = sample();
    const sel = ids.slice(0, 30);
    const tagged = addTags(sel, ["Trip"])(data);
    for (const id of sel) {
      expect(tagged.photos[id]?.tags).toContain("travel");
      expect(tagged.photos[id]?.tags).not.toContain("trip");
    }

    const deleted = deleteTag("food")(data);
    expect(allTags(deleted).has("food")).toBe(false);
    expect(deleteTag("travel")(data).aliases).toEqual({});

    // Mapping an existing tag as an alias turns it into the canonical tag everywhere.
    const vacation = Object.values(data.photos).filter((p) => p.tags.includes("vacation")).map((p) => p.id);
    expect(vacation.length).toBeGreaterThan(0);
    const mapped = addAlias("vacation", "travel")(data);
    expect(mapped.aliases).toEqual({ travel: ["trip", "vacation"] });
    expect(allTags(mapped).has("vacation")).toBe(false);
    for (const id of vacation) expect(mapped.photos[id]?.tags).toContain("travel");
    expect(removeAlias("trip")(mapped).aliases).toEqual({ travel: ["vacation"] });
    expect(setAliases("travel", [])(data).aliases).toEqual({});

    // An alias may not itself be a canonical tag.
    expect(() => addAlias("travel", "sea")(data)).toThrow(EditError);
  });
});

describe("single edits", () => {
  it("rejects invalid input without changing the state", () => {
    const { data, ids } = sample();
    const id = ids[0] as string;
    expect(() => addTags([id], ["   "])(data)).toThrow(EditError);
    expect(() => setTakenAt([id], "yesterday")(data)).toThrow(EditError);
    expect(() => setGeoOverride([id], { lat: 120, lng: 0 })(data)).toThrow(EditError);
    expect(() => setTitle(["0".repeat(32)], "x")(data)).toThrow(EditError);
  });

  it("AC-7.30: a dated photo already on that date and time keeps its record; an invalid date is refused", () => {
    const { data, ids } = sample();
    const p = data.photos[ids[0] as string];
    if (!p) throw new Error("no photo");
    expect(p.dateSource).not.toBe("file");
    expect(setDateTaken([p.id], p.takenAt.slice(0, 10))(data)).toBe(data);
    expect(() => setDateTaken([p.id], "2024-02-31")(data)).toThrow(EditError);
  });

  it("date taken becomes manual and follows the new year; place correction leaves EXIF geo alone", () => {
    const { data, ids } = sample();
    const id = ids.find((x) => data.photos[x]?.geo) as string;
    const moved = setTakenAt([id], "2020-02-02T02:02:02+09:00")(data);
    expect(moved.photos[id]).toMatchObject({ takenAt: "2020-02-02T02:02:02+09:00", year: 2020, dateSource: "manual" });
    const placed = setGeoOverride([id], { lat: 25.03349, lng: 121.56456 })(data);
    expect(placed.photos[id]?.geoOverride).toEqual({ lat: 25.033, lng: 121.565 });
    expect(placed.photos[id]?.geo).toEqual(data.photos[id]?.geo);
    expect(countWithGps(data, [id])).toBe(1);
  });
});
