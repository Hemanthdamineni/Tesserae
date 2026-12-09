# cidr-calculator
## Job
Turn an IPv4 CIDR block into its network and broadcast addresses, usable host range, masks, class and scope, and split it into smaller subnets.
## Demand
Setting up a LAN, a firewall rule or a cloud VPC subnet requires the network and broadcast addresses and the host count; "subnet calculator" and "cidr calculator" are among the most searched network utilities.
## Overlap
url-parse splits URLs and http-header-analyzer reads headers; neither does address arithmetic. Nothing in the catalogue computes masks, host ranges or subnet splits.
## Test
src/tools/network/cidr-calculator.test.ts — parse/format round-trips, /24 /31 /32 and /0 facts, classification, subnet splitting and invalid input.
