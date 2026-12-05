import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { open, save } from "@tauri-apps/plugin-dialog";
import { readImage } from "@tauri-apps/plugin-clipboard-manager";
import { api } from "./lib/api";
import { blobFromRgba, hasHanzi, preloadOcr, recognizeHanzi } from "./lib/ocr";
import { neuralAvailable, neuralTranslate } from "./lib/neural";
import {
  DEFAULT_CAPTURE_SHORTCUT,
  eventToAccelerator,
  isModifierCode,
  isReservedShortcut,
} from "./lib/shortcut";
import type { AppInfo, EntryDetail, HistoryItem, PackInfo, SearchHit, Tab, TranslateDir, TranslateSegment } from "./lib/types";
import { isLatinHead } from "./lib/types";
import AddEntry from "./components/AddEntry";
import { GlossActions, GlossSession, OpenSenses } from "./components/GlossEdit";
import Icon from "./components/Icon";
import InkPad from "./components/InkPad";
import TitleBar from "./components/TitleBar";
import Wordbook from "./components/Wordbook";
import "./index.css";

type ReadingHit = {
  id: number;
  pinyin?: string | null;
  gloss: string;
  hsk?: number | null;
  packId: string;
};

type HitGroup = {
  key: string;
  simplified: string;
  traditional?: string | null;
  readings: ReadingHit[];
};

function groupSearchHits(hits: SearchHit[]): HitGroup[] {
  const out: HitGroup[] = [];
  const byHead = new Map<string, HitGroup>();
  for (const hit of hits) {
    const latin = isLatinHead(hit.simplified);
    const key = latin ? `id:${hit.id}` : hit.simplified;
    let group = latin ? undefined : byHead.get(key);
    if (!group) {
      group = {
        key,
        simplified: hit.simplified,
        traditional: hit.traditional ?? null,
        readings: [],
      };
      out.push(group);
      if (!latin) byHead.set(key, group);
    }
    const pinyin = hit.pinyin?.trim() || "";
    const same = group.readings.find((reading) => (reading.pinyin?.trim() || "") === pinyin);
    if (same) {
      if (hit.gloss && !same.gloss.split(" · ").includes(hit.gloss)) {
        same.gloss = same.gloss ? `${same.gloss} · ${hit.gloss}` : hit.gloss;
      }
      if (same.hsk == null && hit.hsk) same.hsk = hit.hsk;
    } else {
      group.readings.push({
        id: hit.id,
        pinyin: hit.pinyin ?? null,
        gloss: hit.gloss,
        hsk: hit.hsk ?? null,
        packId: hit.packId,
      });
    }
    if (hit.traditional && (!group.traditional || group.traditional === group.simplified)) {
      group.traditional = hit.traditional;
    }
  }
  return out;
}

function sharedHsk(readings: ReadingHit[]): number | null {
  const levels = [...new Set(readings.map((reading) => reading.hsk).filter((level): level is number => level != null))];
  return levels.length === 1 ? levels[0] : null;
}

