// Copies the counts of another counter service with the same contract into the DynamoDB table.
// A photo that already has a record there is left alone, so a second run changes nothing twice.
// Usage: AWS_PROFILE=<admin-profile> AWS_REGION=<region> npm run import -w @gallery/counter -- <old service URL>
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";

const TABLE = "gallery-counter";
const TOGETHER = 10;

const from = process.argv[2]?.replace(/\/+$/, "");
if (!from?.startsWith("http")) {
  console.error("Usage: npm run import -w @gallery/counter -- <old service URL>");
  process.exit(1);
}

const readJson = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const origin = readJson("../template.json").Resources.Function.Properties.Environment.Variables.SITE_ORIGIN;
const ids = Object.keys(readJson("../../../data/index.json").photoYears);

/** Reads every count first, so a service that stops answering halfway leaves the table untouched. */
async function readCounts() {
  const counts = [];
  const queue = [...ids];
  const worker = async () => {
    for (let id = queue.pop(); id; id = queue.pop()) {
      const response = await fetch(`${from}/${id}`, { headers: { Origin: origin } });
      const people = response.ok ? (await response.json()).people : undefined;
      if (!Number.isSafeInteger(people) || people < 0) {
        throw new Error(`${from} answered ${response.status} without a count for ${id}`);
      }
      if (people > 0) counts.push({ id, people });
    }
  };
  await Promise.all(Array.from({ length: TOGETHER }, worker));
  return counts;
}

/** Whether the record was written; false when the photo already has one. */
function put({ id, people }) {
  const item = JSON.stringify({ id: { S: id }, people: { N: String(people) } });
  const { status, stderr, error } = spawnSync(
    "aws",
    ["dynamodb", "put-item", "--table-name", TABLE, "--item", item, "--condition-expression", "attribute_not_exists(id)"],
    { encoding: "utf8" },
  );
  if (status === 0) return true;
  if (stderr?.includes("ConditionalCheckFailedException")) return false;
  throw new Error(stderr?.trim() || error?.message || `aws ended with status ${status}`);
}

try {
  const counts = await readCounts();
  const written = counts.filter(put).length;
  console.log(
    `${ids.length} photos read, ${counts.length} with a count: ${written} copied, ${counts.length - written} already there`,
  );
} catch (error) {
  console.error(`Stopped: ${error.message}. Run it again to go on.`);
  process.exitCode = 1;
}
