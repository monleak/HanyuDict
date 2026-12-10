import { useState } from "react";
import type { PackInfo } from "../lib/types";
import { isUserPack } from "../lib/types";
import AddEntry from "./AddEntry";
import Icon from "./Icon";

type Props = {
  packs: PackInfo[];
  onImport: () => void;
  onScan: () => void;
  onTemplate: (kind: "json" | "csv") => void;
  onExport: (id: string) => void;
  onToggle: (id: string, enabled: boolean) => void;
  onRemove: (pack: PackInfo) => void;
  onAddToWordbook: (pack: PackInfo) => Promise<void>;
  onStatus: (msg: string) => void;
  onSaved: () => void;
};

export default function PacksScreen({
  packs,
  onImport,
  onScan,
  onTemplate,
  onExport,
  onToggle,
  onRemove,
  onAddToWordbook,
  onStatus,
  onSaved,
}: Props) {
  const [saving, setSaving] = useState<string | null>(null);

  async function addToWordbook(pack: PackInfo) {
    setSaving(pack.id);
    try {
      await onAddToWordbook(pack);
    } finally {
      setSaving(null);
    }
  }
  return (
    <section className="packs pad">
      <AddEntry onStatus={onStatus} onSaved={onSaved} />
      <h2>Gói từ file</h2>
      <p>
        Bổ sung từ điển bằng file JSON / CSV / .hydict trên máy (USB). Không cần mạng, không cần cài lại app. Gói{" "}
        <b>Anh–Việt (tự động hoá)</b> đã nằm trong lõi: tra PLC, VFD, cảm biến, ISA tag…
      </p>
      <div className="toolbar">
        <button type="button" className="primary" onClick={onImport}>
          <Icon name="filePlus" />
          Thêm gói…
        </button>
        <button type="button" onClick={onScan}>
          <Icon name="scan" />
          Quét thư mục packs
        </button>
        <button type="button" onClick={() => onTemplate("json")}>
          <Icon name="braces" />
          Mẫu JSON…
        </button>
        <button type="button" onClick={() => onTemplate("csv")}>
          <Icon name="table" />
          Mẫu CSV…
        </button>
      </div>
      <p className="muted">
        Mẫu JSON là một gói nhập được, kèm giải thích từng trường trong <b>_huong_dan</b> (app bỏ qua khi nhập). Mẫu CSV
        có cột simplified, traditional, pinyin, hsk, senses. Nhiều nghĩa cách nhau bằng dấu |. CSV không có ví dụ.
      </p>
      <table>
        <thead>
          <tr>
            <th>Tên</th>
            <th>Mục từ</th>
            <th>Ưu tiên</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {packs.map((p) => (
            <tr key={p.id}>
              <td>
                <b>{p.name}</b>
                <div className="muted">{p.id}</div>
              </td>
              <td>{p.entryCount}</td>
              <td>{p.priority}</td>
              <td className="row-actions">
                <label>
                  <input
                    type="checkbox"
                    checked={p.enabled}
                    disabled={p.id === "core"}
                    onChange={(e) => onToggle(p.id, e.target.checked)}
                  />{" "}
                  Bật
                </label>
                <button type="button" onClick={() => onExport(p.id)}>
                  <Icon name="upload" />
                  Xuất
                </button>
                {isUserPack(p.id) && p.entryCount > 0 && (
                  <button type="button" disabled={saving === p.id} onClick={() => void addToWordbook(p)}>
                    <Icon name="bookmark" />
                    {saving === p.id ? "Đang thêm…" : "Vào sổ từ"}
                  </button>
                )}
                {isUserPack(p.id) && (
                  <button type="button" onClick={() => onRemove(p)}>
                    <Icon name="trash" />
                    Gỡ
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
