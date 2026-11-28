import type { PDFDocumentProxy } from 'pdfjs-dist';
import type { BookmarkRow, OrganizerPage } from './plan';

/** The mutable panel state shared by the grid, the outline and the export step. */
export interface OrganizeState {
  file: File | null;
  pdfDoc: PDFDocumentProxy | null;
  pages: OrganizerPage[];
  originalPages: OrganizerPage[];
  nextId: number;
  bookmarks: BookmarkRow[];
  originalBookmarks: BookmarkRow[];
  nextBookmarkId: number;
  dragId: number | null;
  /** The canvas of every page, reused across re-renders. */
  thumbs: Map<number, HTMLCanvasElement>;
  /** The rotation each canvas was last drawn at. */
  rendered: Map<number, number>;
}
