// Points git at the versioned hooks in .githooks/ (run by npm's "prepare" script).
// Does nothing outside a git checkout, for example when installed as a tarball.
import { spawnSync } from "node:child_process";

const inRepo = spawnSync("git", ["rev-parse", "--git-dir"], { stdio: "ignore" }).status === 0;
if (inRepo) {
  const r = spawnSync("git", ["config", "core.hooksPath", ".githooks"], { stdio: "inherit" });
  if (r.status !== 0) console.warn("install-hooks: could not set core.hooksPath; hooks are not enabled");
}
