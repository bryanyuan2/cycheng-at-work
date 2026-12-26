import { readdirSync, readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import type { D1, D1Statement } from "../src/cloudflare.ts";

const MIGRATIONS = new URL("../migrations/", import.meta.url);

/** An in-memory SQLite database with the real migrations applied. */
export function openDatabase(): DatabaseSync {
  const db = new DatabaseSync(":memory:");
  for (const file of readdirSync(MIGRATIONS).sort()) db.exec(readFileSync(new URL(file, MIGRATIONS), "utf8"));
  return db;
}

/** The part of the D1 interface the Worker uses, on top of `db`. */
export function asD1(db: DatabaseSync): D1 {
  const statement = (sql: string, values: (string | number)[]): D1Statement => ({
    bind: (...bound) => statement(sql, bound),
    first: async <T>() => {
      // D1 answers over the network: let requests sent together interleave.
      await new Promise((resolve) => setImmediate(resolve));
      return (db.prepare(sql).get(...values) ?? null) as T | null;
    },
  });
  return { prepare: (sql) => statement(sql, []) };
}
