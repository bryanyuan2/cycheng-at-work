export type FormFactor = "mobile" | "desktop";
export interface Summary {
  scores: Record<string, number>;
  metrics: Record<string, number>;
}
export interface Report {
  runtimeError?: { message: string };
  categories: Record<string, { score: number | null }>;
  audits: Record<string, { id: string; score: number | null; numericValue?: number; displayValue?: string }>;
}
export const BUDGETS: Record<FormFactor, Summary>;
export function median(values: number[]): number;
export function summarize(reports: Report[]): Summary;
export function failures(summary: Summary, formFactor: FormFactor): string[];
export function openAudits(report: Report): string[];
