import { useEffect, useState } from "react";
import { directionLabel, hanziOf, modeLabel, queuePos, revealGloss, scramblePrompt, scrambleTiles, type ScrambleTile } from "../lib/review";
import { isLatinHead } from "../lib/types";
import type { ReviewGrade } from "../lib/types";
import { EntryLink, ReviewFrame, ReviewSummary, type ReviewSessionProps } from "./ReviewChrome";
import { useReviewQueue } from "./useReviewQueue";

type Round = { step: number; bank: ScrambleTile[]; placed: ScrambleTile[]; verdict: ReviewGrade | null };

function fresh(step: number, head: string): Round {
  return { step, bank: scrambleTiles(head), placed: [], verdict: null };
}

export default function ScrambleReview({ cards, script, direction, onGrade, onExit, onOpenEntry }: ReviewSessionProps) {
  const session = useReviewQueue(cards, onGrade);
  const card = session.card;
  const head = card ? hanziOf(card, script) : "";
  const [round, setRound] = useState<Round>(() => fresh(session.step, hanziOf(card ?? cards[0], script)));
  let view = round;
  if (card && round.step !== session.step) {
    view = fresh(session.step, head);
    setRound(view);
  }

  function place(tile: ScrambleTile) {
    if (view.verdict) return;
    setRound({
      step: session.step,
      bank: view.bank.filter((item) => item.id !== tile.id),
      placed: [...view.placed, tile],
      verdict: null,
    });
  }

  function unplace(tile: ScrambleTile) {
    if (view.verdict) return;
    setRound({
      step: session.step,
      bank: [...view.bank, tile],
      placed: view.placed.filter((item) => item.id !== tile.id),
      verdict: null,
    });
  }

  function clear() {
    if (view.verdict) return;
    setRound(fresh(session.step, head));
  }

  function submit() {
    if (!card || view.verdict || view.placed.length !== view.bank.length + view.placed.length) return;
    const word = view.placed.map((tile) => tile.char).join("");
    setRound({ ...view, step: session.step, verdict: word === head ? 3 : 1 });
  }

  async function next() {
    if (!card || view.verdict == null || session.busy) return;
    await session.grade(card, view.verdict);
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.key !== "Enter") return;
      if (e.target instanceof HTMLButtonElement || e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      e.preventDefault();
      if (view.verdict == null) submit();
      else void next();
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

  const prompt = scramblePrompt(card, direction);
  const promptPinyin = direction === "zh-vi" && Boolean(card.pinyin?.trim());
  const gloss = view.verdict != null ? revealGloss(card, prompt) : null;
  const ready = view.placed.length > 0 && view.bank.length === 0;

  return (
    <ReviewFrame
      meta={`${queuePos(session.total, session.remaining)}/${session.total} · ${modeLabel("scramble")} · ${directionLabel(direction)}`}
      progress={session.progress}
      onExit={onExit}
      actions={
        <div className="flash-actions">
          {view.verdict == null ? (
            <>
              <button type="button" className="ghost" disabled={view.placed.length === 0} onClick={clear}>
                Xóa
              </button>
              <button type="button" className="primary" disabled={!ready || session.busy} onClick={submit}>
                Chấm
              </button>
            </>
          ) : (
            <button type="button" className="primary" disabled={session.busy} onClick={() => void next()}>
              Tiếp
            </button>
          )}
        </div>
      }
      hint={
        <>
          Bấm chữ theo đúng thứ tự. <EntryLink onOpen={() => onOpenEntry(card.id)} />
        </>
      }
    >
      <div className="drill-prompt">
        <span className={promptPinyin ? "flash-py" : "flash-gloss"}>{prompt}</span>
      </div>
      <div className="scramble">
        <div className={view.placed.length === 0 ? "scramble-slot is-empty" : "scramble-slot"}>
          {view.placed.length === 0 ? <span className="muted">Bấm chữ để xếp</span> : view.placed.map((tile) => (
            <button key={tile.id} type="button" className="scramble-tile" disabled={view.verdict != null} onClick={() => unplace(tile)}>
              {tile.char}
            </button>
          ))}
        </div>
        <div className="scramble-row">
          {view.bank.map((tile) => (
            <button key={tile.id} type="button" className="scramble-tile" disabled={view.verdict != null} onClick={() => place(tile)}>
              {tile.char}
            </button>
          ))}
        </div>
        {view.verdict != null ? (
          <div className="drill-result" role="status">
            <p className={view.verdict === 1 ? "drill-note miss" : "drill-note"}>
              {view.verdict === 3 ? "Đúng" : "Chưa đúng"}
            </p>
            {view.verdict === 1 ? <span className={isLatinHead(head) ? "flash-hanzi latin" : "flash-hanzi"}>{head}</span> : null}
            {gloss ? <p className="drill-gloss">{gloss}</p> : null}
          </div>
        ) : null}
      </div>
    </ReviewFrame>
  );
}
