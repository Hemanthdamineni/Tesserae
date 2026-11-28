/**
 * Invoice generator — panel wiring.
 *
 * Money maths, the draft format and the PDF layout live in
 * `./invoice-generator/core`; the form in `form.ts`, drafts in `state.ts` and
 * the generate button in `export.ts`.
 */
import { emptyModel } from './invoice-generator/core';
import { wireGenerate } from './invoice-generator/export';
import { createForm } from './invoice-generator/form';
import { wireDrafts } from './invoice-generator/state';

export * from './invoice-generator/core';

/** Mount the invoice generator into a `[data-invoice-generator-workbench]` element. */
export function mountInvoiceGeneratorPanel(root: HTMLElement): void {
  const toolId = root.dataset.toolId || 'invoice-generator';
  const linesBody = root.querySelector<HTMLElement>('[data-lines-body]')!;
  const addLineBtn = root.querySelector<HTMLButtonElement>('[data-add-line]')!;
  const logoInput = root.querySelector<HTMLInputElement>('[data-logo]')!;
  const logoPreview = root.querySelector<HTMLElement>('[data-logo-preview]')!;
  const totalsHost = root.querySelector<HTMLElement>('[data-totals]')!;
  const generateBtn = root.querySelector<HTMLButtonElement>('[data-generate]')!;
  const saveBtn = root.querySelector<HTMLButtonElement>('[data-save-draft]')!;
  const loadBtn = root.querySelector<HTMLButtonElement>('[data-load-draft]')!;
  const clearBtn = root.querySelector<HTMLButtonElement>('[data-clear-draft]')!;
  const errorBox = root.querySelector<HTMLElement>('[data-error]')!;
  const resultWrap = root.querySelector<HTMLElement>('[data-result-wrap]')!;
  const reportEl = root.querySelector<HTMLElement>('[data-report]')!;

  if (!linesBody || !addLineBtn || !logoInput || !logoPreview || !totalsHost || !generateBtn)
    return;

  const logo = { dataUrl: '' };
  const form = createForm({ root, linesBody, logoPreview, totalsHost, logo });

  addLineBtn.addEventListener('click', () => {
    linesBody.append(
      form.lineRow({ description: '', quantity: 1, unitPrice: 0, taxRate: 0, hsnSac: '' }),
    );
    form.renderTotals();
  });

  logoInput.addEventListener('change', () => {
    const file = logoInput.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      logo.dataUrl = String(reader.result ?? '');
      form.renderLogoPreview();
      form.renderTotals();
    };
    reader.readAsDataURL(file);
  });

  for (const field of root.querySelectorAll<HTMLElement>('input, textarea, select')) {
    field.addEventListener('input', () => form.renderTotals());
    field.addEventListener('change', () => form.renderTotals());
  }

  wireGenerate({
    toolId,
    generateBtn,
    errorBox,
    resultWrap,
    reportEl,
    collectModel: form.collectModel,
  });
  wireDrafts({
    root,
    saveBtn,
    loadBtn,
    clearBtn,
    collectModel: form.collectModel,
    applyModel: form.applyModel,
  });

  // Initial render: start from an empty invoice with one blank line.
  form.renderLines(emptyModel().lines);
  form.renderLogoPreview();
  form.renderTotals();
}
