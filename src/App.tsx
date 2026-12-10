import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getVersion } from "@tauri-apps/api/app";
import { listen } from "@tauri-apps/api/event";
import { ask, open, save } from "@tauri-apps/plugin-dialog";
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
import Icon from "./components/Icon";
import InkPad from "./components/InkPad";
import PacksScreen from "./components/PacksScreen";
import SearchScreen from "./components/SearchScreen";
import SettingsScreen from "./components/SettingsScreen";
import TitleBar from "./components/TitleBar";
import TranslateScreen from "./components/TranslateScreen";
import Wordbook from "./components/Wordbook";
import "./index.css";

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
  const [neuralCut, setNeuralCut] = useState(false);
  const [segments, setSegments] = useState<TranslateSegment[]>([]);
  const [dir, setDir] = useState<TranslateDir>("zh-vi");
  const [note, setNote] = useState("");
  const [script, setScript] = useState<"hans" | "hant">("hans");
  const [info, setInfo] = useState<AppInfo | null>(null);
  const [appVersion, setAppVersion] = useState("");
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
  const translateGen = useRef(0);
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
    void getVersion()
      .then(setAppVersion)
      .catch(() => setAppVersion(""));
  }, []);

  useEffect(() => {
    if (!status) return;
    const timerId = window.setTimeout(() => showStatus(null), 6000);
    return () => window.clearTimeout(timerId);
  }, [status]);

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
      return d;
    } catch (e) {
      showStatus(String(e));
      return null;
    }
  }

  async function focusEntry(id: number) {
    setTab("search");
    const detail = await openEntry(id);
    if (!detail) return;
    const head = scriptRef.current === "hant" ? detail.traditional || detail.simplified : detail.simplified;
    setQuery(head);
    await runSearch(head);
  }

  async function refreshLibrary() {
    setPacks(await api.packs());
    setInfo(await api.appInfo());
  }

  function clearTranslation() {
    translateGen.current += 1;
    setDst("");
    setNote("");
    setSegments([]);
    setNeuralText("");
    setNeuralCut(false);
    setNeuralBusy(false);
  }

  async function confirmAction(message: string, okLabel: string) {
    return ask(message, { title: "HanyuDict", kind: "warning", okLabel, cancelLabel: "Hủy" });
  }

  async function addPackToWordbook(pack: PackInfo) {
    if (pack.entryCount <= 0) {
      showStatus("Gói này chưa có từ.");
      return;
    }
    const n = pack.entryCount.toLocaleString("vi-VN");
    if (!(await confirmAction(`Thêm ${n} từ của gói «${pack.name}» vào sổ từ? Từ đã có sẵn sẽ được giữ.`, "Thêm"))) {
      return;
    }
    try {
      const report = await api.favoritePack(pack.id);
      setFavorites(await api.favorites());
      if (entry && entry.packId === pack.id) setEntry({ ...entry, favorite: true });
      showStatus(
        report.added === 0
          ? "Mọi từ của gói này đã có trong sổ từ."
          : `Đã thêm ${report.added.toLocaleString("vi-VN")} từ vào sổ từ.`,
      );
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
      await refreshLibrary();
    } catch (e) {
      showStatus(String(e));
    }
  }

  async function onScan() {
    try {
      const reports = await api.scanPacks();
      const added = reports.reduce((n, r) => n + r.added, 0);
      showStatus(reports.length ? `Quét xong: ${reports.length} file, thêm ${added} từ.` : "Thư mục packs trống.");
      await refreshLibrary();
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
    try {
      await api.exportPack(id, path);
      showStatus("Đã xuất gói.");
    } catch (e) {
      showStatus(String(e));
    }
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

  function chooseDirection(next: TranslateDir) {
    setDir(next);
    clearTranslation();
  }

  async function doTranslate() {
    const gen = ++translateGen.current;
    try {
      const r = await api.translate(src, dir);
      if (gen !== translateGen.current) return;
      setDst(r.text);
      setNote(r.note);
      setSegments(r.segments || []);
      setNeuralText("");
      setNeuralCut(false);
      if (hasNeural && src.trim()) {
        setNeuralBusy(true);
        const n = await neuralTranslate(src, dir);
        if (gen !== translateGen.current) return;
        setNeuralText(n?.text || "");
        setNeuralCut(Boolean(n?.truncated && n.text));
        setNeuralBusy(false);
      }
    } catch (e) {
      if (gen !== translateGen.current) return;
      showStatus(String(e));
      setNeuralBusy(false);
    }
  }

  async function savePref(key: string, value: string) {
    await api.setSetting(key, value);
    if (key === "script" && (value === "hans" || value === "hant")) setScript(value);
  }

  async function clearHistory() {
    if (!(await confirmAction("Xóa hết lịch sử tra?", "Xóa"))) return;
    await api.clearHistory();
    setHistory([]);
    showStatus("Đã xóa lịch sử.");
  }

  async function clearWordbook() {
    if (!(await confirmAction("Xóa hết sổ từ và lịch ôn?", "Xóa"))) return;
    await api.clearFavorites();
    setFavorites([]);
    if (entry?.favorite) setEntry({ ...entry, favorite: false });
    showStatus("Đã xóa sổ từ.");
  }

  async function removePack(pack: PackInfo) {
    if (!(await confirmAction(`Gỡ gói ${pack.name}? Mục trong gói sẽ không còn khi tra.`, "Gỡ"))) return;
    try {
      await api.removePack(pack.id);
      await refreshLibrary();
      showStatus("Đã gỡ gói.");
    } catch (e) {
      showStatus(String(e));
    }
  }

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
              : "Lần đầu sau cập nhật lõi chỉ mất vài giây."}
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
          {appVersion ? <span>Phiên bản {appVersion}</span> : null}
        </div>
      </nav>

      <main className="main">
        {tab === "search" && (
          <SearchScreen
            query={query}
            hits={hits}
            entry={entry}
            script={script}
            history={history}
            booting={booting}
            captureShortcut={captureShortcut}
            searchRef={searchRef}
            onQuery={onQuery}
            onRememberCaret={rememberCaret}
            onOpenEntry={(id) => void openEntry(id)}
            onInk={() => setInk(true)}
            onCapture={() => void onCapture()}
            onPaste={() => void pasteClipboard()}
            onFav={() => void onFav()}
            onGlossUpdated={(next) => void onGlossUpdated(next)}
            onStatus={showStatus}
            onClearHistory={() => void clearHistory()}
          />
        )}

        {tab === "translate" && (
          <TranslateScreen
            dir={dir}
            src={src}
            dst={dst}
            note={note}
            segments={segments}
            hasNeural={hasNeural}
            neuralBusy={neuralBusy}
            neuralText={neuralText}
            neuralCut={neuralCut}
            onSrc={setSrc}
            onDirection={chooseDirection}
            onTranslate={() => void doTranslate()}
            onOpenEntry={(id) => void focusEntry(id)}
          />
        )}

        {tab === "favorites" && (
          <Wordbook
            favorites={favorites}
            packs={packs}
            script={script}
            onStatus={setStatus}
            onAddPack={addPackToWordbook}
            onOpenEntry={(id) => {
              void focusEntry(id);
            }}
          />
        )}

        {tab === "packs" && (
          <PacksScreen
            packs={packs}
            onImport={() => void onImport()}
            onScan={() => void onScan()}
            onTemplate={(kind) => void onTemplate(kind)}
            onExport={(id) => void onExport(id)}
            onToggle={(id, enabled) => void api.setPackEnabled(id, enabled).then(() => refreshLibrary())}
            onRemove={(pack) => void removePack(pack)}
            onAddToWordbook={addPackToWordbook}
            onStatus={setStatus}
            onSaved={() => {
              void refreshLibrary();
            }}
          />
        )}

        {tab === "settings" && (
          <SettingsScreen
            script={script}
            info={info}
            appVersion={appVersion}
            hasNeural={hasNeural}
            recordingShortcut={recordingShortcut}
            captureShortcut={captureShortcut}
            onScript={(value) => void savePref("script", value)}
            onRecord={() => setRecordingShortcut(true)}
            onDefaultShortcut={() => void applyShortcut(DEFAULT_CAPTURE_SHORTCUT)}
            onDisableShortcut={() => void applyShortcut("")}
            onClearHistory={() => void clearHistory()}
            onClearFavorites={() => void clearWordbook()}
          />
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
