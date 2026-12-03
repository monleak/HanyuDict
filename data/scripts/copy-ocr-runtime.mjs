import { copyFileSync, mkdirSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const out = path.join(root, "public", "ocr");
mkdirSync(out, { recursive: true });

const worker = path.join(root, "node_modules", "tesseract.js", "dist", "worker.min.js");
copyFileSync(worker, path.join(out, "worker.min.js"));

const core = path.join(root, "node_modules", "tesseract.js-core");
for (const name of readdirSync(core)) {
  if (name.startsWith("tesseract-core") && (name.endsWith(".wasm") || name.endsWith(".wasm.js"))) {
    copyFileSync(path.join(core, name), path.join(out, name));
  }
}
