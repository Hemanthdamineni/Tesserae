import { PDFDocument, StandardFonts, rgb, type PDFPage, type PDFFont, type RGB } from 'pdf-lib';
import { ToolError } from '@/lib/types';
import { base64ToBytes } from '@/lib/base64';

export interface BaseEditAction {
  page: number; // 1-based page number
}

export interface TextEditAction extends BaseEditAction {
  type: 'text';
  x: number;
  y: number;
  text: string;
  fontSize?: number;
  color?: string;
  font?: 'Helvetica' | 'TimesRoman' | 'Courier';
}

export interface WhiteoutEditAction extends BaseEditAction {
  type: 'whiteout';
  x: number;
  y: number;
  width: number;
  height: number;
  replacementText?: string;
  fontSize?: number;
  color?: string;
}

export interface ImageEditAction extends BaseEditAction {
  type: 'image';
  x: number;
  y: number;
  width: number;
  height: number;
  imageData: string; // Base64 or Data URL (PNG or JPEG)
}

export interface HighlightEditAction extends BaseEditAction {
  type: 'highlight';
  x: number;
  y: number;
  width: number;
  height: number;
  color?: string;
  opacity?: number;
}

export interface StrikeOrUnderlineEditAction extends BaseEditAction {
  type: 'strike' | 'underline';
  x: number;
  y: number;
  width: number;
  height: number;
  color?: string;
}

export interface ShapeEditAction extends BaseEditAction {
  type: 'shape';
  shape: 'rect' | 'circle' | 'line';
  x: number;
  y: number;
  width: number;
  height: number;
  strokeColor?: string;
  fillColor?: string;
  strokeWidth?: number;
}

export interface FormFieldEditAction extends BaseEditAction {
  type: 'field';
  fieldType: 'text' | 'checkbox' | 'date' | 'radio' | 'dropdown';
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
  defaultValue?: string | boolean;
  /** Choices for radio groups and dropdowns. Required for those field types. */
  options?: string[];
}

export interface SignEditAction extends BaseEditAction {
  type: 'sign';
  x: number;
  y: number;
  width: number;
  height: number;
  signatureData: string; // PNG Data URL or base64
}

export interface DateEditAction extends BaseEditAction {
  type: 'date';
  x: number;
  y: number;
  format?: string;
  fontSize?: number;
  color?: string;
}

export type EditAction =
  | TextEditAction
  | WhiteoutEditAction
  | ImageEditAction
  | HighlightEditAction
  | StrikeOrUnderlineEditAction
  | ShapeEditAction
  | FormFieldEditAction
  | SignEditAction
  | DateEditAction;

export interface EditorPlan {
  actions: EditAction[];
  flatten?: boolean;
}

export function parseHexColor(hex?: string): RGB {
  if (!hex || typeof hex !== 'string') return rgb(0, 0, 0);
  const clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    const r = parseInt(clean[0]! + clean[0]!, 16) / 255;
    const g = parseInt(clean[1]! + clean[1]!, 16) / 255;
    const b = parseInt(clean[2]! + clean[2]!, 16) / 255;
    return rgb(Number.isFinite(r) ? r : 0, Number.isFinite(g) ? g : 0, Number.isFinite(b) ? b : 0);
  }
  if (clean.length === 6) {
    const r = parseInt(clean.substring(0, 2), 16) / 255;
    const g = parseInt(clean.substring(2, 4), 16) / 255;
    const b = parseInt(clean.substring(4, 6), 16) / 255;
    return rgb(Number.isFinite(r) ? r : 0, Number.isFinite(g) ? g : 0, Number.isFinite(b) ? b : 0);
  }
  return rgb(0, 0, 0);
}

function parseDataUrlBytes(dataUrl: string): { bytes: Uint8Array; isPng: boolean } {
  let isPng = true;
  let base64 = dataUrl;
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx !== -1) {
    const header = dataUrl.substring(0, commaIdx);
    if (/image\/(jpeg|jpg)/i.test(header)) isPng = false;
    base64 = dataUrl.substring(commaIdx + 1);
  }
  return { bytes: base64ToBytes(base64.trim()), isPng };
}

