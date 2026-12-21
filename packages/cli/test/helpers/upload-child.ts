// Child process for the AC-1.4 crash test: runs a real upload against a directory-backed fake
// bucket and, right before the Nth S3 put, reports it and blocks so the parent's SIGKILL lands
// in the middle of the upload.
// Usage: node upload-child.ts <folder> <dataDir> <cacheDir> <bucketDir> <blockAtPut>

import { S3Client } from "@aws-sdk/client-s3";
import { mockClient } from "aws-sdk-client-mock";
import { runUpload } from "../../src/upload/upload.ts";
import { dirBacking, installFakeBucket, newClient } from "./fake-s3.ts";

const [folder, dataDir, cacheDir, bucketDir, blockAt] = process.argv.slice(2);
if (!folder || !dataDir || !cacheDir || !bucketDir || !blockAt) throw new Error("usage: upload-child.ts <folder> <dataDir> <cacheDir> <bucketDir> <blockAtPut>");

let puts = 0;
const s3 = mockClient(S3Client);
installFakeBucket(s3, dirBacking(bucketDir), {
  beforePut: () => {
    puts++;
    if (puts === Number(blockAt)) {
      process.stdout.write("blocked\n");
      // Wait (synchronously) to be killed.
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 60_000);
    }
  },
});

await runUpload({ folder, dataDir, cacheDir, bucket: "test-bucket" }, { s3: newClient() });
process.stdout.write("finished\n");
