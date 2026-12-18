import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    // Same mapping as apps/web/tsconfig.json: "@/*" -> "apps/web/src/*".
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  // Next compiles JSX with the automatic React runtime; tsconfig.json says
  // "preserve" only because Next runs its own compiler. Tests that call a
  // server page or layout in-process need the transform Next applies.
  oxc: { jsx: { runtime: "automatic" } },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
    setupFiles: ["./src/__tests__/setup.ts"],
  },
});
