import { fileURLToPath, URL } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: [
      {
        find: /^@db$/,
        replacement: fileURLToPath(
          new URL("./src/db/index.ts", import.meta.url),
        ),
      },
      {
        find: "@db",
        replacement: fileURLToPath(new URL("./src/db", import.meta.url)),
      },
      {
        find: "@errors",
        replacement: fileURLToPath(new URL("./src/errors", import.meta.url)),
      },
      {
        find: "@utils",
        replacement: fileURLToPath(new URL("./src/utils", import.meta.url)),
      },
      {
        find: "@",
        replacement: fileURLToPath(new URL("./src", import.meta.url)),
      },
    ],
  },
  test: {
    include: ["src/**/*.test.ts", "infra/**/*.test.ts"],
    environment: "node",
  },
});
