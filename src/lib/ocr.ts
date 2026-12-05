import { OcrEngine, type OcrResult } from "@ocr-web/core";

const HAN = /[\u3400-\u9fff\uf900-\ufaff]/;

const MISSING = "Chưa có dữ liệu nhận dạng chữ. Chạy npm run download:ocr";
const SLOW = "Nhận chữ quá lâu. Thử khoanh sát chữ hơn.";
const RECOGNIZE_MS = 25000;

const READ = {
  detThreshold: 0.22,
  detBoxThreshold: 0.45,
  unclipRatio: 1.9,
  maxSideLen: 960,
  minBoxSize: 3,
};

export type OcrRead = { text: string; confidence: number };

let enginePromise: Promise<OcrEngine> | null = null;
let queue: Promise<unknown> = Promise.resolve();

export function hasHanzi(text: string): boolean {
  return HAN.test(text);
}

export function cleanOcrText(raw: string): string {
  let text = raw.replace(/[\r\n]+/g, "");
  text = text.replace(new RegExp(`(${HAN.source})[\\s\\u3000]+(?=${HAN.source})`, "g"), "$1");
  text = text.replace(/[^\u3400-\u9fff\uf900-\ufaffA-Za-z0-9 ]+/g, "");
  text = text.replace(/ +/g, " ").trim();
  const han = text.match(new RegExp(HAN.source, "g"))?.length ?? 0;
  const latin = text.match(/[A-Za-z]/g)?.length ?? 0;
  if (han > 0 && latin === 0) text = text.replace(/ /g, "");
  return text;
}

export function preloadOcr(): void {
  void getEngine().catch(() => {
    enginePromise = null;
  });
}

