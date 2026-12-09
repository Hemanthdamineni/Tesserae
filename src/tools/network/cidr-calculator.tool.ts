import type { TextToolModule, TextRunInput, TextRunResult } from '@/lib/types';
import { ToolError } from '@/lib/types';
import { resolveOptions } from '@/lib/options';
import { meta } from './cidr-calculator.meta';
import { cidrFacts, formatIp, parseCidr, splitSubnets } from './cidr-calculator.core';

function run(input: TextRunInput): TextRunResult {
  const o = resolveOptions(meta, input.options);
  if (!input.text.trim()) return { output: '' };
  const parsed = parseCidr(input.text);
  const facts = cidrFacts(parsed);
  const rows: string[][] = [
    ['Network', formatIp(facts.network)],
    ['Broadcast', formatIp(facts.broadcast)],
    ['Usable hosts', `${formatIp(facts.firstHost)} – ${formatIp(facts.lastHost)}`],
    ['Total addresses', String(facts.totalHosts)],
    ['Usable hosts (count)', String(facts.usableHosts)],
    ['Mask', formatIp(facts.mask)],
    ['Wildcard', formatIp(facts.wildcard)],
    ['Class', facts.ipClass],
    ['Scope', facts.classification],
  ];

  const splitPrefix = Number(o.splitPrefix ?? 0);
  if (splitPrefix && (splitPrefix <= parsed.prefix || splitPrefix > 32)) {
    throw new ToolError(
      `Cannot split /${parsed.prefix} into /${splitPrefix}.`,
      'The split prefix must be longer than the block prefix and at most 32.',
    );
  }
  const subnets = splitSubnets(facts.network, parsed.prefix, splitPrefix);
  for (const subnet of subnets) {
    rows.push([
      `Subnet ${formatIp(subnet.network)}/${subnet.prefix}`,
      `${formatIp(subnet.network)} – ${formatIp(subnet.broadcast)}`,
    ]);
  }

  const notes = subnets.length
    ? [
        `Split into ${subnets.length} /${splitPrefix} subnets${
          2 ** (splitPrefix - parsed.prefix) > subnets.length ? ' (capped at 256)' : ''
        }.`,
      ]
    : [];

  return {
    output: JSON.stringify({ headers: ['Field', 'Value'], rows }),
    render: 'table',
    notes,
    stats: {
      prefix: parsed.prefix,
      addresses: facts.totalHosts,
      usable: facts.usableHosts,
    },
  };
}

const tool: TextToolModule = { meta, run };
export default tool;
