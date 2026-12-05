import { useEffect, useMemo, useState } from "react";
import { directionLabel, hanziOf, modeLabel, queuePos } from "../lib/review";
import { isLatinHead } from "../lib/types";
import type { ReviewGrade } from "../lib/types";
import Icon from "./Icon";
import { EntryLink, ReviewFrame, ReviewSummary, type ReviewSessionProps } from "./ReviewChrome";
import { useReviewQueue } from "./useReviewQueue";

export default function FlashCards({ cards, script, direction, onGrade, onExit, onOpenEntry }: ReviewSessionProps) {
  const session = useReviewQueue(cards, onGrade);
  const [showPinyin, setShowPinyin] = useState(false);
  const [flipped, setFlipped] = useState(false);
  const [flipStep, setFlipStep] = useState(session.step);
  const card = session.card;
  let faceUp = flipped;
  if (flipStep !== session.step) {
    faceUp = false;
    setFlipStep(session.step);
    setFlipped(false);
  }

  const front = useMemo(() => {
    if (!card) return { title: "", sub: "" };
    if (direction === "zh-vi") {
      return { title: hanziOf(card, script), sub: showPinyin ? card.pinyin || "" : "" };
    }
    return { title: card.gloss, sub: "" };
  }, [card, direction, script, showPinyin]);

  async function grade(g: ReviewGrade) {
    if (!card || session.busy || !faceUp) return;
    await session.grade(card, g);
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (!card) return;
      if (e.key === " " || e.key === "Enter") {
        e.preventDefault();
        setFlipped((v) => !v);
        return;
      }
      if (!faceUp || session.busy) return;
      if (e.key === "1") void grade(1);
      if (e.key === "2") void grade(2);
      if (e.key === "3") void grade(3);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (!card) {
    return (
      <ReviewSummary
        total={session.total}
        good={session.good}
        hard={session.hard}
        again={session.again}
        slips={session.slips}
        onRestart={session.restart}
        onExit={onExit}
      />
    );
  }

  const head = hanziOf(card, script);
  return (
    <ReviewFrame
      stage="card"
      meta={`${queuePos(session.total, session.remaining)}/${session.total} · ${modeLabel("flash")} · ${directionLabel(direction)}`}
      progress={session.progress}
      onExit={onExit}
      extra={
        direction === "zh-vi" ? (
          <label className="flash-check">
            <input type="checkbox" checked={showPinyin} onChange={(e) => setShowPinyin(e.target.checked)} />
            Hiện pinyin mặt trước
          </label>
        ) : null
      }
      actions={
        <div className="flash-actions grades">
          <button type="button" className="grade again" disabled={!faceUp || session.busy} onClick={() => void grade(1)}>
            <Icon name="rotate" />
            Chưa nhớ
            <kbd>1</kbd>
          </button>
          <button type="button" className="grade hard" disabled={!faceUp || session.busy} onClick={() => void grade(2)}>
            <Icon name="minus" />
            Tạm nhớ
            <kbd>2</kbd>
          </button>
          <button type="button" className="grade good" disabled={!faceUp || session.busy} onClick={() => void grade(3)}>
            <Icon name="check" />
            Nhớ rõ
            <kbd>3</kbd>
          </button>
        </div>
      }
      hint={
        <>
          Còn {session.remaining} thẻ. <EntryLink onOpen={() => onOpenEntry(card.id)} />
        </>
      }
    >
      <div
        className={`flash-scene ${faceUp ? "is-flipped" : ""}`}
        role="button"
        tabIndex={0}
        onClick={() => setFlipped((v) => !v)}
        onKeyDown={(e) => {
          if (e.key === " " || e.key === "Enter") e.preventDefault();
        }}
        aria-label={faceUp ? "Úp thẻ" : "Lật thẻ"}
      >
        <div className="flash-card">
          <div className="flash-face flash-front">
            <span className={direction === "zh-vi" ? (isLatinHead(front.title) ? "flash-hanzi latin" : "flash-hanzi") : "flash-gloss"}>
              {front.title}
            </span>
            {front.sub ? <span className="flash-py">{front.sub}</span> : null}
            <small>Bấm thẻ hoặc phím Cách để lật</small>
          </div>
          <div className="flash-face flash-back">
            <span className={isLatinHead(head) ? "flash-hanzi latin" : "flash-hanzi"}>{head}</span>
            {card.pinyin ? <span className="flash-py">{card.pinyin}</span> : null}
            <span className="flash-gloss back">{card.gloss}</span>
            {card.hsk ? <em>HSK {card.hsk}</em> : null}
          </div>
        </div>
      </div>
    </ReviewFrame>
  );
}
