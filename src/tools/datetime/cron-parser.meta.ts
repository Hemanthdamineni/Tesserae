import type { ToolMeta } from '@/lib/types';

export const meta: ToolMeta = {
  id: 'cron-parser',
  name: 'Cron Expression Parser',
  category: 'datetime',
  summary: 'Explain a 5-field cron expression and list its next run times in local time.',
  description:
    'Decode a standard five-field cron expression into plain English, see the resolved value of every field, and get the next run times in your browser’s local time. Pin a reference date to preview a schedule without waiting for the clock.',
  keywords: ['cron', 'crontab', 'schedule', 'cron expression', 'next run', 'scheduler'],
  privacy: { processing: 'on-device', network: 'none', offline: true },
  input: 'text',
  options: [
    { key: 'count', label: 'Number of runs', type: 'number', default: 5, min: 1, max: 20, step: 1 },
    {
      key: 'from',
      label: 'Start from (optional)',
      type: 'text',
      default: '',
      placeholder: '2026-01-01T09:00:00',
      help: 'Leave blank to start from now. A bare date is read as local midnight.',
    },
  ],
  examples: [
    { title: 'Every 15 minutes', input: '*/15 * * * *' },
    { title: 'Weekdays at 09:00', input: '0 9 * * 1-5' },
    { title: 'First day of each month', input: '0 0 1 * *' },
    { title: 'Weekdays at 09:00 and 17:00', input: '0 9,17 * * mon-fri' },
  ],
  related: ['date-diff', 'timestamp', 'timezone-convert'],
  status: 'stable',
};
