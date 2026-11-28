import { planToJson, type PlanEntry } from '@/tools/pdf/pdf-organize.core';

/* -------------------------------------------------------------------------- */
/*  Pure helpers — the plan maths, testable without a DOM                      */
/* -------------------------------------------------------------------------- */

/** A page on the grid: a plan entry plus a stable id used to track its DOM. */
export interface OrganizerPage extends PlanEntry {
  /** Stable id — survives reordering, rotation and deletion. */
  id: number;
}

/** Move the page at `from` to `to`. Out-of-range moves are ignored. */
export function movePage(pages: OrganizerPage[], from: number, to: number): OrganizerPage[] {
  if (from < 0 || from >= pages.length) return pages;
  const target = Math.max(0, Math.min(pages.length - 1, to));
  if (target === from) return pages;
  const next = pages.slice();
  const [moved] = next.splice(from, 1);
  next.splice(target, 0, moved!);
  return next;
}

/** Turn the page at `index` by `delta` degrees (clockwise). */
export function rotatePage(pages: OrganizerPage[], index: number, delta: number): OrganizerPage[] {
  if (index < 0 || index >= pages.length) return pages;
  const step = (((Math.round(delta / 90) * 90) % 360) + 360) % 360;
  const next = pages.slice();
  const page = next[index]!;
  next[index] = { ...page, rotate: (page.rotate + step) % 360 };
  return next;
}

/** Drop the page at `index`. */
export function removePage(pages: OrganizerPage[], index: number): OrganizerPage[] {
  if (index < 0 || index >= pages.length) return pages;
  const next = pages.slice();
  next.splice(index, 1);
  return next;
}

/** Insert a blank page at `at` (0 = the very beginning). */
export function insertBlankPage(
  pages: OrganizerPage[],
  at: number,
  sizeId: string,
  id: number,
): OrganizerPage[] {
  const index = Math.max(0, Math.min(pages.length, at));
  const next = pages.slice();
  next.splice(index, 0, { id, rotate: 0, blank: true, size: sizeId });
  return next;
}

/** The JSON page plan the tool understands. */
export function buildPlan(pages: OrganizerPage[]): string {
  return planToJson(pages);
}

/** "page 2 of 5" / "blank page 3 of 5" — the name used in labels. */
export function describePage(page: OrganizerPage, index: number, total: number): string {
  return page.blank ? `blank page ${index + 1} of ${total}` : `page ${index + 1} of ${total}`;
}

/** "3, 1, blank, 2" — the current order, for the live region. */
export function describeOrder(pages: OrganizerPage[]): string {
  if (!pages.length) return 'no pages';
  return pages.map((page) => (page.blank ? 'blank' : String(page.source))).join(', ');
}

/** The output file name derived from the source name. */
export function outputNameFor(name: string): string {
  const base = name.replace(/\.pdf$/i, '').trim() || 'document';
  return `${base}-organized.pdf`;
}

/* -------------------------------------------------------------------------- */
/*  Bookmarks — the outline is edited as a flat list of nested rows            */
/* -------------------------------------------------------------------------- */

/** A bookmark row: a title, its nesting level (1 = top) and its target page. */
export interface BookmarkRow {
  id: number;
  title: string;
  level: number;
  /** The grid page it points at, or null for an entry without a destination. */
  pageId: number | null;
}

/** A pdf.js outline node resolved to a 1-based source page (or null). */
export interface OutlineEntry {
  title: string;
  page: number | null;
  children: OutlineEntry[];
}

/** Flatten a resolved outline into rows, mapping source pages onto grid pages. */
export function outlineToRows(
  entries: OutlineEntry[],
  pages: OrganizerPage[],
  startId: number,
): BookmarkRow[] {
  const rows: BookmarkRow[] = [];
  const walk = (nodes: OutlineEntry[], level: number): void => {
    for (const node of nodes) {
      const page = pages.find((candidate) => candidate.source === node.page);
      rows.push({
        id: startId + rows.length,
        title: node.title,
        level,
        pageId: page ? page.id : null,
      });
      walk(node.children, level + 1);
    }
  };
  walk(entries, 1);
  return rows;
}

/** Indent or outdent one row by one level, keeping the tree well formed. */
export function setBookmarkLevel(rows: BookmarkRow[], index: number, delta: number): BookmarkRow[] {
  const row = rows[index];
  if (!row) return rows;
  const previous = rows[index - 1];
  const deepest = previous ? previous.level + 1 : 1;
  const level = Math.max(1, Math.min(deepest, row.level + delta));
  if (level === row.level) return rows;
  const next = rows.slice();
  next[index] = { ...row, level };
  return next;
}

/** Move one bookmark, and its nested children, past the neighbouring sibling. */
export function moveBookmark(rows: BookmarkRow[], index: number, direction: -1 | 1): BookmarkRow[] {
  const row = rows[index];
  if (!row) return rows;
  const end = subtreeEnd(rows, index);
  if (direction === 1) {
    const next = rows[end];
    if (!next || next.level < row.level) return rows;
    const nextEnd = subtreeEnd(rows, end);
    return [
      ...rows.slice(0, index),
      ...rows.slice(end, nextEnd),
      ...rows.slice(index, end),
      ...rows.slice(nextEnd),
    ];
  }
  const previous = previousSibling(rows, index);
  if (previous < 0) return rows;
  return [
    ...rows.slice(0, previous),
    ...rows.slice(index, end),
    ...rows.slice(previous, index),
    ...rows.slice(end),
  ];
}

/** The end (exclusive) of the subtree rooted at `index`. */
export function subtreeEnd(rows: BookmarkRow[], index: number): number {
  const level = rows[index]!.level;
  let end = index + 1;
  while (end < rows.length && rows[end]!.level > level) end += 1;
  return end;
}

/** The start of the previous sibling of `index`, or -1 when it is the first. */
export function previousSibling(rows: BookmarkRow[], index: number): number {
  const level = rows[index]!.level;
  for (let i = index - 1; i >= 0; i--) {
    const candidate = rows[i]!.level;
    if (candidate === level) return i;
    if (candidate < level) break;
  }
  return -1;
}

/** The JSON outline the tool writes: `[{ title, page, children }]`. */
export function buildBookmarks(rows: BookmarkRow[], pages: OrganizerPage[]): string {
  const roots: OutlineEntry[] = [];
  const stack: { level: number; node: OutlineEntry }[] = [];
  for (const row of rows) {
    const title = row.title.trim();
    if (!title) continue;
    const page = row.pageId === null ? 0 : pages.findIndex((entry) => entry.id === row.pageId) + 1;
    const node: OutlineEntry = { title, page: page > 0 ? page : null, children: [] };
    const level = Math.min(row.level, (stack[stack.length - 1]?.level ?? 0) + 1);
    while (stack.length && stack[stack.length - 1]!.level >= level) stack.pop();
    const parent = stack[stack.length - 1];
    if (parent) parent.node.children.push(node);
    else roots.push(node);
    stack.push({ level, node });
  }
  return JSON.stringify(roots);
}
