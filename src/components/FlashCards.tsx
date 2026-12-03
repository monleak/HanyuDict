import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ReviewDir, SearchHit } from "../lib/types";
import { isLatinHead } from "../lib/types";
import Icon from "./Icon";

type Grade = 1 | 2 | 3;

type Props = {
  cards: SearchHit[];
  script: "hans" | "hant";
  direction: ReviewDir;
  onGrade: (id: number, grade: Grade) => Promise<void>;
  onExit: () => void;
  onOpenEntry: (id: number) => void;
};

function shuffle<T>(items: T[]): T[] {
  const next = [...items];
  for (let i = next.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [next[i], next[j]] = [next[j], next[i]];
  }
  return next;
}

function hanziOf(card: SearchHit, script: "hans" | "hant") {
  return script === "hant" ? card.traditional || card.simplified : card.simplified;
}

export default function FlashCards({ cards, script, direction, onGrade, onExit, onOpenEntry }: Props) {
  const [queue, setQueue] = useState(() => shuffle(cards));
  const [flipped, setFlipped] = useState(false);
  const [showPinyin, setShowPinyin] = useState(false);
  const [busy, setBusy] = useState(false);
  const [again, setAgain] = useState(0);
  const [hard, setHard] = useState(0);
  const [good, setGood] = useState(0);
  const [done, setDone] = useState(false);
  const busyRef = useRef(false);

  const total = cards.length;
  const card = queue[0];
  const remaining = queue.length;
  const progress = total === 0 ? 0 : Math.round(((total - remaining) / total) * 100);

  const front = useMemo(() => {
    if (!card) return { title: "", sub: "" };
    if (direction === "zh-vi") {
      return { title: hanziOf(card, script), sub: showPinyin ? card.pinyin || "" : "" };
    }
    return { title: card.gloss, sub: "" };
  }, [card, direction, script, showPinyin]);

  const grade = useCallback(
    async (g: Grade) => {
      if (!card || busyRef.current || !flipped) return;
      busyRef.current = true;
      setBusy(true);
      try {
        await onGrade(card.id, g);
      } catch {
        /* keep going; SRS write is best-effort for the session */
      }
      if (g === 1) setAgain((n) => n + 1);
      if (g === 2) setHard((n) => n + 1);
      if (g === 3) setGood((n) => n + 1);

      setQueue((q) => {
        const [, ...rest] = q;
        if (g === 1) {
          const insertAt = Math.min(rest.length, 2);
          const next = [...rest];
          next.splice(insertAt, 0, card);
          return next;
        }
        return rest;
      });
      setFlipped(false);
      busyRef.current = false;
      setBusy(false);
    },
    [card, flipped, onGrade],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === "Escape") {
        e.preventDefault();
        onExit();
        return;
      }
      if (done) return;
      if (e.key === " " || e.key === "Enter") {
        e.preventDefault();
        setFlipped((v) => !v);
        return;
      }
      if (!flipped || busy) return;
      if (e.key === "1") void grade(1);
      if (e.key === "2") void grade(2);
      if (e.key === "3") void grade(3);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy, done, flipped, grade, onExit]);

  useEffect(() => {
    if (queue.length === 0 && cards.length > 0) setDone(true);
  }, [queue.length, cards.length]);

  if (done || !card) {
    return (
      <section className="flash">
        <header className="toolbar">
          <strong>Đã ôn xong</strong>
          <button type="button" className="push" onClick={onExit}>
            <Icon name="book" />
            Về sổ từ
          </button>
        </header>
        <div className="flash-summary">
          <p className="flash-summary-hero">{total} thẻ</p>
          <ul>
            <li>
              <b>{good}</b> nhớ rõ
            </li>
            <li>
              <b>{hard}</b> tạm nhớ
            </li>
            <li>
              <b>{again}</b> chưa nhớ
            </li>
          </ul>
          <div className="flash-actions">
            <button
              type="button"
              className="ghost"
              onClick={() => {
                setQueue(shuffle(cards));
                setAgain(0);
                setHard(0);
                setGood(0);
                setDone(false);
                setFlipped(false);
              }}
            >
              <Icon name="rotate" />
              Ôn lại từ đầu
            </button>
            <button type="button" className="primary" onClick={onExit}>
              <Icon name="book" />
              Về sổ từ
            </button>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="flash">
      <header className="toolbar">
        <span className="muted">
          {total - remaining + 1}/{total}
          {direction === "zh-vi" ? " · Hán → Việt" : " · Việt → Hán"}
        </span>
        {direction === "zh-vi" && (
          <label className="flash-check">
            <input type="checkbox" checked={showPinyin} onChange={(e) => setShowPinyin(e.target.checked)} />
            Hiện pinyin mặt trước
          </label>
        )}
        <button type="button" className="push" onClick={onExit}>
          <Icon name="x" />
          Thoát
        </button>
      </header>
      <div className="flash-bar" aria-hidden>
        <span style={{ width: `${progress}%` }} />
      </div>
      <div className="flash-stage">
        <div
          className={`flash-scene ${flipped ? "is-flipped" : ""}`}
          role="button"
          tabIndex={0}
          onClick={() => setFlipped((v) => !v)}
          aria-label={flipped ? "Úp thẻ" : "Lật thẻ"}
        >
          <div className="flash-card">
            <div className="flash-face flash-front">
              <span className={direction === "zh-vi" ? (isLatinHead(front.title) ? "flash-hanzi latin" : "flash-hanzi") : "flash-gloss"}>{front.title}</span>
              {front.sub ? <span className="flash-py">{front.sub}</span> : null}
              <small>Bấm thẻ hoặc phím Cách để lật</small>
            </div>
            <div className="flash-face flash-back">
              <span className={isLatinHead(hanziOf(card, script)) ? "flash-hanzi latin" : "flash-hanzi"}>{hanziOf(card, script)}</span>
              {card.pinyin ? <span className="flash-py">{card.pinyin}</span> : null}
              <span className="flash-gloss back">{card.gloss}</span>
              {card.hsk ? <em>HSK {card.hsk}</em> : null}
            </div>
          </div>
        </div>
      </div>
      <div className="flash-actions grades">
        <button type="button" className="grade again" disabled={!flipped || busy} onClick={() => void grade(1)}>
          <Icon name="rotate" />
          Chưa nhớ
          <kbd>1</kbd>
        </button>
        <button type="button" className="grade hard" disabled={!flipped || busy} onClick={() => void grade(2)}>
          <Icon name="minus" />
          Tạm nhớ
          <kbd>2</kbd>
        </button>
        <button type="button" className="grade good" disabled={!flipped || busy} onClick={() => void grade(3)}>
          <Icon name="check" />
          Nhớ rõ
          <kbd>3</kbd>
        </button>
      </div>
      <p className="flash-hint">
        Còn {remaining} thẻ.{" "}
        <button type="button" className="linkish" onClick={() => onOpenEntry(card.id)}>
          <Icon name="book" />
          Xem mục từ
        </button>
      </p>
    </section>
  );
}
