export type Clipboard = { ids: string[]; operation: "move" | "copy"; parent?: string };
const key = "sidenotes.clipboard";
let memory: Clipboard | null = null;

export function storeClipboard(value: Clipboard | null) {
  memory = value;
  try {
    if (value) sessionStorage.setItem(key, JSON.stringify(value));
    else sessionStorage.removeItem(key);
  } catch { /* Navigation still works in memory without session storage. */ }
}

export function readClipboard(): Clipboard | null {
  if (typeof window === "undefined") return null;
  try {
    const value = JSON.parse(sessionStorage.getItem(key) ?? "null");
    if (value && ["move", "copy"].includes(value.operation) && Array.isArray(value.ids) &&
        value.ids.length && value.ids.every((id: unknown) => typeof id === "string")) return value;
    return null;
  } catch { return memory; }
}
