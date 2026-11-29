/**
 * Point pdf.js at its worker bundle.
 *
 * File tools run inside a Web Worker, where `window` is undefined, so a
 * `typeof window !== 'undefined'` guard silently leaves `workerSrc` empty and
 * every `getDocument()` call fails with "No GlobalWorkerOptions.workerSrc
 * specified". The assignment is safe in both scopes; only the jsdom test path
 * (which uses pdf.js's legacy build on the main thread) skips it.
 *
 * Lives apart from `shared.ts` so worker-safe cores can use it without pulling
 * pdf-lib into their bundle.
 */
export function configurePdfWorker(pdfjs: { GlobalWorkerOptions: { workerSrc: string } }): void {
  if (typeof process !== 'undefined' && process.env?.NODE_ENV === 'test') return;
  pdfjs.GlobalWorkerOptions.workerSrc = new URL(
    'pdfjs-dist/build/pdf.worker.min.mjs',
    import.meta.url,
  ).href;
}
