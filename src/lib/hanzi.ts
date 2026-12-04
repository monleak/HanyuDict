export type Point = [number, number];
export type Stroke = Point[];

type Match = { character: string; score: number };

declare global {
  interface Window {
    HanziLookup: {
      init: (name: string, url: string, cb: (ok: boolean) => void) => void;
      AnalyzedCharacter: new (strokes: Stroke[]) => unknown;
      Matcher: new (name: string) => {
        match: (c: unknown, n: number, cb: (m: Match[]) => void) => void;
      };
    };
  }
}

let ready: Promise<void> | null = null;

export function loadHanziLookup(): Promise<void> {
  if (!ready) {
    ready = new Promise((resolve, reject) => {
      const existing = document.querySelector("script[data-hanzi-lookup]");
      const start = () => {
        if (!window.HanziLookup) {
          reject(new Error("HanziLookup không khởi tạo được"));
          return;
        }
        window.HanziLookup.init("mmah", "/vendor/mmah.json", (ok) => {
          if (ok) resolve();
          else reject(new Error("Không tải được dữ liệu viết tay (offline)"));
        });
      };
      if (existing && window.HanziLookup) {
        start();
        return;
      }
      const script = document.createElement("script");
      script.src = "/vendor/hanzilookup.min.js";
      script.dataset.hanziLookup = "1";
      script.onload = start;
      script.onerror = () => reject(new Error("Không tải được bộ nhận dạng chữ viết tay"));
      document.head.appendChild(script);
    });
  }
  return ready;
}

export async function recognizeStrokes(strokes: Stroke[], n = 10): Promise<Match[]> {
  const prepared = prepareInk(strokes);
  if (prepared.length === 0) return [];
  await loadHanziLookup();
  const analyzed = new window.HanziLookup.AnalyzedCharacter(prepared);
  const matcher = new window.HanziLookup.Matcher("mmah");
  return new Promise((resolve) => {
    matcher.match(analyzed, n, (matches) => resolve(matches || []));
  });
}

function prepareInk(strokes: Stroke[]): Stroke[] {
  const cleaned = strokes.map(cleanStroke).filter((stroke) => stroke.length >= 2);
  if (cleaned.length === 0) return [];
  return normalizeStrokes(cleaned);
}

function cleanStroke(stroke: Stroke): Stroke {
  const points = dedupe(stroke, 0.8);
  if (points.length < 2) return points;
  const len = pathLength(points);
  if (len < 6) return points;
  const size = strokeSpan(points);
  const smoothed = smooth(smooth(points));
  const step = Math.min(5, Math.max(2.5, size / 48));
  const sampled = resample(smoothed, step);
  const epsilon = Math.min(3, Math.max(1.2, size * 0.018));
  const simple = simplify(sampled, epsilon);
  return simple.length >= 2 ? simple : sampled;
}

function normalizeStrokes(strokes: Stroke[]): Stroke[] {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const stroke of strokes) {
    for (const [x, y] of stroke) {
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
  }
  const bw = Math.max(1, maxX - minX);
  const bh = Math.max(1, maxY - minY);
  const margin = 18;
  const inner = 256 - margin * 2;
  const scale = inner / Math.max(bw, bh);
  const ox = margin + (inner - bw * scale) / 2;
  const oy = margin + (inner - bh * scale) / 2;
  return strokes.map((stroke) =>
    stroke.map(([x, y]) => [(x - minX) * scale + ox, (y - minY) * scale + oy]),
  );
}

function dedupe(stroke: Stroke, min: number): Stroke {
  if (stroke.length === 0) return [];
  const out: Stroke = [[stroke[0][0], stroke[0][1]]];
  for (let i = 1; i < stroke.length; i++) {
    if (dist(stroke[i], out[out.length - 1]) >= min) out.push([stroke[i][0], stroke[i][1]]);
  }
  return out;
}

function smooth(stroke: Stroke): Stroke {
  if (stroke.length < 3) return stroke.map(copyPoint);
  const out: Stroke = [copyPoint(stroke[0])];
  for (let i = 1; i < stroke.length - 1; i++) {
    const a = stroke[i - 1];
    const b = stroke[i];
    const c = stroke[i + 1];
    out.push([(a[0] + b[0] * 2 + c[0]) / 4, (a[1] + b[1] * 2 + c[1]) / 4]);
  }
  out.push(copyPoint(stroke[stroke.length - 1]));
  return out;
}

function resample(stroke: Stroke, step: number): Stroke {
  if (stroke.length < 2 || step <= 0) return stroke.map(copyPoint);
  const out: Stroke = [copyPoint(stroke[0])];
  let carry = 0;
  for (let i = 1; i < stroke.length; i++) {
    let a = stroke[i - 1];
    const b = stroke[i];
    let seg = dist(a, b);
    if (seg === 0) continue;
    while (carry + seg >= step) {
      const t = (step - carry) / seg;
      const x = a[0] + (b[0] - a[0]) * t;
      const y = a[1] + (b[1] - a[1]) * t;
      out.push([x, y]);
      a = [x, y];
      seg = dist(a, b);
      carry = 0;
      if (seg === 0) break;
    }
    carry += seg;
  }
  const last = stroke[stroke.length - 1];
  if (dist(out[out.length - 1], last) > step * 0.35) out.push(copyPoint(last));
  return out;
}

function simplify(stroke: Stroke, epsilon: number): Stroke {
  if (stroke.length < 3) return stroke.map(copyPoint);
  const a = stroke[0];
  const b = stroke[stroke.length - 1];
  const abx = b[0] - a[0];
  const aby = b[1] - a[1];
  const ab2 = abx * abx + aby * aby || 1;
  let maxD = 0;
  let index = 0;
  for (let i = 1; i < stroke.length - 1; i++) {
    const t = Math.max(0, Math.min(1, ((stroke[i][0] - a[0]) * abx + (stroke[i][1] - a[1]) * aby) / ab2));
    const dx = stroke[i][0] - (a[0] + abx * t);
    const dy = stroke[i][1] - (a[1] + aby * t);
    const d = Math.hypot(dx, dy);
    if (d > maxD) {
      maxD = d;
      index = i;
    }
  }
  if (maxD <= epsilon) return [copyPoint(a), copyPoint(b)];
  const left = simplify(stroke.slice(0, index + 1), epsilon);
  const right = simplify(stroke.slice(index), epsilon);
  return left.slice(0, -1).concat(right);
}

function strokeSpan(stroke: Stroke): number {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const [x, y] of stroke) {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  return Math.max(1, maxX - minX, maxY - minY);
}

function pathLength(stroke: Stroke): number {
  let length = 0;
  for (let i = 1; i < stroke.length; i++) length += dist(stroke[i - 1], stroke[i]);
  return length;
}

function dist(a: Point, b: Point): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

function copyPoint(point: Point): Point {
  return [point[0], point[1]];
}
