// Verifies that zh-TW and en locale files expose the same keys once plural
// suffixes (_one, _other) are stripped. Usage: node locales/check-keys.mjs [dir]
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const PLURAL = /_(one|other)$/;

export function flatten(obj, prefix = "") {
  const out = [];
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === "object") out.push(...flatten(v, key));
    else out.push(key);
  }
  return out;
}

/** Returns a list of human-readable problems; empty when the two files agree. */
export function compareLocales(zh, en) {
  const problems = [];
  const zhKeys = flatten(zh);
  const enKeys = flatten(en);
  const base = (k) => k.replace(PLURAL, "");
  const zhBase = new Set(zhKeys.map(base));
  const enBase = new Set(enKeys.map(base));
  for (const k of zhBase) if (!enBase.has(k)) problems.push(`missing in en: ${k}`);
  for (const k of enBase) if (!zhBase.has(k)) problems.push(`missing in zh-TW: ${k}`);
  const zhSet = new Set(zhKeys);
  const enSet = new Set(enKeys);
  for (const k of zhKeys) {
    if (k.endsWith("_one")) problems.push(`zh-TW must not have _one: ${k}`);
  }
  // A key is plural when either file uses a plural suffix for it; both files must then follow the plural rules.
  const plural = new Set([...zhKeys, ...enKeys].filter((k) => PLURAL.test(k)).map(base));
  for (const b of [...plural].sort()) {
    if (!zhSet.has(`${b}_other`)) problems.push(`zh-TW plural missing _other: ${b}`);
    if (!enSet.has(`${b}_one`) || !enSet.has(`${b}_other`)) problems.push(`en plural needs both _one and _other: ${b}`);
    if (zhSet.has(b)) problems.push(`zh-TW mixes plural and plain key: ${b}`);
    if (enSet.has(b)) problems.push(`en mixes plural and plain key: ${b}`);
  }
  return problems;
}

export function checkDir(dir) {
  const read = (n) => JSON.parse(readFileSync(join(dir, n), "utf8"));
  return compareLocales(read("zh-TW.json"), read("en.json"));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dir = process.argv[2] ?? dirname(fileURLToPath(import.meta.url));
  const problems = checkDir(dir);
  if (problems.length) {
    console.error(problems.join("\n"));
    process.exit(1);
  }
  console.log("locale keys consistent");
}
