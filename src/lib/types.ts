export type SearchHit = {
  id: number;
  simplified: string;
  traditional?: string | null;
  pinyin?: string | null;
  hsk?: number | null;
  gloss: string;
  packId: string;
};

export type Sense = { glossVi: string; source?: string | null };
export type Example = { zh?: string | null; vi?: string | null };

export type EntryDetail = {
  id: number;
  simplified: string;
  traditional?: string | null;
  pinyin?: string | null;
  pinyinNum?: string | null;
  hsk?: number | null;
  radical?: string | null;
  packId: string;
  packName: string;
  senses: Sense[];
  originalSenses: Sense[];
  examples: Example[];
  favorite: boolean;
  glossCorrected: boolean;
};

export type HistoryItem = {
  id: number;
  query: string;
  entryId?: number | null;
  lookedUpAt: string;
  simplified?: string | null;
  gloss?: string | null;
};

export type PackInfo = {
  id: string;
  name: string;
  version: number;
  priority: number;
  enabled: boolean;
  importedAt?: string | null;
  entryCount: number;
};

export type ImportReport = {
  packId: string;
  added: number;
  updated: number;
  skipped: number;
  errors: string[];
};

export type NewEntryInput = {
  simplified: string;
  traditional?: string | null;
  pinyin?: string | null;
  hsk?: number | null;
  senses: string[];
  examples: { zh?: string | null; vi?: string | null }[];
};

export type AddEntryResult = {
  id: number;
  updated: boolean;
};

export type TranslateSegment = {
  src: string;
  dst: string;
  entryId?: number | null;
};

export type TranslateResult = {
  text: string;
  engine: string;
  note: string;
  segments: TranslateSegment[];
};

export type AppInfo = {
  coreVersion: string;
  coreName: string;
  entryCount: number;
  dataDir: string;
};

export type ReviewStats = {
  total: number;
  due: number;
};

export type FavoritePackResult = {
  added: number;
  total: number;
};

export function isUserPack(id: string): boolean {
  return id !== "core" && id !== "en-vi" && id !== "zh-auto";
}

export type ReviewDir = "zh-vi" | "vi-zh";

export type ReviewGrade = 1 | 2 | 3;

export type ReviewMode = "flash" | "quiz" | "pinyin" | "match" | "scramble";

export type TranslateDir = "zh-vi" | "vi-zh" | "en-vi" | "vi-en";

export type Tab = "search" | "translate" | "favorites" | "packs" | "settings";

export function isLatinHead(s: string | null | undefined): boolean {
  if (!s) return false;
  return !/[\u3400-\u9FFF\uF900-\uFAFF]/.test(s);
}
