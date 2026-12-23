import { defineConfig } from "vitest/config";

export default defineConfig({
  server: { fs: { allow: [".."] } },
  test: {
    include: ["test/**/*.test.ts"],
    testTimeout: 5000,
    sequence: { shuffle: true },
    coverage: {
      include: ["**/Scripts/Core/**"],
      allowExternal: true,
      reporter: ["text"],
      thresholds: { lines: 95, branches: 90 },
    },
  },
});
