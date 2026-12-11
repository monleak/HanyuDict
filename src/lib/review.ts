import type { ReviewDir, ReviewGrade, ReviewMode, SearchHit } from "./types";
import { isLatinHead } from "./types";

export type Script = "hans" | "hant";

export type ReviewChoice = { key: string; text: string; full: string; correct: boolean };

export type ScrambleTile = { id: string; char: string };

export const REVIEW_MODES: { id: ReviewMode; label: string }[] = [
  { id: "flash", label: "Lật thẻ" },
  { id: "quiz", label: "Trắc nghiệm" },
  { id: "pinyin", label: "Pinyin" },
  { id: "match", label: "Ghép cặp" },
  { id: "scramble", label: "Xếp chữ" },
];

const HAN = /[\u3400-\u9FFF\uF900-\uFAFF]/;

const TONE_MARK: Record<string, { base: string; tone: number }> = {
  ā: { base: "a", tone: 1 },
  á: { base: "a", tone: 2 },
  ǎ: { base: "a", tone: 3 },
  à: { base: "a", tone: 4 },
  ē: { base: "e", tone: 1 },
  é: { base: "e", tone: 2 },
  ě: { base: "e", tone: 3 },
  è: { base: "e", tone: 4 },
  ī: { base: "i", tone: 1 },
  í: { base: "i", tone: 2 },
  ǐ: { base: "i", tone: 3 },
  ì: { base: "i", tone: 4 },
  ō: { base: "o", tone: 1 },
  ó: { base: "o", tone: 2 },
  ǒ: { base: "o", tone: 3 },
  ò: { base: "o", tone: 4 },
  ū: { base: "u", tone: 1 },
  ú: { base: "u", tone: 2 },
  ǔ: { base: "u", tone: 3 },
  ù: { base: "u", tone: 4 },
  ǖ: { base: "ü", tone: 1 },
  ǘ: { base: "ü", tone: 2 },
  ǚ: { base: "ü", tone: 3 },
  ǜ: { base: "ü", tone: 4 },
  ń: { base: "n", tone: 2 },
  ň: { base: "n", tone: 3 },
  ǹ: { base: "n", tone: 4 },
  ḿ: { base: "m", tone: 2 },
};

type Unit = { ch: string; tone: number };
type Syl = { base: string; tone: number };

export function shuffle<T>(items: readonly T[]): T[] {
  const next = [...items];
  for (let i = next.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = next[i];
    next[i] = next[j];
    next[j] = tmp;
  }
  return next;
}

export function hanziOf(card: SearchHit, script: Script): string {
  return script === "hant" ? card.traditional || card.simplified : card.simplified;
}

export function directionLabel(direction: ReviewDir): string {
  return direction === "zh-vi" ? "Từ → Nghĩa" : "Nghĩa → Từ";
}

export function modeLabel(mode: ReviewMode): string {
  return REVIEW_MODES.find((item) => item.id === mode)?.label ?? mode;
}

export function queuePos(total: number, remaining: number): number {
  if (total === 0) return 0;
  return Math.min(total, total - remaining + 1);
}

export function faceText(card: SearchHit, direction: ReviewDir, script: Script, face: "source" | "target"): string {
  const showHanzi = direction === "zh-vi" ? face === "source" : face === "target";
  return showHanzi ? hanziOf(card, script) : card.gloss;
}

export function firstSense(gloss: string): string {
  const part = gloss
    .split(" · ")
    .map((sense) => sense.trim())
    .find(Boolean);
  return part || gloss.trim();
}

export function choiceLabel(card: SearchHit, direction: ReviewDir, script: Script, face: "source" | "target"): string {
  const full = faceText(card, direction, script, face);
  const hanzi = direction === "zh-vi" ? face === "source" : face === "target";
  return hanzi ? full : firstSense(full);
}

export function scramblePrompt(card: SearchHit, direction: ReviewDir): string {
  if (direction === "zh-vi") {
    const py = card.pinyin?.trim();
    if (py) return py;
  }
  return card.gloss;
}

