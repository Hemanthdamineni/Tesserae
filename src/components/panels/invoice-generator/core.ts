/**
 * Invoice generator — money maths, draft format and PDF layout.
 *
 * The tool is a form: from/to details, invoice number, dates, line items
 * (quantity, unit price, tax rate), notes and an optional logo. The form is
 * wired in `form.ts`; the PDF is drawn in `buildPdfBytes` with pdf-lib from the
 * computed model so it can be smoke-tested in Node (jsdom) without a browser.
 *
 * Money is handled in **integer cents** to avoid float drift: every per-line
 * amount, per-line tax and the discount are rounded once to the nearest cent,
 * then summed. All rounding is half-up at two decimals, so the printed totals
 * match the arithmetic a bookkeeper would do by hand.
 *
 * Drafts are kept in `localStorage` only — nothing is ever uploaded.
 */
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
import qrcode from 'qrcode-generator';
import { base64ToBytes } from '@/lib/base64';

/* -------------------------------------------------------------------------- */
/*  Types                                                                      */
/* -------------------------------------------------------------------------- */

export interface InvoiceLine {
  description: string;
  quantity: number;
  unitPrice: number;
  /** Tax rate as a percentage (0–100). */
  taxRate: number;
  /** HSN (goods) or SAC (services) code; empty when not a GST invoice. */
  hsnSac: string;
}

export interface PartyDetails {
  name: string;
  line1: string;
  line2: string;
  city: string;
  postal: string;
  country: string;
  email: string;
  phone: string;
}

export interface InvoiceDraft {
  /** Shape version so a future schema can be migrated. */
  version: 1;
  from: PartyDetails;
  to: PartyDetails;
  invoiceNumber: string;
  /** ISO `YYYY-MM-DD`. */
  issueDate: string;
  /** ISO `YYYY-MM-DD`; empty when there is no due date. */
  dueDate: string;
  currency: string;
  lines: InvoiceLine[];
  /** Percentage discount applied to the subtotal (0–100). */
  discountPercent: number;
  notes: string;
  terms: string;
  /** A `data:` URL for the logo; empty when no logo is set. */
  logoDataUrl: string;
  /** Supplier GSTIN; empty for a non-GST invoice. */
  gstin: string;
  /** Supplier's state, used to decide intra- vs inter-state supply. */
  supplierState: string;
  /** Recipient's state (place of supply); empty for a non-GST invoice. */
  placeOfSupply: string;
  /** UPI VPA (`name@bank`) that renders a payment QR; empty for no QR. */
  upiId: string;
}

export type GstMode = 'none' | 'intra' | 'inter';

export interface LineTotal {
  /** quantity × unit price, rounded to the nearest cent. */
  lineTotalCents: number;
  /** line total × tax rate, rounded to the nearest cent. */
  taxCents: number;
}

export interface InvoiceTotals {
  subtotalCents: number;
  lineTotals: LineTotal[];
  taxTotalCents: number;
  discountCents: number;
  grandTotalCents: number;
  /** Which GST split applies: none (flat tax), intra-state or inter-state. */
  gstMode: GstMode;
  cgstCents: number;
  sgstCents: number;
  igstCents: number;
}

/** The `localStorage` key the current draft is kept under. */
export const DRAFT_KEY = 'invoice-generator:draft';

/* -------------------------------------------------------------------------- */
/*  Money helpers — integer cents                                             */
/* -------------------------------------------------------------------------- */

/** Round a fractional money value to the nearest cent (half-up). */
export function moneyToCents(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 100);
}

/** `cents → "1,234.56"` (no currency symbol). */
export function formatCents(cents: number): string {
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(cents);
  const whole = Math.floor(abs / 100);
  const frac = String(abs % 100).padStart(2, '0');
  return `${sign}${whole.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',')}.${frac}`;
}

const CURRENCY_SYMBOLS: Record<string, string> = {
  USD: '$',
  EUR: '€',
  GBP: '£',
  JPY: '¥',
  CNY: '¥',
  CAD: '$',
  AUD: '$',
  NZD: '$',
  CHF: 'CHF ',
  SEK: 'kr ',
  NOK: 'kr ',
  DKK: 'kr ',
  PLN: 'PLN ',
  // The PDF standard fonts use WinAnsi, which has no ₹ or ł glyph.
  INR: 'Rs ',
  BRL: 'R$ ',
  ZAR: 'R ',
};

