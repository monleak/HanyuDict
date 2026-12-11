import { useEffect, useState } from "react";
import { api } from "../lib/api";
import { prepareReview, REVIEW_MODES } from "../lib/review";
import type { ReviewDir, ReviewMode, ReviewStats, SearchHit } from "../lib/types";
import { isLatinHead } from "../lib/types";
import FlashCards from "./FlashCards";
import MatchReview from "./MatchReview";
import PinyinReview from "./PinyinReview";
import QuizReview from "./QuizReview";
import type { ReviewSessionProps } from "./ReviewChrome";
import ScrambleReview from "./ScrambleReview";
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
  const [mode, setMode] = useState<ReviewMode>("flash");
  const [run, setRun] = useState<{ mode: ReviewMode; cards: SearchHit[] } | null>(null);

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
      let cards = await api.reviewQueue(dueOnly);
      if (!dueOnly && cards.length === 0 && favorites.length > 0) cards = favorites;
      if (cards.length === 0) {
        onStatus(
          favorites.length > 0
            ? "Không có thẻ đến hạn. Bỏ chọn «Chỉ thẻ đến hạn» để ôn tất cả."
            : "Chưa lưu từ nào.",
        );
        return;
      }
      const ready = prepareReview(cards, mode, script, dir);
      if (ready.reason) {
        onStatus(ready.reason);
        return;
      }
      if (ready.skipped > 0) {
        onStatus(
          mode === "pinyin"
            ? dir === "vi-zh"
              ? `Bỏ ${ready.skipped} từ không có chữ Hán.`
              : `Bỏ ${ready.skipped} từ không có pinyin.`
            : `Bỏ ${ready.skipped} từ không đủ 2 chữ Hán.`,
        );
      }
      setRun({ mode, cards: ready.cards });
    } catch (e) {
      onStatus(String(e));
    }
  }

  if (run) {
    const props: ReviewSessionProps = {
      cards: run.cards,
      script,
      direction: dir,
      onGrade: (id, grade) => api.gradeReview(id, grade),
      onExit: () => {
        setRun(null);
        void refreshStats();
      },
      onOpenEntry: (id) => {
        setRun(null);
        onOpenEntry(id);
      },
    };
    if (run.mode === "quiz") return <QuizReview {...props} />;
    if (run.mode === "pinyin") return <PinyinReview {...props} />;
    if (run.mode === "match") return <MatchReview {...props} />;
    if (run.mode === "scramble") return <ScrambleReview {...props} />;
    return <FlashCards {...props} />;
  }

  return (
    <section className="wordbook">
      <header className="toolbar">
        <div className="seg wordbook-modes" role="group" aria-label="Dạng ôn">
          {REVIEW_MODES.map((item) => (
            <button key={item.id} type="button" aria-pressed={mode === item.id} onClick={() => setMode(item.id)}>
              {item.label}
            </button>
          ))}
        </div>
        <span className="muted">
          {favorites.length} từ
          {favorites.length === 0
            ? ""
            : dueOnly
              ? stats.due > 0
                ? ` · ${stats.due} đến hạn`
                : " · không có thẻ đến hạn"
              : " · ôn tất cả"}
        </span>
        <label className="flash-check">
          <input type="checkbox" checked={dueOnly} onChange={(e) => setDueOnly(e.target.checked)} />
          Chỉ thẻ đến hạn
        </label>
        <div className="seg" role="group" aria-label="Chiều ôn">
          <button type="button" aria-pressed={dir === "zh-vi"} onClick={() => setDir("zh-vi")}>
            Từ <Icon name="arrowRight" /> Nghĩa
          </button>
          <button type="button" aria-pressed={dir === "vi-zh"} onClick={() => setDir("vi-zh")}>
            Nghĩa <Icon name="arrowRight" /> Từ
          </button>
        </div>
        <button type="button" className="primary" disabled={favorites.length === 0} onClick={() => void start()}>
          <Icon name="play" />
          Ôn tập
        </button>
      </header>
      <div className="list">
        {favorites.length === 0 && (
          <p className="muted pad">
            Chưa lưu từ nào. Khi tra từ, bấm «Lưu vào sổ từ». Gói bạn tự thêm có nút «Vào sổ từ» trong Gói dữ liệu.
          </p>
        )}
        {favorites.map((h) => (
          <button key={h.id} className={isLatinHead(h.simplified) ? "hit latin" : "hit"} type="button" onClick={() => onOpenEntry(h.id)}>
            <b>{script === "hant" ? h.traditional || h.simplified : h.simplified}</b>
            <i>{h.pinyin}</i>
            {h.hsk ? <em>HSK {h.hsk}</em> : h.packId === "en-vi" ? <em>EN–VI</em> : h.packId === "zh-auto" ? <em>TĐH</em> : null}
            <span>{h.gloss}</span>
          </button>
        ))}
      </div>
    </section>
  );
}
