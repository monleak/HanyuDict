import type { TranslateDir } from "./types";

type Translator = (text: string) => Promise<string>;

export type NeuralResult = { text: string; truncated: boolean };

let ready: Promise<boolean> | null = null;
let zhEn: Promise<Translator> | null = null;
let enVi: Promise<Translator> | null = null;
let viEn: Promise<Translator> | null = null;
let enZh: Promise<Translator> | null = null;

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

function cachedPipe(
  slot: Promise<Translator> | null,
  name: string,
  read: () => Promise<Translator> | null,
  write: (next: Promise<Translator> | null) => void,
): Promise<Translator> {
  if (slot) return slot;
  const pending = loadPipe(name);
  write(pending);
  pending.catch(() => {
    if (read() === pending) write(null);
  });
  return pending;
}

async function translatorFor(direction: TranslateDir): Promise<Translator | null> {
  if (!(await neuralAvailable())) return null;
  if (direction === "en-vi") {
    return cachedPipe(enVi, "opus-mt-en-vi", () => enVi, (next) => {
      enVi = next;
    });
  }
  if (direction === "vi-en") {
    return cachedPipe(viEn, "opus-mt-vi-en", () => viEn, (next) => {
      viEn = next;
    });
  }
  if (direction === "vi-zh") {
    const fromVi = cachedPipe(viEn, "opus-mt-vi-en", () => viEn, (next) => {
      viEn = next;
    });
    const toZh = cachedPipe(enZh, "opus-mt-en-zh", () => enZh, (next) => {
      enZh = next;
    });
    const [left, right] = await Promise.all([fromVi, toZh]);
    return async (text) => right(await left(text));
  }
  const fromZh = cachedPipe(zhEn, "opus-mt-zh-en", () => zhEn, (next) => {
    zhEn = next;
  });
  const toVi = cachedPipe(enVi, "opus-mt-en-vi", () => enVi, (next) => {
    enVi = next;
  });
  const [left, right] = await Promise.all([fromZh, toVi]);
  return async (text) => right(await left(text));
}

export async function neuralTranslate(text: string, direction: TranslateDir): Promise<NeuralResult | null> {
  try {
    const fn = await translatorFor(direction);
    if (!fn) return null;
    const full = text.trim();
    if (!full) return { text: "", truncated: false };
    const truncated = full.length > 800;
    return { text: (await fn(full.slice(0, 800))).trim(), truncated };
  } catch (e) {
    console.warn("neural translate failed", e);
    return null;
  }
}
