import type { TranslateDir, TranslateSegment } from "../lib/types";
import Icon from "./Icon";

type Props = {
  dir: TranslateDir;
  src: string;
  dst: string;
  note: string;
  segments: TranslateSegment[];
  hasNeural: boolean;
  neuralBusy: boolean;
  neuralText: string;
  neuralCut: boolean;
  onSrc: (value: string) => void;
  onDirection: (dir: TranslateDir) => void;
  onTranslate: () => void;
  onOpenEntry: (id: number) => void;
};

export default function TranslateScreen({
  dir,
  src,
  dst,
  note,
  segments,
  hasNeural,
  neuralBusy,
  neuralText,
  neuralCut,
  onSrc,
  onDirection,
  onTranslate,
  onOpenEntry,
}: Props) {
  return (
    <div className="translate">
      <div className="toolbar">
        <div className="seg" role="group" aria-label="Chiều dịch">
          <button type="button" aria-pressed={dir === "zh-vi"} onClick={() => onDirection("zh-vi")}>
            Trung <Icon name="arrowRight" /> Việt
          </button>
          <button type="button" aria-pressed={dir === "vi-zh"} onClick={() => onDirection("vi-zh")}>
            Việt <Icon name="arrowRight" /> Trung
          </button>
          <button type="button" aria-pressed={dir === "en-vi"} onClick={() => onDirection("en-vi")}>
            Anh <Icon name="arrowRight" /> Việt
          </button>
          <button type="button" aria-pressed={dir === "vi-en"} onClick={() => onDirection("vi-en")}>
            Việt <Icon name="arrowRight" /> Anh
          </button>
        </div>
        <button type="button" className="primary push" onClick={onTranslate}>
          <Icon name="swap" />
          Dịch
        </button>
      </div>
      <div className="cols">
        <textarea value={src} onChange={(e) => onSrc(e.target.value)} placeholder="Dán đoạn văn…" />
        <textarea value={dst} readOnly placeholder="Bản dịch từ điển…" />
      </div>
      {(hasNeural || neuralBusy || neuralText) && (
        <div className="neural-box">
          <strong>Neural {hasNeural ? "(offline, qua tiếng Anh)" : ""}</strong>
          <p>{neuralBusy ? "Đang dịch neural lần đầu có thể chậm…" : neuralText || "Chưa có bản dịch neural."}</p>
          {neuralCut ? <p className="muted">Đoạn dài hơn 800 ký tự. Bản neural chỉ dịch phần đầu.</p> : null}
        </div>
      )}
      {segments.length > 0 && (
        <div className="seg-row">
          <p className="muted">Bấm từ nguồn để tra:</p>
          {segments.map((s, i) =>
            s.entryId ? (
              <button key={i} type="button" className="chip click" title={s.dst} onClick={() => onOpenEntry(s.entryId!)}>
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
  );
}
