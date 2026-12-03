export const DEFAULT_CAPTURE_SHORTCUT = "Ctrl+Shift+S";

const RESERVED = new Set(["Ctrl+K", "Ctrl+H", "Ctrl+L", "Ctrl+I"]);

export function isReservedShortcut(accelerator: string): boolean {
  return RESERVED.has(accelerator);
}

export function isModifierCode(code: string): boolean {
  return (
    code.startsWith("Control") ||
    code.startsWith("Alt") ||
    code.startsWith("Shift") ||
    code.startsWith("Meta")
  );
}

function codeToToken(code: string): string | null {
  if (code.startsWith("Key") && code.length === 4) return code.slice(3).toUpperCase();
  if (code.startsWith("Digit")) return code.slice(5);
  if (/^F([1-9]|1\d|2[0-4])$/.test(code)) return code;
  return null;
}

/** Accelerator Tauri understands, or null when the event is only a modifier. */
export function eventToAccelerator(e: KeyboardEvent): string | null {
  if (e.repeat || isModifierCode(e.code)) return null;
  const key = codeToToken(e.code);
  if (!key) return null;
  if (!e.ctrlKey && !e.altKey && !e.shiftKey && !e.metaKey) return null;
  const parts: string[] = [];
  if (e.ctrlKey) parts.push("Ctrl");
  if (e.altKey) parts.push("Alt");
  if (e.shiftKey) parts.push("Shift");
  if (e.metaKey) parts.push("Super");
  parts.push(key);
  return parts.join("+");
}
