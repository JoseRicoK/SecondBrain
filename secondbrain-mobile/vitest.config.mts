import { defineConfig } from "vitest/config";
export default defineConfig({
  tsconfig: "./tsconfig.test.json",
  define: { __DEV__: true },
  test: {
    include: ["tests/**/*.test.ts"],
    environment: "node",
    clearMocks: true,
  },
});
