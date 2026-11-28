/**
 * Mode → tool routing for the primary landing pages.
 *
 * Every landing page declares a `mode` (e.g. `mode="merge"` on /merge-pdf).
 * This module resolves that mode to the tool id that actually implements it,
 * plus the option overrides that select the right behaviour inside the tool.
 *
 * The PrimaryShell uses this to run the REAL tool (via `runToolById`) instead
 * of a demo echo processor, so the landing pages are functional facades no
 * more: files dropped on /merge-pdf are genuinely merged by `pdf-studio`.
 *
 * Modes are grouped by the tool that serves them. When adding a landing page,
 * add its mode here — pages with an unmapped mode fall back to the workbench
 * link (see `unmappedModeWarning`).
 */

export interface ModeRoute {
  /** Tool id in the registry that implements this mode. */
  toolId: string;
  /** Option overrides passed to the tool (usually `{ mode: <value> }`). */
  options?: Record<string, string | number | boolean>;
  /** True when the tool combines several dropped files into one result. */
  multiple?: boolean;
}

/**
 * The canonical mapping. Keys match the `mode=` attribute used by landing
 * pages under `src/pages/*.astro`.
 */
export const MODE_ROUTES: Record<string, ModeRoute> = {
  /* ---------------------------------------------------------------- PDF studio */
  merge: { toolId: 'pdf-studio', options: { mode: 'merge' }, multiple: true },
  split: { toolId: 'pdf-studio', options: { mode: 'split' } },
  organize: { toolId: 'pdf-studio', options: { mode: 'organize' } },
  crop: { toolId: 'pdf-studio', options: { mode: 'crop' } },
  resize: { toolId: 'image-resize', options: { mode: 'fit', width: 1920, height: 1920 } },
  rotate: { toolId: 'pdf-studio', options: { mode: 'organize', rotate: 90 } },
  nup: { toolId: 'pdf-studio', options: { mode: 'nup' }, multiple: true },
  booklet: { toolId: 'pdf-studio', options: { mode: 'booklet' }, multiple: true },
  'compress-pdf': { toolId: 'pdf-compress' },
  'pdf-protect': { toolId: 'pdf-protect' },
  'pdf-unlock': { toolId: 'pdf-unlock' },
  'pdf-watermark': { toolId: 'pdf-watermark' },
  'pdf-redact': { toolId: 'pdf-redact' },
  'pdf-repair': { toolId: 'pdf-repair' },
  'pdf-editor': { toolId: 'pdf-editor' },
  'pdf-fill-form': { toolId: 'pdf-fill-form' },
  'pdf-sign': { toolId: 'pdf-sign' },
  'pdf-page-numbers': { toolId: 'pdf-page-numbers' },
  'pdf-ocr': { toolId: 'pdf-ocr' },
  'pdf-image-convert': { toolId: 'pdf-image-convert' },
  'pdf-to-images': { toolId: 'pdf-image-convert', options: { direction: 'pdf-to-images' } },
  'images-to-pdf': {
    toolId: 'pdf-image-convert',
    options: { direction: 'images-to-pdf' },
    multiple: true,
  },
  'remove-pdf-metadata': { toolId: 'pdf-metadata', options: { clearAll: true } },
  'pdf-to-text': { toolId: 'pdf-extract-text' },
  'pdf-to-word': { toolId: 'pdf-to-office', options: { targetFormat: 'docx' } },
  'pdf-to-excel': { toolId: 'pdf-to-office', options: { targetFormat: 'xlsx' } },
  'pdf-to-powerpoint': { toolId: 'pdf-to-office', options: { targetFormat: 'pptx' } },
  'pdf-to-markdown': { toolId: 'pdf-to-office', options: { targetFormat: 'md' } },
  'pdf-to-html': { toolId: 'pdf-to-office', options: { targetFormat: 'html' } },
  'word-to-pdf': { toolId: 'office-to-pdf' },
  'excel-to-pdf': { toolId: 'office-to-pdf' },
  'powerpoint-to-pdf': { toolId: 'office-to-pdf' },
  'odt-to-pdf': { toolId: 'office-to-pdf' },
  'html-to-pdf': { toolId: 'office-to-pdf' },
  'markdown-to-pdf': { toolId: 'office-to-pdf' },
  'epub-converter': { toolId: 'epub-converter' },

  /* ------------------------------------------------------------------ images */
  'background-remover': { toolId: 'background-remover' },
  'image-crop': { toolId: 'image-crop' },
  'image-split': { toolId: 'image-splitter' },
  'image-rotate': { toolId: 'image-rotate' },
  'image-filters': { toolId: 'image-filters' },
  'image-add-text': { toolId: 'image-add-text' },
  'image-watermark': { toolId: 'image-watermark' },
  'image-blur-redact': { toolId: 'image-blur-redact' },
  'image-collage': { toolId: 'image-collage' },
  'image-upscale': { toolId: 'image-upscale' },
  'image-ocr': { toolId: 'image-ocr' },
  'exam-photo-resizer': { toolId: 'exam-photo-resizer' },
  'passport-photo-maker': { toolId: 'exam-photo-resizer' },
  'heic-to-jpg': { toolId: 'image-studio-batch', options: { mode: 'convert', format: 'jpeg' } },
  'jpg-to-png': { toolId: 'image-convert', options: { to: 'png' } },
  'png-to-jpg': { toolId: 'image-convert', options: { to: 'jpeg' } },
  'webp-to-jpg': { toolId: 'image-convert', options: { to: 'jpeg' } },
  'image-to-webp': { toolId: 'image-convert', options: { to: 'webp' } },
  'svg-to-png': { toolId: 'svg-to-png' },
  compress: { toolId: 'image-studio-batch', options: { mode: 'compress' } },
  'resize-20kb': {
    toolId: 'image-studio-batch',
    options: { mode: 'compress', compressionMode: 'targetSize', targetSizeKb: 20 },
  },
  'resize-50kb': {
    toolId: 'image-studio-batch',
    options: { mode: 'compress', compressionMode: 'targetSize', targetSizeKb: 50 },
  },
  'image-diff': { toolId: 'image-diff' },
  'image-crop-circle': { toolId: 'image-crop', options: { shape: 'circle' } },
  'pdf-diff': { toolId: 'pdf-diff', multiple: true },
  'spreadsheet-diff': { toolId: 'spreadsheet-diff', multiple: true },
  'csv-split': { toolId: 'csv-split' },
  'docx-to-markdown': { toolId: 'docx-to-markdown' },
  'face-blur': { toolId: 'face-blur' },

  /* ------------------------------------------------------------------ video */
  'video-trim': { toolId: 'video-trim' },
  'video-cut': { toolId: 'video-trim' },
  'video-compress': { toolId: 'video-compress' },
  'video-compress-whatsapp': { toolId: 'video-compress', options: { preset: 'size-25' } },
  'video-compress-discord': { toolId: 'video-compress', options: { preset: 'size-50' } },
  'resize-video-for-instagram': { toolId: 'video-editor', options: { operation: 'reframe' } },
  'change-video-speed': { toolId: 'video-editor', options: { operation: 'speed' } },
  'rotate-video': { toolId: 'video-editor', options: { operation: 'rotate' } },
  'mute-video': { toolId: 'video-editor', options: { operation: 'mute' } },
  'crop-video': { toolId: 'video-editor', options: { operation: 'reframe' } },
  'merge-videos': { toolId: 'video-editor', multiple: true },
  'add-text-to-video': { toolId: 'video-editor' },
  'add-audio-to-video': { toolId: 'video-editor' },
  'add-subtitles-to-video': { toolId: 'video-editor' },
  'video-to-mp3': { toolId: 'video-extract-audio' },
  'mp4-to-mp3': { toolId: 'video-extract-audio' },
  'video-to-gif': { toolId: 'video-to-gif' },
  'gif-to-mp4': { toolId: 'video-convert', options: { container: 'mp4' } },
  'mp4-to-webm': { toolId: 'video-convert', options: { container: 'webm' } },
  'webm-to-mp4': { toolId: 'video-convert', options: { container: 'mp4' } },
  'mkv-to-mp4': { toolId: 'video-convert', options: { container: 'mp4' } },
  'mov-to-mp4': { toolId: 'video-convert', options: { container: 'mp4' } },
  'screen-recorder': { toolId: 'screen-recorder' },
  'webcam-recorder': { toolId: 'webcam-recorder' },

  /* ------------------------------------------------------------------ audio */
  'audio-trim': { toolId: 'audio-trim' },
  'audio-merge': { toolId: 'audio-merge', multiple: true },
  'noise-reduction': { toolId: 'noise-reduction' },
  'mp3-cutter': { toolId: 'audio-trim' },
  'm4a-to-mp3': { toolId: 'audio-convert', options: { format: 'mp3' } },
  'wav-to-mp3': { toolId: 'audio-convert', options: { format: 'mp3' } },
  'speech-to-text': { toolId: 'speech-to-text' },
  'subtitle-generator': { toolId: 'speech-to-text' },
  'text-to-speech': { toolId: 'text-to-speech' },
  'voice-recorder': { toolId: 'voice-recorder' },
  'ringtone-maker': { toolId: 'audio-trim' },

  /* ----------------------------------------------------------- data & office */
  'csv-to-json': { toolId: 'csv-to-json' },
  'json-to-csv': { toolId: 'json-to-csv' },
  'csv-diff': { toolId: 'csv-diff' },
  'diff-text': { toolId: 'diff-text' },
  'local-doc-ai': { toolId: 'local-doc-ai' },
  'translate-documents': { toolId: 'translate-documents' },
  'spreadsheet-viewer': { toolId: 'spreadsheet-viewer' },
  'csv-to-excel': { toolId: 'spreadsheet-viewer', options: { format: 'xlsx' } },
  'excel-to-csv': { toolId: 'spreadsheet-viewer', options: { format: 'csv' } },
  'invoice-generator': { toolId: 'invoice-generator' },
  'zip-create': { toolId: 'zip-create', multiple: true },
  'zip-extract': { toolId: 'zip-extract' },
  'file-encrypt': { toolId: 'file-encrypt' },
};

/** Distinct tool ids referenced by the routes (for tests and preloading). */
export function modeRouteToolIds(): string[] {
  return [...new Set(Object.values(MODE_ROUTES).map((r) => r.toolId))];
}

/**
 * Resolve a landing-page mode to its tool route. Returns `undefined` for
 * unmapped modes so callers can fall back to linking the full workbench.
 */
export function resolveModeRoute(mode: string): ModeRoute | undefined {
  return MODE_ROUTES[mode];
}