export function currencySymbol(currency: string): string {
  const sym = CURRENCY_SYMBOLS[currency.toUpperCase()];
  if (sym !== undefined) return sym;
  return `${currency.toUpperCase()} `;
}

export function formatMoney(cents: number, currency: string): string {
  return `${currencySymbol(currency)}${formatCents(cents)}`;
}

/* -------------------------------------------------------------------------- */
/*  Totals — exact integer-cents arithmetic                                   */
/* -------------------------------------------------------------------------- */

/**
 * Decide the GST split from the supplier state and place of supply. Both are
 * required: an invoice without them keeps the flat "Total tax" line.
 */
export function gstModeOf(model: InvoiceDraft): GstMode {
  const supplier = model.supplierState.trim().toLowerCase();
  const supply = model.placeOfSupply.trim().toLowerCase();
  if (!supplier || !supply) return 'none';
  return supplier === supply ? 'intra' : 'inter';
}

/**
 * Compute every total from the line items.
 *
 * Rounding rules (half-up at two decimals):
 *  - each line amount = quantity × unit price, rounded to the nearest cent;
 *  - each line tax = line amount × tax rate %, rounded to the nearest cent;
 *  - intra-state tax is split per line into CGST (floor half) and SGST (rest),
 *    so CGST + SGST always equals the line tax exactly;
 *  - the discount = subtotal × discount %, rounded to the nearest cent;
 *  - grand total = subtotal − discount + total tax.
 */
export function computeTotals(model: InvoiceDraft): InvoiceTotals {
  const gstMode = gstModeOf(model);
  const lineTotals: LineTotal[] = model.lines.map((line) => {
    const lineTotalCents = moneyToCents(line.quantity * line.unitPrice);
    const taxCents = Math.round((lineTotalCents * line.taxRate) / 100);
    return { lineTotalCents, taxCents };
  });
  let cgstCents = 0;
  let sgstCents = 0;
  let igstCents = 0;
  for (const line of lineTotals) {
    if (gstMode === 'intra') {
      const half = Math.floor(line.taxCents / 2);
      cgstCents += half;
      sgstCents += line.taxCents - half;
    } else if (gstMode === 'inter') {
      igstCents += line.taxCents;
    }
  }
  const subtotalCents = lineTotals.reduce((sum, l) => sum + l.lineTotalCents, 0);
  const taxTotalCents = lineTotals.reduce((sum, l) => sum + l.taxCents, 0);
  const discountCents = Math.round((subtotalCents * model.discountPercent) / 100);
  const grandTotalCents = subtotalCents - discountCents + taxTotalCents;
  return {
    subtotalCents,
    lineTotals,
    taxTotalCents,
    discountCents,
    grandTotalCents,
    gstMode,
    cgstCents,
    sgstCents,
    igstCents,
  };
}

/** Tax column label: an intra-state rate is shown as the two half rates. */
export function taxRateLabel(taxRate: number, mode: GstMode): string {
  if (mode === 'intra' && taxRate > 0) {
    const half = String(Number((taxRate / 2).toFixed(4)));
    return `${half}% + ${half}%`;
  }
  return `${taxRate}%`;
}

export interface TotalsRow {
  label: string;
  value: string;
  strong: boolean;
}

/** The totals block shared by the live preview and the PDF. */
export function totalsRows(model: InvoiceDraft, totals: InvoiceTotals): TotalsRow[] {
  const currency = model.currency || 'USD';
  const rows: TotalsRow[] = [
    { label: 'Subtotal', value: formatMoney(totals.subtotalCents, currency), strong: false },
  ];
  if (totals.gstMode === 'intra') {
    rows.push({ label: 'CGST', value: formatMoney(totals.cgstCents, currency), strong: false });
    rows.push({ label: 'SGST', value: formatMoney(totals.sgstCents, currency), strong: false });
  } else if (totals.gstMode === 'inter') {
    rows.push({ label: 'IGST', value: formatMoney(totals.igstCents, currency), strong: false });
  } else {
    rows.push({
      label: 'Total tax',
      value: formatMoney(totals.taxTotalCents, currency),
      strong: false,
    });
  }
  if (model.discountPercent > 0) {
    rows.push({
      label: `Discount (${model.discountPercent}%)`,
      value: `−${formatMoney(totals.discountCents, currency)}`,
      strong: false,
    });
  }
  rows.push({
    label: 'Grand total',
    value: formatMoney(totals.grandTotalCents, currency),
    strong: true,
  });
  return rows;
}

