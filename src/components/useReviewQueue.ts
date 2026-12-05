import { useCallback, useRef, useState } from "react";
import { advanceQueue, shuffle } from "../lib/review";
import type { ReviewGrade, SearchHit } from "../lib/types";

export function useReviewQueue(cards: SearchHit[], onGrade: (id: number, grade: ReviewGrade) => Promise<void>) {
  const [queue, setQueue] = useState(() => shuffle(cards));
  const [step, setStep] = useState(0);
  const [again, setAgain] = useState(0);
  const [hard, setHard] = useState(0);
  const [good, setGood] = useState(0);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const queueRef = useRef(queue);
  queueRef.current = queue;

  const total = cards.length;
  const remaining = queue.length;
  const progress = total === 0 ? 0 : Math.max(0, Math.min(100, Math.round(((total - remaining) / total) * 100)));

  const gradeMany = useCallback(
    async (items: readonly { card: SearchHit; grade: ReviewGrade }[]) => {
      if (busyRef.current || items.length === 0) return;
      const applied = items.filter((item) => queueRef.current.includes(item.card));
      if (applied.length === 0) return;
      const nextQueue = advanceQueue(queueRef.current, applied);

      busyRef.current = true;
      setBusy(true);
      try {
        for (const item of applied) {
          try {
            await onGrade(item.card.id, item.grade);
          } catch {
            /* SRS write is best-effort for the session */
          }
        }
      } finally {
        setAgain((n) => n + applied.filter((item) => item.grade === 1).length);
        setHard((n) => n + applied.filter((item) => item.grade === 2).length);
        setGood((n) => n + applied.filter((item) => item.grade === 3).length);
        queueRef.current = nextQueue;
        setQueue(nextQueue);
        setStep((n) => n + 1);
        busyRef.current = false;
        setBusy(false);
      }
    },
    [onGrade],
  );

  const grade = useCallback(
    (card: SearchHit, g: ReviewGrade) => gradeMany([{ card, grade: g }]),
    [gradeMany],
  );

  const restart = useCallback(() => {
    const next = shuffle(cards);
    queueRef.current = next;
    setQueue(next);
    setStep((n) => n + 1);
    setAgain(0);
    setHard(0);
    setGood(0);
  }, [cards]);

  return {
    queue,
    card: queue[0] as SearchHit | undefined,
    total,
    remaining,
    progress,
    again,
    hard,
    good,
    busy,
    step,
    grade,
    gradeMany,
    restart,
  };
}
