import { useEffect, useRef, useState } from "react";
import Icon from "./Icon";
import { recognizeStrokes, type Stroke } from "../lib/hanzi";
import { hasHanzi, recognizeHanziDetail } from "../lib/ocr";

type Props = {
  onPick: (ch: string) => void;
  onClose: () => void;
};

export default function InkPad({ onPick, onClose }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const current = useRef<Stroke>([]);
  const strokes = useRef<Stroke[]>([]);
  const ticket = useRef(0);
  const [matches, setMatches] = useState<{ character: string; score: number }[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const size = 280;

  function redraw() {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, size, size);
    ctx.strokeStyle = "rgba(255, 255, 255, 0.16)";
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 6]);
    ctx.beginPath();
    ctx.moveTo(size / 2, 8);
    ctx.lineTo(size / 2, size - 8);
    ctx.moveTo(8, size / 2);
    ctx.lineTo(size - 8, size / 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = "#f4f4f5";
    ctx.lineWidth = 4;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (const s of strokes.current) {
      if (s.length < 2) continue;
      ctx.beginPath();
      ctx.moveTo(s[0][0], s[0][1]);
      for (let i = 1; i < s.length; i++) ctx.lineTo(s[i][0], s[i][1]);
      ctx.stroke();
    }
    if (current.current.length > 1) {
      ctx.beginPath();
      ctx.moveTo(current.current[0][0], current.current[0][1]);
      for (let i = 1; i < current.current.length; i++) {
        ctx.lineTo(current.current[i][0], current.current[i][1]);
      }
      ctx.stroke();
    }
  }

  function pos(e: React.PointerEvent<HTMLCanvasElement>): [number, number] {
    const r = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * size;
    const y = ((e.clientY - r.top) / r.height) * size;
    return [x, y];
  }

  async function recognize() {
    const snapshot = strokes.current.map((stroke) => stroke.map((point) => [point[0], point[1]] as [number, number]));
    if (snapshot.length === 0) {
      setMatches([]);
      return;
    }
    const id = ++ticket.current;
    setBusy(true);
    setErr(null);
    try {
      const found = await recognizeStrokes(snapshot, 10);
      if (id !== ticket.current) return;
      setMatches(found);
      try {
        const ocr = await recognizeHanziDetail(await renderInk(snapshot));
        if (id !== ticket.current) return;
        const chars = [...ocr.text].filter((ch) => hasHanzi(ch));
        if (chars.length === 1 && ocr.confidence >= 0.6) {
          const ch = chars[0];
          setMatches((prev) =>
            [{ character: ch, score: ocr.confidence }, ...prev.filter((item) => item.character !== ch)].slice(0, 10),
          );
        }
      } catch {
        /* nét vẽ vẫn dùng được khi model ảnh chưa sẵn sàng */
      }
    } catch (e) {
      if (id !== ticket.current) return;
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      if (id === ticket.current) setBusy(false);
    }
  }

  function onDown(e: React.PointerEvent<HTMLCanvasElement>) {
    e.currentTarget.setPointerCapture(e.pointerId);
    drawing.current = true;
    current.current = [pos(e)];
  }

  function onMove(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!drawing.current) return;
    current.current.push(pos(e));
    redraw();
  }

  function onUp() {
    if (!drawing.current) return;
    drawing.current = false;
    if (current.current.length > 1) strokes.current.push(current.current);
    current.current = [];
    redraw();
    void recognize();
  }

  function undo() {
    strokes.current.pop();
    redraw();
    void recognize();
  }

  function clearAll() {
    strokes.current = [];
    current.current = [];
    setMatches([]);
    redraw();
  }

  useEffect(() => {
    redraw();
  }, []);

  return (
    <aside className="ink-panel">
      <div className="ink-head">
        <div>
          <strong>Vẽ chữ Hán</strong>
          <p>Vẽ từng chữ bằng chuột hoặc bút. Chọn ứng viên để tra.</p>
        </div>
        <button className="icon-btn ghost" onClick={onClose} type="button" aria-label="Đóng" title="Đóng">
          <Icon name="x" />
        </button>
      </div>
      <canvas
        ref={canvasRef}
        width={size}
        height={size}
        className="ink-canvas"
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerLeave={onUp}
      />
      <div className="ink-actions">
        <button type="button" onClick={undo}>
          <Icon name="undo" />
          Xóa nét
        </button>
        <button type="button" onClick={clearAll}>
          <Icon name="eraser" />
          Xóa hết
        </button>
        {busy && <span className="muted">Đang nhận dạng…</span>}
      </div>
      {err && <p className="error">{err}</p>}
      <div className="candidates">
        {matches.map((m) => (
          <button key={m.character} type="button" className="hanzi-btn" onClick={() => onPick(m.character)}>
            {m.character}
          </button>
        ))}
      </div>
    </aside>
  );
}

function renderInk(strokes: Stroke[]): Promise<Blob> {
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
  const size = 384;
  const margin = 36;
  const inner = size - margin * 2;
  const scale = inner / Math.max(bw, bh);
  const ox = margin + (inner - bw * scale) / 2;
  const oy = margin + (inner - bh * scale) / 2;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return Promise.reject(new Error("Không đọc được ảnh."));
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, size, size);
  ctx.strokeStyle = "#111111";
  ctx.lineWidth = 14;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const stroke of strokes) {
    if (stroke.length < 2) continue;
    ctx.beginPath();
    ctx.moveTo((stroke[0][0] - minX) * scale + ox, (stroke[0][1] - minY) * scale + oy);
    for (let i = 1; i < stroke.length; i++) {
      ctx.lineTo((stroke[i][0] - minX) * scale + ox, (stroke[i][1] - minY) * scale + oy);
    }
    ctx.stroke();
  }
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("Không đọc được ảnh."));
    }, "image/png");
  });
}
