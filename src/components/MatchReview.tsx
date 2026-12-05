import { useEffect, useRef, useState } from "react";
import { choiceLabel, directionLabel, faceText, modeLabel, shuffle } from "../lib/review";
import type { ReviewGrade, SearchHit } from "../lib/types";
import { ReviewFrame, ReviewSummary, type ReviewSessionProps } from "./ReviewChrome";
import { useReviewQueue } from "./useReviewQueue";

type Play = {
  step: number;
  cards: SearchHit[];
  right: SearchHit[];
  leftId: number | null;
  rightId: number | null;
  solved: number[];
  missed: number[];
  shake: number[];
};

function makePlay(step: number, queue: SearchHit[]): Play {
  const batch = queue.slice(0, Math.min(5, queue.length));
  let right = shuffle(batch);
  if (right.length > 1 && right.every((card, index) => card.id === batch[index].id)) {
    const first = right.shift();
    if (first) right = [...right, first];
  }
  return { step, cards: batch, right, leftId: null, rightId: null, solved: [], missed: [], shake: [] };
}

export default function MatchReview({ cards, script, direction, onGrade, onExit }: ReviewSessionProps) {
  const session = useReviewQueue(cards, onGrade);
  const [play, setPlay] = useState<Play>(() => makePlay(session.step, session.queue));
  const sent = useRef(false);
  const timer = useRef<number | null>(null);

  let view = play;
  if (session.queue.length > 0 && play.step !== session.step) {
    if (timer.current != null) window.clearTimeout(timer.current);
    view = makePlay(session.step, session.queue);
    sent.current = false;
    setPlay(view);
  }

  useEffect(
    () => () => {
      if (timer.current != null) window.clearTimeout(timer.current);
    },
    [],
  );

  function choose(side: "l" | "r", id: number) {
    if (sent.current || view.solved.includes(id) || session.busy) return;
    const nextLeft = side === "l" ? id : view.leftId;
    const nextRight = side === "r" ? id : view.rightId;
    if (nextLeft == null || nextRight == null) {
      setPlay({ ...view, leftId: nextLeft, rightId: nextRight, shake: [] });
      return;
    }
    if (nextLeft === nextRight) {
      const solved = [...view.solved, nextLeft];
      setPlay({ ...view, leftId: null, rightId: null, solved, shake: [] });
      if (solved.length === view.cards.length) {
        sent.current = true;
        const grades = view.cards.map((card) => ({
          card,
          grade: (view.missed.includes(card.id) ? 1 : 3) as ReviewGrade,
        }));
        void session.gradeMany(grades);
      }
      return;
    }
    const missed = view.missed.includes(nextLeft) ? view.missed : [...view.missed, nextLeft];
    setPlay({ ...view, leftId: null, rightId: null, missed, shake: [nextLeft, nextRight] });
    if (timer.current != null) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      setPlay((current) => (current.step === view.step ? { ...current, shake: [] } : current));
    }, 120);
  }

  if (session.queue.length === 0) {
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

  const hanziLeft = direction === "zh-vi";
  function pairText(card: (typeof cards)[number], face: "source" | "target", done: boolean) {
    const full = faceText(card, direction, script, face);
    return done ? full : choiceLabel(card, direction, script, face);
  }

  return (
    <ReviewFrame
      meta={`Còn ${session.remaining} · ${modeLabel("match")} · ${directionLabel(direction)}`}
      progress={session.progress}
      onExit={onExit}
      hint="Bấm một ô bên trái, rồi ô khớp bên phải."
    >
      <div className="match-board">
        <div className="match-col" role="group" aria-label="Đề">
          {view.cards.map((card) => (
            <PairButton
              key={card.id}
              text={pairText(card, "source", view.solved.includes(card.id))}
              title={faceText(card, direction, script, "source")}
              hanzi={hanziLeft}
              pressed={view.leftId === card.id}
              done={view.solved.includes(card.id)}
              wrong={view.shake.includes(card.id)}
              onClick={() => choose("l", card.id)}
            />
          ))}
        </div>
        <div className="match-col" role="group" aria-label="Đáp án">
          {view.right.map((card) => (
            <PairButton
              key={card.id}
              text={pairText(card, "target", view.solved.includes(card.id))}
              title={faceText(card, direction, script, "target")}
              hanzi={!hanziLeft}
              pressed={view.rightId === card.id}
              done={view.solved.includes(card.id)}
              wrong={view.shake.includes(card.id)}
              onClick={() => choose("r", card.id)}
            />
          ))}
        </div>
      </div>
    </ReviewFrame>
  );
}

function PairButton({
  text,
  title,
  hanzi,
  pressed,
  done,
  wrong,
  onClick,
}: {
  text: string;
  title: string;
  hanzi: boolean;
  pressed: boolean;
  done: boolean;
  wrong: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className={`match-pair${hanzi ? " han" : ""}${pressed ? " is-on" : ""}${done ? " is-done" : ""}${wrong ? " is-wrong" : ""}`}
      aria-pressed={pressed}
      disabled={done}
      title={title}
      onClick={onClick}
    >
      {text}
    </button>
  );
}
