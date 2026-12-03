import type { TranslateDir } from "./types";

type Translator = (text: string) => Promise<string>;

let ready: Promise<boolean> | null = null;
let zhVi: Translator | null = null;
let viZh: Translator | null = null;
let enVi: Translator | null = null;
let viEn: Translator | null = null;

async function exists(url: string): Promise<boolean> {
  try {
    const head = await fetch(url, { method: "HEAD" });
    if (head.ok) return true;
  } catch {
    /* Tauri asset protocol may not support HEAD */
  }
  try {
    const r = await fetch(url);
    return r.ok;
  } catch {
    return false;
  }
}

function pinLocalOnnxRuntime(env: {
  backends?: { onnx?: { wasm?: { wasmPaths?: unknown } } };
}) {
  const origin = window.location.origin;
  const wasm = env.backends?.onnx?.wasm;
  if (!wasm) return;
  wasm.wasmPaths = {
    mjs: `${origin}/ort/ort-wasm-simd-threaded.asyncify.mjs`,
    wasm: `${origin}/ort/ort-wasm-simd-threaded.asyncify.wasm`,
  };
}

export function neuralAvailable(): Promise<boolean> {
  if (!ready) {
    ready = Promise.all([
      exists("/models/Xenova/opus-mt-zh-en/config.json"),
      exists("/models/Xenova/opus-mt-en-vi/config.json"),
      exists("/models/Xenova/opus-mt-vi-en/config.json"),
      exists("/models/Xenova/opus-mt-en-zh/config.json"),
    ]).then((flags) => flags.every(Boolean));
  }
  return ready;
}

async function loadPipe(name: string): Promise<Translator> {
  const { env, pipeline } = await import("@huggingface/transformers");
  env.allowRemoteModels = false;
  env.allowLocalModels = true;
  env.useBrowserCache = false;
  pinLocalOnnxRuntime(env);
  const localRoot = `${window.location.origin}/models/`;
  env.localModelPath = localRoot;
  const pipe = await pipeline("translation", `Xenova/${name}`, {
    dtype: "q8",
  });
  return async (text: string) => {
    const out = await pipe(text, { max_new_tokens: 128 });
    const row = Array.isArray(out) ? out[0] : out;
    return String((row as { translation_text?: string }).translation_text || "");
  };
}

async function ensure(): Promise<boolean> {
  if (!(await neuralAvailable())) return false;
  if (!enVi) enVi = await loadPipe("opus-mt-en-vi");
  if (!viEn) viEn = await loadPipe("opus-mt-vi-en");
  if (!zhVi) {
    const a = await loadPipe("opus-mt-zh-en");
    zhVi = async (t) => enVi!(await a(t));
  }
  if (!viZh) {
    const b = await loadPipe("opus-mt-en-zh");
    viZh = async (t) => b(await viEn!(t));
  }
  return true;
}

export async function neuralTranslate(text: string, direction: TranslateDir): Promise<string | null> {
  try {
    if (!(await ensure())) return null;
    const fn =
      direction === "vi-zh" ? viZh : direction === "en-vi" ? enVi : direction === "vi-en" ? viEn : zhVi;
    if (!fn) return null;
    const t = text.trim();
    if (!t) return "";
    return (await fn(t.slice(0, 800))).trim();
  } catch (e) {
    console.warn("neural translate failed", e);
    return null;
  }
}
