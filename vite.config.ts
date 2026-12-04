import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

const root = path.dirname(fileURLToPath(import.meta.url));

// @ts-expect-error process is a nodejs global
const host = process.env.TAURI_DEV_HOST;

export default defineConfig(async () => ({
  plugins: [
    react(),
    tailwindcss(),
    {
      name: "copy-ort-wasm",
      buildStart() {
        spawnSync(process.execPath, [path.join(root, "data/scripts/copy-ort-wasm.mjs")], {
          stdio: "inherit",
          cwd: root,
        });
      },
    },
  ],

  // Vite options tailored for Tauri development and only applied in `tauri dev` or `tauri build`
  //
  // 1. prevent Vite from obscuring rust errors
  resolve: {
    alias: [
      {
        find: /^onnxruntime-web$/,
        replacement: path.join(root, "node_modules/onnxruntime-web/dist/ort.webgpu.bundle.min.mjs"),
      },
      {
        find: "onnxruntime-web/webgpu",
        replacement: path.join(root, "node_modules/onnxruntime-web/dist/ort.webgpu.bundle.min.mjs"),
      },
    ],
  },
  clearScreen: false,
  // 2. tauri expects a fixed port, fail if that port is not available
  server: {
    port: 1420,
    strictPort: true,
    host: host || false,
    hmr: host
      ? {
          protocol: "ws",
          host,
          port: 1421,
        }
      : undefined,
    watch: {
      // 3. tell Vite to ignore watching `src-tauri`
      ignored: ["**/src-tauri/**"],
    },
  },
}));
