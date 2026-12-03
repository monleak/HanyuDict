import { useEffect, useRef, useState } from "react";
import Icon from "./Icon";
import { recognizeStrokes, type Stroke } from "../lib/hanzi";

type Props = {
  onPick: (ch: string) => void;
  onClose: () => void;
};

export default function InkPad({ onPick, onClose }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const current = useRef<Stroke>([]);
  const strokes = useRef<Stroke[]>([]);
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
    if (strokes.current.length === 0) {
      setMatches([]);
      return;
    }
    setBusy(true);
    setErr(null);
    try {
      const m = await recognizeStrokes(strokes.current, 10);
      setMatches(m);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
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
