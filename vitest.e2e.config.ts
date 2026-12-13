import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";
import { playwright } from "@vitest/browser-playwright";
import react from "@vitejs/plugin-react";
import { mouse } from "./e2e/commands";

const Src = (p: string) => fileURLToPath(new URL(`./src/${p}`, import.meta.url));

// Operations on a real map in a real browser (Chromium through Playwright): real WebGL, real MapLibre handlers and
// trusted mouse and key input. Kept apart from `npm test` because it needs a downloaded browser
// (`npx playwright install chromium`); run with `npm run test:e2e`
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@kazamap/react-maplibre-draw/style.css": Src("ui/style.css"),
      "@kazamap/react-maplibre-draw": Src("index.ts"),
    },
  },
  // maplibre-gl 6 loads its worker from a file next to it, which Vite's pre-bundling does not copy (as in playground).
  // The rest is pre-bundled up front: found while a test runs, it would reload the page under the test
  optimizeDeps: {
    exclude: ["maplibre-gl"],
    include: ["react", "react/jsx-dev-runtime", "react-dom/client", "@kazamap/draw"],
  },
  test: {
    name: "e2e",
    include: ["e2e/**/*.test.{ts,tsx}"],
    browser: {
      enabled: true,
      provider: playwright(),
      headless: true,
      instances: [{ browser: "chromium" }],
      viewport: { width: 800, height: 600 },
      commands: { mouse },
    },
  },
});
