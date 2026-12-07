import { describe, it, expect } from 'vitest';
import { ToolError } from '@/lib/types';
import tool from './cidr-calculator.tool';
import {
  binaryMask,
  cidrFacts,
  classify,
  formatIp,
  maskForPrefix,
  parseCidr,
  splitSubnets,
} from './cidr-calculator.core';

const run = async (text: string, options: Record<string, number> = {}) =>
  (await tool.run({ text, options })) as {
    output: string;
    notes?: string[];
    stats: Record<string, number>;
  };
const table = async (text: string, options: Record<string, number> = {}) =>
  Object.fromEntries(
    (JSON.parse((await run(text, options)).output) as { rows: string[][] }).rows,
  );

describe('cidr-calculator core', () => {
  it('parses and formats a dotted quad', () => {
    expect(formatIp(parseCidr('192.168.1.42/24').address)).toBe('192.168.1.42');
    expect(parseCidr('10.0.0.1').prefix).toBe(32);
    expect(parseCidr(' 0.0.0.0/0 ').prefix).toBe(0);
  });

  it('builds contiguous masks and binary masks', () => {
    expect(formatIp(maskForPrefix(24))).toBe('255.255.255.0');
    expect(formatIp(maskForPrefix(0))).toBe('0.0.0.0');
    expect(formatIp(maskForPrefix(32))).toBe('255.255.255.255');
    expect(binaryMask(26)).toBe('11111111.11111111.11111111.11000000');
  });

  it('derives facts for /24, /31, /32 and /0', () => {
    const c24 = cidrFacts(parseCidr('192.168.1.77/24'));
    expect(formatIp(c24.network)).toBe('192.168.1.0');
    expect(formatIp(c24.broadcast)).toBe('192.168.1.255');
    expect([formatIp(c24.firstHost), formatIp(c24.lastHost)]).toEqual([
      '192.168.1.1',
      '192.168.1.254',
    ]);
    expect(c24.usableHosts).toBe(254);

    const c31 = cidrFacts(parseCidr('10.0.0.0/31'));
    expect(c31.totalHosts).toBe(2);
    expect(c31.usableHosts).toBe(2);

    const c32 = cidrFacts(parseCidr('10.0.0.7/32'));
    expect(c32.usableHosts).toBe(1);
    expect(formatIp(c32.firstHost)).toBe('10.0.0.7');

    const c0 = cidrFacts(parseCidr('0.0.0.0/0'));
    expect(c0.totalHosts).toBe(2 ** 32);
    expect(formatIp(c0.broadcast)).toBe('255.255.255.255');
    expect(c0.ipClass).toBe('A');
  });

  it('classifies scopes', () => {
    expect(classify(parseCidr('10.1.2.3').address)).toBe('Private (RFC 1918)');
    expect(classify(parseCidr('172.16.5.4').address)).toBe('Private (RFC 1918)');
    expect(classify(parseCidr('127.0.0.1').address)).toBe('Loopback (RFC 1122)');
    expect(classify(parseCidr('169.254.1.1').address)).toBe('Link-local (RFC 3927)');
    expect(classify(parseCidr('8.8.8.8').address)).toBe('Public');
    expect(cidrFacts(parseCidr('224.0.0.1')).ipClass).toBe('D');
  });

  it('splits a block and caps the list', () => {
    const quarters = splitSubnets(parseCidr('192.168.1.0/24').address, 24, 26);
    expect(quarters.map((s) => formatIp(s.network))).toEqual([
      '192.168.1.0',
      '192.168.1.64',
      '192.168.1.128',
      '192.168.1.192',
    ]);
    expect(formatIp(quarters[1]!.broadcast)).toBe('192.168.1.127');
    expect(splitSubnets(parseCidr('10.0.0.0/24').address, 24, 24)).toEqual([]);
    expect(splitSubnets(0, 8, 20)).toHaveLength(256);
  });

  it('rejects malformed addresses', () => {
    expect(() => parseCidr('')).toThrow(ToolError);
    expect(() => parseCidr('example.com')).toThrow(ToolError);
    expect(() => parseCidr('10.0.0.256')).toThrow(ToolError);
    expect(() => parseCidr('10.0.0.010')).toThrow(ToolError);
    expect(() => parseCidr('10.0.0.0/33')).toThrow(ToolError);
    expect(() => parseCidr('10.0.0.0.0/24')).toThrow(ToolError);
  });
});

describe('cidr-calculator run', () => {
  it('returns an empty output for empty input', async () => {
    expect(await tool.run({ text: '   ', options: {} })).toEqual({ output: '' });
  });

  it('reports a /24 table', async () => {
    const rows = await table('192.168.1.5/24');
    expect(rows).toMatchObject({
      Network: '192.168.1.0',
      Broadcast: '192.168.1.255',
      'Usable hosts': '192.168.1.1 – 192.168.1.254',
      'Total addresses': '256',
      'Usable hosts (count)': '254',
      Mask: '255.255.255.0',
      Wildcard: '0.0.0.255',
      Class: 'C',
      Scope: 'Private (RFC 1918)',
    });
  });

  it('adds subnet rows when splitPrefix is set', async () => {
    const result = await run('192.168.1.0/24', { splitPrefix: 26 });
    const rows = (JSON.parse(result.output) as { rows: string[][] }).rows;
    expect(rows.filter(([k]) => /^Subnet \d/.test(k!))).toHaveLength(4);
    expect(result.notes?.[0]).toBe('Split into 4 /26 subnets.');
    expect(result.stats).toEqual({ prefix: 24, addresses: 256, usable: 254 });
  });

  it('rejects a split prefix that is not longer than the block', async () => {
    await expect(run('192.168.1.0/24', { splitPrefix: 24 })).rejects.toBeInstanceOf(ToolError);
    await expect(run('192.168.1.0/24', { splitPrefix: 33 })).rejects.toBeInstanceOf(ToolError);
  });
});
