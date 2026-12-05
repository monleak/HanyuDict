import { useCallback, useRef, useState } from "react";
import { advanceQueue, shuffle } from "../lib/review";
import type { ReviewGrade, SearchHit } from "../lib/types";

export function useReviewQueue(cards: SearchHit[], onGrade: (id: number, grade: ReviewGrade) => Promise<void>) {
  const [queue, setQueue] = useState(() => shuffle(cards));
  const [step, setStep] = useState(0);
  const [last, setLast] = useState<Map<number, ReviewGrade>>(() => new Map());
  const [slips, setSlips] = useState(0);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const queueRef = useRef(queue);
  queueRef.current = queue;

  const total = cards.length;
  const remaining = queue.length;
  let good = 0;
  let hard = 0;
  let again = 0;
  for (const grade of last.values()) {
    if (grade === 3) good += 1;
    else if (grade === 2) hard += 1;
    else again += 1;
  }
  const progress = total === 0 ? 0 : Math.max(0, Math.min(100, Math.round(((good + hard) / total) * 100)));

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
        const fails = applied.filter((item) => item.grade === 1).length;
        setLast((prev) => {
          const next = new Map(prev);
          for (const item of applied) next.set(item.card.id, item.grade);
          return next;
        });
        if (fails > 0) setSlips((n) => n + fails);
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
    setLast(new Map());
    setSlips(0);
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
    slips,
    busy,
    step,
    grade,
    gradeMany,
    restart,
  };
}
