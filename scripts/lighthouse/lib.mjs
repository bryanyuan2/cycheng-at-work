// Pure helpers of scripts/lighthouse/run.mjs: the budgets, medians and the pass/fail table.
// The budgets are the ones documented in docs/performance.md; change both together.

/** Lowest category scores (0 to 100) and highest metric values a run may have. */
export const BUDGETS = {
  mobile: {
    scores: { performance: 90, accessibility: 95, "best-practices": 95, seo: 90 },
    metrics: { lcp: 3500, tbt: 200, cls: 0.1 },
  },
  desktop: {
    scores: { performance: 95, accessibility: 95, "best-practices": 95, seo: 90 },
    metrics: { lcp: 1500, tbt: 150, cls: 0.1 },
  },
};

const METRIC_AUDITS = { fcp: "first-contentful-paint", lcp: "largest-contentful-paint", tbt: "total-blocking-time", cls: "cumulative-layout-shift", bytes: "total-byte-weight" };

export function median(values) {
  if (values.length === 0) throw new Error("no values");
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/** Median scores and metrics of several Lighthouse JSON reports of the same page and form factor. */
export function summarize(reports) {
  for (const r of reports) if (r.runtimeError) throw new Error(`Lighthouse: ${r.runtimeError.message}`);
  const scores = {};
  for (const id of Object.keys(BUDGETS.mobile.scores)) scores[id] = Math.round(median(reports.map((r) => (r.categories[id]?.score ?? 0) * 100)));
  const metrics = {};
  for (const [name, audit] of Object.entries(METRIC_AUDITS)) metrics[name] = median(reports.map((r) => r.audits[audit].numericValue));
  return { scores, metrics };
}

/** The budgets a summary breaks, one line each; empty when it passes. */
export function failures(summary, formFactor) {
  const budget = BUDGETS[formFactor];
  const out = [];
  for (const [id, min] of Object.entries(budget.scores)) if (summary.scores[id] < min) out.push(`${id} ${summary.scores[id]} < ${min}`);
  for (const [id, max] of Object.entries(budget.metrics)) if (summary.metrics[id] > max) out.push(`${id} ${Number(summary.metrics[id].toFixed(3))} > ${max}`);
  return out;
}

/** Titles of the audits that did not pass in a report, worst first. */
export function openAudits(report) {
  return Object.values(report.audits)
    .filter((a) => typeof a.score === "number" && a.score < 0.9)
    .sort((a, b) => a.score - b.score)
    .map((a) => `${a.id}${a.displayValue ? ` (${a.displayValue})` : ""}`);
}
