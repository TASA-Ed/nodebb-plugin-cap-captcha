import { defineConfig, type Plugin } from "rolldown";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const assets: Plugin = {
  name: "cap-solver-assets",
  buildStart() {
    for (const [fileName, source] of [
      ["cap_wasm_bg.wasm", "@cap.js/wasm/browser/cap_wasm_bg.wasm"],
      ["hashwx.wasm", "@cap.js/wasm/browser/hashwx.wasm"],
      ["pako_inflate.min.js", "pako/dist/pako_inflate.min.js"]
    ]) {
      const file = require.resolve(source!);
      this.addWatchFile(file);
      this.emitFile({ type: "asset", fileName: fileName!, source: readFileSync(file) });
    }
  }
};

export default defineConfig([
  {
    input: "lib/index.ts",
    platform: "node",
    output: { file: "build/index.js", format: "es", sourcemap: true }
  },
  {
    // NodeBB concatenates plugin scripts as classic scripts; only this loader is IIFE.
    input: "public/bootstrap.ts",
    platform: "browser",
    output: { file: "build/bootstrap.js", format: "iife", sourcemap: true }
  },
  {
    input: { client: "public/client.ts", widget: "public/widget.ts" },
    platform: "browser",
    output: { dir: "build/public", format: "es", sourcemap: true, cleanDir: true },
    plugins: [assets]
  },
  {
    input: "public/admin.ts",
    platform: "browser",
    external: ["alerts", "translator"],
    output: { file: "build/admin.js", format: "es", sourcemap: true }
  }
]);
