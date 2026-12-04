import { useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { emitTo, listen } from "@tauri-apps/api/event";

type Snapshot = { pngBase64: string; width: number; height: number; token: number };
type Rect = { x: number; y: number; w: number; h: number };

export default function CaptureOverlay() {
  const imgRef = useRef<HTMLImageElement>(null);
  const dimRef = useRef<HTMLDivElement>(null);
  const topRef = useRef<HTMLDivElement>(null);
  const leftRef = useRef<HTMLDivElement>(null);
  const rightRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const selRef = useRef<HTMLDivElement>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const rectRef = useRef<Rect | null>(null);
  const sending = useRef(false);
  const loadSeq = useRef(0);
  const raf = useRef(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    document.documentElement.classList.add("cap-html");
    let gone = false;
    const load = () => {
      if (!gone) void pull();
    };
    const clear = () => {
      loadSeq.current += 1;
      const img = imgRef.current;
      if (img) img.removeAttribute("src");
      start.current = null;
      rectRef.current = null;
      paint(null);
    };
    let unlistenRefresh: (() => void) | undefined;
    let unlistenClear: (() => void) | undefined;
    void listen("capture-refresh", load).then((u) => {
      if (gone) u();
      else unlistenRefresh = u;
    });
    void listen("capture-clear", clear).then((u) => {
      if (gone) u();
      else unlistenClear = u;
    });
    load();
    return () => {
      gone = true;
      document.documentElement.classList.remove("cap-html");
      unlistenRefresh?.();
      unlistenClear?.();
      if (raf.current) cancelAnimationFrame(raf.current);
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        void cancel();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, []);

  async function pull() {
    const id = ++loadSeq.current;
    try {
      const shot = await invoke<Snapshot>("capture_snapshot");
      if (id !== loadSeq.current) return;
      const img = imgRef.current;
      if (!img) return;
      const reveal = () => {
        if (id !== loadSeq.current) return;
        window.setTimeout(() => {
          if (id !== loadSeq.current) return;
          void invoke("capture_overlay_ready", { token: shot.token }).catch(() => undefined);
        }, 16);
      };
      img.onload = reveal;
      img.onerror = () => {
        if (id !== loadSeq.current) return;
        setError("Không hiện được ảnh chụp.");
      };
      img.src = `data:image/png;base64,${shot.pngBase64}`;
      setError(null);
      if (img.complete) reveal();
    } catch (e: unknown) {
      if (id !== loadSeq.current) return;
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  async function cancel() {
    if (sending.current) return;
    sending.current = true;
    try {
      await invoke("end_capture");
    } catch {
      sending.current = false;
    }
  }

  function paint(r: Rect | null) {
    const dim = dimRef.current;
    const top = topRef.current;
    const left = leftRef.current;
    const right = rightRef.current;
    const bottom = bottomRef.current;
    const sel = selRef.current;
    if (!dim || !top || !left || !right || !bottom || !sel) return;
    if (!r || r.w < 1 || r.h < 1) {
      dim.style.display = "block";
      top.style.display = "none";
      left.style.display = "none";
      right.style.display = "none";
      bottom.style.display = "none";
      sel.style.display = "none";
      return;
    }
    const x = Math.round(r.x);
    const y = Math.round(r.y);
    const w = Math.max(1, Math.round(r.w));
    const h = Math.max(1, Math.round(r.h));
    dim.style.display = "none";
    top.style.display = "block";
    top.style.top = "0";
    top.style.left = "0";
    top.style.right = "0";
    top.style.height = `${y}px`;
    left.style.display = "block";
    left.style.top = `${y}px`;
    left.style.left = "0";
    left.style.width = `${x}px`;
    left.style.height = `${h}px`;
    right.style.display = "block";
    right.style.top = `${y}px`;
    right.style.left = `${x + w}px`;
    right.style.right = "0";
    right.style.height = `${h}px`;
    bottom.style.display = "block";
    bottom.style.top = `${y + h}px`;
    bottom.style.left = "0";
    bottom.style.right = "0";
    bottom.style.bottom = "0";
    sel.style.display = "block";
    sel.style.left = `${x}px`;
    sel.style.top = `${y}px`;
    sel.style.width = `${w}px`;
    sel.style.height = `${h}px`;
  }

  function queuePaint(next: Rect) {
    rectRef.current = next;
    if (raf.current) return;
    raf.current = requestAnimationFrame(() => {
      raf.current = 0;
      paint(rectRef.current);
    });
  }

  function begin(x: number, y: number, target: HTMLElement, pointerId: number) {
    try {
      target.setPointerCapture(pointerId);
    } catch {
      /* cửa sổ chưa giữ pointer */
    }
    const next = { x, y, w: 0, h: 0 };
    start.current = { x, y };
    rectRef.current = next;
    paint(next);
  }

  function onPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (e.button !== 0 || sending.current) return;
    e.preventDefault();
    begin(e.clientX, e.clientY, e.currentTarget, e.pointerId);
  }

  function onPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (sending.current) return;
    if (!start.current) {
      // The Chụp click can still be held when this window appears, so the
      // pointerdown landed on the main window and this drag would otherwise draw nothing.
      if (e.buttons !== 1) return;
      begin(e.clientX, e.clientY, e.currentTarget, e.pointerId);
      return;
    }
    queuePaint({
      x: Math.min(start.current.x, e.clientX),
      y: Math.min(start.current.y, e.clientY),
      w: Math.abs(e.clientX - start.current.x),
      h: Math.abs(e.clientY - start.current.y),
    });
  }

  async function finish() {
    const origin = start.current;
    const chosen = rectRef.current;
    start.current = null;
    rectRef.current = null;
    if (!origin || !chosen || sending.current) {
      paint(null);
      return;
    }
    if (chosen.w < 8 || chosen.h < 8) {
      paint(null);
      return;
    }
    const img = imgRef.current;
    if (!img || !img.naturalWidth) {
      paint(null);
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
      paint(null);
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

  function onPointerUp(e: React.PointerEvent<HTMLDivElement>) {
    if (e.button !== 0) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    void finish();
  }

  function onPointerCancel(e: React.PointerEvent<HTMLDivElement>) {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    void finish();
  }

  return (
    <div
      className="cap-root"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
      onContextMenu={(e) => {
        e.preventDefault();
        void cancel();
      }}
    >
      <img ref={imgRef} className="cap-img" alt="" draggable={false} />
      <div ref={dimRef} className="cap-dim" />
      <div ref={topRef} className="cap-shade" />
      <div ref={leftRef} className="cap-shade" />
      <div ref={rightRef} className="cap-shade" />
      <div ref={bottomRef} className="cap-shade" />
      <div ref={selRef} className="cap-sel" />
      <div className="cap-hint">{error || "Kéo để chọn vùng chữ · Esc hủy"}</div>
    </div>
  );
}
