/** One header line split into its lowercased name and trimmed value. */
export interface HeaderEntry {
  name: string;
  value: string;
}

/**
 * Split a pasted header block into name/value pairs.
 * Blank lines and obsolete folded continuation lines are ignored.
 */
export function parseHeaderBlock(text: string): HeaderEntry[] {
  const entries: HeaderEntry[] = [];
  for (const raw of text.split(/\r\n|\r|\n/)) {
    if (!raw.trim() || /^[ \t]/.test(raw)) continue;
    const line = raw.trim();
    const colon = line.indexOf(':');
    if (colon < 1) continue;
    entries.push({
      name: line.slice(0, colon).trim().toLowerCase(),
      value: line.slice(colon + 1).trim(),
    });
  }
  return entries;
}