/** UPI payment URI for the QR code. Amount is only sent for an INR invoice. */
export function upiPayload(model: InvoiceDraft, totals: InvoiceTotals): string {
  const pa = encodeURIComponent(model.upiId.trim());
  const pn = encodeURIComponent(model.from.name.trim());
  let uri = `upi://pay?pa=${pa}`;
  if (pn) uri += `&pn=${pn}`;
  if (model.currency.toUpperCase() === 'INR' && totals.grandTotalCents > 0) {
    uri += `&am=${(totals.grandTotalCents / 100).toFixed(2)}&cu=INR`;
  }
  return uri;
}

/* -------------------------------------------------------------------------- */
/*  Validation                                                                */
/* -------------------------------------------------------------------------- */

/** Validate the model, returning a list of human-readable problems. */
export function validateModel(model: InvoiceDraft): string[] {
  const errors: string[] = [];
  if (!model.invoiceNumber.trim()) errors.push('Enter an invoice number.');
  if (!model.from.name.trim()) errors.push('Enter a sender (from) name.');
  if (!model.to.name.trim()) errors.push('Enter a recipient (to) name.');
  if (!model.currency.trim()) errors.push('Enter a currency code.');

  const gstin = model.gstin.trim().toUpperCase();
  if (gstin && !/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(gstin)) {
    errors.push('GSTIN must be 15 characters, e.g. 22AAAAA0000A1Z5.');
  }
  if (model.gstin.trim() && !model.placeOfSupply.trim()) {
    errors.push('Enter the place of supply for a GST invoice.');
  }
  if (model.placeOfSupply.trim() && !model.supplierState.trim()) {
    errors.push('Select your supplier state to split CGST/SGST or charge IGST.');
  }
  const upiId = model.upiId.trim();
  if (upiId && !/^[A-Za-z0-9._-]{2,}@[A-Za-z][A-Za-z0-9.-]{1,}$/.test(upiId)) {
    errors.push('UPI ID should look like name@bank.');
  }

  if (
    !Number.isFinite(model.discountPercent) ||
    model.discountPercent < 0 ||
    model.discountPercent > 100
  ) {
    errors.push('Discount must be between 0 and 100%.');
  }

  if (!model.lines.length) {
    errors.push('Add at least one line item.');
  } else {
    model.lines.forEach((line, i) => {
      const label = `Line ${i + 1}`;
      if (!line.description.trim()) errors.push(`${label} needs a description.`);
      if (!Number.isFinite(line.quantity) || line.quantity < 0)
        errors.push(`${label}: quantity must be zero or more.`);
      if (!Number.isFinite(line.unitPrice) || line.unitPrice < 0)
        errors.push(`${label}: unit price must be zero or more.`);
      if (!Number.isFinite(line.taxRate) || line.taxRate < 0 || line.taxRate > 100)
        errors.push(`${label}: tax rate must be between 0 and 100%.`);
    });
  }
  return errors;
}

/* -------------------------------------------------------------------------- */
/*  Draft persistence                                                         */
/* -------------------------------------------------------------------------- */

export function emptyModel(): InvoiceDraft {
  return {
    version: 1,
    from: {
      name: '',
      line1: '',
      line2: '',
      city: '',
      postal: '',
      country: '',
      email: '',
      phone: '',
    },
    to: {
      name: '',
      line1: '',
      line2: '',
      city: '',
      postal: '',
      country: '',
      email: '',
      phone: '',
    },
    invoiceNumber: '',
    issueDate: '',
    dueDate: '',
    currency: 'USD',
    lines: [{ description: '', quantity: 1, unitPrice: 0, taxRate: 0, hsnSac: '' }],
    discountPercent: 0,
    notes: '',
    terms: '',
    logoDataUrl: '',
    gstin: '',
    supplierState: '',
    placeOfSupply: '',
    upiId: '',
  };
}

/** Serialise a draft to the JSON string stored in `localStorage`. */
export function serializeDraft(model: InvoiceDraft): string {
  return JSON.stringify(model);
}

const PARTY_KEYS = [
  'name',
  'line1',
  'line2',
  'city',
  'postal',
  'country',
  'email',
  'phone',
] as const;

