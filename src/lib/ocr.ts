import Tesseract from "tesseract.js";

const HAN = /[\u3400-\u9fff\uf900-\ufaff]/;

const MISSING =
  "Chưa có dữ liệu nhận dạng chữ. Chạy npm run download:ocr";
const LOAD_MS = 20000;
const RECOGNIZE_MS = 12000;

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
  const prepared = await prepareImage(blob);
  let worker: Tesseract.Worker;
  try {
    worker = await getWorker();
  } catch (e) {
    throw mapOcrError(e);
  }
  try {
    const result = await withTimeout(
      recognizePrepared(worker, prepared),
      RECOGNIZE_MS,
      "Nhận chữ quá lâu. Thử khoanh sát chữ hơn.",
    );
    return cleanOcrText(result.data.text || "");
  } catch (e) {
    await dropWorker(worker);
    throw mapOcrError(e);
  }
}

function getWorker(): Promise<Tesseract.Worker> {
  if (!workerPromise) workerPromise = createOcrWorker();
  const pending = workerPromise;
  return withTimeout(pending, LOAD_MS, "Bộ nhận dạng chữ không phản hồi.").catch((e) => {
    if (workerPromise === pending) workerPromise = null;
    void pending.then((worker) => worker.terminate()).catch(() => undefined);
    throw e;
  });
}

async function createOcrWorker(): Promise<Tesseract.Worker> {
  const base = `${window.location.origin}/ocr`;
  await assertModel(base);
  // Không ghi model 44MB vào IndexedDB: WebView2 có thể không bao giờ hoàn thành
  // giao dịch đó, và mọi lần chụp sau sẽ đứng ở "Đang nhận chữ…".
  const worker = await Tesseract.createWorker("chi_sim", Tesseract.OEM.LSTM_ONLY, {
    workerPath: `${base}/worker.min.js`,
    corePath: base,
    langPath: base,
    gzip: false,
    workerBlobURL: false,
    cacheMethod: "none",
  });
  await worker.setParameters({
    user_defined_dpi: "96",
    tessedit_pageseg_mode: Tesseract.PSM.SINGLE_LINE,
  });
  return worker;
}

async function recognizePrepared(
  worker: Tesseract.Worker,
  image: PreparedImage,
): Promise<Tesseract.RecognizeResult> {
  const ratio = image.width / Math.max(1, image.height);
  const line = image.height <= 220 || (ratio >= 2 && image.height <= 300);
  await worker.setParameters({
    user_defined_dpi: "96",
    tessedit_pageseg_mode: line ? Tesseract.PSM.SINGLE_LINE : Tesseract.PSM.SINGLE_BLOCK,
  });
  return worker.recognize(image.blob);
}

async function dropWorker(worker: Tesseract.Worker): Promise<void> {
  workerPromise = null;
  await worker.terminate().catch(() => undefined);
}

async function assertModel(base: string): Promise<void> {
  const url = `${base}/chi_sim.traineddata`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const res = await fetch(url, {
      method: "GET",
      headers: { Range: "bytes=0-31" },
      signal: ctrl.signal,
    });
    await res.body?.cancel().catch(() => undefined);
    if (!res.ok && res.status !== 206) throw new Error(MISSING);
  } catch (e) {
    if (e instanceof Error && e.message === MISSING) throw e;
    throw new Error("Không tải được dữ liệu nhận dạng chữ.");
  } finally {
    clearTimeout(timer);
  }
}

type PreparedImage = { blob: Blob; width: number; height: number };

async function prepareImage(blob: Blob): Promise<PreparedImage> {
  const bitmap = await createImageBitmap(blob);
  try {
    const longest = Math.max(bitmap.width, bitmap.height);
    let scale = 1;
    if (bitmap.height > 0 && bitmap.height < 80) scale = Math.min(4, 96 / bitmap.height);
    else if (longest > 1400) scale = 1400 / longest;
    if (scale > 0.95 && scale < 1.05) {
      return { blob, width: bitmap.width, height: bitmap.height };
    }
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) return { blob, width: bitmap.width, height: bitmap.height };
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return { blob: pngBlobFromCanvas(canvas), width: canvas.width, height: canvas.height };
  } finally {
    bitmap.close();
  }
}

function pngBlobFromCanvas(canvas: HTMLCanvasElement): Blob {
  const url = canvas.toDataURL("image/png");
  const bin = atob(url.slice(url.indexOf(",") + 1));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: "image/png" });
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
  return pngBlobFromCanvas(canvas);
}

function mapOcrError(e: unknown): Error {
  const msg = e instanceof Error ? e.message : String(e);
  if (/404|failed to fetch|network|traineddata|not found|load/i.test(msg)) {
    return new Error(MISSING);
  }
  return new Error(msg || "Không nhận được chữ.");
}
