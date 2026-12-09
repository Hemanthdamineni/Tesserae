import type { ToolMeta } from '@/lib/types';

export const meta: ToolMeta = {
  id: 'yaml-json',
  name: 'YAML ⇄ JSON Converter',
  category: 'data',
  primary: true,
  summary:
    'Convert YAML to JSON or JSON to YAML, with 2/4-space indent, key sorting and line errors.',
  description:
    'Convert between YAML and JSON entirely in your browser. Auto mode detects which format you pasted; indent and key sorting are configurable, and parse errors point at the offending line.',
  keywords: [
    'yaml to json',
    'json to yaml',
    'yaml converter',
    'yaml parser',
    'yaml formatter',
    'convert yaml',
    'yml to json',
  ],
  privacy: { processing: 'on-device', network: 'none', offline: true },
  input: 'text',
  options: [
    {
      key: 'mode',
      label: 'Direction',
      type: 'select',
      default: 'auto',
      choices: [
        { value: 'auto', label: 'Auto-detect' },
        { value: 'yaml-to-json', label: 'YAML → JSON' },
        { value: 'json-to-yaml', label: 'JSON → YAML' },
      ],
    },
    {
      key: 'indent',
      label: 'Indent',
      type: 'select',
      default: '2',
      choices: [
        { value: '2', label: '2 spaces' },
        { value: '4', label: '4 spaces' },
      ],
    },
    { key: 'sortKeys', label: 'Sort keys recursively', type: 'boolean', default: false },
  ],
  examples: [
    {
      title: 'YAML → JSON',
      input: 'name: demo\nitems:\n  - 1\n  - 2\n',
      options: { mode: 'yaml-to-json' },
    },
    {
      title: 'JSON → YAML',
      input: '{"name":"demo","items":[1,2]}',
      options: { mode: 'json-to-yaml' },
    },
    {
      title: 'Auto-detect and sort keys',
      input: '{"b":1,"a":{"d":4,"c":3}}',
      options: { sortKeys: true },
    },
    { title: 'Paste a Kubernetes manifest', input: 'apiVersion: v1\nkind: Service\n' },
  ],
  related: ['json-format', 'json-diff'],
  credits: [{ name: 'yaml', url: 'https://eemeli.org/yaml/', license: 'MIT' }],
  status: 'stable',
};
