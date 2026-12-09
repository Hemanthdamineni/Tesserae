import type { ToolMeta } from '@/lib/types';

export const meta: ToolMeta = {
  id: 'cidr-calculator',
  name: 'CIDR Calculator',
  category: 'network',
  summary:
    'Network, broadcast, host range, mask and class for any IPv4 CIDR block, plus subnet splitting.',
  description:
    'Paste an IPv4 CIDR block or a bare address and get the network and broadcast addresses, the usable host range, total and usable host counts, the subnet and wildcard masks, the class and its scope. Split the block into smaller subnets when you need the full list.',
  keywords: [
    'cidr calculator',
    'subnet calculator',
    'ip subnet',
    'netmask',
    'wildcard mask',
    'broadcast address',
    'network address',
    'ipv4 subnetting',
    'cidr to range',
  ],
  privacy: { processing: 'on-device', network: 'none', offline: true },
  input: 'text',
  options: [
    {
      key: 'splitPrefix',
      label: 'Split into /prefix (0 = off)',
      type: 'number',
      default: 0,
      min: 0,
      max: 32,
      help: 'Must be longer than the block prefix; the list is capped at 256 subnets.',
    },
  ],
  examples: [
    { title: 'A home /24', input: '192.168.1.0/24' },
    { title: 'A private /16', input: '10.0.0.1/16' },
    { title: 'Split a /24 into /26', input: '192.168.1.0/24', options: { splitPrefix: 26 } },
    { title: 'A single loopback address', input: '127.0.0.1' },
    { title: 'The whole IPv4 space', input: '0.0.0.0/0' },
  ],
  related: ['url-parse', 'base64', 'hex'],
  status: 'stable',
  updated: '2026-12-08',
};
