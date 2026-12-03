import { useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { emitTo } from "@tauri-apps/api/event";

type Snapshot = { pngBase64: string; width: number; height: number };
type Rect = { x: number; y: number; w: number; h: number };

export default function CaptureOverlay() {
  const imgRef = useRef<HTMLImageElement>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const rectRef = useRef<Rect | null>(null);
  const sending = useRef(false);
  const [src, setSrc] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [rect, setRect] = useState<Rect | null>(null);

  useEffect(() => {
    let gone = false;
    void invoke<Snapshot>("capture_snapshot")
      .then((shot) => {
        if (!gone) setSrc(`data:image/png;base64,${shot.pngBase64}`);
      })
      .catch((e: unknown) => {
        if (!gone) setError(e instanceof Error ? e.message : String(e));
      });
    return () => {
      gone = true;
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        void cancel();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  async function cancel() {
    if (sending.current) return;
    sending.current = true;
    await invoke("end_capture").catch(() => undefined);
  }

  function onDown(e: React.MouseEvent) {
    if (e.button !== 0 || sending.current) return;
    const next = { x: e.clientX, y: e.clientY, w: 0, h: 0 };
    start.current = { x: e.clientX, y: e.clientY };
    rectRef.current = next;
    setRect(next);
  }

  function onMove(e: React.MouseEvent) {
    if (!start.current) return;
    const next = {
      x: Math.min(start.current.x, e.clientX),
      y: Math.min(start.current.y, e.clientY),
      w: Math.abs(e.clientX - start.current.x),
      h: Math.abs(e.clientY - start.current.y),
    };
    rectRef.current = next;
    setRect(next);
  }

  async function onUp() {
    const origin = start.current;
    const chosen = rectRef.current;
    start.current = null;
    rectRef.current = null;
    if (!origin || !chosen || sending.current) return;
    if (chosen.w < 8 || chosen.h < 8) {
      setRect(null);
      return;
    }
    const img = imgRef.current;
    if (!img || !img.naturalWidth) {
      setRect(null);
      return;
    }
    const bounds = img.getBoundingClientRect();
    const scaleX = img.naturalWidth / bounds.width;
    const scaleY = img.naturalHeight / bounds.height;
    const sx = Math.max(0, Math.round((chosen.x - bounds.left) * scaleX));
    const sy = Math.max(0, Math.round((chosen.y - bounds.top) * scaleY));
    const sw = Math.max(1, Math.round(chosen.w * scaleX));
    const sh = Math.max(1, Math.round(chosen.h * scaleY));
    const canvas = document.createElement("canvas");
    canvas.width = Math.min(sw, img.naturalWidth - sx);
    canvas.height = Math.min(sh, img.naturalHeight - sy);
    const ctx = canvas.getContext("2d");
    if (!ctx || canvas.width < 1 || canvas.height < 1) {
      setRect(null);
      return;
    }
    ctx.drawImage(img, sx, sy, canvas.width, canvas.height, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL("image/png");
    const pngBase64 = dataUrl.slice(dataUrl.indexOf(",") + 1);
    sending.current = true;
    try {
      await emitTo("main", "capture-crop", pngBase64);
      await invoke("end_capture");
    } catch (e) {
      sending.current = false;
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  return (
    <div
      className="cap-root"
      onMouseDown={onDown}
      onMouseMove={onMove}
      onMouseUp={() => void onUp()}
      onContextMenu={(e) => {
        e.preventDefault();
        void cancel();
      }}
    >
      {src && <img ref={imgRef} className="cap-img" src={src} alt="" draggable={false} />}
      {!rect && <div className="cap-dim" />}
      {rect && rect.w > 0 && rect.h > 0 && (
        <div className="cap-sel" style={{ left: rect.x, top: rect.y, width: rect.w, height: rect.h }} />
      )}
      <div className="cap-hint">{error || "Kéo để chọn vùng chữ · Esc hủy"}</div>
    </div>
  );
}
