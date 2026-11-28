/**
 * Invoice form — line rows, totals, and applying a draft back into the inputs.
 */
import { computeTotals, emptyModel, totalsRows, type InvoiceDraft, type InvoiceLine } from './core';

function val(root: ParentNode, selector: string): string {
  const el = root.querySelector<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(
    selector,
  );
  return el ? el.value : '';
}

function num(root: ParentNode, selector: string): number {
  const n = Number.parseFloat(val(root, selector));
  return Number.isFinite(n) ? n : 0;
}

function escapeAttr(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}

export interface FormContext {
  root: HTMLElement;
  linesBody: HTMLElement;
  logoPreview: HTMLElement;
  totalsHost: HTMLElement;
  /** The selected logo as a data URL; shared with the draft and export wiring. */
  logo: { dataUrl: string };
}

export function createForm(ctx: FormContext) {
  const { root, linesBody, logoPreview, totalsHost, logo } = ctx;

  function lineRow(line: InvoiceLine): HTMLDivElement {
    const row = document.createElement('div');
    row.className = 'grid items-center gap-2';
    row.style.gridTemplateColumns = '1fr 72px 64px 96px 64px auto';
    row.dataset.lineRow = '';
    row.innerHTML = `
      <input class="field" data-line-desc placeholder="Description" value="${escapeAttr(line.description)}" />
      <input class="field" data-line-hsn placeholder="HSN/SAC" value="${escapeAttr(line.hsnSac)}" aria-label="HSN or SAC code" />
      <input class="field" data-line-qty type="number" min="0" step="any" value="${line.quantity}" aria-label="Quantity" />
      <input class="field" data-line-price type="number" min="0" step="0.01" value="${line.unitPrice}" aria-label="Unit price" />
      <input class="field" data-line-tax type="number" min="0" max="100" step="any" value="${line.taxRate}" aria-label="Tax rate" />
      <button type="button" class="btn btn-ghost" data-line-remove aria-label="Remove line">Remove</button>
    `;
    row.querySelector<HTMLButtonElement>('[data-line-remove]')!.addEventListener('click', () => {
      row.remove();
      renderTotals();
    });
    for (const input of row.querySelectorAll<HTMLElement>('input')) {
      input.addEventListener('input', renderTotals);
    }
    return row;
  }

  function collectLines(): InvoiceLine[] {
    return Array.from(linesBody.querySelectorAll<HTMLElement>('[data-line-row]')).map((row) => ({
      description: val(row, '[data-line-desc]'),
      quantity: num(row, '[data-line-qty]'),
      unitPrice: num(row, '[data-line-price]'),
      taxRate: num(row, '[data-line-tax]'),
      hsnSac: val(row, '[data-line-hsn]'),
    }));
  }

  function collectModel(): InvoiceDraft {
    return {
      version: 1,
      from: {
        name: val(root, '[data-from-name]'),
        line1: val(root, '[data-from-line1]'),
        line2: val(root, '[data-from-line2]'),
        city: val(root, '[data-from-city]'),
        postal: val(root, '[data-from-postal]'),
        country: val(root, '[data-from-country]'),
        email: val(root, '[data-from-email]'),
        phone: val(root, '[data-from-phone]'),
      },
      to: {
        name: val(root, '[data-to-name]'),
        line1: val(root, '[data-to-line1]'),
        line2: val(root, '[data-to-line2]'),
        city: val(root, '[data-to-city]'),
        postal: val(root, '[data-to-postal]'),
        country: val(root, '[data-to-country]'),
        email: val(root, '[data-to-email]'),
        phone: val(root, '[data-to-phone]'),
      },
      invoiceNumber: val(root, '[data-invoice-number]'),
      issueDate: val(root, '[data-issue-date]'),
      dueDate: val(root, '[data-due-date]'),
      currency: val(root, '[data-currency]') || 'USD',
      lines: collectLines(),
      discountPercent: num(root, '[data-discount]'),
      notes: val(root, '[data-notes]'),
      terms: val(root, '[data-terms]'),
      logoDataUrl: logo.dataUrl,
      gstin: val(root, '[data-gstin]'),
      supplierState: val(root, '[data-supplier-state]'),
      placeOfSupply: val(root, '[data-place-of-supply]'),
      upiId: val(root, '[data-upi-id]'),
    };
  }

  function renderTotals(): void {
    const model = collectModel();
    const totals = computeTotals(model);
    const lines = totalsRows(model, totals);
    totalsHost.innerHTML = '';
    lines.forEach(({ label, value, strong }) => {
      const row = document.createElement('div');
      row.className = 'flex items-center justify-between gap-3 text-sm';
      row.style.fontWeight = strong ? '600' : '400';
      const labelEl = document.createElement('span');
      labelEl.textContent = label;
      const valueEl = document.createElement('span');
      valueEl.className = 'tabular-nums';
      valueEl.textContent = value;
      row.append(labelEl, valueEl);
      totalsHost.append(row);
    });
  }

  function renderLines(lines: InvoiceLine[]): void {
    linesBody.innerHTML = '';
    const rows = lines.length ? lines : [emptyModel().lines[0]!];
    rows.forEach((line) => linesBody.append(lineRow(line)));
  }

  function applyModel(model: InvoiceDraft): void {
    logo.dataUrl = model.logoDataUrl || '';
    const set = (selector: string, value: string) => {
      const el = root.querySelector<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(
        selector,
      );
      if (el) el.value = value;
    };
    set('[data-from-name]', model.from.name);
    set('[data-from-line1]', model.from.line1);
    set('[data-from-line2]', model.from.line2);
    set('[data-from-city]', model.from.city);
    set('[data-from-postal]', model.from.postal);
    set('[data-from-country]', model.from.country);
    set('[data-from-email]', model.from.email);
    set('[data-from-phone]', model.from.phone);
    set('[data-to-name]', model.to.name);
    set('[data-to-line1]', model.to.line1);
    set('[data-to-line2]', model.to.line2);
    set('[data-to-city]', model.to.city);
    set('[data-to-postal]', model.to.postal);
    set('[data-to-country]', model.to.country);
    set('[data-to-email]', model.to.email);
    set('[data-to-phone]', model.to.phone);
    set('[data-invoice-number]', model.invoiceNumber);
    set('[data-issue-date]', model.issueDate);
    set('[data-due-date]', model.dueDate);
    set('[data-currency]', model.currency);
    set('[data-discount]', String(model.discountPercent));
    set('[data-notes]', model.notes);
    set('[data-terms]', model.terms);
    set('[data-gstin]', model.gstin);
    set('[data-supplier-state]', model.supplierState);
    set('[data-place-of-supply]', model.placeOfSupply);
    set('[data-upi-id]', model.upiId);
    renderLines(model.lines);
    renderLogoPreview();
    renderTotals();
  }

  function renderLogoPreview(): void {
    logoPreview.innerHTML = '';
    if (!logo.dataUrl) {
      logoPreview.textContent = 'No logo selected.';
      return;
    }
    const img = document.createElement('img');
    img.src = logo.dataUrl;
    img.alt = 'Invoice logo';
    img.className = 'max-h-16 rounded border';
    logoPreview.append(img);
  }

  return { lineRow, collectModel, renderTotals, renderLines, applyModel, renderLogoPreview };
}