/**
 * Normalize the `options` array for radio groups and dropdowns: trimmed,
 * non-empty, de-duplicated. Throws a ToolError that tells the author what to
 * fix when the action has no usable choices.
 */
function requireChoices(action: FormFieldEditAction): string[] {
  const choices = (action.options ?? [])
    .map((option) => String(option).trim())
    .filter(Boolean)
    .filter((option, index, all) => all.indexOf(option) === index);
  if (choices.length === 0) {
    throw new ToolError(
      `The ${action.fieldType} field “${action.name}” needs at least one choice.`,
      'Add an "options" array with the choice labels to the action.',
    );
  }
  return choices;
}

export async function applyEditorPlan(doc: PDFDocument, plan: EditorPlan): Promise<PDFDocument> {
  const pageCount = doc.getPageCount();
  if (pageCount === 0) {
    throw new ToolError('Cannot edit an empty PDF document.');
  }

  // Pre-load standard fonts
  const fontHelvetica = await doc.embedFont(StandardFonts.Helvetica);
  const fontTimes = await doc.embedFont(StandardFonts.TimesRoman);
  const fontCourier = await doc.embedFont(StandardFonts.Courier);

  const getFont = (f?: string): PDFFont => {
    if (f === 'TimesRoman') return fontTimes;
    if (f === 'Courier') return fontCourier;
    return fontHelvetica;
  };

  const form = doc.getForm();

  for (const action of plan.actions) {
    if (action.page < 1 || action.page > pageCount) {
      continue; // Skip out-of-range pages gracefully
    }
    const pageIndex = action.page - 1;
    const page: PDFPage = doc.getPage(pageIndex);
    const { height: pageHeight } = page.getSize();

    // Map top-down display Y to bottom-up PDF coordinate
    const toPdfY = (y: number, elemHeight = 0) => pageHeight - y - elemHeight;

    switch (action.type) {
      case 'text': {
        const font = getFont(action.font);
        const fontSize = action.fontSize ?? 12;
        const color = parseHexColor(action.color);
        page.drawText(action.text, {
          x: action.x,
          y: toPdfY(action.y, fontSize),
          size: fontSize,
          font,
          color,
        });
        break;
      }

      case 'whiteout': {
        // Draw white rectangle over existing text/graphics
        const y = toPdfY(action.y, action.height);
        page.drawRectangle({
          x: action.x,
          y,
          width: action.width,
          height: action.height,
          color: rgb(1, 1, 1),
        });
        if (action.replacementText) {
          const fontSize = action.fontSize ?? Math.min(action.height * 0.75, 12);
          const color = parseHexColor(action.color);
          page.drawText(action.replacementText, {
            x: action.x + 2,
            y: y + (action.height - fontSize) / 2,
            size: fontSize,
            font: fontHelvetica,
            color,
          });
        }
        break;
      }

      case 'image': {
        const { bytes, isPng } = parseDataUrlBytes(action.imageData);
        const embeddedImage = isPng ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);
        page.drawImage(embeddedImage, {
          x: action.x,
          y: toPdfY(action.y, action.height),
          width: action.width,
          height: action.height,
        });
        break;
      }

      case 'highlight': {
        const color = action.color ? parseHexColor(action.color) : rgb(1, 0.95, 0.2); // yellow
        page.drawRectangle({
          x: action.x,
          y: toPdfY(action.y, action.height),
          width: action.width,
          height: action.height,
          color,
          opacity: action.opacity ?? 0.35,
        });
        break;
      }

      case 'strike': {
        const color = parseHexColor(action.color ?? '#ff0000');
        const midY = toPdfY(action.y + action.height / 2);
        page.drawLine({
          start: { x: action.x, y: midY },
          end: { x: action.x + action.width, y: midY },
          thickness: 1.5,
          color,
        });
        break;
      }

      case 'underline': {
        const color = parseHexColor(action.color ?? '#000000');
        const bottomY = toPdfY(action.y + action.height);
        page.drawLine({
          start: { x: action.x, y: bottomY },
          end: { x: action.x + action.width, y: bottomY },
          thickness: 1.2,
          color,
        });
        break;
      }

      case 'shape': {
        const strokeColor = parseHexColor(action.strokeColor ?? '#000000');
        const fillColor = action.fillColor ? parseHexColor(action.fillColor) : undefined;
        const borderWidth = action.strokeWidth ?? 1.5;
        const y = toPdfY(action.y, action.height);

        if (action.shape === 'rect') {
          page.drawRectangle({
            x: action.x,
            y,
            width: action.width,
            height: action.height,
            borderColor: strokeColor,
            borderWidth,
            color: fillColor,
          });
        } else if (action.shape === 'circle') {
          const radius = Math.min(action.width, action.height) / 2;
          page.drawCircle({
            x: action.x + radius,
            y: y + radius,
            size: radius,
            borderColor: strokeColor,
            borderWidth,
            color: fillColor,
          });
        } else if (action.shape === 'line') {
          page.drawLine({
            start: { x: action.x, y: toPdfY(action.y) },
            end: { x: action.x + action.width, y: toPdfY(action.y + action.height) },
            thickness: borderWidth,
            color: strokeColor,
          });
        }
        break;
      }

      case 'field': {
        const fieldY = toPdfY(action.y, action.height);
        if (action.fieldType === 'checkbox') {
          const cb = form.createCheckBox(action.name);
          cb.addToPage(page, {
            x: action.x,
            y: fieldY,
            width: action.width,
            height: action.height,
          });
          if (action.defaultValue === true) {
            cb.check();
          }
        } else if (action.fieldType === 'radio') {
          const choices = requireChoices(action);
          const group = form.createRadioGroup(action.name);
          // Lay the options out in one row across the action's rectangle.
          const cellWidth = action.width / choices.length;
          choices.forEach((choice, index) => {
            group.addOptionToPage(choice, page, {
              x: action.x + index * cellWidth,
              y: fieldY,
              width: cellWidth,
              height: action.height,
            });
          });
          if (typeof action.defaultValue === 'string' && choices.includes(action.defaultValue)) {
            group.select(action.defaultValue);
          }
        } else if (action.fieldType === 'dropdown') {
          const choices = requireChoices(action);
          const dropdown = form.createDropdown(action.name);
          dropdown.setOptions(choices);
          dropdown.addToPage(page, {
            x: action.x,
            y: fieldY,
            width: action.width,
            height: action.height,
          });
          if (typeof action.defaultValue === 'string' && choices.includes(action.defaultValue)) {
            dropdown.select(action.defaultValue);
          }
        } else {
          // text or date field
          const tf = form.createTextField(action.name);
          tf.addToPage(page, {
            x: action.x,
            y: fieldY,
            width: action.width,
            height: action.height,
          });
          if (typeof action.defaultValue === 'string' && action.defaultValue) {
            tf.setText(action.defaultValue);
          }
        }
        break;
      }

      case 'sign': {
        const { bytes, isPng } = parseDataUrlBytes(action.signatureData);
        const sigImage = isPng ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);
        page.drawImage(sigImage, {
          x: action.x,
          y: toPdfY(action.y, action.height),
          width: action.width,
          height: action.height,
        });
        break;
      }

      case 'date': {
        const now = new Date();
        const dateStr = now.toLocaleDateString('en-US', {
          year: 'numeric',
          month: 'short',
          day: '2-digit',
        });
        const fontSize = action.fontSize ?? 11;
        const color = parseHexColor(action.color);
        page.drawText(dateStr, {
          x: action.x,
          y: toPdfY(action.y, fontSize),
          size: fontSize,
          font: fontHelvetica,
          color,
        });
        break;
      }
    }
  }

  if (plan.flatten) {
    try {
      form.flatten();
    } catch {
      // Safe fallback if AcroForm is empty
    }
  }

  return doc;
}
