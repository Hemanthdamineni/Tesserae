import type { ToolMeta } from '@/lib/types';
export const meta: ToolMeta = {
  id: 'zip-create',
  name: 'Create Archive',
  category: 'archive',
  primary: true,
  summary:
    'Create a ZIP, TAR or TAR.GZ archive from one or more files, optionally AES-256 encrypted.',
  description:
    'Bundle files into a ZIP, TAR or gzipped TAR archive locally in your browser. ZIP archives can be AES-256 encrypted with a password.',
  keywords: ['zip', 'tar', 'tar.gz', 'tgz', 'archive', 'compress', 'bundle', 'encrypt', 'password'],
  privacy: { processing: 'on-device', network: 'none', offline: true },
  input: 'file',
  accept: '',
  multiple: true,
  options: [
    {
      key: 'format',
      label: 'Archive format',
      type: 'select',
      default: 'zip',
      choices: [
        { value: 'zip', label: 'ZIP' },
        { value: 'tar', label: 'TAR' },
        { value: 'tar.gz', label: 'TAR.GZ (gzipped)' },
      ],
    },
    {
      key: 'level',
      label: 'Compression level',
      type: 'number',
      default: 6,
      min: 0,
      showWhen: { key: 'format', value: 'zip' },
    },
    {
      key: 'password',
      label: 'Password (ZIP only)',
      type: 'text',
      default: '',
      help: 'Leave blank for an unencrypted archive. When set, entries are encrypted with AES-256.',
      showWhen: { key: 'format', value: 'zip' },
    },
    { key: 'zipName', label: 'Archive name', type: 'text', default: 'bundle.zip' },
    { key: 'flatten', label: 'Flatten paths', type: 'boolean', default: false },
  ],
  examples: [
    { title: 'Create a ZIP archive', input: '' },
    {
      title: 'Zip two files at maximum compression',
      input: '',
      options: { level: 9, zipName: 'backup.zip' },
    },
    {
      title: 'Encrypt a ZIP with a password',
      input: '',
      options: { password: 'correct horse battery staple', zipName: 'private.zip' },
    },
    { title: 'Create a TAR archive', input: '', options: { format: 'tar' } },
    {
      title: 'Create a gzipped TAR for a Linux server',
      input: '',
      options: { format: 'tar.gz', zipName: 'project.tar.gz' },
    },
    {
      title: 'Flatten a folder tree into one level',
      input: '',
      options: { flatten: true },
    },
  ],
  related: ['zip-extract', 'gzip'],
  credits: [
    { name: 'fflate', url: 'https://github.com/101arrowz/fflate', license: 'MIT' },
    {
      name: '@zip.js/zip.js',
      url: 'https://github.com/gildas-lormeau/zip.js',
      license: 'BSD-3-Clause',
    },
  ],
  status: 'stable',
  updated: '2026-11-28',
};