function isParty(v: unknown): v is PartyDetails {
  if (!v || typeof v !== 'object') return false;
  const rec = v as Record<string, unknown>;
  return PARTY_KEYS.every((k) => typeof rec[k] === 'string');
}

function isLine(v: unknown): v is InvoiceLine {
  if (!v || typeof v !== 'object') return false;
  const rec = v as Record<string, unknown>;
  return (
    typeof rec.description === 'string' &&
    typeof rec.quantity === 'number' &&
    typeof rec.unitPrice === 'number' &&
    typeof rec.taxRate === 'number'
  );
}

/** Parse a stored draft, returning `null` when it is missing or malformed. */
export function parseDraft(json: string | null | undefined): InvoiceDraft | null {
  if (!json) return null;
  try {
    const v = JSON.parse(json) as Partial<InvoiceDraft>;
    if (v.version !== 1) return null;
    if (!isParty(v.from) || !isParty(v.to)) return null;
    if (!Array.isArray(v.lines) || !v.lines.every(isLine)) return null;
    if (
      typeof v.invoiceNumber !== 'string' ||
      typeof v.issueDate !== 'string' ||
      typeof v.dueDate !== 'string' ||
      typeof v.currency !== 'string' ||
      typeof v.discountPercent !== 'number' ||
      typeof v.notes !== 'string' ||
      typeof v.terms !== 'string' ||
      typeof v.logoDataUrl !== 'string'
    ) {
      return null;
    }
    return {
      ...(v as InvoiceDraft),
      gstin: typeof v.gstin === 'string' ? v.gstin : '',
      supplierState: typeof v.supplierState === 'string' ? v.supplierState : '',
      placeOfSupply: typeof v.placeOfSupply === 'string' ? v.placeOfSupply : '',
      upiId: typeof v.upiId === 'string' ? v.upiId : '',
      lines: v.lines.map((line) => ({
        ...line,
        hsnSac: typeof line.hsnSac === 'string' ? line.hsnSac : '',
      })),
    };
  } catch {
    return null;
  }
}

/** Read a value from `localStorage` without letting a blocked store throw. */
export function readDraft(storage: Storage): InvoiceDraft | null {
  try {
    return parseDraft(storage.getItem(DRAFT_KEY));
  } catch {
    return null;
  }
}

/** Write a value to `localStorage`, ignoring a blocked or full store. */
export function saveDraft(storage: Storage, model: InvoiceDraft): void {
  try {
    storage.setItem(DRAFT_KEY, serializeDraft(model));
  } catch {
    /* a blocked or full localStorage is not fatal — the invoice still works */
  }
}

export function clearDraft(storage: Storage): void {
  try {
    storage.removeItem(DRAFT_KEY);
  } catch {
    /* ignore */
  }
}

/* -------------------------------------------------------------------------- */
/*  PDF drawing (pure — no DOM, smoke-testable with pdf-lib)                  */
/* -------------------------------------------------------------------------- */

const PAGE_W = 595.28; // A4 portrait
const PAGE_H = 841.89;
const MARGIN = 48;
const CONTENT_W = PAGE_W - MARGIN * 2;

const GREY = rgb(0.35, 0.35, 0.35);
const DARK = rgb(0.15, 0.15, 0.15);
const LIGHT = rgb(0.94, 0.94, 0.94);
const ACCENT = rgb(0.2, 0.35, 0.55);

/** Wrap `text` into lines that fit `maxWidth` at `size` (best-effort on spaces). */
export function wrapText(font: PDFFont, text: string, size: number, maxWidth: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const lines: string[] = [];
  let current = words[0]!;
  for (let i = 1; i < words.length; i++) {
    const candidate = `${current} ${words[i]}`;
    if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i]!;
    }
  }
  lines.push(current);
  return lines;
}

function drawMultiline(
  page: PDFPage,
  font: PDFFont,
  text: string,
  x: number,
  y: number,
  size: number,
  maxWidth: number,
  color = DARK,
  lineGap = 1.2,
): void {
  const lines = wrapText(font, text, size, maxWidth);
  lines.forEach((line, i) => {
    page.drawText(line, {
      x,
      y: y - i * size * lineGap,
      size,
      font,
      color,
    });
  });
}

function formatDate(iso: string): string {
  if (!iso) return '';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return iso;
  const [, y, mo, d] = m;
  const months = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
  ];
  const month = months[Number(mo) - 1] ?? mo;
  return `${month} ${Number(d)} ${y}`;
}

