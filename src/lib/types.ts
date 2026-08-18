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
  examples: Example[];
  favorite: boolean;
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

export type Tab = "search" | "translate" | "favorites" | "packs" | "settings";