export function canScramble(card: SearchHit, script: Script): boolean {
  const head = hanziOf(card, script);
  if (isLatinHead(head)) return false;
  let count = 0;
  for (const ch of head) if (HAN.test(ch)) count += 1;
  return count >= 2;
}

export function canTypeHanzi(card: SearchHit, script: Script): boolean {
  const head = hanziOf(card, script).trim();
  return head.length > 0 && !isLatinHead(head);
}

export function revealGloss(card: SearchHit, prompt: string): string | null {
  const gloss = card.gloss.trim();
  if (!gloss || gloss === prompt.trim()) return null;
  return gloss;
}

export function scoreHanzi(input: string, card: SearchHit): ReviewGrade {
  const typed = compactHan(input);
  if (!typed || !HAN.test(typed)) return 1;
  const answers = [card.simplified, card.traditional ?? ""].map(compactHan).filter((item) => item.length > 0);
  return answers.some((item) => item === typed) ? 3 : 1;
}

export function prepareReview(
  cards: SearchHit[],
  mode: ReviewMode,
  script: Script,
  direction: ReviewDir = "zh-vi",
): { cards: SearchHit[]; reason?: string; skipped: number } {
  if (mode === "pinyin") {
    const typingHanzi = direction === "vi-zh";
    const next = cards.filter((card) =>
      typingHanzi ? canTypeHanzi(card, script) : (card.pinyin ?? "").trim().length > 0,
    );
    const skipped = cards.length - next.length;
    if (next.length === 0) {
      return {
        cards: [],
        reason: typingHanzi ? "Không có từ nào để gõ chữ Hán." : "Không có từ nào kèm pinyin.",
        skipped,
      };
    }
    return { cards: next, skipped };
  }
  if (mode === "scramble") {
    const next = cards.filter((card) => canScramble(card, script));
    const skipped = cards.length - next.length;
    if (next.length === 0) return { cards: [], reason: "Xếp chữ cần từ có ít nhất 2 chữ Hán.", skipped };
    return { cards: next, skipped };
  }
  if ((mode === "quiz" || mode === "match") && cards.length < 2) {
    return {
      cards: [],
      reason: mode === "quiz" ? "Trắc nghiệm cần ít nhất 2 từ." : "Ghép cặp cần ít nhất 2 từ.",
      skipped: 0,
    };
  }
  return { cards, skipped: 0 };
}

export function choicesFor(
  card: SearchHit,
  pool: readonly SearchHit[],
  direction: ReviewDir,
  script: Script,
  count = 4,
): ReviewChoice[] {
  const answer = choiceLabel(card, direction, script, "target");
  const answerFull = faceText(card, direction, script, "target");
  const seen = new Set<string>([normChoice(answer)]);
  const picks: ReviewChoice[] = [{ key: `ok-${card.id}`, text: answer, full: answerFull, correct: true }];
  for (const other of shuffle(pool)) {
    if (other.id === card.id) continue;
    const text = choiceLabel(other, direction, script, "target");
    const key = normChoice(text);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    picks.push({ key: `d-${other.id}`, text, full: faceText(other, direction, script, "target"), correct: false });
    if (picks.length >= count) break;
  }
  return shuffle(picks);
}

export function scrambleTiles(text: string): ScrambleTile[] {
  const chars = Array.from(text);
  const tiles = chars.map((char, index) => ({ id: `${index}:${char}`, char }));
  const mixed = shuffle(tiles);
  if (mixed.length > 1 && mixed.every((tile, index) => tile.id === tiles[index].id)) {
    const first = mixed.shift();
    if (first) mixed.push(first);
  }
  return mixed;
}

export function scorePinyin(input: string, expected: string): ReviewGrade {
  const trimmed = input.trim();
  if (!trimmed) return 1;
  const options = expected
    .split(/[/|;；,，]/)
    .map((part) => part.trim())
    .filter(Boolean);
  let best: ReviewGrade = 1;
  for (const option of options.length > 0 ? options : [expected]) {
    const scored = scoreOne(trimmed, option);
    if (scored > best) best = scored;
    if (best === 3) break;
  }
  return best;
}

