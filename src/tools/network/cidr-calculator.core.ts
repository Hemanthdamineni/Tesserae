/**
 * Pure IPv4/CIDR arithmetic for the CIDR Calculator.
 *
 * Every address is a 32-bit unsigned integer in a plain `number`; bitwise
 * operators are used only after coercing with `>>> 0`, so no BigInt is needed.
 * Nothing here touches the DOM, so the tests exercise it directly.
 */
import { ToolError } from '@/lib/types';

export const MAX_SPLIT = 256;

export type IpClass = 'A' | 'B' | 'C' | 'D' | 'E';

export interface ParsedCidr {
  address: number;
  prefix: number;
}

export interface Subnet {
  network: number;
  broadcast: number;
  prefix: number;
}

export interface CidrFacts extends ParsedCidr {
  network: number;
  broadcast: number;
  mask: number;
  wildcard: number;
  firstHost: number;
  lastHost: number;
  totalHosts: number;
  usableHosts: number;
  ipClass: IpClass;
  classification: string;
}

/** Parse dotted-quad IPv4 with an optional `/prefix` (bare IP = /32). */
export function parseCidr(text: string): ParsedCidr {
  const value = text.trim();
  if (!value)
    throw new ToolError('Enter an IPv4 address or CIDR block.', 'For example 192.168.1.0/24.');

  const match = /^(\d{1,3}(?:\.\d{1,3}){3})(?:\s*\/\s*(\d{1,2}))?$/.exec(value);
  if (!match) {
    throw new ToolError(
      `"${value}" is not an IPv4 address or CIDR block.`,
      'Use a dotted quad like 192.168.1.0/24.',
    );
  }

  const octets = match[1]!.split('.');
  for (const octet of octets) {
    const n = Number(octet);
    if (n > 255) throw new ToolError(`Octet ${octet} is out of range (0–255).`);
    if (octet.length > 1 && octet.startsWith('0')) {
      throw new ToolError(`Octet "${octet}" has a leading zero; write ${n}.`);
    }
  }

  const prefix = match[2] === undefined ? 32 : Number(match[2]);
  if (prefix > 32) throw new ToolError(`Prefix /${prefix} is out of range (0–32).`);

  return {
    address:
      ((Number(octets[0]) << 24) |
        (Number(octets[1]) << 16) |
        (Number(octets[2]) << 8) |
        Number(octets[3])) >>>
      0,
    prefix,
  };
}

/** Dotted-quad form of a 32-bit address. */
export function formatIp(value: number): string {
  const n = value >>> 0;
  return `${(n >>> 24) & 255}.${(n >>> 16) & 255}.${(n >>> 8) & 255}.${n & 255}`;
}

/** Contiguous netmask for a prefix length (0 ⇒ 0.0.0.0). */
export function maskForPrefix(prefix: number): number {
  return prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
}

/** Netmask in dotted binary, e.g. `11111111.11111111.11111111.00000000`. */
export function binaryMask(prefix: number): string {
  return maskForPrefix(prefix).toString(2).padStart(32, '0').match(/.{8}/g)!.join('.');
}

/** Classful class from the first octet (127 stays class A; it is loopback by scope). */
export function ipClassOf(address: number): IpClass {
  const first = (address >>> 24) & 255;
  if (first < 128) return 'A';
  if (first < 192) return 'B';
  if (first < 224) return 'C';
  if (first < 240) return 'D';
  return 'E';
}

function inRange(address: number, base: number, bits: number): boolean {
  return (address & maskForPrefix(bits)) >>> 0 === base;
}

/** Human scope of an address: RFC 1918, loopback, link-local, multicast, reserved or public. */
export function classify(address: number): string {
  const a = address >>> 0;
  if (inRange(a, 0x00000000, 8)) return 'This network (RFC 1122)';
  if (inRange(a, 0x0a000000, 8) || inRange(a, 0xac100000, 12) || inRange(a, 0xc0a80000, 16)) {
    return 'Private (RFC 1918)';
  }
  if (inRange(a, 0x7f000000, 8)) return 'Loopback (RFC 1122)';
  if (inRange(a, 0xa9fe0000, 16)) return 'Link-local (RFC 3927)';
  if (inRange(a, 0xe0000000, 4)) return 'Multicast (RFC 5771)';
  if (inRange(a, 0xf0000000, 4)) return 'Reserved (RFC 1112)';
  return 'Public';
}

/** Every derived fact for a parsed block. */
export function cidrFacts(parsed: ParsedCidr): CidrFacts {
  const { address, prefix } = parsed;
  const mask = maskForPrefix(prefix);
  const wildcard = ~mask >>> 0;
  const network = (address & mask) >>> 0;
  const broadcast = (network | wildcard) >>> 0;
  const totalHosts = 2 ** (32 - prefix);

  // /32 is one host; /31 is a point-to-point link (RFC 3021) where both ends are usable.
  let firstHost: number;
  let lastHost: number;
  let usableHosts: number;
  if (prefix === 32) {
    firstHost = lastHost = address;
    usableHosts = 1;
  } else if (prefix === 31) {
    firstHost = network;
    lastHost = broadcast;
    usableHosts = 2;
  } else {
    firstHost = (network + 1) >>> 0;
    lastHost = (broadcast - 1) >>> 0;
    usableHosts = totalHosts - 2;
  }

  return {
    address,
    prefix,
    network,
    broadcast,
    mask,
    wildcard,
    firstHost,
    lastHost,
    totalHosts,
    usableHosts,
    ipClass: ipClassOf(address),
    classification: classify(address),
  };
}

/**
 * Split a block into equal subnets of `splitPrefix`. Returns `[]` when the
 * requested prefix is not longer than the block's own (no split), and caps the
 * list at `MAX_SPLIT` so a /0 → /32 request cannot allocate 4 billion objects.
 */
export function splitSubnets(network: number, prefix: number, splitPrefix: number): Subnet[] {
  if (splitPrefix <= prefix || splitPrefix > 32) return [];
  const step = 2 ** (32 - splitPrefix);
  const count = Math.min(2 ** (splitPrefix - prefix), MAX_SPLIT);
  const out: Subnet[] = [];
  for (let i = 0; i < count; i++) {
    const start = (network + i * step) >>> 0;
    out.push({ network: start, broadcast: (start + step - 1) >>> 0, prefix: splitPrefix });
  }
  return out;
}
