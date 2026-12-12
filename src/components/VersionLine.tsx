type Props = {
  version: string;
  updateUrl: string | null;
  onUpdate: () => void;
};

export default function VersionLine({ version, updateUrl, onUpdate }: Props) {
  return (
    <div className="version-line">
      <span>Phiên bản {version || "…"}</span>
      {updateUrl ? (
        <button type="button" className="version-update" onClick={onUpdate}>
          Cập nhật
        </button>
      ) : null}
    </div>
  );
}
