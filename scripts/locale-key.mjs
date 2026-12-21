// Edits locales/zh-TW.json and locales/en.json together, so nobody has to open both files.
//
//   add <key> --zh <text> --en <text>
//   add <key> --zh <text> --en-one <text> --en-other <text>    plural: zh gets <key>_other, en gets _one and _other
//       Adds a new dotted key (e.g. upload.summary.skipped) to both files. Refuses to overwrite an existing key.
//   merge <base> <ours> <theirs>
//       Three-way JSON merge for git (merge driver): keeps keys added on either side; a key changed
//       differently on both sides is a real conflict and exits 1. Register once per clone:
//         git config merge.locale-json.driver "node scripts/locale-key.mjs merge %O %A %B"
//       (.gitattributes maps locales/*.json to it).
//
// Files are written atomically (temp file + rename) as 2-space JSON with a trailing newline.
import { readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const [cmd, ...rest] = process.argv.slice(2);
const isObj = (v) => typeof v === "object" && v !== null && !Array.isArray(v);
const write = (path, data) => {
  const tmp = `${path}.${process.pid}.tmp`;
  writeFileSync(tmp, `${JSON.stringify(data, null, 2)}\n`);
  renameSync(tmp, path);
};
const fail = (msg, code = 2) => {
  console.error(msg);
  process.exit(code);
};

function setNew(obj, dotted, value, file) {
  const parts = dotted.split(".");
  let node = obj;
  for (const p of parts.slice(0, -1)) {
    if (node[p] === undefined) node[p] = {};
    if (!isObj(node[p])) fail(`${file}: ${p} in ${dotted} is a string, not a group`, 1);
    node = node[p];
  }
  const leaf = parts.at(-1);
  if (node[leaf] !== undefined) fail(`${file}: ${dotted} already exists`, 1);
  node[leaf] = value;
}

function add(args) {
  const key = args[0];
  const opt = (name) => {
    const i = args.indexOf(name);
    return i > -1 ? args[i + 1] : undefined;
  };
  if (!key || key.startsWith("--") || !/^[A-Za-z0-9_-]+(\.[A-Za-z0-9_-]+)*$/.test(key)) fail("usage: add <dotted.key> --zh <text> (--en <text> | --en-one <text> --en-other <text>)");
  if (/_(one|other)$/.test(key)) fail("give the key without _one/_other; use --en-one and --en-other for plurals");
  const zh = opt("--zh");
  const en = opt("--en");
  const enOne = opt("--en-one");
  const enOther = opt("--en-other");
  const plural = enOne !== undefined || enOther !== undefined;
  if (zh === undefined || (plural ? enOne === undefined || enOther === undefined || en !== undefined : en === undefined)) {
    fail("need --zh and either --en, or both --en-one and --en-other");
  }
  const zhPath = join(root, "locales/zh-TW.json");
  const enPath = join(root, "locales/en.json");
  const zhData = JSON.parse(readFileSync(zhPath, "utf8"));
  const enData = JSON.parse(readFileSync(enPath, "utf8"));
  if (plural) {
    setNew(zhData, `${key}_other`, zh, "zh-TW.json");
    setNew(enData, `${key}_one`, enOne, "en.json");
    setNew(enData, `${key}_other`, enOther, "en.json");
  } else {
    setNew(zhData, key, zh, "zh-TW.json");
    setNew(enData, key, en, "en.json");
  }
  write(zhPath, zhData);
  write(enPath, enData);
  console.log(`added ${key}${plural ? " (plural)" : ""} to zh-TW.json and en.json`);
}

function merge3(base, ours, theirs, path, conflicts) {
  const out = {};
  const keys = [...new Set([...Object.keys(ours), ...Object.keys(theirs)])];
  for (const k of keys) {
    const b = isObj(base) ? base[k] : undefined;
    const o = ours[k];
    const t = theirs[k];
    const here = path ? `${path}.${k}` : k;
    if (isObj(o) && isObj(t)) out[k] = merge3(isObj(b) ? b : {}, o, t, here, conflicts);
    else if (JSON.stringify(o) === JSON.stringify(t)) {
      if (o !== undefined) out[k] = o;
    } else if (JSON.stringify(o) === JSON.stringify(b)) {
      if (t !== undefined) out[k] = t;
    } else if (JSON.stringify(t) === JSON.stringify(b)) {
      if (o !== undefined) out[k] = o;
    } else {
      conflicts.push(here);
      if (o !== undefined) out[k] = o;
    }
  }
  return out;
}

function merge([basePath, oursPath, theirsPath]) {
  if (!basePath || !oursPath || !theirsPath) fail("usage: merge <base> <ours> <theirs>");
  const read = (p) => {
    const t = readFileSync(p, "utf8");
    return t.trim() ? JSON.parse(t) : {};
  };
  const conflicts = [];
  const result = merge3(read(basePath), read(oursPath), read(theirsPath), "", conflicts);
  write(oursPath, result);
  if (conflicts.length) fail(`locale merge conflict (kept ours, fix by hand): ${conflicts.join(", ")}`, 1);
}

if (cmd === "add") add(rest);
else if (cmd === "merge") merge(rest);
else fail("usage: node scripts/locale-key.mjs add <key> --zh <text> --en <text> | merge <base> <ours> <theirs>");
