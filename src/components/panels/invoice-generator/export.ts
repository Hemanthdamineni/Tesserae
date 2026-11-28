/**
 * Invoice export — the generate button: validate, run the tool, download the PDF.
 */
import { downloadBlob } from '@/lib/files';
import { runToolById } from '@/lib/worker/client';
import type { TextRunResult } from '@/lib/types';
import { clearError, renderTextResult, showError } from '../../workbench/shared';
import { serializeDraft, validateModel, type InvoiceDraft } from './core';
import { decodeDataUrl } from '@/lib/base64';

export interface GenerateContext {
  toolId: string;
  generateBtn: HTMLButtonElement;
  errorBox: HTMLElement;
  resultWrap: HTMLElement | null;
  reportEl: HTMLElement | null;
  collectModel(): InvoiceDraft;
}

export function wireGenerate(ctx: GenerateContext): void {
  const { generateBtn, errorBox, resultWrap, reportEl, collectModel } = ctx;

  generateBtn.addEventListener('click', () => {
    clearError(errorBox);
    if (resultWrap) resultWrap.hidden = true;
    const model = collectModel();
    const errors = validateModel(model);
    if (errors.length) {
      showError(errorBox, errors[0]!);
      return;
    }
    void (async () => {
      try {
        const result = await runToolById<TextRunResult>(ctx.toolId, {
          text: '',
          options: {
            model: serializeDraft(model),
            outputName: `${model.invoiceNumber || 'invoice'}.pdf`,
          },
        });
        // The tool returns a data URL; turn it into a blob and download it.
        let bytes: Uint8Array;
        try {
          bytes = decodeDataUrl(result.output).bytes;
        } catch {
          throw new Error('The PDF could not be generated.');
        }
        downloadBlob(
          new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' }),
          result.filename ?? 'invoice.pdf',
        );
        if (resultWrap) resultWrap.hidden = false;
        if (reportEl) {
          renderTextResult(reportEl, {
            output: `${result.notes?.join('\n') ?? ''}`,
            render: 'text',
          });
        }
        clearError(errorBox);
      } catch (err) {
        const e = err as Error & { hint?: string };
        showError(errorBox, e.message || 'The invoice could not be generated.', e.hint);
      }
    })();
  });
}
