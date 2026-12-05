import type { AppInfo } from "../lib/types";
import { api } from "../lib/api";
import Icon from "./Icon";

type Props = {
  script: "hans" | "hant";
  info: AppInfo | null;
  appVersion: string;
  hasNeural: boolean;
  recordingShortcut: boolean;
  captureShortcut: string;
  onScript: (value: string) => void;
  onRecord: () => void;
  onDefaultShortcut: () => void;
  onDisableShortcut: () => void;
  onClearHistory: () => void;
  onClearFavorites: () => void;
};

export default function SettingsScreen({
  script,
  info,
  appVersion,
  hasNeural,
  recordingShortcut,
  captureShortcut,
  onScript,
  onRecord,
  onDefaultShortcut,
  onDisableShortcut,
  onClearHistory,
  onClearFavorites,
}: Props) {
  return (
    <section className="settings-page">
      <h2>Cài đặt</h2>
      <label>
        Chữ Hán hiển thị{" "}
        <select value={script} onChange={(e) => onScript(e.target.value)}>
          <option value="hans">Giản thể</option>
          <option value="hant">Phồn thể</option>
        </select>
      </label>
      <div className="shortcut-row">
        <span>Phím chụp màn hình</span>
        <strong>{recordingShortcut ? "Nhấn tổ hợp phím…" : captureShortcut || "Đang tắt"}</strong>
        <button type="button" onClick={onRecord}>
          <Icon name="keyboard" />
          Đặt phím
        </button>
        <button type="button" onClick={onDefaultShortcut}>
          <Icon name="rotate" />
          Mặc định
        </button>
        <button type="button" onClick={onDisableShortcut}>
          <Icon name="power" />
          Tắt
        </button>
      </div>
      <p className="muted">Phiên bản {appVersion || "…"}</p>
      <p className="muted">
        Lõi: {info?.coreName} (phiên bản {info?.coreVersion}). Cài bản app mới sẽ tự cập nhật lõi, giữ gói user / lịch sử
        / sổ từ / nghĩa đã sửa.
      </p>
      <p className="muted">Thư mục dữ liệu: {info?.dataDir}</p>
      <p>
        Neural:{" "}
        {hasNeural
          ? "đã có model offline (pivot qua tiếng Anh)."
          : "chưa có model — chạy data/scripts/download_mt_models.ps1"}
      </p>
      <div className="toolbar">
        <button type="button" onClick={() => void api.openDataDir()}>
          <Icon name="folder" />
          Mở thư mục dữ liệu
        </button>
        <button type="button" onClick={onClearHistory}>
          <Icon name="trash" />
          Xóa lịch sử
        </button>
        <button type="button" onClick={onClearFavorites}>
          <Icon name="trash" />
          Xóa sổ từ
        </button>
      </div>
    </section>
  );
}
