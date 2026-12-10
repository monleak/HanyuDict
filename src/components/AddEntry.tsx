import { useState, type FormEvent } from "react";
import { api } from "../lib/api";
import Icon from "./Icon";

type ExampleDraft = { zh: string; vi: string };

type Props = {
  onStatus: (msg: string) => void;
  onSaved: () => void;
};

const emptyExample = (): ExampleDraft => ({ zh: "", vi: "" });

export default function AddEntry({ onStatus, onSaved }: Props) {
  const [simplified, setSimplified] = useState("");
  const [traditional, setTraditional] = useState("");
  const [pinyin, setPinyin] = useState("");
  const [hsk, setHsk] = useState("");
  const [sensesText, setSensesText] = useState("");
  const [examples, setExamples] = useState<ExampleDraft[]>([emptyExample()]);
  const [busy, setBusy] = useState(false);

  function reset() {
    setSimplified("");
    setTraditional("");
    setPinyin("");
    setHsk("");
    setSensesText("");
    setExamples([emptyExample()]);
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const senses = sensesText
      .split(/\n|\|/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (!simplified.trim()) {
      onStatus("Thiếu chữ giản thể.");
      return;
    }
    if (senses.length === 0) {
      onStatus("Cần ít nhất một nghĩa tiếng Việt.");
      return;
    }
    setBusy(true);
    try {
      const result = await api.addEntry({
        simplified: simplified.trim(),
        traditional: traditional.trim() || null,
        pinyin: pinyin.trim() || null,
        hsk: hsk ? Number(hsk) : null,
        senses,
        examples: examples
          .map((ex) => ({ zh: ex.zh.trim() || null, vi: ex.vi.trim() || null }))
          .filter((ex) => ex.zh || ex.vi),
      });
      const head = simplified.trim();
      onStatus(result.updated ? `Đã cập nhật 「${head}」 trong gói Từ tự thêm.` : `Đã thêm 「${head}」 vào gói Từ tự thêm.`);
      onSaved();
      reset();
    } catch (err) {
      onStatus(String(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="entry-form" onSubmit={(e) => void onSubmit(e)}>
      <h2>Thêm một từ</h2>
      <p className="muted">
        Lưu vào gói <b>Từ tự thêm</b> (user-words), tra được ngay và xuất được như gói khác. Cùng chữ và cùng
        pinyin trong gói này thì nghĩa và ví dụ được cập nhật. Khi đủ từ, bấm «Vào sổ từ» để đưa cả gói vào sổ từ.
      </p>
      <label>
        Chữ giản thể
        <input value={simplified} onChange={(e) => setSimplified(e.target.value)} placeholder="汉语" required />
      </label>
      <label>
        Phồn thể
        <input value={traditional} onChange={(e) => setTraditional(e.target.value)} placeholder="漢語" />
      </label>
      <label>
        Pinyin
        <input value={pinyin} onChange={(e) => setPinyin(e.target.value)} placeholder="hàn yǔ" />
      </label>
      <label>
        HSK
        <select value={hsk} onChange={(e) => setHsk(e.target.value)}>
          <option value="">Không đặt</option>
          {Array.from({ length: 9 }, (_, i) => i + 1).map((n) => (
            <option key={n} value={n}>
              HSK {n}
            </option>
          ))}
        </select>
      </label>
      <label className="wide">
        Nghĩa tiếng Việt (mỗi dòng một nghĩa)
        <textarea
          value={sensesText}
          onChange={(e) => setSensesText(e.target.value)}
          placeholder={"tiếng Hán\ntiếng Trung"}
          required
        />
      </label>
      <div className="wide">
        <span className="field-label">Ví dụ</span>
        {examples.map((ex, i) => (
          <div className="example-row" key={i}>
            <input
              value={ex.zh}
              onChange={(e) =>
                setExamples(examples.map((row, j) => (j === i ? { ...row, zh: e.target.value } : row)))
              }
              placeholder="我在学习汉语。"
            />
            <input
              value={ex.vi}
              onChange={(e) =>
                setExamples(examples.map((row, j) => (j === i ? { ...row, vi: e.target.value } : row)))
              }
              placeholder="Tôi đang học tiếng Trung."
            />
            <button
              type="button"
              className="icon-btn ghost"
              aria-label="Xóa ví dụ"
              title="Xóa ví dụ"
              onClick={() => setExamples(examples.length === 1 ? [emptyExample()] : examples.filter((_, j) => j !== i))}
            >
              <Icon name="trash" />
            </button>
          </div>
        ))}
        <button type="button" className="ghost" onClick={() => setExamples([...examples, emptyExample()])}>
          <Icon name="plus" />
          Thêm ví dụ
        </button>
      </div>
      <div className="wide">
        <button type="submit" className="primary" disabled={busy}>
          <Icon name="plus" />
          {busy ? "Đang lưu…" : "Thêm từ"}
        </button>
      </div>
    </form>
  );
}
