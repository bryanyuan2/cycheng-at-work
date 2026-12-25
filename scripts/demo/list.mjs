#!/usr/bin/env node
// Lists, places and stops the local demo servers of every checkout of this repo (the main checkout
// and each git worktree), so several branches can show their own demo at once (/demo-restart).
//
//   node scripts/demo/list.mjs                  running demos: branch, kind, URL, pid, checkout
//   node scripts/demo/list.mjs --ports          this checkout's demo ports (key=value lines)
//   node scripts/demo/list.mjs --stop [--site|--admin] [--branch <b>]
//                                               stops the demo servers of this checkout (or of the
//                                               checkout that has <b> checked out); nothing else
//   node scripts/demo/list.mjs --prune          stops the demos of worktrees whose PR is merged or closed
//
// Ports: the main checkout keeps the site on 80 and the admin on 4080. A worktree uses
// 10000 + PR number (site) and 20000 + PR number (admin); before its branch has a PR, a stable hash
// of the branch name gives 30000-39999 (site) and 40000-49999 (admin).
//
// A server belongs to a checkout only by its path, never by its port alone:
// - site demo: a Vite process whose working directory is <checkout>/packages/site and which was
//   started by scripts/demo/site.ts (seen among its parent processes);
// - admin demo: a process whose command line holds <checkout>/packages/admin/src/index.ts and
//   <checkout>/.cache/demo/admin. The owner's real admin has no .cache/demo/admin and is never listed.
import { execFileSync } from "node:child_process";
import { realpathSync } from "node:fs";
import { resolve, sep } from "node:path";

const MAIN_SITE_PORT = 80;
const MAIN_ADMIN_PORT = 4080;

function run(cmd, args, opts = {}) {
  try {
    return execFileSync(cmd, args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], ...opts });
  } catch {
    return "";
  }
}

function real(p) {
  try {
    return realpathSync(p);
  } catch {
    return resolve(p);
  }
}

