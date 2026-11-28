import type { FileToolModule, FileRunInput, FileRunResult } from '@/lib/types';
import { ToolError } from '@/lib/types';
import { PDFDocument, abort, assertPdfWithinLimit, output, resolve } from './shared';
import {
  mergePdfDocuments,
  splitByRange,
  splitEveryNPages,
  applyStudioPagePlan,
  cropPdfPages,
  resizePdfPages,
  nUpPdfPages,
  bookletPdfPages,
  halvePdfPages,
  extractEmbeddedImages,
  readBookmarks,
  writeBookmarks,
  remapBookmarks,
  planPageMap,
  mergeBookmarks,
  type StudioPageEntry,
} from './pdf-studio.core';
import { meta } from './pdf-studio.meta';
import { zipSync } from 'fflate';

async function loadDocuments(files: readonly File[], input: FileRunInput): Promise<PDFDocument[]> {
  const docs: PDFDocument[] = [];
  for (let i = 0; i < files.length; i++) {
    abort(input);
    const file = files[i]!;
    assertPdfWithinLimit(file.size);
    if (!file.size) throw new ToolError(`"${file.name}" is empty.`);
    try {
      const buffer = await file.arrayBuffer();
      const doc = await PDFDocument.load(new Uint8Array(buffer), {
        ignoreEncryption: false,
      });
      docs.push(doc);
    } catch (error) {
      if (error instanceof ToolError) throw error;
      const message = error instanceof Error ? error.message : '';
      if (/password|encrypted/i.test(message)) {
        throw new ToolError(`"${file.name}" is password-protected — unlock it first.`);
      }
      throw new ToolError(`"${file.name}" is not a valid, readable PDF.`);
    }
  }
  return docs;
}

