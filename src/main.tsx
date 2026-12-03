import React from "react";
import ReactDOM from "react-dom/client";
import { getCurrentWindow } from "@tauri-apps/api/window";
import App from "./App";
import CaptureOverlay from "./components/CaptureOverlay";

function isCaptureWindow() {
  try {
    return getCurrentWindow().label.startsWith("capture-");
  } catch {
    return false;
  }
}

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    {isCaptureWindow() ? <CaptureOverlay /> : <App />}
  </React.StrictMode>,
);
