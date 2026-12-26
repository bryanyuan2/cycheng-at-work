import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    name: "counter",
    include: ["test/**/*.test.ts"],
    // The AWS SDK comes with the Lambda runtime and is not installed here.
    alias: { "@aws-sdk/client-dynamodb": fileURLToPath(new URL("test/dynamodb.ts", import.meta.url)) },
  },
});
