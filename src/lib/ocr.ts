import Tesseract from "tesseract.js";

const HAN = /[\u3400-\u9fff\uf900-\ufaff]/;

const MISSING =
  "Chưa có dữ liệu nhận dạng chữ. Chạy npm run download:ocr";

let workerPromise: Promise<Tesseract.Worker> | null = null;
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
  void getWorker().catch(() => {
    workerPromise = null;
  });
}

export function recognizeHanzi(blob: Blob): Promise<string> {
  const run = queue.then(() => recognizeOne(blob));
  queue = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

async function recognizeOne(blob: Blob): Promise<string> {
  const prepared = await enlargeIfSmall(blob);
  try {
    const worker = await getWorker();
    const result = await worker.recognize(prepared);
    return cleanOcrText(result.data.text || "");
  } catch (e) {
    workerPromise = null;
    throw mapOcrError(e);
  }
}

function getWorker(): Promise<Tesseract.Worker> {
  if (!workerPromise) workerPromise = createOcrWorker();
  return workerPromise;
}

async function createOcrWorker(): Promise<Tesseract.Worker> {
  const base = `${window.location.origin}/ocr`;
  await assertModel(base);
  const worker = await Tesseract.createWorker("chi_sim", Tesseract.OEM.LSTM_ONLY, {
    workerPath: `${base}/worker.min.js`,
    corePath: base,
    langPath: base,
    gzip: false,
    workerBlobURL: false,
  });
  await worker.setParameters({
    tessedit_pageseg_mode: Tesseract.PSM.SINGLE_BLOCK,
  });
  return worker;
}

async function assertModel(base: string): Promise<void> {
  const url = `${base}/chi_sim.traineddata`;
  try {
    const head = await fetch(url, { method: "HEAD" });
    if (head.ok) return;
  } catch {
    /* protocol may not support HEAD */
  }
  const res = await fetch(url, { method: "GET", headers: { Range: "bytes=0-31" } });
  if (!res.ok && res.status !== 206) throw new Error(MISSING);
}

async function enlargeIfSmall(blob: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(blob);
  try {
    if (bitmap.height >= 80) return blob;
    const scale = Math.min(4, 96 / Math.max(1, bitmap.height));
    if (scale <= 1.05) return blob;
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) return blob;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const out = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
    return out ?? blob;
  } finally {
    bitmap.close();
  }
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
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("Không đọc được ảnh.");
  return blob;
}

function mapOcrError(e: unknown): Error {
  const msg = e instanceof Error ? e.message : String(e);
  if (/404|failed to fetch|network|traineddata|not found|load/i.test(msg)) {
    return new Error(MISSING);
  }
  return new Error(msg || "Không nhận được chữ.");
}
