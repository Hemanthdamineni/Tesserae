export const content = {
  article: [
    {
      heading: 'What a CIDR block actually is',
      body: 'A block such as 192.168.1.0/24 fixes the first 24 bits of a 32-bit IPv4 address and lets the last eight vary. The tool applies the mask, prints the resulting network address and broadcast address, and shows the usable host range between them. A bare address counts as /32, so entering 10.0.0.7 reports that single host.',
    },
    {
      heading: 'Host counts that respect the edge cases',
      body: 'For most prefixes the usable count is the number of addresses minus the network and broadcast addresses. Two exceptions are handled explicitly: a /31 is a point-to-point link where both addresses are usable (RFC 3021), and a /32 is one host with no range at all. A /0 is reported as the full 4,294,967,296 addresses.',
    },
    {
      heading: 'Class, scope and masks together',
      body: 'The first octet gives the classful class (A to E) and the address itself is matched against the well-known ranges: RFC 1918 private space, loopback, link-local, multicast and the reserved block. The subnet mask, its dotted binary form and the wildcard mask are printed too, which is what an ACL or a routing table wants.',
    },
    {
      heading: 'Splitting a block into subnets',
      body: 'Set the split prefix to a longer length than the block and every child subnet is listed with its own network and broadcast address. A /24 into /26 gives four subnets. Requests that would produce more than 256 rows are capped, with a note saying so, and a split prefix that is not longer than the block is rejected instead of silently ignored.',
    },
  ],
  faq: [
    {
      q: 'Does it support IPv6?',
      a: 'No. IPv6 blocks are 128 bits wide and would need a separate calculator; this one is strictly IPv4.',
    },
    {
      q: 'Is the address I type sent anywhere?',
      a: 'No. The arithmetic runs in this page; nothing is uploaded and the tool works offline.',
    },
    {
      q: 'Why is a /31 reported with two usable hosts?',
      a: 'RFC 3021 allows both addresses of a /31 to be used on a point-to-point link, so the old "minus two" rule does not apply there.',
    },
    {
      q: 'Can I paste a range like 10.0.0.1-10.0.0.50?',
      a: 'Not yet. Enter one CIDR block or a bare address instead.',
    },
  ],
};
