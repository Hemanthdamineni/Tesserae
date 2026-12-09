/**
 * Pinned ("favourite") tools, remembered in `localStorage` only.
 *
 * Mirrors `recent-tools.ts`: a blocked or full store simply means nothing is
 * pinned — it is never an error, and nothing leaves the device.
 */
import { parseRecentTools, type RecentTool } from './recent-tools';
/** The `localStorage` key the pinned-tool list is kept under. */
export const PINNED_TOOLS_KEY = 'tb-pinned-tools';
/** How many tools can be pinned at once. */
export const PINNED_TOOLS_LIMIT = 12;
/** A pinned tool: the same shape the recent list stores. */
export type PinnedTool = RecentTool;
type ReadableStorage = Pick<Storage, 'getItem'>;
type WritableStorage = ReadableStorage & Pick<Storage, 'setItem' | 'removeItem'>;
/** Read the pinned list from a store that may be missing or blocked. */
export function readPinnedTools(storage: ReadableStorage | null | undefined): PinnedTool[] {
  try {
    const raw = storage?.getItem(PINNED_TOOLS_KEY) ?? null;
    return parsePinned(raw, PINNED_TOOLS_LIMIT);
  } catch {
    return [];
  }
}
/**
 * Parse a stored list, keeping up to `limit` well-formed entries. The cap is
 * passed in because `recent-tools`' own parser stops at its smaller limit.
 */
function parsePinned(raw: string | null, limit: number): PinnedTool[] {
  const seen = new Set<string>();
  return parseRecentTools(raw, Number.MAX_SAFE_INTEGER)
    .filter((tool) => !seen.has(tool.id) && seen.add(tool.id))
    .slice(0, limit);
}
/** Whether a tool id is pinned. */
export function isToolPinned(storage: ReadableStorage | null | undefined, id: string): boolean {
  return readPinnedTools(storage).some((tool) => tool.id === id);
}
/** Pin an unpinned tool, or unpin it; returns the list now stored. */
export function togglePinnedTool(
  storage: WritableStorage | null | undefined,
  entry: PinnedTool,
): PinnedTool[] {
  const current = readPinnedTools(storage);
  const next = current.some((tool) => tool.id === entry.id)
    ? current.filter((tool) => tool.id !== entry.id)
    : [entry, ...current].slice(0, PINNED_TOOLS_LIMIT);
  try {
    storage?.setItem(PINNED_TOOLS_KEY, JSON.stringify(next));
  } catch {
    /* a blocked or full store is not fatal */
  }
  return next;
}
/** Remove every pinned tool; returns the (now empty) list. */
export function clearPinnedTools(storage: WritableStorage | null | undefined): PinnedTool[] {
  try {
    storage?.removeItem(PINNED_TOOLS_KEY);
  } catch {
    /* nothing to clear when the store is blocked */
  }
  return [];
}
