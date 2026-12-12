const LATEST_API = "https://api.github.com/repos/monleak/HanyuDict/releases/latest";
const LATEST_PAGE = "https://github.com/monleak/HanyuDict/releases/latest";

function versionParts(value: string): number[] {
  const core = value.trim().replace(/^v/i, "").split("-")[0] ?? "";
  if (!core) return [];
  return core.split(".").map((part) => {
    const n = Number.parseInt(part, 10);
    return Number.isFinite(n) ? n : 0;
  });
}

export function isNewerVersion(latest: string, current: string): boolean {
  const next = versionParts(latest);
  const now = versionParts(current);
  if (next.length === 0 || now.length === 0) return false;
  const count = Math.max(next.length, now.length);
  for (let i = 0; i < count; i++) {
    const delta = (next[i] ?? 0) - (now[i] ?? 0);
    if (delta > 0) return true;
    if (delta < 0) return false;
  }
  return false;
}

function releasePage(htmlUrl: unknown): string {
  if (typeof htmlUrl !== "string") return LATEST_PAGE;
  try {
    const url = new URL(htmlUrl);
    if (url.protocol !== "https:" || url.hostname !== "github.com") return LATEST_PAGE;
    if (!url.pathname.startsWith("/monleak/HanyuDict/releases/")) return LATEST_PAGE;
    return url.toString();
  } catch {
    return LATEST_PAGE;
  }
}

/** Returns the latest release page when a newer version exists. Network failure returns null. */
export async function checkForUpdate(current: string): Promise<string | null> {
  if (!current.trim()) return null;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const res = await fetch(LATEST_API, { signal: ctrl.signal });
    if (!res.ok) return null;
    const data = (await res.json()) as { tag_name?: unknown; html_url?: unknown };
    if (typeof data.tag_name !== "string" || !isNewerVersion(data.tag_name, current)) return null;
    return releasePage(data.html_url);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function openReleasePage(url: string): Promise<void> {
  let inTauri = false;
  try {
    const { isTauri } = await import("@tauri-apps/api/core");
    inTauri = isTauri();
  } catch {
    inTauri = false;
  }
  if (inTauri) {
    try {
      const { openUrl } = await import("@tauri-apps/plugin-opener");
      await openUrl(url);
    } catch {
      /* Máy không mở được trình duyệt — không chặn app. */
    }
    return;
  }
  try {
    window.open(url, "_blank", "noopener,noreferrer");
  } catch {
    /* Không có trình duyệt. */
  }
}