export function recognizeHanziDetail(blob: Blob): Promise<OcrRead> {
  const run = queue.then(() => recognizeOne(blob));
  queue = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

export function recognizeHanzi(blob: Blob): Promise<string> {
  return recognizeHanziDetail(blob).then((read) => read.text);
}

async function recognizeOne(blob: Blob): Promise<OcrRead> {
  let engine: OcrEngine;
  try {
    engine = await getEngine();
  } catch (e) {
    throw mapOcrError(e);
  }
  try {
    const started = Date.now();
    const primary = await scaleImage(blob, false);
    const first = await runEngine(engine, primary, remaining(started));
    if (hanCount(first.text) > 0) return first;
    const dark = (await meanLuminance(blob)) < 110;
    if (!dark || remaining(started) < 1500) return first;
    const flipped = await scaleImage(blob, true);
    const second = await runEngine(engine, flipped, remaining(started));
    return hanCount(second.text) > 0 ? second : first;
  } catch (e) {
    enginePromise = null;
    void engine.dispose();
    throw mapOcrError(e);
  }
}

function getEngine(): Promise<OcrEngine> {
  if (!enginePromise) {
    const pending = createEngine();
    enginePromise = pending;
    pending.catch(() => {
      if (enginePromise === pending) enginePromise = null;
    });
  }
  return enginePromise;
}

async function createEngine(): Promise<OcrEngine> {
  const base = `${window.location.origin}/ocr`;
  await assertFile(`${base}/ppocrv5_det.onnx`);
  await assertFile(`${base}/ppocrv5_rec.onnx`);
  await assertFile(`${base}/ppocrv5_dict.txt`);
  const origin = window.location.origin;
  return OcrEngine.create({
    models: {
      detection: `${base}/ppocrv5_det.onnx`,
      recognition: `${base}/ppocrv5_rec.onnx`,
    },
    dictionary: `${base}/ppocrv5_dict.txt`,
    numThreads: 1,
    wasmPaths: {
      mjs: `${origin}/ort/ort-wasm-simd-threaded.asyncify.mjs`,
      wasm: `${origin}/ort/ort-wasm-simd-threaded.asyncify.wasm`,
    },
  });
}

function remaining(started: number): number {
  return Math.max(1, RECOGNIZE_MS - (Date.now() - started));
}

async function meanLuminance(blob: Blob): Promise<number> {
  const bitmap = await createImageBitmap(blob);
  try {
    const width = Math.max(1, Math.min(48, bitmap.width));
    const height = Math.max(1, Math.min(48, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return 255;
    ctx.drawImage(bitmap, 0, 0, width, height);
    const data = ctx.getImageData(0, 0, width, height).data;
    let sum = 0;
    let count = 0;
    for (let i = 0; i < data.length; i += 16) {
      sum += 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
      count += 1;
    }
    return count ? sum / count : 255;
  } finally {
    bitmap.close();
  }
}

async function runEngine(engine: OcrEngine, blob: Blob, ms: number): Promise<OcrRead> {
  const result = await withTimeout(engine.recognize(blob, READ), ms, SLOW);
  return toRead(result);
}

function toRead(result: OcrResult): OcrRead {
  const text = cleanOcrText(result.lines.map((line) => line.text).join(""));
  const confidence = result.lines.length
    ? result.lines.reduce((sum, line) => sum + line.confidence, 0) / result.lines.length
    : 0;
  return { text, confidence };
}

function hanCount(text: string): number {
  return text.match(new RegExp(HAN.source, "g"))?.length ?? 0;
}

function chooseScale(width: number, height: number): number {
  const longest = Math.max(width, height, 1);
  const shortest = Math.min(width, height);
  let scale = 1;
  if (shortest > 0 && shortest < 96) scale = Math.min(4, 128 / shortest);
  if (longest * scale > 1600) scale = 1600 / longest;
  return scale;
}

async function scaleImage(blob: Blob, invert: boolean): Promise<Blob> {
  const bitmap = await createImageBitmap(blob);
  try {
    const scale = chooseScale(bitmap.width, bitmap.height);
    if (!invert && scale > 0.98 && scale < 1.02) return blob;
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d", { willReadFrequently: invert });
    if (!ctx) return blob;
    ctx.imageSmoothingEnabled = scale > 1.05;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bitmap, 0, 0, width, height);
    if (invert) {
      const image = ctx.getImageData(0, 0, width, height);
      const data = image.data;
      for (let i = 0; i < data.length; i += 4) {
        data[i] = 255 - data[i];
        data[i + 1] = 255 - data[i + 1];
        data[i + 2] = 255 - data[i + 2];
      }
      ctx.putImageData(image, 0, 0);
    }
    return await canvasToPng(canvas);
  } finally {
    bitmap.close();
  }
}

function canvasToPng(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("Không đọc được ảnh."));
    }, "image/png");
  });
}

async function assertFile(url: string): Promise<void> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const res = await fetch(url, {
      method: "GET",
      headers: { Range: "bytes=0-15" },
      signal: ctrl.signal,
    });
    const buf = await res.arrayBuffer();
    if ((!res.ok && res.status !== 206) || buf.byteLength < 8) throw new Error(MISSING);
  } catch (e) {
    if (e instanceof Error && e.message === MISSING) throw e;
    throw new Error("Không tải được dữ liệu nhận dạng chữ.");
  } finally {
    clearTimeout(timer);
  }
}

function withTimeout<T>(promise: Promise<T>, ms: number, message: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(message)), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

export async function blobFromRgba(rgba: Uint8Array, width: number, height: number): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Không đọc được ảnh.");
  const image = ctx.createImageData(width, height);
  image.data.set(rgba.subarray(0, width * height * 4));
  ctx.putImageData(image, 0, 0);
  const url = canvas.toDataURL("image/png");
  const bin = atob(url.slice(url.indexOf(",") + 1));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: "image/png" });
}

function mapOcrError(e: unknown): Error {
  const msg = e instanceof Error ? e.message : String(e);
  if (/404|failed to fetch|network|ppocrv5|not found/i.test(msg)) {
    return new Error(MISSING);
  }
  return new Error(msg || "Không nhận được chữ.");
}