export function advanceQueue<T>(queue: readonly T[], items: readonly { card: T; grade: ReviewGrade }[]): T[] {
  const next = [...queue];
  const fails: T[] = [];
  for (const item of items) {
    const idx = next.indexOf(item.card);
    if (idx < 0) continue;
    next.splice(idx, 1);
    if (item.grade === 1) fails.push(item.card);
  }
  next.splice(Math.min(next.length, 2), 0, ...fails);
  return next;
}

function normChoice(text: string): string {
  return text.trim().toLocaleLowerCase();
}

function compactHan(text: string): string {
  return text.trim().normalize("NFC").replace(/[\s\u3000]+/g, "");
}

function unitsOf(raw: string): Unit[] {
  const compact = raw.trim().toLowerCase().replace(/u:/g, "ü").replace(/[\s·.'’]+/g, "");
  const units: Unit[] = [];
  for (const ch of compact) {
    if (ch === "v") {
      units.push({ ch: "ü", tone: 0 });
      continue;
    }
    const mark = TONE_MARK[ch];
    if (mark) {
      units.push({ ch: mark.base, tone: mark.tone });
      continue;
    }
    if (ch === "ü") {
      units.push({ ch: "ü", tone: 0 });
      continue;
    }
    if (ch >= "1" && ch <= "5") {
      units.push({ ch: "#", tone: Number(ch) });
      continue;
    }
    if (ch >= "a" && ch <= "z") units.push({ ch, tone: 0 });
  }
  return units;
}

function expectedSyllables(pinyin: string): Syl[] {
  return pinyin
    .trim()
    .toLowerCase()
    .replace(/u:/g, "ü")
    .replace(/(\d)(?=[a-zü])/g, "$1 ")
    .split(/[\s·]+/)
    .filter(Boolean)
    .map(chunkToSyl)
    .filter((syl) => syl.base.length > 0);
}

function chunkToSyl(chunk: string): Syl {
  let base = "";
  let tone = 0;
  for (const unit of unitsOf(chunk)) {
    if (unit.ch === "#") {
      if (!tone) tone = unit.tone;
      continue;
    }
    base += unit.ch;
    if (unit.tone && !tone) tone = unit.tone;
  }
  return { base, tone };
}

function sameTone(user: number, expected: number): boolean {
  const u = user === 5 ? 0 : user;
  const e = expected === 5 ? 0 : expected;
  if (u === 0 && e === 0) return true;
  if (u === 0 || e === 0) return false;
  return u === e;
}

function scoreOne(input: string, expected: string): ReviewGrade {
  const exp = expectedSyllables(expected);
  if (exp.length === 0) return 1;
  const units = unitsOf(input);
  let pos = 0;
  const user: Syl[] = [];
  for (const syl of exp) {
    const eaten = eat(units, pos, syl.base);
    if (!eaten) return 1;
    user.push(eaten.syl);
    pos = eaten.next;
  }
  if (pos !== units.length) return 1;
  return user.every((syl, index) => sameTone(syl.tone, exp[index].tone)) ? 3 : 2;
}

function eat(units: Unit[], start: number, base: string): { syl: Syl; next: number } | null {
  const chars = Array.from(base);
  let pos = start;
  let tone = 0;
  for (const ch of chars) {
    if (pos >= units.length) return null;
    const unit = units[pos];
    if (unit.ch === "#" || unit.ch !== ch) return null;
    if (unit.tone) tone = unit.tone;
    pos += 1;
    if (pos < units.length && units[pos].ch === "#") {
      const digit = units[pos].tone;
      if (!tone) tone = digit;
      else if (digit !== tone) return null;
      pos += 1;
    }
  }
  return { syl: { base, tone }, next: pos };
}