/** Every checkout of the repo: { path, branch, main }. The first one git lists is the main checkout. */
export function checkouts() {
  const out = run("git", ["worktree", "list", "--porcelain"]);
  const list = [];
  let cur = null;
  for (const line of out.split("\n")) {
    if (line.startsWith("worktree ")) {
      cur = { path: real(line.slice("worktree ".length)), branch: "(detached)", main: list.length === 0 };
      list.push(cur);
    } else if (line.startsWith("branch ") && cur) {
      cur.branch = line.slice("branch ".length).replace(/^refs\/heads\//, "");
    }
  }
  return list;
}

function currentCheckout(all) {
  const top = real(run("git", ["rev-parse", "--show-toplevel"]).trim());
  return all.find((c) => c.path === top);
}

/** FNV-1a, 32 bit. */
function hash(text) {
  let h = 0x811c9dc5;
  for (const ch of Buffer.from(text, "utf8")) {
    h ^= ch;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h;
}

/** The PR number of a branch (open, or the latest merged or closed), or undefined. */
function prOf(branch, cwd) {
  const out = run("gh", ["pr", "view", branch, "--json", "number,state"], { cwd });
  if (!out) return undefined;
  try {
    return JSON.parse(out);
  } catch {
    return undefined;
  }
}

export function portsFor(checkout) {
  if (checkout.main) return { site: MAIN_SITE_PORT, admin: MAIN_ADMIN_PORT, source: "main checkout" };
  const pr = prOf(checkout.branch, checkout.path);
  if (pr && Number.isInteger(pr.number) && pr.number < 10000) {
    return { site: 10000 + pr.number, admin: 20000 + pr.number, source: `PR #${pr.number}` };
  }
  const h = hash(checkout.branch) % 10000;
  return { site: 30000 + h, admin: 40000 + h, source: "branch-name hash (no PR yet)" };
}

/** Node processes listening on TCP: [{ pid, port }]. */
function listeners() {
  const out = run("lsof", ["-nP", "-iTCP", "-sTCP:LISTEN", "-Fpcn"]);
  const found = new Map();
  let pid = 0;
  let isNode = false;
  for (const line of out.split("\n")) {
    if (line.startsWith("p")) pid = Number(line.slice(1));
    else if (line.startsWith("c")) isNode = line.slice(1) === "node";
    else if (line.startsWith("n") && isNode) {
      const port = Number(line.slice(line.lastIndexOf(":") + 1));
      if (Number.isInteger(port) && !found.has(`${pid}:${port}`)) found.set(`${pid}:${port}`, { pid, port });
    }
  }
  // One entry per pid (a server listening on both IPv4 and IPv6 shows twice): keep its lowest port.
  const byPid = new Map();
  for (const l of found.values()) if (!byPid.has(l.pid) || byPid.get(l.pid).port > l.port) byPid.set(l.pid, l);
  return [...byPid.values()];
}

const commandOf = (pid) => run("ps", ["-o", "command=", "-p", String(pid)]).trim();
const parentOf = (pid) => Number(run("ps", ["-o", "ppid=", "-p", String(pid)]).trim());
function cwdOf(pid) {
  const line = run("lsof", ["-a", "-p", String(pid), "-d", "cwd", "-Fn"]).split("\n").find((l) => l.startsWith("n"));
  return line ? real(line.slice(1)) : "";
}

function ancestors(pid, depth = 6) {
  const cmds = [];
  let p = pid;
  for (let i = 0; i < depth; i++) {
    p = parentOf(p);
    if (!p || p <= 1) break;
    cmds.push(commandOf(p));
  }
  return cmds;
}

/** Running demo servers of all checkouts: [{ kind, port, url, pid, checkout }]. */
export function demos(all = checkouts()) {
  const byPath = new Map(all.map((c) => [c.path, c]));
  const result = [];
  for (const { pid, port } of listeners()) {
    const cmd = commandOf(pid);
    const admin = /(\S+)\/packages\/admin\/src\/index\.ts\b/.exec(cmd);
    if (admin) {
      const root = real(admin[1]);
      const checkout = byPath.get(root);
      if (checkout && cmd.includes(`${admin[1]}/.cache/demo/admin`)) {
        result.push({ kind: "admin", port, url: `http://127.0.0.1:${port}/`, pid, checkout });
      }
      continue;
    }
    const cwd = cwdOf(pid);
    const siteSuffix = `${sep}packages${sep}site`;
    if (!cwd.endsWith(siteSuffix)) continue;
    const checkout = byPath.get(cwd.slice(0, -siteSuffix.length));
    if (!checkout) continue;
    const parents = ancestors(pid);
    const demoParent = parents.find((c) => c.includes("scripts/demo/site.ts"));
    if (!demoParent) continue;
    const kind = demoParent.includes("--from-admin") ? "site (admin data)" : "site";
    const url = port === 80 ? "http://localhost/" : `http://localhost:${port}/`;
    result.push({ kind, port, url, pid, checkout });
  }
  return result.sort((a, b) => a.checkout.branch.localeCompare(b.checkout.branch) || a.port - b.port);
}

function stop(list) {
  for (const d of list) {
    try {
      process.kill(d.pid, "SIGTERM");
      console.log(`stopped ${d.kind} ${d.url} (pid ${d.pid}, ${d.checkout.branch})`);
    } catch (err) {
      console.log(`could not stop pid ${d.pid}: ${err.message}`);
    }
  }
  if (list.length === 0) console.log("no demo server to stop");
}

function printTable(list) {
  if (list.length === 0) {
    console.log("no demo servers running");
    return;
  }
  const rows = list.map((d) => [d.checkout.branch + (d.checkout.main ? " (main checkout)" : ""), d.kind, d.url, String(d.pid), d.checkout.path]);
  const head = ["branch", "kind", "url", "pid", "checkout"];
  const widths = head.map((h, i) => Math.max(h.length, ...rows.map((r) => r[i].length)));
  for (const r of [head, ...rows]) console.log(r.map((c, i) => c.padEnd(widths[i])).join("  ").trimEnd());
}

function main(argv) {
  const all = checkouts();
  const here = currentCheckout(all);
  if (argv.includes("--ports")) {
    if (!here) throw new Error("not inside a checkout of this repo");
    const p = portsFor(here);
    console.log(`branch=${here.branch}\ncheckout=${here.path}\nmain=${here.main}\nsite=${p.site}\nadmin=${p.admin}\nsource=${p.source}`);
    return;
  }
  if (argv.includes("--stop")) {
    const i = argv.indexOf("--branch");
    const target = i >= 0 ? all.find((c) => c.branch === argv[i + 1]) : here;
    if (!target) throw new Error(i >= 0 ? `no checkout has ${argv[i + 1]} checked out` : "not inside a checkout of this repo");
    const kinds = argv.includes("--site") ? ["site", "site (admin data)"] : argv.includes("--admin") ? ["admin"] : null;
    stop(demos(all).filter((d) => d.checkout.path === target.path && (!kinds || kinds.includes(d.kind))));
    return;
  }
  if (argv.includes("--prune")) {
    const gone = demos(all).filter((d) => {
      if (d.checkout.main) return false;
      const state = prOf(d.checkout.branch, d.checkout.path)?.state;
      return state === "MERGED" || state === "CLOSED";
    });
    stop(gone);
    return;
  }
  printTable(demos(all));
}

main(process.argv.slice(2));
