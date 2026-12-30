import { defineConfig } from "vite";

export default defineConfig({
  // Relative base keeps the same build working at the domain root and under /app-calorias/.
  base: "./",
  build: {
    outDir: "dist",
    assetsDir: "assets",
  },
  test: {
    exclude: ["tests/e2e/**", "node_modules/**", "dist/**"],
  },
});
