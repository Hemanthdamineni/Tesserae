import type { TextToolModule, TextRunInput, TextRunResult } from '@/lib/types';
import { ToolError } from '@/lib/types';
import { resolveOptions } from '@/lib/options';
import { meta } from './qr-code.meta';
import qrcode from 'qrcode-generator';
import { bytesToDataUrl } from '@/lib/base64';

/** Build the raw QR payload for the chosen content type. */
export function buildPayload(
  contentType: string,
  text: string,
  opts: {
    wifiPassword?: string;
    wifiEncryption?: string;
    upiPa?: string;
    upiPn?: string;
    upiAm?: string;
    upiTn?: string;
    vcardName?: string;
    vcardPhone?: string;
    vcardEmail?: string;
    vcardOrg?: string;
    vcardUrl?: string;
  } = {},
): string {
  const escapeWifi = (s: string) => s.replace(/([\\;,:"])/g, '\\$1');
  switch (contentType) {
    case 'wifi': {
      const enc =
        opts.wifiEncryption === 'WEP' ? 'WEP' : opts.wifiEncryption === 'nopass' ? 'nopass' : 'WPA';
      const pw = enc === 'nopass' ? '' : `P:${escapeWifi(opts.wifiPassword ?? '')};`;
      return `WIFI:T:${enc};S:${escapeWifi(text)};${pw};`;
    }
    case 'upi': {
      const pa = encodeURIComponent(String(opts.upiPa ?? text).trim());
      const pn = encodeURIComponent(String(opts.upiPn ?? '').trim());
      const am = String(opts.upiAm ?? '').trim();
      const tn = encodeURIComponent(String(opts.upiTn ?? '').trim());
      let uri = `upi://pay?pa=${pa}`;
      if (pn) uri += `&pn=${pn}`;
      if (am) uri += `&am=${encodeURIComponent(am)}&cu=INR`;
      if (tn) uri += `&tn=${tn}`;
      return uri;
    }
    case 'vcard': {
      const name = String(opts.vcardName ?? text).trim();
      const phone = String(opts.vcardPhone ?? '').trim();
      const email = String(opts.vcardEmail ?? '').trim();
      const org = String(opts.vcardOrg ?? '').trim();
      const url = String(opts.vcardUrl ?? '').trim();
      return [
        'BEGIN:VCARD',
        'VERSION:3.0',
        name ? `FN:${name}` : '',
        name ? `N:${name};;;;` : '',
        org ? `ORG:${org}` : '',
        phone ? `TEL;TYPE=CELL:${phone}` : '',
        email ? `EMAIL:${email}` : '',
        url ? `URL:${url}` : '',
        'END:VCARD',
      ]
        .filter(Boolean)
        .join('\n');
    }
    case 'email':
      return `mailto:${text}`;
    case 'sms':
      return `smsto:${text}`;
    case 'tel':
      return `tel:${text}`;
    case 'geo':
      return `geo:${text}`;
    default:
      return text;
  }
}

const isHex = (s: string) => /^#[0-9a-fA-F]{3,8}$/.test(s.trim());

function run(input: TextRunInput): TextRunResult {
  const o = resolveOptions(meta, input.options);
  const contentType = String(o.contentType ?? 'text');
  const ecc = String(o.ecc ?? 'M') as 'L' | 'M' | 'Q' | 'H';
  const cellSize = Math.max(2, Math.floor(Number(o.cellSize ?? 6)));
  const margin = Math.max(0, Math.floor(Number(o.margin ?? 4)));
  const dark = String(o.dark ?? '#000000').trim();
  const light = String(o.light ?? '#ffffff').trim();
  for (const [name, c] of [
    ['Dark colour', dark],
    ['Light colour', light],
  ] as const) {
    if (!isHex(c))
      throw new ToolError(`"${c}" is not a hex colour.`, `Enter ${name} as #rgb or #rrggbb.`);
  }

  const payload = buildPayload(contentType, input.text, {
    wifiPassword: String(o.wifiPassword ?? ''),
    wifiEncryption: String(o.wifiEncryption ?? 'WPA'),
    upiPa: String(o.upiPa ?? ''),
    upiPn: String(o.upiPn ?? ''),
    upiAm: String(o.upiAm ?? ''),
    upiTn: String(o.upiTn ?? ''),
    vcardName: String(o.vcardName ?? ''),
    vcardPhone: String(o.vcardPhone ?? ''),
    vcardEmail: String(o.vcardEmail ?? ''),
    vcardOrg: String(o.vcardOrg ?? ''),
    vcardUrl: String(o.vcardUrl ?? ''),
  });

  let qr: ReturnType<typeof qrcode>;
  try {
    qr = qrcode(0, ecc);
    qr.addData(payload);
    qr.make();
  } catch {
    throw new ToolError(
      'Too much data for one QR code.',
      'Shorten the text or lower the error-correction level.',
    );
  }

  const count = qr.getModuleCount();
  const size = (count + margin * 2) * cellSize;
  const rects: string[] = [];
  for (let r = 0; r < count; r++) {
    for (let c = 0; c < count; c++) {
      if (qr.isDark(r, c)) {
        rects.push(
          `<rect x="${(c + margin) * cellSize}" y="${(r + margin) * cellSize}" width="${cellSize}" height="${cellSize}"/>`,
        );
      }
    }
  }

  let logoSvg = '';
  const logoUrl = String(o.logoUrl ?? '').trim();
  if (logoUrl) {
    const logoSize = Math.round(size * 0.22);
    const logoPos = Math.round((size - logoSize) / 2);
    const pad = Math.round(cellSize * 1.5);
    logoSvg =
      `<rect x="${logoPos - pad}" y="${logoPos - pad}" width="${logoSize + 2 * pad}" height="${logoSize + 2 * pad}" fill="${light}" rx="${cellSize}"/>` +
      `<image href="${logoUrl}" x="${logoPos}" y="${logoPos}" width="${logoSize}" height="${logoSize}"/>`;
  }

  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges">` +
    `<rect width="${size}" height="${size}" fill="${light}"/>` +
    `<g fill="${dark}">${rects.join('')}</g>` +
    `${logoSvg}</svg>`;

  return {
    output: bytesToDataUrl('image/svg+xml', new TextEncoder().encode(svg)),
    render: 'image',
    filename: 'qr.svg',
    stats: { modules: `${count} × ${count}`, size: `${size} × ${size} px`, ecc },
  };
}

const tool: TextToolModule = { meta, run };
export default tool;
