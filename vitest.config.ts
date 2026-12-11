import { defineConfig } from "vitest/config";
import tsconfigPaths from "vite-tsconfig-paths";

export default defineConfig({
  plugins: [tsconfigPaths()],
  test: { testTimeout: 20000, environment: "jsdom", setupFiles: ["src/vitestSetup.ts"], include: ["src/staff/**/*.vitest.tsx", "src/lib/**/*.vitest.ts", "src/testPlatform/**/*.vitest.tsx", "src/routes/**/*.vitest.tsx", "src/components/**/*.vitest.tsx"] },
});