async function run(input: FileRunInput): Promise<FileRunResult> {
  const o = resolve(input, meta);
  const { files, onProgress } = input;

  if (files.length === 0) {
    throw new ToolError('Choose at least one PDF file to process.');
  }

  onProgress?.(0.05, 'Reading PDF files');
  const docs = await loadDocuments(files, input);
  const primaryDoc = docs[0]!;
  abort(input);

  const mode = String(o.mode || 'organize');
  let resultBytes: Uint8Array;
  let defaultName = 'pdf-studio-output.pdf';

  switch (mode) {
    case 'merge': {
      if (docs.length < 2) {
        throw new ToolError('Choose at least two PDF files to merge.');
      }
      onProgress?.(0.2, 'Merging documents');
      const merged = await mergePdfDocuments(docs, (ratio) => {
        onProgress?.(0.2 + 0.7 * ratio, 'Merging pages');
      });
      writeBookmarks(
        merged,
        mergeBookmarks(
          docs,
          files.map((file) => file.name.replace(/\.pdf$/i, '')),
        ),
      );
      resultBytes = await merged.save();
      defaultName = 'merged.pdf';
      break;
    }

    case 'split': {
      onProgress?.(0.2, 'Splitting by page range');
      const range = String(o.range || 'all');
      const splitDoc = await splitByRange(primaryDoc, range);
      resultBytes = await splitDoc.save();
      defaultName = 'split-output.pdf';
      break;
    }

    case 'split-n': {
      onProgress?.(0.2, 'Splitting document batches');
      const n = Number(o.splitN || 1);
      const chunks = await splitEveryNPages(primaryDoc, n);
      if (chunks.length === 1) {
        resultBytes = await chunks[0]!.save();
        defaultName = 'split-output.pdf';
      } else {
        const zipData: Record<string, Uint8Array> = {};
        for (let i = 0; i < chunks.length; i++) {
          zipData[`part-${i + 1}.pdf`] = await chunks[i]!.save();
        }
        resultBytes = zipSync(zipData);
        defaultName = 'split-documents.zip';
      }
      break;
    }

    case 'crop': {
      onProgress?.(0.2, 'Cropping page margins');
      const margin = Number(o.cropMargin || 20);
      const cropped = await cropPdfPages(primaryDoc, { margin });
      resultBytes = await cropped.save();
      defaultName = 'cropped.pdf';
      break;
    }

    case 'resize': {
      onProgress?.(0.2, 'Resizing pages');
      const targetSize = String(o.targetSize || 'a4');
      const resized = await resizePdfPages(primaryDoc, targetSize, 'fit');
      resultBytes = await resized.save();
      defaultName = `resized-${targetSize}.pdf`;
      break;
    }

    case 'nup': {
      onProgress?.(0.2, 'Imposing N-up layout');
      const layout = Number(o.nUpLayout || 2) as 2 | 4;
      const nupDoc = await nUpPdfPages(primaryDoc, layout);
      resultBytes = await nupDoc.save();
      defaultName = `${layout}-up.pdf`;
      break;
    }

    case 'booklet': {
      onProgress?.(0.2, 'Creating foldable booklet');
      const bookletDoc = await bookletPdfPages(primaryDoc);
      resultBytes = await bookletDoc.save();
      defaultName = 'booklet.pdf';
      break;
    }

    case 'halve': {
      onProgress?.(0.2, 'Halving double-page spreads');
      const halved = await halvePdfPages(primaryDoc);
      resultBytes = await halved.save();
      defaultName = 'halved-pages.pdf';
      break;
    }

    case 'extract-images': {
      onProgress?.(0.2, 'Scanning embedded images');
      const images = await extractEmbeddedImages(primaryDoc);
      if (images.length === 0) {
        throw new ToolError(
          'No embedded images found in this PDF.',
          'The document may contain vector graphics or scanned text instead.',
        );
      }
      if (images.length === 1) {
        resultBytes = images[0]!.bytes;
        defaultName = images[0]!.name;
      } else {
        const zipData: Record<string, Uint8Array> = {};
        for (const img of images) {
          zipData[img.name] = img.bytes;
        }
        resultBytes = zipSync(zipData);
        defaultName = 'extracted-images.zip';
      }
      break;
    }

    case 'organize':
    default: {
      onProgress?.(0.2, 'Applying page organization plan');
      let plan: StudioPageEntry[];
      const rawPlan = o.pages ?? o.plan;
      if (Array.isArray(rawPlan)) {
        plan = rawPlan as StudioPageEntry[];
      } else {
        const text = String(rawPlan ?? 'all').trim();
        if (text === 'all' || !text) {
          plan = Array.from({ length: primaryDoc.getPageCount() }, (_, i) => ({
            source: i + 1,
            rotate: 0,
          }));
        } else {
          try {
            plan = JSON.parse(text) as StudioPageEntry[];
          } catch {
            throw new ToolError('Invalid page plan JSON format.', 'Verify plan syntax.');
          }
        }
      }
      const rotateBy = Number(o.rotate ?? 0) % 360;
      if (rotateBy) {
        plan = plan.map((entry) => ({
          ...entry,
          rotate: (((entry.rotate ?? 0) + rotateBy) % 360) as StudioPageEntry['rotate'],
        }));
      }
      const organized = await applyStudioPagePlan(docs, plan);

      // The panel sends the edited outline as JSON; 'all' (or nothing) keeps the
      // source outline, with destinations following the pages through the plan.
      const rawBookmarks = o.bookmarks;
      const keepOutline =
        rawBookmarks === undefined ||
        rawBookmarks === null ||
        rawBookmarks === '' ||
        rawBookmarks === 'all';
      if (keepOutline) {
        writeBookmarks(organized, remapBookmarks(readBookmarks(primaryDoc), planPageMap(plan)));
      } else {
        let parsed: unknown = rawBookmarks;
        if (typeof rawBookmarks === 'string') {
          try {
            parsed = JSON.parse(rawBookmarks);
          } catch {
            throw new ToolError(
              'Invalid bookmark outline JSON.',
              'Use an array such as [{"title":"Intro","page":1}].',
            );
          }
        }
        writeBookmarks(organized, parsed);
      }

      resultBytes = await organized.save();
      defaultName = 'organized.pdf';
      break;
    }
  }

  abort(input);
  onProgress?.(1, 'Complete');

  const finalName = String(o.outputName || defaultName);
  const res = output(finalName, resultBytes);
  res.stats = {
    mode,
    inputFiles: files.length,
    outputBytes: resultBytes.length,
  };
  return res;
}

const tool: FileToolModule = { meta, run };
export default tool;
