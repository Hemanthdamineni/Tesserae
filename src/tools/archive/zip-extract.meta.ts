import type { ToolMeta } from '@/lib/types';
export const meta: ToolMeta = {
  id: 'zip-extract',
  name: 'Archive Extractor',
  category: 'archive',
  primary: true,
  summary:
    'Open ZIP, RAR, 7z, TAR, TAR.GZ, TAR.BZ2, TAR.XZ and GZ archives locally, including password-protected ZIPs.',
  description:
    'Extract the entries of ZIP, RAR, 7z, TAR, TAR.GZ, TAR.BZ2, TAR.XZ and GZ archives in your browser. Password-protected ZIPs open with the password you supply. Each entry becomes a downloadable file and a small table reports what happened.',
  keywords: [
    'zip',
    'unzip',
    'rar',
    '7z',
    '7zip',
    'tar',
    'tar.gz',
    'tgz',
    'gz',
    'extract',
    'archive',
    'password',
    'encrypted',
  ],
  privacy: { processing: 'on-device', network: 'none', offline: true },
  input: 'file',
  accept:
    '.zip,.rar,.7z,.tar,.tar.gz,.tgz,.tar.bz2,.tbz2,.tar.xz,.txz,.gz,application/zip,application/x-rar-compressed,application/vnd.rar,application/x-7z-compressed,application/x-tar,application/gzip,application/x-bzip2,application/x-xz',
  // libarchive.js runs its heavy lifting in a worker of its own; the generic
  // tool worker would only add a second, nested worker.
  worker: false,
  options: [
    {
      key: 'filter',
      label: 'Path filter (optional)',
      type: 'text',
      default: '',
      placeholder: 'only extract paths containing…',
    },
    {
      key: 'password',
      label: 'Password (ZIP only)',
      type: 'text',
      default: '',
      help: 'Needed only for password-protected ZIP archives. RAR and 7z passwords are not supported.',
    },
  ],
  examples: [
    { title: 'Extract a ZIP' },
    { title: 'Open a RAR archive' },
    { title: 'Open an encrypted ZIP', options: { password: 'secret' } },
    { title: 'Pull out just the log files', options: { filter: '.log' } },
  ],
  related: ['zip-create', 'gzip'],
  credits: [
    { name: 'fflate', url: 'https://github.com/101arrowz/fflate', license: 'MIT' },
    {
      name: '@zip.js/zip.js',
      url: 'https://github.com/gildas-lormeau/zip.js',
      license: 'BSD-3-Clause',
    },
    {
      name: 'libarchive.js',
      url: 'https://github.com/nika-begiashvili/libarchivejs',
      license: 'MIT',
    },
    {
      name: 'libarchive',
      url: 'https://github.com/libarchive/libarchive',
      license: 'BSD-2-Clause',
    },
  ],
  status: 'stable',
  updated: '2026-11-28',
};
