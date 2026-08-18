import { invoke } from "@tauri-apps/api/core";
import type {
  AppInfo,
  EntryDetail,
  HistoryItem,
  ImportReport,
  PackInfo,
  SearchHit,
  TranslateResult,
} from "./types";

export const api = {
  search: (query: string) => invoke<SearchHit[]>("search_entries", { query }),
  getEntry: (id: number) => invoke<EntryDetail>("get_entry", { id }),
  history: () => invoke<HistoryItem[]>("list_history"),
  clearHistory: () => invoke<void>("clear_history"),
  toggleFavorite: (id: number) => invoke<boolean>("toggle_favorite", { id }),
  favorites: () => invoke<SearchHit[]>("list_favorites"),
  clearFavorites: () => invoke<void>("clear_favorites"),
  packs: () => invoke<PackInfo[]>("list_packs"),
  importPack: (path: string) => invoke<ImportReport>("import_pack", { path }),
  scanPacks: () => invoke<ImportReport[]>("scan_packs"),
  setPackEnabled: (id: string, enabled: boolean) =>
    invoke<void>("set_pack_enabled", { id, enabled }),
  removePack: (id: string) => invoke<void>("remove_pack", { id }),
  exportPack: (id: string, path: string) => invoke<void>("export_pack", { id, path }),
  translate: (text: string, direction: string) =>
    invoke<TranslateResult>("translate_text", { text, direction }),
  convert: (text: string, to: string) => invoke<string>("convert_script", { text, to }),
  dataDir: () => invoke<string>("data_dir"),
  appInfo: () => invoke<AppInfo>("app_info"),
  settings: () => invoke<Record<string, string>>("get_settings"),
  setSetting: (key: string, value: string) => invoke<void>("set_setting", { key, value }),
  openDataDir: () => invoke<void>("open_data_dir"),
};
