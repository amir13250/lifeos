import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  resolve: { alias: { "@": path.resolve(__dirname, "src") } },
  esbuild: { jsx: "automatic" },
  test: { environment: "node", setupFiles: ["fake-indexeddb/auto"], include: ["src/tests/**/*.test.{ts,tsx}"] },
});
