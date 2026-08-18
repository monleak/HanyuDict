import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const src = path.join(root, "node_modules/onnxruntime-web/dist");
const dest = path.join(root, "public/ort");

const files = [
  "ort-wasm-simd-threaded.asyncify.mjs",
  "ort-wasm-simd-threaded.asyncify.wasm",
  "ort-wasm-simd-threaded.mjs",
  "ort-wasm-simd-threaded.wasm",
];

fs.mkdirSync(dest, { recursive: true });
for (const f of files) {
  const from = path.join(src, f);
  if (!fs.existsSync(from)) {
    console.warn("missing", from);
    continue;
  }
  fs.copyFileSync(from, path.join(dest, f));
}
console.log("copied ORT wasm -> public/ort");
