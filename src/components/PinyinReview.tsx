import { useEffect, useRef, useState } from "react";
import { directionLabel, faceText, hanziOf, modeLabel, queuePos, revealGloss, scoreHanzi, scorePinyin } from "../lib/review";
import { isLatinHead } from "../lib/types";
import type { ReviewGrade } from "../lib/types";
import { EntryLink, ReviewFrame, ReviewSummary, type ReviewSessionProps } from "./ReviewChrome";
import { useReviewQueue } from "./useReviewQueue";

type Round = { step: number; value: string; verdict: ReviewGrade | null };

export default function PinyinReview({ cards, script, direction, onGrade, onExit, onOpenEntry }: ReviewSessionProps) {
  const session = useReviewQueue(cards, onGrade);
  const card = session.card;
  const typeHanzi = direction === "vi-zh";
  const ime = useRef(false);
  const [round, setRound] = useState<Round>({ step: 0, value: "", verdict: null });
  let view = round;
  if (card && round.step !== session.step) {
    view = { step: session.step, value: "", verdict: null };
    setRound(view);
  }

  async function next() {
    if (!card || view.verdict == null || session.busy) return;
    await session.grade(card, view.verdict);
  }

  function submit() {
    if (!card || view.verdict != null || session.busy) return;
    const value = view.value.trim();
    if (!value) return;
    if (typeHanzi) {
      setRound({ step: session.step, value: view.value, verdict: scoreHanzi(value, card) });
      return;
    }
    if (!card.pinyin) return;
    setRound({ step: session.step, value: view.value, verdict: scorePinyin(value, card.pinyin) });
  }

  useEffect(() => {
    if (!card || view.verdict == null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.key !== "Enter") return;
      if (e.target instanceof HTMLTextAreaElement) return;
      e.preventDefault();
      void next();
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

  const prompt = faceText(card, direction, script, "source");
  const promptHanzi = direction === "zh-vi";
  const verdict = view.verdict;
  const note = verdict === 3 ? "Đúng" : verdict === 2 ? "Gần đúng" : verdict === 1 ? "Chưa đúng" : "";
  const gloss = verdict != null ? revealGloss(card, prompt) : null;

  return (
    <ReviewFrame
      meta={`${queuePos(session.total, session.remaining)}/${session.total} · ${modeLabel("pinyin")} · ${directionLabel(direction)}`}
      progress={session.progress}
      onExit={onExit}
      actions={
        <div className="flash-actions">
          {verdict == null ? (
            <button type="button" className="primary" disabled={session.busy || view.value.trim().length === 0} onClick={submit}>
              Chấm
            </button>
          ) : (
            <button type="button" className="primary" disabled={session.busy} onClick={() => void next()}>
              Tiếp
            </button>
          )}
        </div>
      }
      hint={
        <>
          {typeHanzi ? "Gõ chữ Hán." : "Gõ phiên âm có dấu hoặc có số."} <EntryLink onOpen={() => onOpenEntry(card.id)} />
        </>
      }
    >
      <div className="drill-prompt">
        <span className={promptHanzi ? (isLatinHead(prompt) ? "flash-hanzi latin" : "flash-hanzi") : "flash-gloss"}>{prompt}</span>
      </div>
      <form
        className="pinyin-field"
        onSubmit={(e) => {
          e.preventDefault();
          if (verdict == null) submit();
          else void next();
        }}
      >
        <input
          className={typeHanzi ? "han" : undefined}
          aria-label={typeHanzi ? "Chữ Hán" : "Pinyin"}
          lang={typeHanzi ? (script === "hant" ? "zh-TW" : "zh-CN") : undefined}
          autoFocus
          autoComplete="off"
          spellCheck={false}
          value={view.value}
          disabled={verdict != null}
          placeholder={typeHanzi ? "chữ Hán" : "nǐ hǎo hoặc ni3 hao3"}
          onCompositionStart={() => {
            ime.current = true;
          }}
          onCompositionEnd={() => {
            window.setTimeout(() => {
              ime.current = false;
            }, 0);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.nativeEvent.isComposing || ime.current)) e.preventDefault();
          }}
          onChange={(e) => setRound({ step: session.step, value: e.target.value, verdict: null })}
        />
        {verdict != null ? (
          <div className="drill-result" role="status">
            <p className={verdict === 1 ? "drill-note miss" : "drill-note"}>
              {note}
              {typeHanzi ? <span className="drill-han">{hanziOf(card, script)}</span> : null}
              {card.pinyin ? <span className="flash-py"> {card.pinyin}</span> : null}
            </p>
            {gloss ? <p className="drill-gloss">{gloss}</p> : null}
          </div>
        ) : null}
      </form>
    </ReviewFrame>
  );
}
