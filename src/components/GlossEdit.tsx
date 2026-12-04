import { createContext, useContext, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { api } from "../lib/api";
import type { EntryDetail } from "../lib/types";
import Icon from "./Icon";

type Session = {
  entry: EntryDetail;
  editing: boolean;
  lines: string[];
  busy: boolean;
  setLines: (lines: string[]) => void;
  begin: () => void;
  cancel: () => void;
  save: (event: FormEvent) => void;
  restore: () => void;
  addLine: () => void;
};

const GlossCtx = createContext<Session | null>(null);

function useGloss() {
  const ctx = useContext(GlossCtx);
  if (!ctx) throw new Error("Thiếu GlossSession");
  return ctx;
}

type SessionProps = {
  entry: EntryDetail;
  onUpdated: (entry: EntryDetail) => void;
  onStatus: (msg: string) => void;
  children: ReactNode;
};

export function GlossSession({ entry, onUpdated, onStatus, children }: SessionProps) {
  const [editing, setEditing] = useState(false);
  const [lines, setLines] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setEditing(false);
    setLines([]);
    setBusy(false);
  }, [entry.id]);

  function begin() {
    const current = entry.senses.map((sense) => sense.glossVi);
    setLines(current.length > 0 ? current : [""]);
    setEditing(true);
  }

  function cancel() {
    setEditing(false);
  }

  function addLine() {
    setLines((prev) => (prev.length >= 12 ? prev : [...prev, ""]));
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    const senses = lines.map((line) => line.trim()).filter(Boolean);
    if (senses.length === 0) {
      onStatus("Cần ít nhất một nghĩa.");
      return;
    }
    setBusy(true);
    try {
      const next = await api.setGloss(entry.id, senses);
      onUpdated(next);
      setEditing(false);
      onStatus(
        next.glossCorrected
          ? "Đã lưu nghĩa sửa. Nghĩa gốc vẫn hiện bên dưới."
          : "Nghĩa trùng bản gốc nên bản sửa đã được bỏ.",
      );
    } catch (err) {
      onStatus(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function restore() {
    setBusy(true);
    try {
      const next = await api.clearGloss(entry.id);
      onUpdated(next);
      setEditing(false);
      onStatus("Đã khôi phục nghĩa gốc.");
    } catch (err) {
      onStatus(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <GlossCtx.Provider
      value={{ entry, editing, lines, busy, setLines, begin, cancel, save, restore, addLine }}
    >
      {children}
    </GlossCtx.Provider>
  );
}

export function OpenSenses() {
  const { entry, editing, lines, busy, setLines, save, cancel, addLine } = useGloss();
  const showOrigin = (editing || entry.glossCorrected) && entry.originalSenses.length > 0;
  return (
    <>
      {editing ? (
        <form className="gloss-edit" onSubmit={(event) => void save(event)}>
          <span className="field-label">Nghĩa sửa</span>
          {lines.map((line, i) => (
            <div className="gloss-line" key={i}>
              <input
                value={line}
                aria-label={`Nghĩa ${i + 1}`}
                onChange={(event) => setLines(lines.map((row, j) => (j === i ? event.target.value : row)))}
              />
              {lines.length > 1 && (
                <button
                  type="button"
                  className="icon-btn"
                  aria-label={`Bỏ nghĩa ${i + 1}`}
                  onClick={() => setLines(lines.filter((_, j) => j !== i))}
                >
                  <Icon name="minus" />
                </button>
              )}
            </div>
          ))}
          <div className="gloss-actions">
            <button type="button" onClick={addLine} disabled={busy || lines.length >= 12}>
              <Icon name="plus" />
              Thêm nghĩa
            </button>
            <button type="submit" className="primary" disabled={busy}>
              <Icon name="check" />
              Lưu
            </button>
            <button type="button" onClick={cancel} disabled={busy}>
              Hủy
            </button>
          </div>
        </form>
      ) : (
        <ol className="senses">
          {entry.senses.map((sense, i) => (
            <li key={i}>{sense.glossVi}</li>
          ))}
        </ol>
      )}
      {showOrigin && (
        <div className="gloss-origin">
          <h3>Nghĩa gốc</h3>
          <ol className="senses">
            {entry.originalSenses.map((sense, i) => (
              <li key={i}>{sense.glossVi}</li>
            ))}
          </ol>
        </div>
      )}
    </>
  );
}

export function GlossActions({ children }: { children: ReactNode }) {
  const { entry, editing, busy, begin, restore } = useGloss();
  if (editing) return null;
  return (
    <div className="detail-actions">
      {children}
      <button type="button" onClick={begin} disabled={busy}>
        <Icon name="pen" />
        Sửa nghĩa
      </button>
      {entry.glossCorrected && (
        <button type="button" onClick={() => void restore()} disabled={busy}>
          <Icon name="rotate" />
          Khôi phục gốc
        </button>
      )}
    </div>
  );
}
