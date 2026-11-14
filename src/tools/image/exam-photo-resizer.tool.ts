import type { FileToolModule, FileRunInput, FileRunResult, OutputFile } from '@/lib/types';
import { resolveOptions } from '@/lib/options';
import { checkFiles, stem } from './common';
import {
  assertCanvasBudget,
  context2d,
  createCanvas,
  decodeOriented,
  encodeCanvas,
  runBatch,
} from './image-batch';
import {
  calculateCropBox,
  calculatePrintSheetGrid,
  getExamPreset,
  searchQualityForRange,
} from './exam-photo-resizer.core';
import { meta } from './exam-photo-resizer.meta';

async function run(input: FileRunInput): Promise<FileRunResult> {
  const o = resolveOptions(meta, input.options);
  checkFiles(input.files, true);

  const presetId = String(o.preset ?? 'ssc-photo');
  const preset = getExamPreset(presetId);

  const targetW = preset ? preset.width : Number(o.customWidth) || 350;
  const targetH = preset ? preset.height : Number(o.customHeight) || 450;
  const minKb = preset ? preset.minKb : Number(o.customMinKb) || 10;
  const maxKb = preset ? preset.maxKb : Number(o.customMaxKb) || 200;
  const bgColor = preset?.background ?? '#ffffff';
  const whiteBackground = o.whiteBackground !== false;
  const printSheet = String(o.printSheet ?? 'none');

  const warnings: string[] = [];
  const outputs: OutputFile[] = [];

  let originalBytes = 0;
  let outputBytes = 0;

  await runBatch(input.files, input, 'Resizing', async (file) => {
    originalBytes += file.size;
    const bitmap = await decodeOriented(file);

    try {
      assertCanvasBudget(bitmap.width, bitmap.height, 'source image');
      const crop = calculateCropBox(bitmap.width, bitmap.height, targetW, targetH, 'face');

      const photoCanvas = createCanvas(targetW, targetH);
      const photoCtx = context2d(photoCanvas);

      if (whiteBackground) {
        photoCtx.fillStyle = bgColor;
        photoCtx.fillRect(0, 0, targetW, targetH);
      }

      photoCtx.drawImage(
        bitmap,
        crop.x,
        crop.y,
        crop.width,
        crop.height,
        0,
        0,
        targetW,
        targetH,
      );

      // Search quality to fit within [minKb, maxKb]
      const rangeResult = await searchQualityForRange(
        async (quality) => encodeCanvas(photoCanvas, 'image/jpeg', quality),
        minKb * 1024,
        maxKb * 1024,
      );

      if (!rangeResult.inRange && rangeResult.reason) {
        warnings.push(`${file.name}: ${rangeResult.reason}`);
      }

      const photoBlob = rangeResult.blob;
      outputBytes += photoBlob.size;

      const mainFilename = `${stem(file.name)}-${presetId}.jpg`;
      outputs.push({ filename: mainFilename, blob: photoBlob });

      // Generate print sheet if requested
      if (printSheet === '4x6' || printSheet === 'a4') {
        const is4x6 = printSheet === '4x6';
        const sheetW = is4x6 ? 1200 : 2480;
        const sheetH = is4x6 ? 1800 : 3508;

        const sheetCanvas = createCanvas(sheetW, sheetH);
        const sheetCtx = context2d(sheetCanvas);

        sheetCtx.fillStyle = '#ffffff';
        sheetCtx.fillRect(0, 0, sheetW, sheetH);

        // Compute photo dimensions on print sheet at 300 DPI
        // For passport photos (e.g. 2x2" is 600x600 px at 300 DPI, 35x45mm is ~413x531 px)
        const printPhotoW = Math.min(targetW * 1.5, sheetW / 3);
        const printPhotoH = printPhotoW * (targetH / targetW);

        const grid = calculatePrintSheetGrid(sheetW, sheetH, printPhotoW, printPhotoH, 60, 40);

        for (const placement of grid) {
          // Draw thin cut outline if strokeRect is supported
          if (typeof sheetCtx.strokeRect === 'function') {
            sheetCtx.strokeStyle = '#cccccc';
            sheetCtx.lineWidth = 1;
            sheetCtx.strokeRect(placement.x - 1, placement.y - 1, placement.width + 2, placement.height + 2);
          }

          // Draw the photo
          sheetCtx.drawImage(
            photoCanvas,
            0,
            0,
            targetW,
            targetH,
            placement.x,
            placement.y,
            placement.width,
            placement.height,
          );
        }

        const sheetBlob = await encodeCanvas(sheetCanvas, 'image/jpeg', 0.92);
        outputBytes += sheetBlob.size;

        outputs.push({
          filename: `${stem(file.name)}-print-sheet-${printSheet}.jpg`,
          blob: sheetBlob,
        });
      }
    } finally {
      bitmap.close();
    }
  });

  return {
    outputs,
    warnings: warnings.length ? warnings : undefined,
    stats: {
      files: outputs.length,
      originalBytes,
      outputBytes,
      ratio: originalBytes ? Math.round((outputBytes / originalBytes) * 1000) / 1000 : 0,
    },
  };
}

const tool: FileToolModule = { meta, run };
export default tool;
