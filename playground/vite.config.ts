import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

// The maplibre-gl this page resolves (6.x normally; 5.x when checking the older half of the peer range)
const require = createRequire(import.meta.url);
const MAPLIBRE_MAJOR = Number((require("maplibre-gl/package.json") as { version: string }).version.split(".")[0]);

// maplibre-gl 6 builds its worker's URL at run time (`new URL(`./${name}`, import.meta.url)`), so the build cannot see
// it and does not emit it. Put the worker and the one module it imports next to the bundle that loads them
function MaplibreWorker(): Plugin {
  const dist = join(dirname(require.resolve("maplibre-gl/package.json")), "dist");
  return {
    name: "maplibre-worker",
    apply: "build",
    generateBundle() {
      for (const name of ["maplibre-gl-worker.mjs", "maplibre-gl-shared.mjs"]) {
        this.emitFile({ type: "asset", fileName: `assets/${name}`, source: readFileSync(join(dist, name)) });
      }
    },
  };
}

const Src = (p: string) => fileURLToPath(new URL(`../src/${p}`, import.meta.url));

export default defineConfig({
  plugins: [react(), ...(MAPLIBRE_MAJOR >= 6 ? [MaplibreWorker()] : [])],
  // Use this package's src without building it (changes show up right away); @kazamap/draw comes from node_modules
  resolve: {
    alias: {
      "@kazamap/react-maplibre-draw/style.css": Src("ui/style.css"),
      "@kazamap/react-maplibre-draw": Src("index.ts"),
    },
  },
  // maplibre-gl 6 loads its worker from a file next to it (new URL("./maplibre-gl-worker.mjs", import.meta.url)).
  // Vite's dependency pre-bundling does not copy that file (404, "Worker failed to load"), so serve the package as is.
  // 5.x is a UMD bundle with the worker inlined, which needs the pre-bundling
  optimizeDeps: MAPLIBRE_MAJOR >= 6 ? { exclude: ["maplibre-gl"] } : {},
  server: { port: 5200, strictPort: true },
  // `npm run build` makes the static demo for GitHub Pages. Relative asset paths, so it works under /<repository>/ and
  // from any other folder; one entry per page
  base: "./",
  build: {
    outDir: "dist",
    // maplibre-gl alone is about 1 MB; nothing to split for a demo
    chunkSizeWarningLimit: 1200,
    rollupOptions: {
      input: Object.fromEntries(["index", "headless", "drawer", "react-map-gl", "linked"].map((n) => [n, fileURLToPath(new URL(`${n}.html`, import.meta.url))])),
    },
  },
});
