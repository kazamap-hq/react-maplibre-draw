import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { describe, expect, it } from "vitest";

// Package boundaries:
// - src/hooks knows nothing of the UI (does not import src/ui or CSS)
// - Nothing imports the core's internals (@kazamap/draw/...) directly. Only the core's public API ("@kazamap/draw") is used
const SRC = import.meta.dirname;
const UI = join(SRC, "ui");

function Specifiers(code: string): string[] {
  const re = /(?:import|export)\s[^'"]*?from\s*["']([^"']+)["']|import\s*\(\s*["']([^"']+)["']\s*\)|import\s+["']([^"']+)["']/g;
  return [...code.matchAll(re)].map((m) => m[1] ?? m[2] ?? m[3] ?? "");
}

// Skip the tests, since they contain the strings being checked
const files = readdirSync(SRC, { recursive: true, encoding: "utf8" }).filter((f) => /\.(ts|tsx)$/.test(f) && !/\.test\.tsx?$/.test(f));
const imports = files.flatMap((f) => Specifiers(readFileSync(join(SRC, f), "utf8")).map((spec) => ({ file: join(SRC, f), spec })));
const Show = (x: { file: string; spec: string }) => `${relative(SRC, x.file)}: ${x.spec}`;

describe("react-maplibre-draw boundaries", () => {
  it("src/hooks does not import src/ui or CSS", () => {
    const bad = imports.filter(({ file, spec }) => {
      if (!file.startsWith(join(SRC, "hooks") + sep)) return false;
      if (spec.endsWith(".css")) return true;
      if (!spec.startsWith(".")) return false;
      const target = resolve(dirname(file), spec);
      return target === UI || target.startsWith(UI + sep);
    });
    expect(bad.map(Show)).toEqual([]);
  });

  it("does not import @kazamap/draw internals directly", () => {
    const bad = imports.filter(({ spec }) => spec.startsWith("@kazamap/draw/") || /node_modules\/@kazamap\/draw|kazamap-draw\/src/.test(spec));
    expect(bad.map(Show)).toEqual([]);
  });

  it("detects imports (checks the check itself)", () => {
    expect(Specifiers(`import { DrawToolbar } from "../ui/index.js";\nimport type { X } from '@kazamap/draw/src/model';\nexport * from "./a.js";\nimport "./b.css";`)).toEqual([
      "../ui/index.js",
      "@kazamap/draw/src/model",
      "./a.js",
      "./b.css",
    ]);
  });
});
