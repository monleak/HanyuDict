import { useEffect, useState } from "react";
import { api } from "../lib/api";
import type { ReviewDir, ReviewStats, SearchHit } from "../lib/types";
import { isLatinHead } from "../lib/types";
import FlashCards from "./FlashCards";
import Icon from "./Icon";

type Props = {
  favorites: SearchHit[];
  script: "hans" | "hant";
  onOpenEntry: (id: number) => void;
  onStatus: (msg: string) => void;
};

export default function Wordbook({ favorites, script, onOpenEntry, onStatus }: Props) {
  const [stats, setStats] = useState<ReviewStats>({ total: favorites.length, due: favorites.length });
  const [dueOnly, setDueOnly] = useState(true);
  const [dir, setDir] = useState<ReviewDir>("zh-vi");
  const [queue, setQueue] = useState<SearchHit[] | null>(null);

  async function refreshStats() {
    try {
      setStats(await api.reviewStats());
    } catch {
      setStats({ total: favorites.length, due: favorites.length });
    }
  }

  useEffect(() => {
    void refreshStats();
  }, [favorites]);

  async function start() {
    try {
      const cards = await api.reviewQueue(dueOnly);
      if (cards.length === 0) {
        onStatus(
          dueOnly && favorites.length > 0
            ? "Không có thẻ đến hạn. Bỏ chọn «Chỉ thẻ đến hạn» để ôn tất cả."
            : "Chưa lưu từ nào.",
        );
        return;
      }
      setQueue(cards);
    } catch (e) {
      onStatus(String(e));
    }
  }

  if (queue) {
    return (
      <FlashCards
        cards={queue}
        script={script}
        direction={dir}
        onGrade={(id, grade) => api.gradeReview(id, grade)}
        onExit={() => {
          setQueue(null);
          void refreshStats();
        }}
        onOpenEntry={(id) => {
          setQueue(null);
          onOpenEntry(id);
        }}
      />
    );
  }

  return (
    <section className="wordbook">
      <header className="toolbar">
        <span className="muted">
          {favorites.length} từ
          {stats.due > 0
            ? ` · ${stats.due} đến hạn`
            : favorites.length > 0
              ? " · không có thẻ đến hạn"
              : ""}
        </span>
        <label className="flash-check">
          <input type="checkbox" checked={dueOnly} onChange={(e) => setDueOnly(e.target.checked)} />
          Chỉ thẻ đến hạn
        </label>
        <div className="seg" role="group" aria-label="Chiều ôn">
          <button type="button" aria-pressed={dir === "zh-vi"} onClick={() => setDir("zh-vi")}>
            Hán <Icon name="arrowRight" /> Việt
          </button>
          <button type="button" aria-pressed={dir === "vi-zh"} onClick={() => setDir("vi-zh")}>
            Việt <Icon name="arrowRight" /> Hán
          </button>
        </div>
        <button type="button" className="primary" disabled={favorites.length === 0} onClick={() => void start()}>
          <Icon name="play" />
          Ôn tập
        </button>
      </header>
      <div className="list">
        {favorites.length === 0 && (
          <p className="muted pad">Chưa lưu từ nào. Khi tra từ, bấm «Lưu vào sổ từ» rồi ôn flash card tại đây.</p>
        )}
        {favorites.map((h) => (
          <button key={h.id} className={isLatinHead(h.simplified) ? "hit latin" : "hit"} type="button" onClick={() => onOpenEntry(h.id)}>
            <b>{script === "hant" ? h.traditional || h.simplified : h.simplified}</b>
            <i>{h.pinyin}</i>
            {h.hsk ? <em>HSK {h.hsk}</em> : h.packId === "en-vi" ? <em>EN–VI</em> : null}
            <span>{h.gloss}</span>
          </button>
        ))}
      </div>
    </section>
  );
}
