import { useEffect, type ReactNode } from "react";
import type { Script } from "../lib/review";
import type { ReviewDir, ReviewGrade, SearchHit } from "../lib/types";
import Icon from "./Icon";

export type ReviewSessionProps = {
  cards: SearchHit[];
  script: Script;
  direction: ReviewDir;
  onGrade: (id: number, grade: ReviewGrade) => Promise<void>;
  onExit: () => void;
  onOpenEntry: (id: number) => void;
};

export function useExitOnEscape(onExit: () => void) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      onExit();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onExit]);
}

type FrameProps = {
  meta: string;
  progress: number;
  onExit: () => void;
  extra?: ReactNode;
  stage?: "card" | "drill";
  actions?: ReactNode;
  hint?: ReactNode;
  children: ReactNode;
};

export function ReviewFrame({ meta, progress, onExit, extra, stage = "drill", actions, hint, children }: FrameProps) {
  useExitOnEscape(onExit);
  return (
    <section className="flash">
      <header className="toolbar">
        <span className="muted">{meta}</span>
        {extra}
        <button type="button" className="push" onClick={onExit}>
          <Icon name="x" />
          Thoát
        </button>
      </header>
      <div className="flash-bar" aria-hidden>
        <span style={{ width: `${progress}%` }} />
      </div>
      <div className={stage === "card" ? "flash-stage" : "flash-stage drill"}>{children}</div>
      {actions}
      {hint ? <p className="flash-hint">{hint}</p> : null}
    </section>
  );
}

type SummaryProps = {
  total: number;
  good: number;
  hard: number;
  again: number;
  slips?: number;
  onRestart: () => void;
  onExit: () => void;
};

export function ReviewSummary({ total, good, hard, again, slips = 0, onRestart, onExit }: SummaryProps) {
  useExitOnEscape(onExit);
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
        {slips > 0 ? <p className="muted">{slips} lần bấm chưa nhớ trong phiên</p> : null}
        <div className="flash-actions">
          <button type="button" className="ghost" onClick={onRestart}>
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

export function EntryLink({ onOpen }: { onOpen: () => void }) {
  return (
    <button type="button" className="linkish" onClick={onOpen}>
      <Icon name="book" />
      Xem mục từ
    </button>
  );
}
