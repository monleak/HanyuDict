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
  if (strokes.length === 0) return [];
  await loadHanziLookup();
  const analyzed = new window.HanziLookup.AnalyzedCharacter(strokes);
  const matcher = new window.HanziLookup.Matcher("mmah");
  return new Promise((resolve) => {
    matcher.match(analyzed, n, (matches) => resolve(matches || []));
  });
}