/** Embed the logo from a `data:` URL onto the page, or return `null` when it cannot load. */
async function embedLogo(
  doc: PDFDocument,
  page: PDFPage,
  dataUrl: string,
): Promise<{ width: number } | null> {
  if (!dataUrl) return null;
  const m = /^data:([^;]+);base64,(.*)$/s.exec(dataUrl);
  if (!m) return null;
  const mime = m[1]!.toLowerCase();
  const bytes = base64ToBytes(m[2]!);
  try {
    const image =
      mime === 'image/png'
        ? await doc.embedPng(bytes)
        : mime === 'image/jpeg' || mime === 'image/jpg'
          ? await doc.embedJpg(bytes)
          : null;
    if (!image) return null;
    const maxW = 110;
    const maxH = 60;
    const scale = Math.min(maxW / image.width, maxH / image.height, 1);
    const w = image.width * scale;
    const h = image.height * scale;
    page.drawImage(image, { x: MARGIN, y: PAGE_H - MARGIN - h, width: w, height: h });
    return { width: w };
  } catch {
    return null;
  }
}

/**
 * Draw a QR code for `payload` with its top-left at (`x`, `top`). Modules are
 * drawn as solid squares so the code stays crisp in the vector PDF.
 */
function drawQr(page: PDFPage, payload: string, x: number, top: number, size: number): void {
  const qr = qrcode(0, 'M');
  qr.addData(payload);
  qr.make();
  const count = qr.getModuleCount();
  const cell = size / count;
  for (let r = 0; r < count; r++) {
    for (let c = 0; c < count; c++) {
      if (!qr.isDark(r, c)) continue;
      page.drawRectangle({
        x: x + c * cell,
        y: top - (r + 1) * cell,
        width: cell,
        height: cell,
        color: DARK,
      });
    }
  }
}

/**
 * Draw an A4 invoice PDF from a computed model. This is pure layout — call it
 * with the output of `computeTotals` so the drawing never does arithmetic.
 * Returns the raw PDF bytes.
 */
