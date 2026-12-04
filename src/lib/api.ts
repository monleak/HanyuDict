import { invoke } from "@tauri-apps/api/core";
import type {
  AppInfo,
  EntryDetail,
  HistoryItem,
  AddEntryResult,
  ImportReport,
  NewEntryInput,
  PackInfo,
  SearchHit,
  TranslateResult,
  ReviewStats,
} from "./types";

export const api = {
  dbReady: () => invoke<boolean>("db_ready"),
  search: (query: string) => invoke<SearchHit[]>("search_entries", { query }),
  getEntry: (id: number) => invoke<EntryDetail>("get_entry", { id }),
  history: () => invoke<HistoryItem[]>("list_history"),
  clearHistory: () => invoke<void>("clear_history"),
  toggleFavorite: (id: number) => invoke<boolean>("toggle_favorite", { id }),
  favorites: () => invoke<SearchHit[]>("list_favorites"),
  clearFavorites: () => invoke<void>("clear_favorites"),
  reviewQueue: (dueOnly: boolean) => invoke<SearchHit[]>("list_review_queue", { dueOnly }),
  reviewStats: () => invoke<ReviewStats>("review_stats"),
  gradeReview: (id: number, grade: number) => invoke<void>("grade_review", { id, grade }),
  packs: () => invoke<PackInfo[]>("list_packs"),
  importPack: (path: string) => invoke<ImportReport>("import_pack", { path }),
  scanPacks: () => invoke<ImportReport[]>("scan_packs"),
  setPackEnabled: (id: string, enabled: boolean) =>
    invoke<void>("set_pack_enabled", { id, enabled }),
  removePack: (id: string) => invoke<void>("remove_pack", { id }),
  exportPack: (id: string, path: string) => invoke<void>("export_pack", { id, path }),
  addEntry: (entry: NewEntryInput) => invoke<AddEntryResult>("add_entry", { entry }),
  setGloss: (id: number, senses: string[]) => invoke<EntryDetail>("set_gloss_override", { id, senses }),
  clearGloss: (id: number) => invoke<EntryDetail>("clear_gloss_override", { id }),
  savePackTemplate: (path: string, kind: "json" | "csv") =>
    invoke<void>("save_pack_template", { path, kind }),
  translate: (text: string, direction: string) =>
    invoke<TranslateResult>("translate_text", { text, direction }),
  convert: (text: string, to: string) => invoke<string>("convert_script", { text, to }),
  dataDir: () => invoke<string>("data_dir"),
  appInfo: () => invoke<AppInfo>("app_info"),
  settings: () => invoke<Record<string, string>>("get_settings"),
  setSetting: (key: string, value: string) => invoke<void>("set_setting", { key, value }),
  openDataDir: () => invoke<void>("open_data_dir"),
  startCapture: () => invoke<void>("start_capture"),
  bindCaptureShortcut: (shortcut: string) => invoke<void>("bind_capture_shortcut", { shortcut }),
};
