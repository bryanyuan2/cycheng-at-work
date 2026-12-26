import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { BUDGETS, failures, median, openAudits, summarize, type Report } from "../scripts/lighthouse/lib.mjs";

function report(performance: number, lcp: number): Report {
  const audit = (id: string, numericValue: number, score = 1) => ({ id, score, numericValue });
  return {
    categories: { performance: { score: performance }, accessibility: { score: 1 }, "best-practices": { score: 1 }, seo: { score: 1 } },
    audits: {
      "first-contentful-paint": audit("first-contentful-paint", 700),
      "largest-contentful-paint": { ...audit("largest-contentful-paint", lcp, 0.5), displayValue: `${lcp} ms` },
      "total-blocking-time": audit("total-blocking-time", 50),
      "cumulative-layout-shift": audit("cumulative-layout-shift", 0.01),
      "total-byte-weight": audit("total-byte-weight", 1000),
    },
  };
}

describe("lighthouse budgets", () => {
  it("uses the median of the runs, so one slow run does not fail the audit", () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1])).toBe(2.5);
    const s = summarize([report(0.94, 3000), report(0.4, 9000), report(0.95, 2900)]);
    expect(s.scores.performance).toBe(94);
    expect(s.metrics.lcp).toBe(3000);
    expect(failures(s, "mobile")).toEqual([]);
  });

  it("names every broken budget", () => {
    const broken = failures(summarize([report(0.8, 4000)]), "mobile");
    expect(broken).toEqual(["performance 80 < 90", "lcp 4000 > 3500"]);
  });

  it("rejects a run that Lighthouse could not finish, and lists open audits", () => {
    expect(() => summarize([{ ...report(1, 1), runtimeError: { message: "NO_FCP" } }])).toThrow(/NO_FCP/);
    expect(openAudits(report(1, 4000))).toEqual(["largest-contentful-paint (4000 ms)"]);
  });

  it("docs/performance.md states the budgets the script checks", () => {
    const doc = readFileSync(new URL("../docs/performance.md", import.meta.url), "utf8");
    const row = (name: string, f: (form: "mobile" | "desktop") => number | undefined) => `| ${name} | ${String(f("mobile"))} | ${String(f("desktop"))} |`;
    expect(doc).toContain(row("Performance score, at least", (f) => BUDGETS[f].scores.performance));
    expect(doc).toContain(row("Accessibility score, at least", (f) => BUDGETS[f].scores.accessibility));
    expect(doc).toContain(row("Best Practices score, at least", (f) => BUDGETS[f].scores["best-practices"]));
    expect(doc).toContain(row("SEO score, at least", (f) => BUDGETS[f].scores.seo));
    expect(doc).toContain(row("LCP in ms, at most", (f) => BUDGETS[f].metrics.lcp));
    expect(doc).toContain(row("TBT in ms, at most", (f) => BUDGETS[f].metrics.tbt));
    expect(doc).toContain(row("CLS, at most", (f) => BUDGETS[f].metrics.cls));
  });
});
