// Schema validation with readable, path-qualified error messages.

import type { z } from "zod";

export interface ValidationIssue {
  /** Dotted path into the value, e.g. "[3].license" or "featuredLimit"; "(root)" for the whole value. */
  path: string;
  /** zod issue code (e.g. "invalid_type", "invalid_value", "too_small", "custom"), for localized messages. */
  code: string;
  /** English message; UI should map `code` to a locale string instead of showing this. */
  message: string;
}

export class SchemaValidationError extends Error {
  readonly source: string;
  readonly issues: readonly ValidationIssue[];

  constructor(source: string, issues: readonly ValidationIssue[]) {
    super(`Invalid ${source}:\n${issues.map((i) => `  - ${i.path}: ${i.message}`).join("\n")}`);
    this.name = "SchemaValidationError";
    this.source = source;
    this.issues = issues;
  }
}

function formatPath(path: readonly PropertyKey[]): string {
  if (path.length === 0) return "(root)";
  let out = "";
  for (const seg of path) {
    if (typeof seg === "number") out += `[${seg}]`;
    else out += out === "" ? String(seg) : `.${String(seg)}`;
  }
  return out;
}

/**
 * Parses `value` with `schema` and returns the parsed output, or throws a SchemaValidationError
 * naming `source` (a file path or description) and every failing field.
 */
export function parseWith<S extends z.ZodType>(schema: S, value: unknown, source: string): z.output<S> {
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  throw new SchemaValidationError(
    source,
    result.error.issues.map((i) => ({ path: formatPath(i.path), code: i.code, message: i.message })),
  );
}