export async function buildPdfBytes(
  model: InvoiceDraft,
  totals: InvoiceTotals,
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(model.invoiceNumber || 'Invoice');
  doc.setProducer('Invoice Generator');
  doc.setCreator('Invoice Generator');
  const page = doc.addPage([PAGE_W, PAGE_H]);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);

  const currency = model.currency || 'USD';

  // Logo top-left; the sender name sits beneath it (or at the top when absent).
  const logo = await embedLogo(doc, page, model.logoDataUrl);
  const nameY = logo ? PAGE_H - MARGIN - 78 : PAGE_H - MARGIN - 14;
  drawMultiline(page, bold, model.from.name || ' ', MARGIN, nameY, 16, CONTENT_W * 0.6);

  page.drawText('INVOICE', {
    x: PAGE_W - MARGIN - font.widthOfTextAtSize('INVOICE', 22),
    y: PAGE_H - MARGIN - 2,
    size: 22,
    font: bold,
    color: ACCENT,
  });
  const metaY = PAGE_H - MARGIN - 34;
  const metaLines = [
    `Invoice # ${model.invoiceNumber || '—'}`,
    `Issued: ${formatDate(model.issueDate) || '—'}`,
    model.dueDate ? `Due: ${formatDate(model.dueDate)}` : '',
    model.placeOfSupply.trim() ? `Place of supply: ${model.placeOfSupply.trim()}` : '',
  ].filter(Boolean);
  metaLines.forEach((line, i) => {
    page.drawText(line, {
      x: PAGE_W - MARGIN - font.widthOfTextAtSize(line, 10),
      y: metaY - i * 14,
      size: 10,
      font,
      color: GREY,
    });
  });

  // From / To columns.
  const blockTop = PAGE_H - MARGIN - 118;
  const colW = CONTENT_W / 2 - 12;
  drawMultiline(page, bold, 'From', MARGIN, blockTop, 10, colW, GREY);
  const fromText = [
    model.from.name,
    model.from.line1,
    model.from.line2,
    model.gstin.trim() ? `GSTIN: ${model.gstin.trim().toUpperCase()}` : '',
  ]
    .filter((s) => s.trim())
    .join('\n');
  const fromLines = wrapText(font, fromText || '—', 10, colW);
  drawMultiline(page, font, fromText || '—', MARGIN, blockTop - 16, 10, colW);
  if (model.from.email || model.from.phone) {
    const contact = [model.from.email, model.from.phone].filter(Boolean).join(' · ');
    drawMultiline(
      page,
      font,
      contact,
      MARGIN,
      blockTop - 16 - Math.max(fromLines.length, 1) * 12 - 2,
      9,
      colW,
      GREY,
    );
  }

  const toX = MARGIN + colW + 24;
  drawMultiline(page, bold, 'Bill To', toX, blockTop, 10, colW, GREY);
  const toText = [model.to.name, model.to.line1, model.to.line2].filter((s) => s.trim()).join('\n');
  const toLines = wrapText(font, toText || '—', 10, colW);
  drawMultiline(page, font, toText || '—', toX, blockTop - 16, 10, colW);
  if (model.to.email || model.to.phone) {
    const contact = [model.to.email, model.to.phone].filter(Boolean).join(' · ');
    drawMultiline(
      page,
      font,
      contact,
      toX,
      blockTop - 16 - Math.max(toLines.length, 1) * 12 - 2,
      9,
      colW,
      GREY,
    );
  }

  // Line items table. Start below the taller party block so a GSTIN line or a
  // wrapped address never runs into the header.
  const hasContact = Boolean(
    model.from.email || model.from.phone || model.to.email || model.to.phone,
  );
  const partyBottom =
    blockTop - 16 - Math.max(fromLines.length, toLines.length) * 12 - (hasContact ? 12 : 0);
  // Header bar spans tableTop+22 to tableTop+42, so leave a gap under the block.
  const tableTop = Math.min(blockTop - 92, partyBottom - 48);
  const headerY = tableTop + 22;
  const rowH = 20;
  type Column = {
    key: 'desc' | 'hsn' | 'qty' | 'price' | 'tax' | 'amount';
    label: string;
    align: 'left' | 'right';
    x: number;
    w: number;
  };
  // The HSN/SAC column only appears on a GST invoice, so a plain invoice keeps
  // its original five-column layout.
  const showHsn = model.lines.some((line) => line.hsnSac.trim());
  const cols: Column[] = showHsn
    ? [
        { key: 'desc', label: 'Description', align: 'left', x: MARGIN, w: CONTENT_W * 0.33 },
        {
          key: 'hsn',
          label: 'HSN/SAC',
          align: 'left',
          x: MARGIN + CONTENT_W * 0.33,
          w: CONTENT_W * 0.11,
        },
        {
          key: 'qty',
          label: 'Qty',
          align: 'right',
          x: MARGIN + CONTENT_W * 0.44,
          w: CONTENT_W * 0.07,
        },
        {
          key: 'price',
          label: 'Unit Price',
          align: 'right',
          x: MARGIN + CONTENT_W * 0.51,
          w: CONTENT_W * 0.17,
        },
        {
          key: 'tax',
          label: 'Tax',
          align: 'right',
          x: MARGIN + CONTENT_W * 0.68,
          w: CONTENT_W * 0.09,
        },
        {
          key: 'amount',
          label: 'Amount',
          align: 'right',
          x: MARGIN + CONTENT_W * 0.77,
          w: CONTENT_W * 0.23,
        },
      ]
    : [
        { key: 'desc', label: 'Description', align: 'left', x: MARGIN, w: CONTENT_W * 0.38 },
        {
          key: 'qty',
          label: 'Qty',
          align: 'right',
          x: MARGIN + CONTENT_W * 0.38,
          w: CONTENT_W * 0.08,
        },
        {
          key: 'price',
          label: 'Unit Price',
          align: 'right',
          x: MARGIN + CONTENT_W * 0.46,
          w: CONTENT_W * 0.18,
        },
        {
          key: 'tax',
          label: 'Tax',
          align: 'right',
          x: MARGIN + CONTENT_W * 0.64,
          w: CONTENT_W * 0.1,
        },
        {
          key: 'amount',
          label: 'Amount',
          align: 'right',
          x: MARGIN + CONTENT_W * 0.74,
          w: CONTENT_W * 0.26,
        },
      ];
  const col = (key: Column['key']): Column => cols.find((c) => c.key === key)!;
  const descW = col('desc').w;

  // Header bar.
  page.drawRectangle({ x: MARGIN, y: headerY, width: CONTENT_W, height: rowH, color: LIGHT });
  for (const c of cols) {
    const text = c.label;
    const tx = c.align === 'right' ? c.x + c.w - font.widthOfTextAtSize(text, 9) : c.x + 4;
    page.drawText(text, { x: tx, y: headerY + 6, size: 9, font: bold, color: GREY });
  }

  let y = headerY - rowH;
  page.drawRectangle({ x: MARGIN, y, width: CONTENT_W, height: 0.5, color: LIGHT });
  model.lines.forEach((line, i) => {
    const t = totals.lineTotals[i]!;
    const descLines = wrapText(font, line.description || '—', 9, descW - 8);
    const blockH = Math.max(rowH, descLines.length * 11 + 6);
    // stripe every other row
    if (i % 2 === 1) {
      page.drawRectangle({
        x: MARGIN,
        y: y - blockH,
        width: CONTENT_W,
        height: blockH,
        color: LIGHT,
      });
    }
    drawMultiline(page, font, line.description || '—', MARGIN + 4, y - 3, 9, descW - 8);
    const cells: Array<{ text: string; col: Column }> = [];
    if (showHsn) cells.push({ text: line.hsnSac.trim(), col: col('hsn') });
    cells.push(
      {
        text: Number.isInteger(line.quantity)
          ? String(line.quantity)
          : String(parseFloat(line.quantity.toFixed(3))),
        col: col('qty'),
      },
      { text: formatMoney(moneyToCents(line.unitPrice), currency), col: col('price') },
      { text: taxRateLabel(line.taxRate, totals.gstMode), col: col('tax') },
      { text: formatMoney(t.lineTotalCents, currency), col: col('amount') },
    );
    for (const cell of cells) {
      const text = cell.text;
      const c = cell.col;
      const tx = c.align === 'right' ? c.x + c.w - font.widthOfTextAtSize(text, 9) - 4 : c.x + 4;
      page.drawText(text, { x: tx, y: y - 1, size: 9, font });
    }
    y -= blockH;
  });
  page.drawRectangle({ x: MARGIN, y, width: CONTENT_W, height: 0.5, color: LIGHT });

  // Totals block (right-aligned).
  const totalsX = MARGIN + CONTENT_W * 0.56;
  const totalsW = CONTENT_W * 0.44;
  const rowHeight = 16;
  const rows = totalsRows(model, totals);
  rows.forEach(({ label, value, strong }, i) => {
    const ry = y - 10 - i * rowHeight;
    if (strong) {
      page.drawRectangle({
        x: totalsX,
        y: ry - 4,
        width: totalsW,
        height: rowHeight,
        color: LIGHT,
      });
    }
    page.drawText(label, {
      x: totalsX + 6,
      y: ry,
      size: 10,
      font: strong ? bold : font,
      color: DARK,
    });
    page.drawText(value, {
      x: totalsX + totalsW - 6 - (strong ? bold : font).widthOfTextAtSize(value, 10),
      y: ry,
      size: 10,
      font: strong ? bold : font,
      color: strong ? ACCENT : DARK,
    });
  });

  // Optional UPI payment QR, under the totals.
  let footerY = y - rows.length * rowHeight - 34;
  if (model.upiId.trim()) {
    const qrSize = 84;
    const qrTop = y - rows.length * rowHeight - 14;
    drawQr(page, upiPayload(model, totals), totalsX + totalsW - qrSize, qrTop, qrSize);
    page.drawText('Pay via UPI', {
      x: totalsX + totalsW - font.widthOfTextAtSize('Pay via UPI', 8),
      y: qrTop - qrSize - 10,
      size: 8,
      font,
      color: GREY,
    });
    footerY = Math.min(footerY, qrTop - qrSize - 22);
  }

  // Notes + terms.
  if (model.notes.trim()) {
    drawMultiline(page, bold, 'Notes', MARGIN, footerY, 10, CONTENT_W, GREY);
    drawMultiline(page, font, model.notes, MARGIN, footerY - 14, 9, CONTENT_W);
    footerY -= 14 + wrapText(font, model.notes, 9, CONTENT_W).length * 11 + 10;
  }
  if (model.terms.trim()) {
    drawMultiline(page, bold, 'Terms', MARGIN, footerY, 10, CONTENT_W, GREY);
    drawMultiline(page, font, model.terms, MARGIN, footerY - 14, 9, CONTENT_W);
  }

  return doc.save();
}
