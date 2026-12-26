import { describe, expect, it } from "vitest";
import { addDays, dailyViewsFileName, dailyViewsSchema, daySchema, isDailyViewsFileName, statsSchema, viewCountsSchema } from "@gallery/shared";

const ID = "a".repeat(32);

describe("statistics files", () => {
  it("days are real calendar days, and addDays crosses months and years", () => {
    expect(daySchema.safeParse("2028-02-29").success).toBe(true);
    for (const bad of ["2027-02-29", "2027-1-2", "2027-01-02T00:00:00Z", ""]) expect(daySchema.safeParse(bad).success, bad).toBe(false);
    expect(addDays("2027-01-01", -1)).toBe("2026-12-31");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
  });

  it("daily files are named by year", () => {
    expect(dailyViewsFileName("2027-01-02")).toBe("daily-2027.json");
    expect(isDailyViewsFileName("daily-2027.json")).toBe(true);
    expect(isDailyViewsFileName("daily-2027.json.bak")).toBe(false);
  });

  it("the schemas refuse other ids, broken counts and ranked photos without a record", () => {
    expect(viewCountsSchema.safeParse({ through: "2027-01-01", people: { [ID]: 0 } }).success).toBe(true);
    expect(viewCountsSchema.safeParse({ through: "2027-01-01", people: { nope: 1 } }).success).toBe(false);
    expect(viewCountsSchema.safeParse({ through: "2027-01-01", people: { [ID]: -1 } }).success).toBe(false);
    expect(dailyViewsSchema.safeParse({ "2027-01-01": {} }).success).toBe(true);
    expect(dailyViewsSchema.safeParse({ "2027-01-01": { [ID]: 0 } }).success).toBe(false);
    const stats = { through: "2027-01-01", daily: [], ranks: { week: [], month: [], all: [{ id: ID, people: 1 }] }, photos: {} };
    expect(statsSchema.safeParse(stats).success).toBe(false);
  });
});
