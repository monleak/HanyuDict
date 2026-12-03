import { useEffect, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import Icon from "./Icon";

type Props = { screen: string };

export default function TitleBar({ screen }: Props) {
  const [maxed, setMaxed] = useState(false);

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    let stop = false;
    void (async () => {
      try {
        const win = getCurrentWindow();
        const now = await win.isMaximized();
        if (!stop) setMaxed(now);
        const off = await win.onResized(() => {
          void win.isMaximized().then((value) => {
            if (!stop) setMaxed(value);
          });
        });
        if (stop) off();
        else unlisten = off;
      } catch {
        /* cửa trình duyệt không có khung Tauri */
      }
    })();
    return () => {
      stop = true;
      unlisten?.();
    };
  }, []);

  async function run(action: "min" | "max" | "close") {
    try {
      const win = getCurrentWindow();
      if (action === "min") await win.minimize();
      if (action === "close") await win.close();
      if (action === "max") {
        await win.toggleMaximize();
        setMaxed(await win.isMaximized());
      }
    } catch {
      /* cửa trình duyệt không có khung Tauri */
    }
  }

  return (
    <header className="titlebar">
      <div className="titlebar-drag" data-tauri-drag-region>
        <span className="titlebar-name" data-tauri-drag-region>
          HanyuDict
        </span>
        <span className="titlebar-sep" data-tauri-drag-region />
        <span className="titlebar-screen" data-tauri-drag-region>
          {screen}
        </span>
      </div>
      <div className="titlebar-controls">
        <button type="button" className="win-btn" aria-label="Thu nhỏ" title="Thu nhỏ" onClick={() => void run("min")}>
          <Icon name="minus" />
        </button>
        <button
          type="button"
          className="win-btn"
          aria-label={maxed ? "Khôi phục" : "Phóng to"}
          title={maxed ? "Khôi phục" : "Phóng to"}
          onClick={() => void run("max")}
        >
          <Icon name={maxed ? "restore" : "square"} />
        </button>
        <button type="button" className="win-btn close" aria-label="Đóng" title="Đóng" onClick={() => void run("close")}>
          <Icon name="x" />
        </button>
      </div>
    </header>
  );
}
