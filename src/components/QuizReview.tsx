import { useEffect, useState } from "react";
import { choicesFor, directionLabel, faceText, modeLabel, queuePos, type ReviewChoice } from "../lib/review";
import { isLatinHead } from "../lib/types";
import { EntryLink, ReviewFrame, ReviewSummary, type ReviewSessionProps } from "./ReviewChrome";
import { useReviewQueue } from "./useReviewQueue";

type Round = { step: number; choices: ReviewChoice[]; pick: number | null };

function makeRound(step: number, card: ReviewSessionProps["cards"][number], props: ReviewSessionProps): Round {
  return { step, choices: choicesFor(card, props.cards, props.direction, props.script), pick: null };
}

export default function QuizReview(props: ReviewSessionProps) {
  const { cards, script, direction, onGrade, onExit, onOpenEntry } = props;
  const session = useReviewQueue(cards, onGrade);
  const card = session.card;
  const [round, setRound] = useState<Round>(() => makeRound(session.step, card ?? cards[0], props));
  let view = round;
  if (card && round.step !== session.step) {
    view = makeRound(session.step, card, props);
    setRound(view);
  }

  const pick = view.pick;
  const choices = view.choices;

  async function next() {
    if (!card || pick == null || session.busy) return;
    await session.grade(card, choices[pick].correct ? 3 : 1);
  }

  function choose(index: number) {
    if (!card || pick != null || session.busy) return;
    setRound({ step: session.step, choices, pick: index });
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (!card) return;
      if (pick != null) {
        if (e.key === "Enter") {
          e.preventDefault();
          void next();
        }
        return;
      }
      const n = Number(e.key);
      if (n >= 1 && n <= choices.length) {
        e.preventDefault();
        choose(n - 1);
      }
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
  const choiceHanzi = direction === "vi-zh";
  const picked = pick == null ? null : choices[pick];

  return (
    <ReviewFrame
      meta={`${queuePos(session.total, session.remaining)}/${session.total} · ${modeLabel("quiz")} · ${directionLabel(direction)}`}
      progress={session.progress}
      onExit={onExit}
      actions={
        pick != null ? (
          <div className="flash-actions">
            <button type="button" className="primary" disabled={session.busy} onClick={() => void next()}>
              Tiếp
            </button>
          </div>
        ) : null
      }
      hint={
        <>
          {pick == null ? "Chọn một đáp án. Phím 1–4." : picked?.correct ? "Đúng." : "Chưa đúng."}{" "}
          <EntryLink onOpen={() => onOpenEntry(card.id)} />
        </>
      }
    >
      <div className="drill-prompt">
        <span className={promptHanzi ? (isLatinHead(prompt) ? "flash-hanzi latin" : "flash-hanzi") : "flash-gloss"}>{prompt}</span>
      </div>
      <div className="quiz-choices" role="group" aria-label="Đáp án">
        {choices.map((choice, index) => {
          const showCorrect = pick != null && choice.correct;
          const showWrong = pick != null && index === pick && !choice.correct;
          return (
            <button
              key={choice.key}
              type="button"
              className={`quiz-choice${choiceHanzi ? " han" : ""}${showCorrect ? " is-correct" : ""}${showWrong ? " is-wrong" : ""}`}
              disabled={pick != null}
              onClick={() => choose(index)}
            >
              <kbd>{index + 1}</kbd>
              <span>{pick != null && (choice.correct || index === pick) ? choice.full : choice.text}</span>
            </button>
          );
        })}
      </div>
    </ReviewFrame>
  );
}
