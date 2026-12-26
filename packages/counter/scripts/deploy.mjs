// Creates or updates the counter service in the AWS account of the current AWS profile.
// Usage: AWS_PROFILE=<admin-profile> AWS_REGION=<region> npm run deploy -w @gallery/counter
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { buildTemplate } from "./build.mjs";

const STACK = "gallery-counter";
const MAX_CONCURRENCY = 5;
/** Lambda refuses a reservation that leaves the account fewer copies than this. */
const MIN_UNRESERVED = 100;

const aws = (...args) => execFileSync("aws", args, { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] }).trim();

try {
  const quota = Number(
    aws("lambda", "get-account-settings", "--query", "AccountLimit.ConcurrentExecutions", "--output", "text"),
  );
  // A new account's quota is too small to reserve from, and is a limit in itself.
  const maxConcurrency = quota - MAX_CONCURRENCY >= MIN_UNRESERVED ? MAX_CONCURRENCY : 0;
  console.log(`Copies that may run at once: ${maxConcurrency || `the account's quota of ${quota}`}`);

  const buildDir = new URL("../.build/", import.meta.url);
  const file = fileURLToPath(new URL("template.json", buildDir));
  mkdirSync(buildDir, { recursive: true });
  writeFileSync(file, JSON.stringify(buildTemplate(), null, 2));

  console.log(
    aws(
      "cloudformation", "deploy",
      "--stack-name", STACK,
      "--template-file", file,
      "--capabilities", "CAPABILITY_IAM",
      "--parameter-overrides", `MaxConcurrency=${maxConcurrency}`,
      "--no-fail-on-empty-changeset",
    ),
  );
  const url = aws(
    "cloudformation", "describe-stacks",
    "--stack-name", STACK,
    "--query", "Stacks[0].Outputs[?OutputKey=='Url'].OutputValue",
    "--output", "text",
  );
  console.log(`VITE_COUNTER_URL=${url.replace(/\/+$/, "")}`);
} catch (error) {
  // The AWS CLI has already printed what went wrong.
  console.error(`Not deployed: ${error.message.split("\n")[0]}`);
  process.exitCode = 1;
}