function App() {
  const [tab, setTab] = useState<Tab>("search");
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [entry, setEntry] = useState<EntryDetail | null>(null);
  const [ink, setInk] = useState(false);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [favorites, setFavorites] = useState<SearchHit[]>([]);
  const [packs, setPacks] = useState<PackInfo[]>([]);
  const [status, setStatus] = useState<string | null>(null);
  const [shotPreview, setShotPreview] = useState<string | null>(null);
  const [captureShortcut, setCaptureShortcut] = useState(DEFAULT_CAPTURE_SHORTCUT);
  const [recordingShortcut, setRecordingShortcut] = useState(false);
  const [src, setSrc] = useState("");
  const [dst, setDst] = useState("");
  const [neuralText, setNeuralText] = useState("");
  const [segments, setSegments] = useState<TranslateSegment[]>([]);
  const [dir, setDir] = useState<TranslateDir>("zh-vi");
  const [note, setNote] = useState("");
  const [script, setScript] = useState<"hans" | "hant">("hans");
  const [info, setInfo] = useState<AppInfo | null>(null);
  const [hasNeural, setHasNeural] = useState(false);
  const [neuralBusy, setNeuralBusy] = useState(false);
  const [booting, setBooting] = useState(true);
  const [bootError, setBootError] = useState<string | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const queryRef = useRef(query);
  const caretRef = useRef<number | null>(null);
  const pendingCaret = useRef<number | null>(null);
  const timer = useRef<number | null>(null);
  const searchGen = useRef(0);
  queryRef.current = query;
  const scriptRef = useRef(script);
  scriptRef.current = script;
  const recognizeRef = useRef<(blob: Blob) => void>(() => undefined);

  const loadSide = useCallback(async () => {
    try {
      setHistory(await api.history());
      setFavorites(await api.favorites());
      setPacks(await api.packs());
      setInfo(await api.appInfo());
      const s = await api.settings();
      if (s.script === "hant" || s.script === "hans") setScript(s.script);
      const shortcut = Object.prototype.hasOwnProperty.call(s, "capture_shortcut")
        ? s.capture_shortcut
        : DEFAULT_CAPTURE_SHORTCUT;
      setCaptureShortcut(shortcut);
      try {
        await api.bindCaptureShortcut(shortcut);
      } catch (e) {
        showStatus(e instanceof Error ? e.message : String(e));
      }
    } catch {
      /* first paint */
    }
  }, []);

  useEffect(() => {
    let stop = false;
    let unlistenReady: (() => void) | undefined;
    let unlistenErr: (() => void) | undefined;

    async function markReady() {
      if (stop) return;
      setBooting(false);
      setBootError(null);
      await loadSide();
      preloadOcr();
      void neuralAvailable().then(setHasNeural);
    }

    void (async () => {
      try {
        unlistenReady = await listen("db-ready", () => {
          void markReady();
        });
        unlistenErr = await listen<string>("db-error", (e) => {
          if (!stop) setBootError(e.payload);
        });
      } catch {
        /* not running inside Tauri */
      }
      for (let i = 0; i < 160 && !stop; i++) {
        try {
          if (await api.dbReady()) {
            await markReady();
            return;
          }
        } catch {
          /* backend chưa sẵn */
        }
        await new Promise((r) => setTimeout(r, 250));
      }
    })();

    return () => {
      stop = true;
      unlistenReady?.();
      unlistenErr?.();
    };
  }, [loadSide]);

  useEffect(() => {
    const pos = pendingCaret.current;
    if (pos == null || tab !== "search") return;
    const el = searchRef.current;
    if (!el) return;
    pendingCaret.current = null;
    el.focus();
    const p = Math.max(0, Math.min(pos, el.value.length));
    el.setSelectionRange(p, p);
    caretRef.current = p;
  }, [query, tab]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setTab("search");
        searchRef.current?.focus();
      }
      if (e.ctrlKey && e.key.toLowerCase() === "h") {
        e.preventDefault();
        setInk((v) => !v);
      }
      if (e.ctrlKey && e.key.toLowerCase() === "l") {
        e.preventDefault();
        setTab("translate");
      }
      if (e.ctrlKey && e.key.toLowerCase() === "i") {
        e.preventDefault();
        setTab("packs");
        void onImport();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  function showStatus(text: string | null, preview?: string | null) {
    setShotPreview((prev) => {
      if (prev && prev !== preview) URL.revokeObjectURL(prev);
      return preview ?? null;
    });
    setStatus(text);
  }

  function rememberCaret(el: HTMLInputElement) {
    caretRef.current = el.selectionStart ?? el.value.length;
  }

  function spliceQuery(extra: string): { next: string; caret: number } {
    const el = searchRef.current;
    const base = el?.value ?? queryRef.current;
    let pos = base.length;
    if (el && document.activeElement === el && el.selectionStart != null) {
      pos = el.selectionStart;
    } else if (el && caretRef.current != null) {
      pos = Math.max(0, Math.min(caretRef.current, base.length));
    }
    const next = base.slice(0, pos) + extra + base.slice(pos);
    return { next, caret: pos + extra.length };
  }

  function stageQuery(next: string, caret: number) {
    pendingCaret.current = caret;
    caretRef.current = caret;
    setTab("search");
    setQuery(next);
    if (timer.current) window.clearTimeout(timer.current);
  }

  async function applyRecognized(blob: Blob) {
    const preview = URL.createObjectURL(blob);
    showStatus("Đang nhận chữ…", preview);
    try {
      let text = await recognizeHanzi(blob);
      if (text) {
        try {
          text = await api.convert(text, scriptRef.current);
        } catch {
          /* giữ chuỗi đã dọn */
        }
      }
      if (!hasHanzi(text)) {
        showStatus("Không nhận ra chữ Hán trong ảnh.", preview);
        return;
      }
      const { next, caret } = spliceQuery(text);
      stageQuery(next, caret);
      const gen = ++searchGen.current;
      const found = await api.search(next);
      if (gen !== searchGen.current) return;
      setHits(found);
      showStatus(`Nhận được: ${text}`, preview);
      const exact = found.filter((h) => h.simplified === next || h.traditional === next);
      if (exact.length === 1) await openEntry(exact[0].id);
    } catch (e) {
      showStatus(e instanceof Error ? e.message : String(e), preview);
    }
  }

  recognizeRef.current = (blob) => {
    void applyRecognized(blob);
  };

  function b64ToBlob(b64: string): Blob {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new Blob([bytes], { type: "image/png" });
  }

  async function pasteClipboard() {
    try {
      const image = await readImage();
      const rgba = await image.rgba();
      const { width, height } = await image.size();
      if (!width || !height || rgba.byteLength < width * height * 4) {
        showStatus("Bộ nhớ đệm không có ảnh.");
        return;
      }
      recognizeRef.current(await blobFromRgba(rgba, width, height));
    } catch {
      showStatus("Bộ nhớ đệm không có ảnh.");
    }
  }

  async function applyShortcut(next: string) {
    const prev = captureShortcut;
    try {
      await api.bindCaptureShortcut(next);
      await api.setSetting("capture_shortcut", next);
      setCaptureShortcut(next);
      showStatus(next ? `Phím chụp: ${next}` : "Đã tắt phím tắt chụp màn hình.");
    } catch (e) {
      setCaptureShortcut(prev);
      showStatus(e instanceof Error ? e.message : String(e));
    }
  }

  async function onCapture() {
    try {
      await api.startCapture();
    } catch (e) {
      showStatus(e instanceof Error ? e.message : String(e));
    }
  }

  useEffect(() => {
    let alive = true;
    let unlistenCrop: (() => void) | undefined;
    let unlistenFail: (() => void) | undefined;
    void (async () => {
      try {
        const crop = await listen<string>("capture-crop", (e) => {
          recognizeRef.current(b64ToBlob(e.payload));
        });
        const fail = await listen<string>("capture-error", (e) => {
          showStatus(e.payload);
        });
        if (!alive) {
          crop();
          fail();
          return;
        }
        unlistenCrop = crop;
        unlistenFail = fail;
      } catch {
        /* ngoài Tauri */
      }
    })();
    return () => {
      alive = false;
      unlistenCrop?.();
      unlistenFail?.();
    };
  }, []);

  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      const imageItem = items && Array.from(items).find((item) => item.type.startsWith("image/"));
      const text = e.clipboardData?.getData("text/plain") ?? "";
      const html = e.clipboardData?.getData("text/html") ?? "";
      if (imageItem) {
        const file = imageItem.getAsFile();
        if (!file) return;
        e.preventDefault();
        const field = searchRef.current;
        if (field && e.target === field && field.selectionStart != null) {
          caretRef.current = field.selectionStart;
        }
        recognizeRef.current(file);
        return;
      }
      if (text.trim() || html) return;
      e.preventDefault();
      void pasteClipboard();
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, []);

  useEffect(() => {
    if (!recordingShortcut) return;
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.key === "Escape") {
        setRecordingShortcut(false);
        return;
      }
      if (e.repeat || isModifierCode(e.code)) return;
      const acc = eventToAccelerator(e);
      if (!acc) {
        showStatus(
          e.ctrlKey || e.altKey || e.shiftKey || e.metaKey
            ? "Chỉ gán được chữ, số hoặc phím F."
            : "Phím tắt cần có Ctrl, Alt hoặc Shift.",
        );
        setRecordingShortcut(false);
        return;
      }
      if (isReservedShortcut(acc)) {
        showStatus("Phím này đang dùng trong app.");
        setRecordingShortcut(false);
        return;
      }
      setRecordingShortcut(false);
      void applyShortcut(acc);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [recordingShortcut, captureShortcut]);

  async function runSearch(q: string) {
    if (!q.trim()) {
      setHits([]);
      return;
    }
    const gen = ++searchGen.current;
    try {
      const hits = await api.search(q.trim());
      if (gen !== searchGen.current) return;
      setHits(hits);
    } catch (e) {
      if (gen !== searchGen.current) return;
      showStatus(String(e));
    }
  }

  function onQuery(q: string) {
    setQuery(q);
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void runSearch(q), 140);
  }

  async function openEntry(id: number) {
    try {
      const d = await api.getEntry(id);
      setEntry(d);
      setHistory(await api.history());
    } catch (e) {
      showStatus(String(e));
    }
  }

  async function onFav() {
    if (!entry) return;
    const on = await api.toggleFavorite(entry.id);
    setEntry({ ...entry, favorite: on });
    setFavorites(await api.favorites());
  }

  async function onGlossUpdated(next: EntryDetail) {
    setEntry(next);
    try {
      setHistory(await api.history());
      setFavorites(await api.favorites());
    } catch {
      /* danh sách phụ */
    }
    if (queryRef.current.trim()) await runSearch(queryRef.current);
  }

  async function onImport() {
    const path = await open({
      multiple: false,
      filters: [{ name: "Gói từ điển", extensions: ["json", "csv", "hydict"] }],
    });
    if (!path || Array.isArray(path)) return;
    try {
      const r = await api.importPack(path);
      showStatus(`Đã thêm ${r.added} từ mới, bỏ qua ${r.skipped}`);
      setPacks(await api.packs());
    } catch (e) {
      showStatus(String(e));
    }
  }

  async function onScan() {
    try {
      const reports = await api.scanPacks();
      const added = reports.reduce((n, r) => n + r.added, 0);
      showStatus(reports.length ? `Quét xong: ${reports.length} file, thêm ${added} từ.` : "Thư mục packs trống.");
      setPacks(await api.packs());
    } catch (e) {
      showStatus(String(e));
    }
  }

  async function onExport(id: string) {
    const path = await save({
      defaultPath: `${id}.json`,
      filters: [{ name: "JSON", extensions: ["json"] }],
    });
    if (!path) return;
    await api.exportPack(id, path);
    showStatus("Đã xuất gói.");
  }

  async function onTemplate(kind: "json" | "csv") {
    const path = await save({
      defaultPath: kind === "csv" ? "mau-goi.csv" : "mau-goi.json",
      filters: [{ name: kind === "csv" ? "CSV" : "JSON", extensions: [kind] }],
    });
    if (!path) return;
    try {
      await api.savePackTemplate(path, kind);
      showStatus(
        kind === "csv"
          ? "Đã lưu mẫu CSV. Cột senses: nhiều nghĩa cách nhau bằng dấu |."
          : "Đã lưu mẫu JSON. Sửa file rồi dùng Thêm gói. Trường _huong_dan chỉ để đọc.",
      );
    } catch (e) {
      showStatus(String(e));
    }
  }

  async function doTranslate() {
    try {
      const r = await api.translate(src, dir);
      setDst(r.text);
      setNote(r.note);
      setSegments(r.segments || []);
      setNeuralText("");
      if (hasNeural && src.trim()) {
        setNeuralBusy(true);
        const n = await neuralTranslate(src, dir);
        setNeuralText(n || "");
        setNeuralBusy(false);
      }
    } catch (e) {
      showStatus(String(e));
      setNeuralBusy(false);
    }
  }

  async function savePref(key: string, value: string) {
    await api.setSetting(key, value);
    if (key === "script" && (value === "hans" || value === "hant")) setScript(value);
  }

  const hero = entry
    ? script === "hant"
      ? entry.traditional || entry.simplified
      : entry.simplified
    : "";

  const groups = useMemo(() => groupSearchHits(hits), [hits]);
  const openGroup = entry ? groups.find((group) => group.readings.some((reading) => reading.id === entry.id)) : undefined;
  const multiReadings = openGroup && openGroup.readings.length > 1 ? openGroup.readings : null;
  const openHsk = multiReadings ? sharedHsk(multiReadings) : null;
  const qTrim = query.trim();
  const hanziCount = [...qTrim].filter((c) => /[\u3400-\u9FFF\uF900-\uFAFF]/.test(c)).length;
  const sentenceBreak =
    hanziCount >= 2 &&
    hits.length > 0 &&
    !hits.some((h) => h.simplified === qTrim || h.traditional === qTrim) &&
    hits.every((h) => [...h.simplified].length < hanziCount);

  const nav = useMemo(
    () =>
      [
        ["search", "Tra từ", "search"],
        ["translate", "Dịch", "swap"],
        ["favorites", "Sổ từ", "book"],
        ["packs", "Gói dữ liệu", "package"],
        ["settings", "Cài đặt", "sliders"],
      ] as const,
    [],
  );

  const screen =
    tab === "search"
      ? "Tra từ"
      : tab === "translate"
        ? "Dịch"
        : tab === "favorites"
          ? "Sổ từ"
          : tab === "packs"
            ? "Gói dữ liệu"
            : "Cài đặt";

  return (
    <div className="app-frame">
    <TitleBar screen={screen} />
    <div className={`shell ${ink ? "with-ink" : ""}`}>
      {booting && (
        <div className="boot-mask">
          <p>{bootError || "Đang tải từ điển…"}</p>
          <small>
            {bootError
              ? "Hãy tắt HanyuDict trong Task Manager rồi mở lại."
              : "Cửa sổ vẫn dùng được; lần đầu sau cập nhật lõi chỉ mất vài giây."}
          </small>
        </div>
      )}
      <nav className="side">
        <div className="brand">
          <span className="seal">汉</span>
          <div>
            <strong>HanyuDict</strong>
            <small>Từ điển Trung–Việt</small>
          </div>
        </div>
        {nav.map(([id, label, icon]) => (
          <button key={id} className={tab === id ? "nav on" : "nav"} type="button" onClick={() => setTab(id)}>
            <Icon name={icon} />
            {label}
          </button>
        ))}
        <div className="side-foot">
          <span className="status-line"><i className="status-pip" /> Offline</span>
          <span>{info ? `${info.entryCount.toLocaleString("vi-VN")} mục` : "…"}</span>
        </div>
      </nav>

      <main className="main">
        {tab === "search" && (
          <>
            <header className="toolbar">
              <label className="search-field">
                <Icon name="search" />
                <input
                  ref={searchRef}
                  value={query}
                  onChange={(e) => {
                    rememberCaret(e.target);
                    onQuery(e.target.value);
                  }}
                  onSelect={(e) => rememberCaret(e.currentTarget)}
                  onBlur={(e) => rememberCaret(e.currentTarget)}
                  placeholder="Gõ chữ Hán, pinyin, tiếng Anh hoặc nghĩa tiếng Việt…"
                  aria-label="Tra từ"
                  autoFocus
                  disabled={booting}
                />
              </label>
              <button
                type="button"
                onClick={async () => {
                  const next = await api.convert(query, "hans");
                  onQuery(next);
                }}
              >
                <span className="script-mark">简</span>
                Giản
              </button>
              <button
                type="button"
                onClick={async () => {
                  const next = await api.convert(query, "hant");
                  onQuery(next);
                }}
              >
                <span className="script-mark">繁</span>
                Phồn
              </button>
              <button type="button" className="primary" onClick={() => setInk(true)}>
                <Icon name="pen" />
                Vẽ tay
              </button>
              <button type="button" onClick={() => void onCapture()} disabled={booting}>
                <Icon name="camera" />
                Chụp{captureShortcut ? <kbd>{captureShortcut}</kbd> : null}
              </button>
              <button type="button" onClick={() => void pasteClipboard()} disabled={booting}>
                <Icon name="clipboard" />
                Dán ảnh
              </button>
            </header>
            <div className="split">
              <section className="list">
                {hits.length === 0 && !query && (
                  <div className="empty">
                    <p>Tra từ Hán, pinyin (nihao / nǐ hǎo), tiếng Anh (PLC, sensor) hoặc nghĩa Việt.</p>
                    <h3>Lịch sử</h3>
                    {history.length === 0 && <p className="muted">Chưa có lịch sử.</p>}
                    {history.map((h) => (
                      <button
                        key={h.id}
                        className="hit"
                        type="button"
                        onClick={() => (h.entryId ? openEntry(h.entryId) : onQuery(h.query))}
                      >
                        <b>{h.simplified || h.query}</b>
                        <span>{h.gloss || ""}</span>
                      </button>
                    ))}
                    {history.length > 0 && (
                      <button
                        type="button"
                        className="ghost"
                        onClick={async () => {
                          await api.clearHistory();
                          setHistory([]);
                        }}
                      >
                        <Icon name="trash" />
                        Xóa lịch sử
                      </button>
                    )}
                  </div>
                )}
                {sentenceBreak && <p className="muted pad">Các từ trong câu</p>}
                {groups.map((group) => {
                  const head = script === "hant" ? group.traditional || group.simplified : group.simplified;
                  const latin = isLatinHead(group.simplified);
                  const selected = group.readings.some((reading) => reading.id === entry?.id);
                  const hsk = sharedHsk(group.readings);
                  const single = group.readings.length === 1 ? group.readings[0] : null;
                  return (
                    <button
                      key={group.key}
                      className={`hit${latin ? " latin" : ""}${single ? "" : " multi"}${selected ? " on" : ""}`}
                      type="button"
                      onClick={() => void openEntry(group.readings[0].id)}
                    >
                      <b>{head}</b>
                      {single ? (
                        <>
                          <i>{single.pinyin}</i>
                          {hsk ? <em>HSK {hsk}</em> : single.packId === "en-vi" ? <em>EN–VI</em> : single.packId === "zh-auto" ? <em>TĐH</em> : null}
                          <span>{single.gloss}</span>
                        </>
                      ) : (
                        <>
                          <span className="reads">
                            {group.readings.map((reading) => (
                              <span className="read" key={reading.id}>
                                <i>{reading.pinyin}</i>
                                <span>{reading.gloss}</span>
                              </span>
                            ))}
                          </span>
                          {hsk ? <em>HSK {hsk}</em> : null}
                        </>
                      )}
                    </button>
                  );
                })}
              </section>
              <section className="detail">
                {!entry && <p className="muted">Chọn một mục từ để xem nghĩa.</p>}
                {entry && (
                  <GlossSession entry={entry} onUpdated={(next) => void onGlossUpdated(next)} onStatus={(msg) => showStatus(msg)}>
                    <div className={isLatinHead(hero) ? "hanzi-hero latin" : "hanzi-hero"}>{hero}</div>
                    {entry.traditional && entry.traditional !== entry.simplified && (
                      <p className="trad">
                        {script === "hant" ? `Giản thể: ${entry.simplified}` : `Phồn thể: ${entry.traditional}`}
                      </p>
                    )}
                    {multiReadings ? (
                      <>
                        <div className="meta">
                          {openHsk ? <span>HSK {openHsk}</span> : null}
                          <span>{entry.packName}</span>
                          {entry.glossCorrected ? <span>Đã sửa</span> : null}
                        </div>
                        {multiReadings.map((reading) => (
                          <div className="reading" key={reading.id}>
                            <p className="py">{reading.pinyin}</p>
                            {reading.id === entry.id ? (
                              <OpenSenses />
                            ) : (
                              <ol className="senses">
                                {reading.gloss
                                  .split(" · ")
                                  .filter(Boolean)
                                  .map((sense, i) => (
                                    <li key={i}>{sense}</li>
                                  ))}
                              </ol>
                            )}
                          </div>
                        ))}
                      </>
                    ) : (
                      <>
                        <p className="py">{entry.pinyin}</p>
                        <div className="meta">
                          {entry.hsk ? <span>HSK {entry.hsk}</span> : null}
                          <span>{entry.packName}</span>
                          {entry.glossCorrected ? <span>Đã sửa</span> : null}
                        </div>
                        <OpenSenses />
                      </>
                    )}
                    {entry.examples.length > 0 && (
                      <div className="examples">
                        {entry.examples.map((ex, i) => (
                          <p key={i}>
                            <b>{ex.zh}</b>
                            <span>{ex.vi}</span>
                          </p>
                        ))}
                      </div>
                    )}
                    <GlossActions>
                      <button
                        type="button"
                        className={entry.favorite ? "" : "primary"}
                        aria-pressed={entry.favorite}
                        onClick={() => void onFav()}
                      >
                        <Icon name={entry.favorite ? "bookmarkOn" : "bookmark"} />
                        {entry.favorite ? "Đã lưu" : "Lưu vào sổ từ"}
                      </button>
                    </GlossActions>
                  </GlossSession>
                )}
              </section>
            </div>
          </>
        )}

        {tab === "translate" && (
          <div className="translate">
            <div className="toolbar">
              <div className="seg" role="group" aria-label="Chiều dịch">
                <button type="button" aria-pressed={dir === "zh-vi"} onClick={() => setDir("zh-vi")}>
                  Trung <Icon name="arrowRight" /> Việt
                </button>
                <button type="button" aria-pressed={dir === "vi-zh"} onClick={() => setDir("vi-zh")}>
                  Việt <Icon name="arrowRight" /> Trung
                </button>
                <button type="button" aria-pressed={dir === "en-vi"} onClick={() => setDir("en-vi")}>
                  Anh <Icon name="arrowRight" /> Việt
                </button>
                <button type="button" aria-pressed={dir === "vi-en"} onClick={() => setDir("vi-en")}>
                  Việt <Icon name="arrowRight" /> Anh
                </button>
              </div>
              <button type="button" className="primary push" onClick={() => void doTranslate()}>
                <Icon name="swap" />
                Dịch
              </button>
            </div>
            <div className="cols">
              <textarea value={src} onChange={(e) => setSrc(e.target.value)} placeholder="Dán đoạn văn…" />
              <textarea value={dst} readOnly placeholder="Bản dịch từ điển…" />
            </div>
            {(hasNeural || neuralBusy || neuralText) && (
              <div className="neural-box">
                <strong>Neural {hasNeural ? "(offline, qua tiếng Anh)" : ""}</strong>
                <p>{neuralBusy ? "Đang dịch neural lần đầu có thể chậm…" : neuralText || "Chưa có bản dịch neural."}</p>
              </div>
            )}
            {segments.length > 0 && (
              <div className="seg-row">
                <p className="muted">Bấm từ nguồn để tra:</p>
                {segments.map((s, i) =>
                  s.entryId ? (
                    <button
                      key={i}
                      type="button"
                      className="chip click"
                      title={s.dst}
                      onClick={() => {
                        setTab("search");
                        void openEntry(s.entryId!);
                      }}
                    >
                      {s.src}
                    </button>
                  ) : (
                    <span key={i} className="chip">
                      {s.src}
                    </span>
                  ),
                )}
              </div>
            )}
            {note && <p className="muted pad">{note}</p>}
          </div>
        )}

        {tab === "favorites" && (
          <Wordbook
            favorites={favorites}
            script={script}
            onStatus={setStatus}
            onOpenEntry={(id) => {
              setTab("search");
              void openEntry(id);
            }}
          />
        )}

        {tab === "packs" && (
          <section className="packs pad">
            <AddEntry
              onStatus={setStatus}
              onSaved={() => {
                void api.packs().then(setPacks);
              }}
            />
            <h2>Gói từ file</h2>
            <p>
              Bổ sung từ điển bằng file JSON / CSV / .hydict trên máy (USB). Không cần mạng, không cần cài lại app.
              Gói <b>Anh–Việt (tự động hoá)</b> đã nằm trong lõi: tra PLC, VFD, cảm biến, ISA tag…
            </p>
            <div className="toolbar">
              <button type="button" className="primary" onClick={() => void onImport()}>
                <Icon name="filePlus" />
                Thêm gói…
              </button>
              <button type="button" onClick={() => void onScan()}>
                <Icon name="scan" />
                Quét thư mục packs
              </button>
              <button type="button" onClick={() => void onTemplate("json")}>
                <Icon name="braces" />
                Mẫu JSON…
              </button>
              <button type="button" onClick={() => void onTemplate("csv")}>
                <Icon name="table" />
                Mẫu CSV…
              </button>
            </div>
            <p className="muted">
              Mẫu JSON là một gói nhập được, kèm giải thích từng trường trong <b>_huong_dan</b> (app bỏ qua khi nhập).
              Mẫu CSV có cột simplified, traditional, pinyin, hsk, senses. Nhiều nghĩa cách nhau bằng dấu |. CSV không
              có ví dụ.
            </p>
            <table>
              <thead>
                <tr>
                  <th>Tên</th>
                  <th>Mục từ</th>
                  <th>Ưu tiên</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {packs.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <b>{p.name}</b>
                      <div className="muted">{p.id}</div>
                    </td>
                    <td>{p.entryCount}</td>
                    <td>{p.priority}</td>
                    <td className="row-actions">
                      <label>
                        <input
                          type="checkbox"
                          checked={p.enabled}
                          disabled={p.id === "core"}
                          onChange={(e) =>
                            void api.setPackEnabled(p.id, e.target.checked).then(() => api.packs().then(setPacks))
                          }
                        />{" "}
                        Bật
                      </label>
                      <button type="button" onClick={() => void onExport(p.id)}>
                        <Icon name="upload" />
                        Xuất
                      </button>
                      {p.id !== "core" && p.id !== "en-vi" && p.id !== "zh-auto" && (
                        <button
                          type="button"
                          onClick={() =>
                            void api.removePack(p.id).then(async () => {
                              setPacks(await api.packs());
                              showStatus("Đã gỡ gói.");
                            })
                          }
                        >
                          <Icon name="trash" />
                          Gỡ
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}

        {tab === "settings" && (
          <section className="settings-page">
            <h2>Cài đặt</h2>
            <label>
              Chữ Hán hiển thị{" "}
              <select value={script} onChange={(e) => void savePref("script", e.target.value)}>
                <option value="hans">Giản thể</option>
                <option value="hant">Phồn thể</option>
              </select>
            </label>
            <div className="shortcut-row">
              <span>Phím chụp màn hình</span>
              <strong>{recordingShortcut ? "Nhấn tổ hợp phím…" : captureShortcut || "Đang tắt"}</strong>
              <button type="button" onClick={() => setRecordingShortcut(true)}>
                <Icon name="keyboard" />
                Đặt phím
              </button>
              <button type="button" onClick={() => void applyShortcut(DEFAULT_CAPTURE_SHORTCUT)}>
                <Icon name="rotate" />
                Mặc định
              </button>
              <button type="button" onClick={() => void applyShortcut("")}>
                <Icon name="power" />
                Tắt
              </button>
            </div>
            <p className="muted">
              Lõi: {info?.coreName} (phiên bản {info?.coreVersion}). Cài bản app mới sẽ tự cập nhật lõi, giữ gói user /
              lịch sử / sổ từ / nghĩa đã sửa.
            </p>
            <p className="muted">Thư mục dữ liệu: {info?.dataDir}</p>
            <p>
              Neural: {hasNeural ? "đã có model offline (pivot qua tiếng Anh)." : "chưa có model — chạy data/scripts/download_mt_models.ps1"}
            </p>
            <div className="toolbar">
              <button type="button" onClick={() => void api.openDataDir()}>
                <Icon name="folder" />
                Mở thư mục dữ liệu
              </button>
              <button
                type="button"
                onClick={async () => {
                  await api.clearHistory();
                  setHistory([]);
                  showStatus("Đã xóa lịch sử.");
                }}
              >
                <Icon name="trash" />
                Xóa lịch sử
              </button>
              <button
                type="button"
                onClick={async () => {
                  await api.clearFavorites();
                  setFavorites([]);
                  showStatus("Đã xóa sổ từ.");
                }}
              >
                <Icon name="trash" />
                Xóa sổ từ
              </button>
            </div>
          </section>
        )}

        {status && (
          <div className="toast" onClick={() => showStatus(null)}>
            {shotPreview && <img className="toast-shot" src={shotPreview} alt="" />}
            <span>{status}</span>
          </div>
        )}
      </main>

      {ink && (
        <InkPad
          onClose={() => setInk(false)}
          onPick={(ch) => {
            const { next, caret } = spliceQuery(ch);
            stageQuery(next, caret);
            void runSearch(next);
            setInk(false);
          }}
        />
      )}
    </div>
    </div>
  );
}

export default App;
